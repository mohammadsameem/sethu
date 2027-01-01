import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { normalizeWords, type Scheme } from '../shared';
import { embedTexts, ModelError } from './ai';

export class SchemeDataError extends Error {}

function loadSchemes(directory: string): Scheme[] {
  const files = readdirSync(directory, { withFileTypes: true })
    .filter(file => file.isFile() && file.name.endsWith('.md'))
    .map(file => file.name)
    .sort();

  return files.map(file => {
    const content = readFileSync(path.join(directory, file), 'utf8').trim();
    const id = path.basename(file, '.md');
    const schemeName = content.match(/^#\s+(.+)$/m)?.[1].trim() || id.replaceAll('-', ' ');
    return { id, schemeName, content };
  }).filter(doc => doc.content);
}

export function createSchemeLoader(directory = path.resolve('data/schemes')) {
  let documents: Scheme[] | undefined;
  return function getDocuments() {
    if (documents?.length) return documents;
    try {
      documents = loadSchemes(directory);
    } catch {
      throw new SchemeDataError('Cannot read data/schemes. Check the local scheme files.');
    }
    if (!documents.length) throw new SchemeDataError('No scheme documents found in data/schemes.');
    return documents;
  };
}

// Only match whole names and abbreviations from filenames and headings. A
// reference to PM Awas in another scheme's eligibility rules is not its title.
function namedSchemes(documents: Scheme[], query: string) {
  const question = ` ${normalizeWords(query)} `;
  return documents.filter(({ id, schemeName }) => {
    const aliases = [id, id.replace(/-yojana$/, ''), schemeName.split(' (')[0]];
    for (const match of schemeName.matchAll(/\(([A-Z][A-Z-]{2,})\)/g)) aliases.push(match[1]);
    return aliases.some(alias => {
      const name = normalizeWords(alias);
      return name && (question.includes(` ${name} `) || question.includes(` ${name.replaceAll(' ', '')} `));
    });
  });
}

function terms(text: string) {
  return new Set(normalizeWords(text).split(' '));
}

const commonWords = terms('the and for from with how what which why who where can are does have has will about this that you');

function keywordMatches(documents: Scheme[], query: string) {
  const words = [...terms(query)].filter(word => word.length > 2 && !commonWords.has(word));
  const index = documents.map(doc => ({
    doc,
    title: terms(`${doc.id} ${doc.schemeName}`),
    body: terms(doc.content),
  }));

  // Discount words shared by many documents, such as "apply" and "eligibility".
  const weights = words.map(word => {
    const count = index.filter(item => item.body.has(word) || item.title.has(word)).length;
    return documents.length === 1 ? 1 : Math.log((documents.length + 1) / (count + 1));
  });

  return index.map(({ doc, title, body }) => ({
    doc,
    score: words.reduce((sum, word, i) =>
      sum + weights[i] * (title.has(word) ? 4 : body.has(word) ? 1 : 0), 0),
  })).filter(item => item.score > 0);
}

// An explicit name in a new question always takes precedence over the
// selection carried over from the previous answer.
function scopedSchemes(documents: Scheme[], query: string, selected?: Scheme) {
  const named = namedSchemes(documents, query);
  return named.length || !selected ? named : [selected];
}

export function findLocalMatches(documents: Scheme[], query: string, selected?: Scheme) {
  const scoped = scopedSchemes(documents, query, selected);
  if (scoped.length) return scoped;
  return keywordMatches(documents, query).sort((a, b) => b.score - a.score).map(item => item.doc);
}

export function createRetriever(getDocuments = createSchemeLoader(), embed = embedTexts) {
  let index: Promise<number[][]> | undefined;

  return async function retrieveRelevantChunks(
    query: string, topK = 3, signal?: AbortSignal, selected?: Scheme,
  ): Promise<Scheme[]> {
    if (!query.trim() || !Number.isInteger(topK) || topK <= 0) return [];
    signal?.throwIfAborted();
    const documents = getDocuments();
    const scoped = scopedSchemes(documents, query, selected);
    if (scoped.length) return scoped.slice(0, topK);

    let ranked;
    try {
      // Only document embeddings are shared. A cancelled request must not cancel
      // the index build for other users, or cache a failed build forever.
      index ??= embed(documents.map(doc => `search_document: ${doc.content}`)).catch(error => {
        index = undefined;
        throw error;
      });
      const vectors = await index;
      signal?.throwIfAborted();
      const [question] = await embed([`search_query: ${query.trim()}`], signal);
      if (question.length !== vectors[0].length) {
        index = undefined;
        throw new ModelError('The embedding dimensions changed.');
      }

      // Ollama /api/embed returns unit vectors, so the dot product is cosine similarity.
      ranked = documents.map((doc, i) => ({
        doc,
        score: vectors[i].reduce((sum, value, j) => sum + value * question[j], 0),
      })).filter(item => item.score > 0);
    } catch (error) {
      signal?.throwIfAborted();
      if (!(error instanceof ModelError)) throw error;
      ranked = keywordMatches(documents, query);
    }

    return ranked.sort((a, b) => b.score - a.score).slice(0, topK).map(item => item.doc);
  };
}

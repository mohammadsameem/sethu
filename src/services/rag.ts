import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { normalizeWords, type Scheme } from '../shared';
import { embedTexts, ModelError } from './ai';
import { withCatalog } from './catalog';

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

export function createSchemeLoader(directory?: string) {
  let documents: Scheme[] | undefined;
  return function getDocuments() {
    if (documents?.length) return documents;
    try {
      const local = loadSchemes(directory ?? path.resolve('data/schemes'));
      documents = directory === undefined ? withCatalog(local) : local;
    } catch {
      throw new SchemeDataError('Cannot read the scheme library. Check the local files in data/.');
    }
    if (!documents.length) throw new SchemeDataError('No scheme documents found in data/schemes.');
    return documents;
  };
}

// Many portal slugs are ordinary words ("as", "pm", "big"). Use whole titles,
// distinctive codes and known abbreviations for explicit follow-up switches.
const extraNames = new Map([
  ['apy', ['APY']], ['mgnrega', ['NREGA', 'MGNREGA']], ['pm-ujjwala', ['LPG connection']],
  ['pmkmdy', ['PM Kisan Maandhan']], ['pmuy2', ['PMUY 2.0', 'PM Ujjwala 2.0']],
  ['pmsgmb', ['PM Surya Ghar', 'Surya Ghar']], ['pmay-g', ['PMAY Gramin', 'PM Awas Gramin']],
  ['pmay-u', ['PMAY Urban', 'PM Awas Urban']],
]);

function aliases(doc: Scheme) {
  const names = [doc.schemeName, ...extraNames.get(doc.id) ?? []];
  if (/^Pradhan Mantri /i.test(doc.schemeName)) names.push(doc.schemeName.replace(/^Pradhan Mantri /i, 'PM '));
  if (!doc.slug || doc.localSummary) {
    names.push(doc.id, doc.id.replace(/-yojana$/, ''), doc.schemeName.split(' (')[0]);
  } else if (doc.slug.length >= 4) {
    names.push(doc.slug);
  }
  for (const match of doc.schemeName.matchAll(/\(([A-Z][A-Z-]{2,})\)/g)) {
    if (!doc.slug || doc.localSummary || match[1].toLowerCase() === doc.slug) names.push(match[1]);
  }
  return new Set(names.map(normalizeWords).filter(Boolean)
    .flatMap(name => [name, name.replaceAll(' ', '')]));
}

const nameIndex = new WeakMap<Scheme[], { doc: Scheme; names: Set<string> }[]>();

function namedSchemes(documents: Scheme[], query: string) {
  let index = nameIndex.get(documents);
  if (!index) {
    index = documents.filter(doc => !doc.directoryOnly).map(doc => ({ doc, names: aliases(doc) }));
    nameIndex.set(documents, index);
  }
  const question = ` ${normalizeWords(query)} `;
  const found: { doc: Scheme; start: number; end: number }[] = [];
  for (const { doc, names } of index) {
    for (const name of names) {
      const phrase = ` ${name} `;
      let start = question.indexOf(phrase);
      while (start !== -1) {
        found.push({ doc, start, end: start + phrase.length });
        start = question.indexOf(phrase, start + phrase.length - 1);
      }
    }
  }
  // Prefer a longer title at the same position, but allow "PMAY vs PMAY-G".
  const matches = found.filter(hit => !found.some(other =>
    other.start <= hit.start && other.end >= hit.end && other.end - other.start > hit.end - hit.start));
  return [...new Set(matches.map(hit => hit.doc))];
}

function terms(text: string) {
  return new Set(normalizeWords(text).split(' '));
}

const commonWords = terms('the and for from with how what which why who where can are does have has will about this that you');
type Postings = Map<string, Map<Scheme, number>>;
const indexes = new WeakMap<Scheme[], Postings>();

function buildIndex(documents: Scheme[]) {
  const index: Postings = new Map();
  for (const doc of documents) {
    if (doc.directoryOnly) continue;
    function add(text: string, weight: number) {
      for (const word of terms(text)) {
        if (word.length < 3 || commonWords.has(word)) continue;
        let postings = index.get(word);
        if (!postings) index.set(word, postings = new Map());
        postings.set(doc, weight);
      }
    }
    add(doc.content, 1);
    add([doc.agency, ...doc.categories ?? []].join(' '), 2);
    add(`${doc.id} ${doc.schemeName}`, 4);
    if (doc.region) add(doc.region, 6);
  }
  indexes.set(documents, index);
  return index;
}

function keywordMatches(documents: Scheme[], query: string) {
  const index = indexes.get(documents) ?? buildIndex(documents);
  const scores = new Map<Scheme, number>();
  for (const word of terms(query)) {
    const postings = index.get(word);
    if (!postings) continue;
    const idf = documents.length === 1 ? 1 : Math.log((documents.length + 1) / (postings.size + 1));
    for (const [doc, weight] of postings) scores.set(doc, (scores.get(doc) ?? 0) + weight * idf);
  }
  return [...scores].filter(([, score]) => score > 0).map(([doc, score]) => ({ doc, score }))
    .sort((a, b) => b.score - a.score);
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
  return keywordMatches(documents, query).map(item => item.doc);
}

export function createRetriever(getDocuments = createSchemeLoader(), embed = embedTexts) {
  const vectors = new Map<Scheme, Promise<number[]>>();

  return async function retrieveRelevantChunks(
    query: string, topK = 3, signal?: AbortSignal, selected?: Scheme,
  ): Promise<Scheme[]> {
    if (!query.trim() || !Number.isInteger(topK) || topK <= 0) return [];
    signal?.throwIfAborted();
    const documents = getDocuments();
    const scoped = scopedSchemes(documents, query, selected);
    if (scoped.length) return scoped.slice(0, topK);

    // Bound the work per question even with thousands of records. For small
    // custom libraries we can still use semantic search across every document.
    const candidates = documents.length <= 16 ? documents : keywordMatches(documents, query)
      .slice(0, Math.max(topK, 12)).map(item => item.doc);
    if (!candidates.length) return [];

    let ranked;
    try {
      const missing = candidates.filter(doc => !vectors.has(doc));
      if (missing.length) {
        const batch = embed(missing.map(doc => `search_document: ${doc.region ?? ''} ${doc.content.slice(0, 2500)}`));
        missing.forEach((doc, i) => vectors.set(doc, batch.then(result => result[i]).catch(error => {
          vectors.delete(doc);
          throw error;
        })));
      }
      const embeddings = await Promise.all(candidates.map(doc => vectors.get(doc)!));
      signal?.throwIfAborted();
      const [question] = await embed([`search_query: ${query.trim()}`], signal);
      if (embeddings.some(vector => vector.length !== question.length)) {
        vectors.clear();
        throw new ModelError('The embedding dimensions changed.');
      }

      ranked = candidates.map((doc, i) => ({
        doc,
        score: embeddings[i].reduce((sum, value, j) => sum + value * question[j], 0),
      })).filter(item => item.score > 0);
    } catch (error) {
      signal?.throwIfAborted();
      if (!(error instanceof ModelError)) throw error;
      ranked = keywordMatches(documents, query);
    }

    return ranked.sort((a, b) => b.score - a.score).slice(0, topK).map(item => item.doc);
  };
}

export const LANGUAGE_CODES = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Tamil: 'ta-IN',
  Urdu: 'ur-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Punjabi: 'pa-IN',
  Odia: 'or-IN',
} as const;

export type Language = keyof typeof LANGUAGE_CODES;

export interface SchemeInfo {
  id: string;
  schemeName: string;
  region?: string;
  categories?: string[];
  agency?: string;
  slug?: string;
  localSummary?: boolean;
  directoryOnly?: boolean;
  content?: string;
}

export interface Scheme extends SchemeInfo {
  content: string;
}

export const snapshotDate = '2026-07-05';
export const datasetUrl = 'https://huggingface.co/datasets/smartduketech/indian-government-schemes-2025';
export const licenseUrl = 'https://creativecommons.org/licenses/by/4.0/';

export function officialUrl(slug: string) {
  return `https://www.myscheme.gov.in/schemes/${encodeURIComponent(slug)}`;
}

export function normalizeWords(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

const searchIndex = new WeakMap<SchemeInfo, { title: string; compact: string; text: string }>();

function searchable(doc: SchemeInfo) {
  let entry = searchIndex.get(doc);
  if (!entry) {
    const title = normalizeWords([doc.schemeName, doc.id, doc.slug].join(' '));
    const text = normalizeWords([doc.region, doc.agency, ...doc.categories ?? [], doc.content].join(' '));
    const compact = [doc.schemeName, doc.id].map(name => normalizeWords(name).replaceAll(' ', '')).join(' ');
    entry = { title, compact, text };
    searchIndex.set(doc, entry);
  }
  return entry;
}

export function filterSchemes<T extends SchemeInfo>(schemes: T[], input: string): T[] {
  const query = normalizeWords(input);
  if (!query) return schemes;
  const words = query.split(' ');
  const matches = [];
  for (const doc of schemes) {
    const { title, compact, text } = searchable(doc);
    const inTitle = (word: string) => title.includes(word) || (word.length >= 4 && compact.includes(word));
    if (!words.every(word => inTitle(word) || text.includes(word))) continue;
    const exact = [doc.slug, doc.id, doc.schemeName].some(name =>
      name && normalizeWords(name).replaceAll(' ', '') === query.replaceAll(' ', ''));
    const score = exact ? 4 : title.startsWith(query) ? 3 : title.includes(query) ? 2 : words.every(inTitle) ? 1 : 0;
    matches.push({ doc, score });
  }
  return matches.sort((a, b) => b.score - a.score).map(match => match.doc);
}

export const MAX_MESSAGE_LENGTH = 2000;
const languages = Object.keys(LANGUAGE_CODES) as Language[];

export function parseLanguage(value: unknown): Language | undefined {
  if (typeof value !== 'string') return;
  const name = value.trim().toLowerCase();
  return languages.find(lang => {
    const code = LANGUAGE_CODES[lang].toLowerCase();
    return lang.toLowerCase() === name || code === name || code.split('-')[0] === name;
  });
}

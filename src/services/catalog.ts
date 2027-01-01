import { readFileSync } from 'node:fs';
import type { Scheme } from '../shared';

// Keep local URLs, saved IDs, document labels and chat history stable when
// myScheme uses a different slug or title for an existing Sethu summary.
const localIds = new Map([
  ['ab-pmjay', 'ayushman-bharat'],
  ['pmuy', 'pm-ujjwala'],
]);

const localCategories = new Map([
  ['national-scholarship', ['Education & Learning']],
  ['pm-awas-yojana', ['Housing & Shelter']],
  ['sukanya-samriddhi', ['Banking, Financial Services and Insurance']],
  ['esdp', ['Business & Entrepreneurship', 'Skills & Employment']],
  ['fafmftcwd', ['Social welfare & Empowerment']],
  ['visvasi', ['Banking, Financial Services and Insurance']],
  ['vpby', ['Banking, Financial Services and Insurance']],
]);

export function withCatalog(local: Scheme[]) {
  const byId = new Map<string, Scheme>(local.map(doc => [doc.id, {
    region: localCategories.has(doc.id) ? 'Central' : undefined,
    categories: localCategories.get(doc.id), ...doc, localSummary: true,
  }]));
  const rows = readFileSync('data/myscheme.jsonl', 'utf8').trim().split('\n');
  for (const line of rows) {
    const doc: Scheme = JSON.parse(line);
    if (!doc.slug || doc.slug !== doc.id || !/^[a-z0-9_-]+$/.test(doc.slug) ||
      !doc.schemeName || !doc.content || !doc.region || !Array.isArray(doc.categories)) {
      throw new Error('Invalid myScheme record');
    }
    const id = localIds.get(doc.slug) ?? doc.id;
    const summary = byId.get(id);
    if (summary?.slug) throw new Error(`Duplicate scheme ID ${id}`);
    byId.set(id, summary ? {
      ...doc, id, schemeName: summary.schemeName, content: summary.content,
      categories: doc.categories.length ? doc.categories : summary.categories,
      localSummary: true, directoryOnly: false,
    } : doc);
  }
  return [...byId.values()];
}

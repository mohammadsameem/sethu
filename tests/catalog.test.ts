import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checklistText, documentItems } from '../src/planner';
import { readSections } from '../src/sections';
import { createRetriever, createSchemeLoader, findLocalMatches } from '../src/services/rag';
import { filterSchemes, officialUrl } from '../src/shared';

const library = createSchemeLoader();
const catalog = library();

test('the July snapshot has unique library IDs and names across all states and UTs', () => {
  assert.equal(catalog.length, 4695);
  assert.equal(new Set(catalog.map(doc => doc.id)).size, catalog.length);
  assert.equal(new Set(catalog.map(doc => doc.schemeName)).size, catalog.length);
  assert.equal(new Set(catalog.map(doc => doc.region)).size, 37);
  assert.equal(new Set(catalog.flatMap(doc => doc.categories)).size, 15);
  assert.equal(catalog.filter(doc => doc.region === 'Central').length, 687);
  assert.equal(new Set(catalog.flatMap(doc => doc.slug ? [doc.slug] : [])).size, 4692);
  for (const doc of catalog) {
    assert.ok(doc.categories?.length && doc.region, doc.id);
    assert.ok(!doc.directoryOnly && readSections(doc.content).length, doc.id);
    if (doc.slug) assert.match(officialUrl(doc.slug), /^https:\/\/www\.myscheme\.gov\.in\/schemes\/[a-z0-9_-]+$/);
  }
  assert.equal(catalog.find(doc => doc.slug === 'pmuy')?.id, 'pm-ujjwala');
  assert.equal(catalog.find(doc => doc.slug === 'ab-pmjay')?.id, 'ayushman-bharat');
  assert.match(catalog.find(doc => doc.id === 'vpby')!.content, /Closed to new purchases/);
});

test('imported listings support topic search, document shortcuts, checklists and attribution', () => {
  const kerala = catalog.filter(doc => doc.region === 'Kerala');
  const doc = filterSchemes(kerala, 'education kalam')[0];
  assert.equal(doc.id, 'apjkrl');
  assert.equal(catalog.find(doc => doc.id === 'fafmftcwd')?.region, 'Dadra & Nagar Haveli and Daman & Diu');
  assert.deepEqual(readSections(doc.content).map(section => section.topic), ['eligibility', 'benefits', 'documents', 'apply']);
  const items = documentItems(doc);
  assert.equal(items.length, 9);
  const text = checklistText(doc, [{ id: doc.id, saved: true, checked: [items[0]] }]);
  assert.ok(text.includes(`[x] ${items[0]}`));
  assert.ok(text.includes(officialUrl('apjkrl')));
  assert.match(text, /SmartDuke Technologies/);
  assert.match(text, /CC BY 4.0/);
  assert.deepEqual(documentItems(catalog.find(item => item.id === 'pmsby')!), []);
});

test('longer scheme names beat overlapping abbreviations without breaking comparison or follow-ups', async () => {
  const retrieve = createRetriever(library, async () => assert.fail('unexpected embedding request'));
  const selected = catalog.find(doc => doc.id === 'apjkrl')!;
  for (const [query, expected] of [
    ['As a student, how do I apply?', 'apjkrl'],
    ['PMAY-G', 'pmay-g'],
    ['PM Surya Ghar', 'pmsgmb'],
    ['PM Kisan Maandhan Yojana', 'pmkmdy'],
    ['PM Ujjwala 2.0', 'pmuy2'],
    ['PM-JAY', 'ayushman-bharat'],
    ['Atal Pension Yojana', 'apy'],
  ]) {
    const docs = await retrieve(query, 3, undefined, selected);
    assert.deepEqual(docs.map(doc => doc.id), [expected], query);
  }
  assert.deepEqual((await retrieve('PMAY vs PMAY-G')).map(doc => doc.id), ['pm-awas-yojana', 'pmay-g']);
  assert.deepEqual((await retrieve('PMAY-G vs PMAY')).map(doc => doc.id), ['pm-awas-yojana', 'pmay-g']);
});

test('a general question embeds only a shortlist and reuses its vectors on repeat searches', async () => {
  const batches: number[] = [];
  const retrieve = createRetriever(library, async inputs => {
    if (inputs[0].startsWith('search_document:')) batches.push(inputs.length);
    return inputs.map(() => [1]);
  });
  const query = 'scholarship Kerala';
  const first = await retrieve(query);
  assert.equal(first.length, 3);
  assert.ok(first.every(doc => doc.region === 'Kerala'));
  assert.deepEqual(await retrieve(query), first);
  assert.deepEqual(batches, [12]);
  assert.equal(findLocalMatches(catalog, query)[0].region, 'Kerala');
});

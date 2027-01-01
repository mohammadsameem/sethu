import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterSchemes } from '../src/shared';
import { ModelError } from '../src/services/ai';
import { createRetriever, createSchemeLoader, SchemeDataError } from '../src/services/rag';

// Keep the small-library ranking tests deterministic as the national snapshot changes.
const local = createSchemeLoader('data/schemes');

test('library search accepts partial words, acronyms and multiple terms in any order', () => {
  const docs = local();
  assert.deepEqual(filterSchemes(docs, '   '), docs);
  for (const [query, expected] of [
    ['  PMKISAN ', 'pm-kisan'],
    ['KISAN pm', 'pm-kisan'],
    ['lpg wom', 'pm-ujjwala'],
    ['pmjay', 'ayushman-bharat'],
  ]) {
    assert.deepEqual(filterSchemes(docs, query).map(doc => doc.id), [expected]);
  }
  assert.deepEqual(filterSchemes(docs, 'lpg scholarship'), []);
});

test('concurrent questions share one index, rank independently, and respect topK', async () => {
  let builds = 0;
  const retrieve = createRetriever(local, async inputs => {
    if (inputs[0].startsWith('search_document: ')) {
      builds++;
      return inputs.map(text => {
        if (text.includes('# Pradhan Mantri Kisan')) return [1, 0];
        if (text.includes('# Ayushman Bharat')) return [0, 1];
        if (text.includes('# National Scholarship')) return [0.6, 0.8];
        return [-1, 0];
      });
    }
    assert.equal(inputs.length, 1);
    return inputs[0] === 'search_query: farming' ? [[1, 0]] : [[0, 1]];
  });

  const [farms, health] = await Promise.all([retrieve('farming', 1), retrieve('hospitals', 2)]);
  assert.deepEqual(farms.map(doc => doc.id), ['pm-kisan']);
  assert.deepEqual(health.map(doc => doc.id), ['ayushman-bharat', 'national-scholarship']);
  assert.equal(builds, 1);
});

test('empty queries and invalid limits avoid model and file access', async () => {
  const retrieve = createRetriever(createSchemeLoader('missing'));
  for (const limit of [0, -1, 0.5, NaN]) assert.deepEqual(await retrieve('test', limit), []);
  assert.deepEqual(await retrieve('   '), []);
  await assert.rejects(retrieve('valid question'), SchemeDataError);
});

test('missing embeddings fall back to scheme keywords without padding unrelated results', async () => {
  const retrieve = createRetriever(local, async () => { throw new ModelError('offline'); });
  const cases = [
    ['Am I eligible for PM Kisan?', 'pm-kisan'],
    ['What documents do I need for Ayushman Bharat?', 'ayushman-bharat'],
    ['Sukanya Samriddhi Yojana', 'sukanya-samriddhi'],
    ['Can I apply for PM Awas Yojana if I already own a house?', 'pm-awas-yojana'],
    ['LPG connection', 'pm-ujjwala'],
    ['scholarship', 'national-scholarship'],
  ];
  for (const [question, expected] of cases) {
    assert.equal((await retrieve(question))[0]?.id, expected, question);
  }
  assert.deepEqual(await retrieve('What is the weather?'), []);
  assert.equal((await retrieve('LPG')).length, 1);
});

test('a transient index failure is retried on the next request', async () => {
  let attempts = 0;
  const retrieve = createRetriever(local, async inputs => {
    if (++attempts === 1) throw new ModelError('offline');
    return inputs.map(text => text.includes('PM-KISAN') || text.startsWith('search_query:') ? [1] : [-1]);
  });
  assert.deepEqual(await retrieve('synonym'), []);
  assert.equal((await retrieve('synonym'))[0].id, 'pm-kisan');
  assert.equal(attempts, 3);
});

test('cancellation does not silently turn into a keyword search', async () => {
  const controller = new AbortController();
  const retrieve = createRetriever(local, async inputs => {
    controller.abort();
    return inputs.map(() => [1]);
  });
  await assert.rejects(retrieve('farming', 3, controller.signal), { name: 'AbortError' });
  await assert.rejects(retrieve('PM Kisan', 3, controller.signal), { name: 'AbortError' });
});

test('exact names and acronyms bypass embedding calls and keep comparisons in scope', async () => {
  const retrieve = createRetriever(local, async () => assert.fail('unexpected model call'));
  for (const [query, id] of [
    ['Can I apply for PM Awas?', 'pm-awas-yojana'],
    ['PMKISAN eligibility', 'pm-kisan'],
    ['What is PM-JAY?', 'ayushman-bharat'],
    ['SSY account', 'sukanya-samriddhi'],
  ]) {
    assert.deepEqual((await retrieve(query)).map(doc => doc.id), [id]);
  }
  const comparison = await retrieve('Compare PMUY with PM-KISAN');
  assert.deepEqual(comparison.map(doc => doc.id), ['pm-kisan', 'pm-ujjwala']);
  assert.equal((await retrieve('Compare PMUY with PM-KISAN', 1)).length, 1);
});

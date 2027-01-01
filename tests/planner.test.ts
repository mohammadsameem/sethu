import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checklistText, documentItems, parsePlan, planFor, updatePlan } from '../src/planner';
import { createSchemeLoader } from '../src/services/rag';

const catalog = createSchemeLoader()();
const scheme = catalog.find(doc => doc.id === 'pm-kisan')!;
const example = (list: string) => ({ ...scheme, content: `# Test\n\n## Required Documents\n${list}\n\n## How to Apply\nAsk locally.` });

test('checklists keep conditional wording and ignore other sections', () => {
  const labels = documentItems(example('1. Photo ID or passport\n   (if available)\n2. Proof of address\n3. Proof of address'));
  assert.deepEqual(labels, ['Photo ID or passport (if available)', 'Proof of address']);
  assert.deepEqual(documentItems(example('Only for residents\n- Photo ID')), []);
  assert.deepEqual(documentItems({ ...scheme, content: '# No document list' }), []);
});

test('each bundled scheme has its own complete checklist', () => {
  const counts = new Map([
    ['ayushman-bharat', 4], ['national-scholarship', 7], ['pm-awas-yojana', 5],
    ['pm-kisan', 4], ['pm-ujjwala', 4], ['sukanya-samriddhi', 3],
  ]);
  for (const [id, expected] of counts) {
    const doc = catalog.find(item => item.id === id);
    assert.ok(doc);
    const labels = documentItems(doc);
    assert.equal(labels.length, expected, id);
    assert.ok(labels.every(label => doc.content.includes(label)));
  }
});

test('editing a requirement clears only that item, while reordering preserves checked labels', () => {
  const plan = [{ id: scheme.id, checked: ['One', 'Two'], saved: true }];
  assert.deepEqual(planFor(plan, example('- Two\n- One')).checked, ['Two', 'One']);
  assert.deepEqual(planFor(plan, example('- One\n- Three')).checked, ['One']);
});

test('bookmarks and checklists are independent across schemes and remove empty entries', () => {
  const first = { id: 'a', saved: true, checked: ['ID'] };
  const second = { id: 'b', saved: false, checked: ['Other'] };
  const plan = updatePlan([second], first);
  assert.deepEqual(plan, [second, first]);
  const unmarked = updatePlan(plan, { ...first, saved: false });
  assert.deepEqual(unmarked[1].checked, ['ID']);
  assert.deepEqual(updatePlan(unmarked, { id: 'a', saved: false, checked: [] }), [second]);
  const reset = updatePlan(plan, { ...first, checked: [] });
  assert.equal(reset[1].saved, true);
  assert.ok(!('items' in updatePlan([], planFor([first], { ...scheme, id: 'a' }))[0]));
});

test('storage parsing ignores invalid entries and extra fields', () => {
  assert.deepEqual(parsePlan('broken'), []);
  assert.deepEqual(parsePlan('{}'), []);
  assert.deepEqual(parsePlan(JSON.stringify([
    null, { id: 'bad', saved: true, checked: [1] },
    { id: 'a', saved: true, checked: ['ID', 'ID'], secret: 'other content' },
  ])), [{ id: 'a', saved: true, checked: ['ID'] }]);
});

test('download includes current requirements, progress, application steps and a source link', () => {
  const doc = example('- Photo ID\n- Address');
  const plan = [{ id: doc.id, saved: true, checked: ['Photo ID', 'obsolete'] },
    { id: 'another', saved: true, checked: ['other checklist'] }];
  const text = checklistText(doc, plan);
  assert.match(text, /\(1\/2\)/);
  assert.match(text, /\[x\] Photo ID\r\n\[ \] Address/);
  assert.match(text, /How to Apply\r\nAsk locally\./);
  assert.ok(text.trimEnd().endsWith('https://www.myscheme.gov.in/schemes/pm-kisan'));
  assert.doesNotMatch(text, /obsolete|other checklist/);
});

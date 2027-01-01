import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSections } from '../src/sections';
import { createSchemeLoader } from '../src/services/rag';
import { UI_TRANSLATIONS } from '../src/languages';
import { LANGUAGE_CODES, type Language } from '../src/shared';

test('quick answers preserve original Markdown including qualifications and exclusions', () => {
  const sections = readSections([
    '# Example',
    '## Eligibility Criteria',
    '- First condition',
    '- **Exclusions** apply.',
    '### Further details',
    'Keep this line.',
    '## Notes',
    'Do not include this line.',
    '## Benefits',
    '',
    '## How to Apply',
    'Contact the office.',
  ].join('\r\n'));
  assert.deepEqual(sections, [
    {
      topic: 'eligibility',
      content: '## Eligibility Criteria\r\n- First condition\r\n- **Exclusions** apply.\r\n### Further details\r\nKeep this line.',
    },
    { topic: 'apply', content: '## How to Apply\r\nContact the office.' },
  ]);
});

test('all four quick answers are present verbatim in each bundled summary', () => {
  const docs = createSchemeLoader()();
  for (const id of ['ayushman-bharat', 'national-scholarship', 'pm-awas-yojana', 'pm-kisan', 'pm-ujjwala', 'sukanya-samriddhi']) {
    const doc = docs.find(scheme => scheme.id === id);
    assert.ok(doc, id);
    const sections = readSections(doc.content);
    assert.deepEqual(sections.map(s => s.topic), ['eligibility', 'benefits', 'documents', 'apply'], doc.id);
    for (const section of sections) assert.ok(doc.content.includes(section.content));
  }
});

test('all supported languages include matching controls and example questions', () => {
  const languages = Object.keys(LANGUAGE_CODES) as Language[];
  assert.deepEqual(Object.keys(UI_TRANSLATIONS).sort(), languages.slice().sort());
  for (const language of languages) {
    const ui = UI_TRANSLATIONS[language];
    assert.deepEqual(Object.keys(ui).sort(), Object.keys(UI_TRANSLATIONS.English).sort(), language);
    assert.equal(ui.examples.length, UI_TRANSLATIONS.English.examples.length);
    assert.ok(Object.values(ui).flat().every(text => text.trim()));
  }
});

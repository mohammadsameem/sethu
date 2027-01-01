import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { datasetUrl, officialUrl, snapshotDate, type Scheme } from '../src/shared';

// Review the new dataset card, schema, duplicates and license before changing this pin.
const revision = 'a1bbf7b20778f4e82ed35e09b187bf4fd86a1a29';
const sha256 = '31605736a693fb638cbb722d8a36f95ee46ddd13ce7ecc970a401ee4c3fd739e';
const url = `${datasetUrl}/resolve/${revision}/Schemes.csv`;

async function download() {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`Download failed (HTTP ${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

function clean(value: string) {
  if (value === 'null') return '';
  return value.replace(/\r\n?/g, '\n').replace(/\u0002/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/^#{1,6}\s+/gm, '') // Only the headings we generate should delimit sections.
    .replace(/<([a-z][^<>\n]*)>/gi, '&lt;$1&gt;') // Preserve SMS placeholders like <UAN>.
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

function documents(text: string) {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  // Avoid presenting notes, conditional subsections or prose as separate requirements.
  if (!lines.length || lines.some(line => /^(?:note|if |in case|or\b|and\b|for |where |only |no documents|not applicable)|:$|^.{200}/i.test(line))) {
    return text;
  }
  return lines.map(line => `- ${line.replace(/^(?:[-*+•]|\d+[.)])\s+/, '')}`).join('\n');
}

function convert(row: Record<string, string>): Scheme {
  const slug = row.slug;
  const schemeName = clean(row.name);
  const region = clean(row.state);
  if (!/^[a-z0-9_-]+$/.test(slug) || row.official_url !== officialUrl(slug) ||
    !schemeName || !region || !row.scraped_at.startsWith(snapshotDate)) {
    throw new Error(`Check the source metadata for ${slug}`);
  }
  const categories = clean(row.category).replace('Science, IT', 'Science,IT').split(', ')
    .filter(Boolean).map(category => category.replaceAll(',', ', '));
  const agency = clean(row.ministry) || clean(row.department) || undefined;
  const description = clean(row.description);
  const sections = [
    ['Overview', description.length === 300 ? description + '…' : description],
    ['Eligibility Criteria', clean(row.eligibility_text)],
    ['Benefits', clean(row.benefits)],
    ['Required Documents', documents(clean(row.documents_required))],
    ['How to Apply', clean(row.application_process).replace(/\n(?=\[|Step\s*[-\d])/gi, '\n\n')],
  ].filter(([, text]) => text);
  const content = [`# ${schemeName}`, ...sections.map(([name, text]) => `## ${name}\n${text}`)].join('\n\n');
  return { id: slug, slug, schemeName, region, categories, agency, directoryOnly: !sections.length || undefined, content };
}

const csv = process.argv[2] ? readFileSync(process.argv[2]) : await download();
if (createHash('sha256').update(csv).digest('hex') !== sha256) throw new Error('Unexpected CSV checksum');
const rows: Record<string, string>[] = parse(csv, { columns: true, bom: true });
const records = rows.map(convert);
// These two listings describe the same undergraduate tuition waiver at GBPUAT.
// Keep the version with structured benefit bullets.
const catalog = records.filter(doc => doc.slug !== 'free-ug-students-only');
if (records.length !== 4693 || new Set(records.map(doc => doc.id)).size !== records.length ||
  new Set(catalog.map(doc => doc.schemeName)).size !== catalog.length ||
  new Set(catalog.map(doc => doc.region)).size !== 37) {
  throw new Error('Unexpected snapshot coverage or duplicate records');
}

writeFileSync('data/myscheme.jsonl', catalog.map(doc => JSON.stringify(doc)).join('\n') + '\n');
console.log(`${catalog.length} myScheme listings, including ${catalog.filter(doc => doc.directoryOnly).length} with links only.`);

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test, type TestContext } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';

let browser: Browser;
let server: ViteDevServer;
let url: string;
const scheme = 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)';

before(async () => {
  server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    logLevel: 'error',
  });
  await server.listen();
  const address = server.httpServer?.address();
  assert.ok(address && typeof address !== 'string');
  url = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({
    channel: process.env.SETHU_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chrome'),
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openApp(t: TestContext, width: number): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height: 760 } });
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(url);
  return page;
}

test('a phone can page, filter by region and category, retry details and read an imported document', async t => {
  const page = await openApp(t, 360);
  let requests = 0;
  await page.route('**/api/schemes/apjkrl', route =>
    ++requests === 1 ? route.fulfill({ status: 503, json: {} }) : route.continue());
  await page.getByRole('button', { name: 'Browse schemes' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('1–25 / 4,695').waitFor();
  assert.equal(await dialog.getByRole('listitem').count(), 25);
  await dialog.getByLabel('Next page').click();
  await dialog.getByText('26–50 / 4,695').waitFor();
  await dialog.getByLabel('All regions').selectOption('Kerala');
  assert.ok(await dialog.getByLabel('Previous page').isDisabled());
  await dialog.getByLabel('All categories').selectOption('Education & Learning');
  await dialog.getByRole('searchbox').fill('Kalam');
  await dialog.getByText('APJ Abdul Kalam Scholarship', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await dialog.getByRole('heading', { name: 'Eligibility Criteria' }).waitFor();
  assert.equal(await dialog.getByRole('link', { name: 'View on myScheme' }).getAttribute('href'),
    'https://www.myscheme.gov.in/schemes/apjkrl');
  assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth));
  await dialog.getByRole('button', { name: /Checklist/ }).click();
  await dialog.getByRole('checkbox').first().check();
  await dialog.getByRole('button', { name: 'APJ Abdul Kalam Scholarship', exact: true }).click();
  await dialog.getByRole('button', { name: 'Ask about this scheme' }).click();
  await page.getByRole('button', { name: 'Eligibility', exact: true }).click();
  await page.getByText(/permanent resident of Kerala/).waitFor();
  assert.equal(requests, 2);
});

test('search narrows both comparison selectors and fetches the selected national records', async t => {
  const page = await openApp(t, 1024);
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('PMJDY');
  await dialog.getByLabel('Compare 1').selectOption('pmjdy');
  await dialog.getByRole('searchbox').fill('MGNREGA');
  await dialog.getByLabel('Compare 2').selectOption('mgnrega');
  await dialog.getByRole('article').first().getByText(/Indian National/).waitFor();
  await dialog.getByRole('article').last().getByText(/at least 18 years/).waitFor();
  assert.equal(await dialog.getByRole('link', { name: 'View on myScheme' }).count(), 2);
});

test('a mobile user can read an excerpt and ask a follow-up without uploading history', async t => {
  const page = await openApp(t, 360);
  const questions: unknown[] = [];
  await page.route('**/api/chat', async route => {
    questions.push(route.request().postDataJSON());
    await route.fulfill({ json: { answer: 'Test answer', sources: [scheme] } });
  });

  await page.getByRole('button', { name: 'Browse schemes' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('pmkisan');
  await dialog.getByText(scheme, { exact: true }).click();
  await dialog.getByRole('button', { name: 'Ask about this scheme' }).click();
  const input = page.locator('textarea');
  await input.fill('How do I apply?');
  await page.getByRole('button', { name: 'Documents', exact: true }).click();
  await page.getByRole('heading', { name: 'Required Documents' }).waitFor();
  assert.equal(questions.length, 0);
  assert.equal(await input.inputValue(), 'How do I apply?');
  await input.press('Enter');
  await page.getByText('Test answer').waitFor();

  await page.getByTitle('Clear scheme selection').click();
  await input.fill('New topic');
  await input.press('Enter');
  await page.getByText('Test answer').nth(1).waitFor();
  assert.deepEqual(questions, [
    { message: 'How do I apply?', language: 'English', schemeId: 'pm-kisan' },
    { message: 'New topic', language: 'English' },
  ]);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth));
});

test('stop and retry keep an unsent draft, and clearing removes saved messages', async t => {
  const page = await openApp(t, 1024);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const requests: string[] = [];
  await page.route('**/api/chat', async route => {
    requests.push(route.request().postDataJSON().message);
    if (requests.length === 1) {
      await pending;
      await route.abort().catch(() => {}); // The browser may already have disconnected.
      return;
    }
    await route.fulfill({ json: { answer: 'Retry succeeded', sources: [] } });
  });

  const input = page.locator('textarea');
  const submitted = page.waitForRequest('**/api/chat');
  await input.fill('First question');
  await input.press('Enter');
  await submitted;
  await input.fill('Unsent draft');
  await input.press('Enter');
  await page.getByTitle('Stop generating').click();
  release();
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByText('Retry succeeded').waitFor();
  assert.deepEqual(requests, ['First question', 'First question']);
  assert.equal(await input.inputValue(), 'Unsent draft');
  assert.equal(await page.getByText('First question').count(), 1);
  await page.getByTitle('Clear Chat').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear Chat' }).click();
  await page.getByRole('heading', { name: 'How can I help you today?' }).waitFor();
  assert.equal(await input.inputValue(), '');
  assert.equal(await page.evaluate(() => localStorage.getItem('sethu_chat_messages')), null);
});

test('a single offline match makes the local sections available in a translated interface', async t => {
  const page = await openApp(t, 320);
  let calls = 0;
  await page.route('**/api/chat', async route => {
    calls++;
    await route.fulfill({ status: 503, json: { error: 'Model unavailable', matches: [scheme] } });
  });
  await page.getByLabel('Answer language').selectOption('Hindi');
  await page.locator('textarea').fill('PM-KISAN');
  await page.locator('textarea').press('Enter');
  await page.getByRole('alert').waitFor();
  await page.getByRole('button', { name: 'पात्रता', exact: true }).click();
  await page.getByRole('heading', { name: 'Eligibility Criteria' }).waitFor();
  assert.equal(await page.getByText('स्थानीय सारांश · अंग्रेज़ी').count(), 1);
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.equal(calls, 1);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth));
});

test('bookmark, checklist and download work offline and can be cleared on shared devices', async t => {
  const page = await openApp(t, 360);
  const dialog = page.getByRole('dialog');
  const chatRequests: string[] = [];
  await page.route('**/api/chat', route => {
    chatRequests.push(route.request().url());
    return route.abort();
  });
  await page.getByRole('button', { name: 'Browse schemes' }).click();
  await dialog.getByRole('searchbox').fill('pmkisan');
  await dialog.getByTitle('Save scheme').click();
  await dialog.getByText(scheme, { exact: true }).click();
  await dialog.getByRole('button', { name: /Checklist/ }).click();
  const first = dialog.getByRole('checkbox', { name: 'Aadhaar Card' });
  await first.check();
  await dialog.getByText('1 / 4').waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Saved (1)' }).click();
  assert.equal(await dialog.getByRole('listitem').count(), 1);
  await dialog.getByText(scheme, { exact: true }).click();
  await dialog.getByRole('button', { name: /Checklist/ }).click();
  assert.ok(await first.isChecked());

  const downloading = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Download checklist' }).click();
  const file = await downloading;
  assert.equal(file.suggestedFilename(), 'sethu-pm-kisan-checklist.txt');
  const contents = await readFile(await file.path(), 'utf8');
  assert.match(contents, /\[x\] Aadhaar Card/);
  assert.match(contents, /\[ \] Bank Account Details/);
  assert.match(contents, /How to Apply/);

  await dialog.getByRole('button', { name: 'Reset checklist' }).click();
  assert.equal(await first.isChecked(), false);
  await first.check();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByTitle('Clear Chat').click();
  await dialog.getByRole('button', { name: 'Clear Chat' }).click();
  await page.getByRole('button', { name: 'Saved (1)' }).waitFor();
  await page.getByTitle('Clear Chat').click();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Clear Chat' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('sethu_planner_v1')), null);
  assert.deepEqual(chatRequests, []);
});

test('comparison selects distinct schemes and displays matching source sections on small screens', async t => {
  const page = await openApp(t, 1024);
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const left = dialog.getByLabel('Compare 1');
  const right = dialog.getByLabel('Compare 2');
  await left.selectOption('pm-kisan');
  await right.selectOption('pm-ujjwala');
  assert.ok(await right.locator('option[value="pm-kisan"]').isDisabled());
  await dialog.getByRole('button', { name: 'Documents', exact: true }).click();
  const panels = dialog.getByRole('article');
  assert.equal(await panels.count(), 2);
  assert.match(await panels.first().innerText(), /Land Ownership Records/);
  assert.match(await panels.last().innerText(), /Passport size photograph/);
  await page.setViewportSize({ width: 320, height: 640 });
  assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth));
  await dialog.getByRole('button', { name: 'How to apply' }).click();
  assert.match(await panels.first().innerText(), /Farmer Corner/);
  assert.match(await panels.last().innerText(), /LPG distributor/);
});

test('planner works in memory and warns users when browser storage is blocked', async t => {
  const page = await openApp(t, 375);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage disabled', 'SecurityError'); },
    });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Browse schemes' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('pmkisan');
  await dialog.getByTitle('Save scheme').click();
  await dialog.getByRole('alert').filter({ hasText: /storage is unavailable/ }).waitFor();
  await dialog.getByRole('button', { name: 'Saved (1)' }).click();
  await dialog.getByText(scheme, { exact: true }).click();
  await dialog.getByRole('button', { name: /Checklist/ }).click();
  await dialog.getByRole('checkbox').first().check();
  await dialog.getByText('1 / 4').waitFor();
});

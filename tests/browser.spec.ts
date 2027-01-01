import assert from 'node:assert/strict';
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

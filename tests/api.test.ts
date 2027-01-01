import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';
import { createApi } from '../src/api';

const http = globalThis.fetch;

type ModelCall = {
  model: string;
  messages: { role: string; content: string }[];
  format?: string;
  input: string[];
};

const chat = (content: string) => Response.json({ message: { content } });

// Use the hand-written files for deterministic simulated embedding scores.
// Pass null to exercise the full production library.
async function setup(t: TestContext, respond: (call: ModelCall) => Response, directory: string | null = 'data/schemes') {
  const calls: ModelCall[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    calls.push(body);
    const endpoint = body.model === 'llama3' ? 'chat' : 'embed';
    assert.equal(url, `http://127.0.0.1:11434/api/${endpoint}`);
    return respond(body);
  });
  const server = createApi(directory ?? undefined).listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;

  async function post(body: unknown) {
    const response = await http(`${base}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  }
  return { post, calls, library: (path = '') => http(`${base}/schemes${path}`) };
}

test('the national index loads details by ID and limits chat to the chosen record', async t => {
  const { library, post, calls } = await setup(t, call =>
    call.format ? chat('{"detectedLanguage":"English"}') : chat('Answer'), null);
  const response = await library('?view=index');
  assert.ok(Number(response.headers.get('content-length')) < 1_500_000);
  const { schemes } = await response.json();
  assert.equal(schemes.length, 4695);
  assert.equal(schemes.find((doc: { id: string }) => doc.id === 'pmjdy').content, undefined);
  const { scheme } = await (await library('/pmjdy')).json();
  assert.match(scheme.content, /## Eligibility Criteria/);
  assert.equal((await library('/made-up-id')).status, 404);
  assert.equal((await post({ message: 'Apply', schemeId: 'missing-scheme' })).status, 400);
  assert.equal(calls.length, 0);
  const reply = await post({ message: 'How do I apply?', schemeId: 'pmjdy' });
  assert.deepEqual(reply.data.sources, [scheme.schemeName]);
  assert.match(calls[1].messages[0].content, /Ministry Of Finance/);
  assert.doesNotMatch(calls[1].messages[0].content, /PM-KISAN/);
  const changed = await post({ message: 'What about MGNREGA?', schemeId: 'pmjdy' });
  assert.match(changed.data.sources[0], /Mahatma Gandhi National Rural/);
  assert.equal(calls.length, 4);
});

test('the library exposes the local Markdown summaries without model access', async t => {
  const { library, calls } = await setup(t, () => assert.fail('unexpected model call'));
  const response = await library();
  assert.equal(response.status, 200);
  const { schemes } = await response.json();
  assert.ok(Array.isArray(schemes));
  const scheme = schemes.find(doc => doc.id === 'pm-kisan');
  assert.match(scheme.schemeName, /PM-KISAN/);
  assert.match(scheme.content, /## Required Documents/);
  assert.deepEqual(Object.keys(scheme).sort(), ['content', 'id', 'schemeName']);
  assert.equal(calls.length, 0);
});

test('model errors offer local matches separately from generated answers', async t => {
  const { post, calls } = await setup(t, () => { throw new Error('offline'); });
  const { status, data } = await post({ message: 'Am I eligible for PM Awas Yojana?' });
  assert.equal(status, 503);
  assert.deepEqual(data.matches, ['Pradhan Mantri Awas Yojana (PMAY)']);
  assert.equal(data.answer, undefined);
  assert.equal(data.sources, undefined);
  assert.match((await post({ message: 'LPG connection' })).data.matches[0], /Ujjwala/);
  assert.deepEqual((await post({ message: 'weather' })).data.matches, []);
  assert.equal(calls.length, 3);
});

test('missing scheme files fail consistently before calling the model', async t => {
  const { library, post, calls } = await setup(t, () => assert.fail('unexpected model call'), 'missing-schemes');
  const response = await library();
  const result = await post({ message: 'PMAY' });
  assert.equal(response.status, 503);
  assert.equal(result.status, 503);
  assert.deepEqual(await response.json(), result.data);
  assert.equal(calls.length, 0);
});

test('a follow-up uses only the selected document and a named scheme takes precedence', async t => {
  const { post, calls } = await setup(t, call =>
    call.format ? chat('{"detectedLanguage":"English"}') : chat('Answer'));
  const followUp = await post({ message: 'How do I apply?', schemeId: 'pm-kisan' });
  assert.equal(followUp.status, 200);
  assert.deepEqual(followUp.data.sources, ['Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)']);
  assert.match(calls[1].messages[0].content, /PM-KISAN/);
  assert.doesNotMatch(calls[1].messages[0].content, /Ayushman/);
  assert.equal(calls[1].messages[1].content, 'How do I apply?');

  const changed = await post({ message: 'What about PM-JAY?', schemeId: 'pm-kisan' });
  assert.equal(changed.data.sources.length, 1);
  assert.match(changed.data.sources[0], /Ayushman/);
  assert.doesNotMatch(calls[3].messages[0].content, /PM-KISAN/);
  const compared = await post({ message: 'Compare PMAY and PMUY', schemeId: 'pm-kisan' });
  assert.equal(compared.data.sources.length, 2);
  assert.equal(calls.length, 6);
  assert.ok(calls.every(call => call.model === 'llama3'));
});

test('a translated follow-up can switch the selected scheme', async t => {
  const { post } = await setup(t, call => call.format
    ? chat('{"detectedLanguage":"Hindi","englishQuery":"What documents are needed for PMAY?"}')
    : chat('Answer'));
  const { data } = await post({ message: 'पीएम आवास योजना के लिए कौन से दस्तावेज़ चाहिए?', schemeId: 'pm-kisan' });
  assert.deepEqual(data.sources, ['Pradhan Mantri Awas Yojana (PMAY)']);
  assert.equal(data.targetLanguage, 'Hindi');
});

test('invalid scheme selections are rejected before sending a question to the model', async t => {
  const { post, calls } = await setup(t, () => assert.fail('unexpected model call'));
  for (const schemeId of ['unknown', '', ['pm-kisan'], { id: 'pm-kisan' }, null, 1]) {
    assert.equal((await post({ message: 'How do I apply?', schemeId })).status, 400);
  }
  assert.equal(calls.length, 0);
});

test('local suggestions respect the selected scheme during model failure', async t => {
  const { post } = await setup(t, () => { throw new Error('offline'); });
  const { data } = await post({ message: 'What documents do I need?', schemeId: 'pm-kisan' });
  assert.deepEqual(data.matches, ['Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)']);
  const changed = await post({ message: 'What about PMAY?', schemeId: 'pm-kisan' });
  assert.deepEqual(changed.data.matches, ['Pradhan Mantri Awas Yojana (PMAY)']);
});

test('invalid chat requests are rejected as JSON before invoking Ollama', async t => {
  const { post, calls } = await setup(t, () => chat('unexpected'));
  for (const body of ['{', {}, { message: 7 }, { message: '   ' }, { message: 'x'.repeat(2001) },
    { message: 'hello', language: [] }, { message: 'hello', language: 'made-up' }]) {
    const { status, data } = await post(body);
    assert.equal(status, 400);
    assert.equal(typeof data.error, 'string');
  }
  assert.equal((await post({ message: 'x'.repeat(25000) })).status, 413);
  assert.equal(calls.length, 0);
});

test('a translated query retrieves only ranked sources and answers in the selected language', async t => {
  const { post, calls } = await setup(t, call => {
    if (call.format === 'json') return chat('{"detectedLanguage":"Hindi","englishQuery":"farm support"}');
    if (call.model === 'nomic-embed-text') {
      return Response.json({
        embeddings: call.input.map(text => text.includes('PM-KISAN') || text.startsWith('search_query:') ? [1] : [-1]),
      });
    }
    return chat(call.messages[0].content.startsWith('Translate') ? 'பதில்' : 'English answer');
  });
  const { status, data } = await post({ message: 'किसान', language: 'ta-IN' });
  assert.equal(status, 200);
  assert.deepEqual(data, {
    answer: 'பதில்', chunksRetrieved: 1, sources: ['Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)'],
    detectedLanguage: 'Hindi', targetLanguage: 'Tamil',
  });
  assert.deepEqual(calls[2].input, ['search_query: farm support']);
  assert.match(calls[3].messages[0].content, /PM-KISAN/);
  assert.doesNotMatch(calls[3].messages[0].content, /Ayushman/);
  assert.equal(calls[3].messages[1].content, 'farm support');
  assert.match(calls[4].messages[0].content, /Tamil/);
  assert.equal(calls[4].messages[1].content, 'English answer');
});

test('malformed language JSON and bad embeddings preserve the original question and use local keywords', async t => {
  const { post, calls } = await setup(t, call => {
    if (call.format === 'json') return chat('invalid JSON');
    if (call.input) return Response.json({ embeddings: [[]] });
    return chat('Success');
  });
  const { data } = await post({ message: '  LPG  ', language: 'en' });
  assert.equal(data.answer, 'Success');
  assert.equal(data.chunksRetrieved, 1);
  assert.match(data.sources[0], /Ujjwala/);
  assert.equal(calls[2].messages[1].content, 'LPG');
  assert.equal(calls.length, 3);
});

test('no matching documents means no ungrounded generation', async t => {
  const { post, calls } = await setup(t, call => call.format
    ? chat('{"detectedLanguage":"English","englishQuery":"PM-KISAN"}')
    : new Response(null, { status: 404 }));
  const { data } = await post({ message: 'weather' });
  assert.equal(data.chunksRetrieved, 0);
  assert.deepEqual(data.sources, []);
  assert.match(data.answer, /could not match/);
  assert.equal(calls.length, 2);
});

test('omitting the target language uses the detected language and tolerates fenced JSON', async t => {
  const { post, calls } = await setup(t, call => {
    if (call.format) return chat('```json\n{"detectedLanguage":"hi","englishQuery":"LPG"}\n```');
    if (call.input) return new Response(null, { status: 404 });
    return chat(call.messages[0].content.startsWith('Translate') ? 'जवाब' : 'Answer');
  });
  const { data } = await post({ message: 'गैस कनेक्शन' });
  assert.equal(data.targetLanguage, 'Hindi');
  assert.equal(data.answer, 'जवाब');
  assert.match(calls[3].messages[0].content, /Hindi/);
});

test('a change in embedding dimensions falls back safely and triggers a fresh index', async t => {
  let builds = 0;
  const { post } = await setup(t, call => {
    if (call.format) return chat('{"detectedLanguage":"English"}');
    if (!call.input) return chat('Answer');
    if (call.input[0].startsWith('search_query:')) return Response.json({ embeddings: [[1, 0]] });
    builds++;
    return Response.json({
      embeddings: call.input.map(text => builds === 1 ? [1] : text.includes('PM-KISAN') ? [1, 0] : [-1, 0]),
    });
  });
  assert.match((await post({ message: 'LPG' })).data.sources[0], /Ujjwala/);
  assert.match((await post({ message: 'farming' })).data.sources[0], /KISAN/);
  assert.equal(builds, 2);
});

test('model failures use stable status codes without exposing error details', async t => {
  const results = [
    () => new Response('private error', { status: 429 }),
    () => new Response('private error', { status: 404 }),
    () => chat('  '),
    () => { throw new Error('private error'); },
  ];
  const { post } = await setup(t, () => results.shift()!());
  for (const expected of [429, 503, 502, 503]) {
    const { status, data } = await post({ message: 'hello' });
    assert.equal(status, expected);
    assert.doesNotMatch(data.error, /private error/);
  }
});

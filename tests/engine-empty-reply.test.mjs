// AN EMPTY REPLY IS NOT AN ANSWER.
//
// The engine can return HTTP 200 with a well-formed envelope and no assistant
// text. Measured on this machine: a system prompt combined with a
// reply-with-code-only instruction makes Qwen2.5-Coder-3B emit an immediate stop.
// The product reported that turn as a completed answer.
//
// No network: every fetch is stubbed, and the token file is a temp file this test
// writes, so the production token is never read.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-empty-reply-'));
const TOKEN = path.join(TMP, 'engine-token');
fs.writeFileSync(TOKEN, 'engine-token-for-tests\n', 'utf8');

// Set BEFORE the product module is imported: config.mjs reads the environment at
// import time, so this is what makes the test hermetic.
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_HOME = TMP;
process.env.COVERT_TOKEN_FILE = TOKEN;

const { chatB5 } = await import('../src/engine/covert-client.mjs');

after(() => {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* scratch only */ }
});

function stubFetch(body, status = 200) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method || 'GET' });
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { calls, restore: () => { globalThis.fetch = real; } };
}

const MESSAGES = [
  { role: 'system', content: 'You are a test fixture.' },
  { role: 'user', content: 'Write the spawner. Reply with code only.' },
];

const envelope = (content) => ({
  choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 40, completion_tokens: 0 },
  timings: { tokens_per_sec: 0, ttft_ms: 12 },
  engine: { service: 'covert-engine', build_id: 'test-build' },
});

test('an empty assistant reply is a failure, not a completed answer', async () => {
  const stub = stubFetch(envelope(''));
  try {
    const result = await chatB5({ messages: MESSAGES, maxTokens: 64 });
    assert.equal(result.available, false, 'an empty reply is never a completed answer');
    assert.equal(result.reason, 'EMPTY_MODEL_REPLY');
    assert.equal(result.reply, undefined, 'no answer text is invented');
  } finally {
    stub.restore();
  }
});

test('a whitespace-only reply is a failure too', async () => {
  const stub = stubFetch(envelope('   \n\t '));
  try {
    const result = await chatB5({ messages: MESSAGES, maxTokens: 64 });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'EMPTY_MODEL_REPLY');
  } finally {
    stub.restore();
  }
});

test('the failure receipt still carries what the engine itself reported', async () => {
  const stub = stubFetch(envelope(''));
  try {
    const result = await chatB5({ messages: MESSAGES, maxTokens: 64 });
    assert.deepEqual(result.usage, { prompt_tokens: 40, completion_tokens: 0 });
    assert.equal(result.timings.ttft_ms, 12);
    assert.equal(result.provider, 'covert-engine');
    assert.equal(result.engine_build_id, 'test-build');
    assert.equal(result.status, 200, 'the transport succeeded; the model did not answer');
  } finally {
    stub.restore();
  }
});

test('a real answer is unchanged', async () => {
  const stub = stubFetch(envelope('func _ready(): pass'));
  try {
    const result = await chatB5({ messages: MESSAGES, maxTokens: 64 });
    assert.equal(result.available, true);
    assert.equal(result.reply, 'func _ready(): pass');
    assert.equal(result.reason, undefined);
  } finally {
    stub.restore();
  }
});

test('a response with no assistant content at all is still MALFORMED_RESPONSE', async () => {
  const stub = stubFetch({ choices: [{ index: 0, message: { role: 'assistant' } }] });
  try {
    const result = await chatB5({ messages: MESSAGES, maxTokens: 64 });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'MALFORMED_RESPONSE');
  } finally {
    stub.restore();
  }
});


test('a one-token thinking-incomplete response still returns the engine usage needed for a prompt count', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/v1/system')) {
      return new Response(JSON.stringify({ capabilities: { thinking: true } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({
      choices: [{ index: 0, message: { role: 'assistant', content: '', reasoning_content: 'x' }, finish_reason: 'length' }],
      thinking_complete: false,
      usage: { prompt_tokens: 40, completion_tokens: 1 },
      timings: { ttft_ms: 12 },
      engine: { service: 'covert-engine', build_id: 'test-build' },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const result = await chatB5({ messages: MESSAGES, maxTokens: 1, thinking: true });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'THINKING_INCOMPLETE');
    assert.deepEqual(result.usage, { prompt_tokens: 40, completion_tokens: 1 });
    assert.equal(result.status, 200);
  } finally {
    globalThis.fetch = real;
  }
});

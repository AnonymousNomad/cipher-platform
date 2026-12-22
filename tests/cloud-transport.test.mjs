import test from 'node:test';
import assert from 'node:assert/strict';

// PHASE C CONTRACT, PART 2 - the cloud transport.
//
// THE LAWS THIS FILE LOCKS:
//   1. no credential means no call: the fetch is never reached;
//   2. a key can never appear in a result, a refusal or an excerpt - not even
//      when the provider echoes it back or the network error carries it;
//   3. every failure is a TYPED refusal, never a bare exception;
//   4. every result states its own egress reading;
//   5. a call that hangs is refused by the timeout instead of hanging the
//      mission.
//
// No test in this file reaches the network: the transport takes its fetch
// as a parameter, and a real call is a separate, announced act.

import http from 'node:http';
import { createCloudTransport, CLOUD_TRANSPORT_SCHEMA } from '../src/cloud/transport.mjs';
import { slotById } from '../src/cloud/providers.mjs';

const KEY = 'sk-TESTKEY-DO-NOT-LEAK-000';
const slot = slotById('minimax');

function stub({ status = 200, body = '{}', capture = null, hang = false } = {}) {
  return async (url, init) => {
    if (capture) capture.push({ url, init });
    if (hang) {
      return new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('aborted')));
      });
    }
    return { status, text: async () => body };
  };
}

const env = { CIPHER_CLOUD_MINIMAX_KEY: KEY };

test('discovery reads the live catalogue and states its own egress', async () => {
  const capture = [];
  const transport = createCloudTransport({ slot, env, fetchImpl: stub({ body: JSON.stringify({ data: [{ id: 'MiniMax-M4' }, { id: 'MiniMax-M3.1-Flash' }] }), capture }) });
  assert.equal(CLOUD_TRANSPORT_SCHEMA, 'cipher-cloud-transport/1');
  const result = await transport.discover();
  assert.equal(result.ok, true);
  assert.deepEqual(result.models, ['MiniMax-M4', 'MiniMax-M3.1-Flash']);
  assert.equal(result.count, 2);
  assert.equal(result.state, 'CATALOGUE_READ');
  assert.deepEqual(result.egress, { state: 'DECLARED', host: 'api.minimax.io' });
  assert.equal(capture[0].url, 'https://api.minimax.io/v1/models');
  assert.equal(capture[0].init.method, 'GET');
});

test('an empty catalogue is reported as EMPTY, not as a failure', async () => {
  const transport = createCloudTransport({ slot, env, fetchImpl: stub({ body: JSON.stringify({ data: [] }) }) });
  const result = await transport.discover();
  assert.equal(result.ok, true);
  assert.equal(result.count, 0);
  assert.equal(result.state, 'EMPTY');
});

test('no credential means no call at all', async () => {
  let called = 0;
  const transport = createCloudTransport({ slot, env: {}, fetchImpl: async () => { called += 1; return { status: 200, text: async () => '{}' }; } });
  const discovery = await transport.discover();
  assert.equal(discovery.ok, false);
  assert.equal(discovery.error, 'PROVIDER_CREDENTIAL_ABSENT');
  const chat = await transport.chat({ model: 'MiniMax-M4', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(chat.error, 'PROVIDER_CREDENTIAL_ABSENT');
  assert.equal(called, 0, 'the fetch must never be reached without a credential');
});

test('the request carries the bearer header, the model and the messages', async () => {
  const capture = [];
  const transport = createCloudTransport({ slot, env, fetchImpl: stub({ body: JSON.stringify({ id: 'resp-1', choices: [{ message: { content: 'ok' } }] }), capture }) });
  await transport.chat({ model: 'MiniMax-M4', messages: [{ role: 'user', content: 'hello' }], max_tokens: 64 });
  const sent = capture[0];
  assert.equal(sent.url, 'https://api.minimax.io/v1/chat/completions');
  assert.equal(sent.init.method, 'POST');
  assert.equal(sent.init.headers.authorization, 'Bearer ' + KEY);
  const payload = JSON.parse(sent.init.body);
  assert.equal(payload.model, 'MiniMax-M4');
  assert.equal(payload.messages[0].content, 'hello');
  assert.equal(payload.max_tokens, 64);
});

test('a chat result carries text, tool calls, usage and the egress reading', async () => {
  const transport = createCloudTransport({
    slot,
    env,
    fetchImpl: stub({
      body: JSON.stringify({
        id: 'resp-2',
        choices: [{
          finish_reason: 'tool_calls',
          message: {
            content: 'working',
            tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'mission_manifest', arguments: '{"x":1}' } }],
          },
        }],
        usage: { prompt_tokens: 12, completion_tokens: 7 },
      }),
    }),
  });
  const result = await transport.chat({ model: 'MiniMax-M4', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(result.ok, true);
  assert.equal(result.text, 'working');
  assert.equal(result.response_id, 'resp-2');
  assert.equal(result.finish_reason, 'tool_calls');
  assert.deepEqual(result.usage, { prompt_tokens: 12, completion_tokens: 7 });
  assert.equal(result.tool_calls.length, 1);
  assert.equal(result.tool_calls[0].name, 'mission_manifest');
  assert.deepEqual(result.tool_calls[0].arguments, { x: 1 });
  assert.equal(result.egress.state, 'DECLARED');
});

test('tool arguments that are not JSON are reported, not thrown', async () => {
  const transport = createCloudTransport({
    slot,
    env,
    fetchImpl: stub({ body: JSON.stringify({ choices: [{ message: { tool_calls: [{ id: 'c', function: { name: 'n', arguments: 'not json' } }] } }] }) }),
  });
  const result = await transport.chat({ model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(result.ok, true);
  assert.equal(result.tool_calls[0].arguments, null);
  assert.equal(result.tool_calls[0].arguments_error, 'TOOL_ARGUMENTS_NOT_JSON');
});

test('a chat call with no model or no messages is refused before the network', async () => {
  let called = 0;
  const transport = createCloudTransport({ slot, env, fetchImpl: async () => { called += 1; return { status: 200, text: async () => '{}' }; } });
  assert.equal((await transport.chat({ messages: [{ role: 'user', content: 'hi' }] })).error, 'MODEL_REQUIRED');
  assert.equal((await transport.chat({ model: 'm' })).error, 'MESSAGES_REQUIRED');
  assert.equal(called, 0);
});

test('a 401 is PROVIDER_UNAUTHORIZED and a 429 is PROVIDER_RATE_LIMITED', async () => {
  const unauthorized = createCloudTransport({ slot, env, fetchImpl: stub({ status: 401, body: '{"error":"bad key"}' }) });
  assert.equal((await unauthorized.discover()).error, 'PROVIDER_UNAUTHORIZED');
  const limited = createCloudTransport({ slot, env, fetchImpl: stub({ status: 429, body: 'slow down' }) });
  const result = await limited.discover();
  assert.equal(result.error, 'PROVIDER_RATE_LIMITED');
  assert.equal(result.status, 429);
});

test('a server error is typed and its excerpt cannot carry the key back', async () => {
  const transport = createCloudTransport({ slot, env, fetchImpl: stub({ status: 500, body: 'upstream failed for Bearer ' + KEY }) });
  const result = await transport.discover();
  assert.equal(result.error, 'PROVIDER_HTTP_ERROR');
  assert.equal(result.status, 500);
  assert.equal(result.detail.includes(KEY), false, 'the key must never survive into a refusal');
});

test('a body that is not JSON is refused as such', async () => {
  const transport = createCloudTransport({ slot, env, fetchImpl: stub({ body: '<html>gateway</html>' }) });
  const result = await transport.discover();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'PROVIDER_RESPONSE_NOT_JSON');
});

test('a transport failure that carries the key is redacted', async () => {
  const transport = createCloudTransport({
    slot,
    env,
    fetchImpl: async () => { throw new Error('connect failed with Bearer ' + KEY); },
  });
  const result = await transport.discover();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'PROVIDER_TRANSPORT_FAILED');
  assert.equal(result.detail.includes(KEY), false, 'a network error must not leak the key');
});

test('a call that hangs is refused by the timeout', async () => {
  const transport = createCloudTransport({ slot, env, fetchImpl: stub({ hang: true }), timeoutMs: 20 });
  const result = await transport.discover();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'PROVIDER_TIMEOUT');
});

test('an unparseable gateway refuses before the network', async () => {
  let called = 0;
  const transport = createCloudTransport({
    slot,
    env: { CIPHER_CLOUD_MINIMAX_KEY: KEY, CIPHER_CLOUD_MINIMAX_BASE_URL: 'not a url' },
    fetchImpl: async () => { called += 1; return { status: 200, text: async () => '{}' }; },
  });
  const result = await transport.discover();
  assert.equal(result.error, 'PROVIDER_BASE_URL_INVALID');
  assert.equal(called, 0);
});

test('a loopback gateway reports egress NONE on the result', async () => {
  const transport = createCloudTransport({
    slot: slotById('nvidia'),
    env: { CIPHER_CLOUD_NVIDIA_KEY: KEY, CIPHER_CLOUD_NVIDIA_BASE_URL: 'http://127.0.0.1:17865/v1' },
    fetchImpl: stub({ body: JSON.stringify({ data: [{ id: 'local/model' }] }) }),
  });
  const result = await transport.discover();
  assert.equal(result.ok, true);
  assert.deepEqual(result.egress, { state: 'NONE', host: '127.0.0.1' });
});

test('model text that echoes the key is redacted before it can be recorded', async () => {
  const transport = createCloudTransport({
    slot,
    env,
    fetchImpl: stub({ body: JSON.stringify({ choices: [{ message: { content: 'your key is ' + KEY } }] }) }),
  });
  const result = await transport.chat({ model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(result.ok, true);
  assert.equal(result.text.includes(KEY), false, 'a key echoed by the provider must never be recordable');
});

// THE DECLARED DEADLINE IS THE DEFAULT REQUEST LAYER'S DEADLINE (2026-12-22).
// MEASURED: a live NVIDIA thinking mission with a 600 s deadline died at 300.5 s
// because the default fetch was Node's built-in undici (a hidden 300 s headers
// timeout). The default path is now node:http(s), so these two tests hold the
// real default against a loopback server - no external network.

async function withLoopback(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  try {
    return await fn(port);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('the default request layer honours the declared deadline against a hanging server', async () => {
  await withLoopback(() => { /* never answers */ }, async (port) => {
    const transport = createCloudTransport({
      slot: slotById('nvidia'),
      env: { CIPHER_CLOUD_NVIDIA_KEY: KEY, CIPHER_CLOUD_NVIDIA_BASE_URL: 'http://127.0.0.1:' + port + '/v1' },
      timeoutMs: 150,
    });
    const started = Date.now();
    const result = await transport.chat({ model: 'm', messages: [{ role: 'user', content: 'hi' }] });
    const elapsed = Date.now() - started;
    assert.equal(result.ok, false);
    assert.equal(result.error, 'PROVIDER_TIMEOUT');
    assert.ok(elapsed >= 120 && elapsed < 2000, 'refused at the declared deadline, not a hidden cap: ' + elapsed + ' ms');
  });
});

test('the default request layer returns a real loopback reply through the same result shape', async () => {
  await withLoopback((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'r1', choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 3, completion_tokens: 1 } }));
    });
  }, async (port) => {
    const transport = createCloudTransport({
      slot: slotById('nvidia'),
      env: { CIPHER_CLOUD_NVIDIA_KEY: KEY, CIPHER_CLOUD_NVIDIA_BASE_URL: 'http://127.0.0.1:' + port + '/v1' },
    });
    const result = await transport.chat({ model: 'qwen/qwen4-35b-a3b', messages: [{ role: 'user', content: 'hi' }] });
    assert.equal(result.ok, true);
    assert.equal(result.text, 'ok');
    assert.equal(result.response_id, 'r1');
  });
});

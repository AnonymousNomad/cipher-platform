import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const eventFile = path.join(os.tmpdir(), 'cipher-one-token-interceptor-' + process.pid + '-' + Date.now() + '.jsonl');
const requests = [];
let failCount = false;
const server = http.createServer(async (req, res) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  const body = text ? JSON.parse(text) : null;
  requests.push({ url: req.url, body, authorization: req.headers.authorization });
  if (req.url === '/v1/system') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (body?.max_tokens === 1 && failCount) {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'COUNT_REFUSED_FOR_TEST' } }));
    return;
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({
    choices: [{ finish_reason: body?.max_tokens === 1 ? 'length' : 'stop', message: { content: 'ok' } }],
    usage: { prompt_tokens: 42, completion_tokens: body?.max_tokens === 1 ? 1 : 2 },
  }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const base = 'http://127.0.0.1:' + address.port;
process.env.CIPHER_COUNT_PROBE_FILE = eventFile;
process.env.CIPHER_COUNT_PROBE_ENGINE_PORT = String(address.port);

await import('./phase04-one-token-interceptor.mjs');

const realBody = {
  messages: [
    { role: 'system', content: 'exact production system message' },
    { role: 'user', content: 'exact production user message' },
  ],
  max_tokens: 64,
  stream: true,
  thinking: true,
  namespace: 'chat',
};

test('the exact prompt is counted first and the real request is forwarded unchanged', async () => {
  const response = await fetch(base + '/v1/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer test-loopback-token' },
    body: JSON.stringify(realBody),
  });
  assert.equal(response.status, 200);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0].body.messages, realBody.messages);
  assert.equal(requests[0].body.thinking, true);
  assert.equal(requests[0].body.namespace, 'chat');
  assert.equal(requests[0].body.max_tokens, 1);
  assert.equal(requests[0].body.stream, false);
  assert.deepEqual(requests[1].body, realBody);
  assert.equal(requests[0].authorization, 'Bearer test-loopback-token');
  assert.equal(requests[1].authorization, 'Bearer test-loopback-token');
  const raw = fs.readFileSync(eventFile, 'utf8');
  assert.equal(raw.includes('exact production system message'), false);
  assert.equal(raw.includes('exact production user message'), false);
  assert.equal(raw.includes('test-loopback-token'), false);
  const events = raw.trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(events.length, 1);
  assert.equal(events[0].count.status, 200);
  assert.equal(events[0].count.prompt_tokens, 42);
  assert.equal(events[0].count.completion_tokens, 1);
  assert.equal(events[0].real_status, 200);
  assert.equal(events[0].message_count, 2);
  assert.equal(events[0].thinking, true);
  assert.equal(typeof events[0].prompt_sha256, 'string');
});

test('a refused count does not block or alter the real request', async () => {
  failCount = true;
  const response = await fetch(base + '/v1/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer test-loopback-token' },
    body: JSON.stringify({ ...realBody, thinking: false }),
  });
  assert.equal(response.status, 200);
  assert.equal(requests.length, 4);
  assert.deepEqual(requests[3].body, { ...realBody, thinking: false });
  const events = fs.readFileSync(eventFile, 'utf8').trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(events.length, 2);
  assert.equal(events[1].count.status, 400);
  assert.equal(events[1].count.error_code, 'COUNT_REFUSED_FOR_TEST');
  assert.equal(events[1].real_status, 200);
});

test('other engine routes are not intercepted', async () => {
  const response = await fetch(base + '/v1/system');
  assert.equal(response.status, 200);
  assert.equal(requests.length, 5);
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  console.log('INTERCEPTOR_TEST_EVENTS=' + eventFile);
});

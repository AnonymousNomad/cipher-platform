// TURN CANCELLATION — ENGINE CLIENT.
// A fake engine streams an answer slowly; aborting mid-stream must resolve as
// CANCELLED, never hand back the partial answer, and close the connection.

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chat } from '../src/engine/covert-client.mjs';

function tempToken() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-turn-cancel-engine-'));
  const file = path.join(dir, 'synthetic-token');
  fs.writeFileSync(file, 'synthetic-test-token-only', 'utf8');
  return { dir, file };
}

test('aborting mid-stream returns CANCELLED with cancelled:true, keeps reasoning, and closes the stream', async () => {
  const { dir, file } = tempToken();
  let connectionClosed = false;
  let closedResolve;
  const closed = new Promise((resolve) => { closedResolve = resolve; });
  const server = http.createServer((req, res) => {
    if (req.url === '/v1/system') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ capabilities: { streaming: true, thinking: false, thinking_streaming: false, reasoning_summary: true } }));
      return;
    }
    if (req.url === '/v1/chat') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      const first = { choices: [{ index: 0, delta: { content: 'partial ', reasoning_summary: 'partial thought ' } }] };
      res.write('data: ' + JSON.stringify(first) + '\n\n');
      res.on('close', () => { connectionClosed = true; closedResolve(); });
      // Never finish the stream: the caller must abort it.
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const endpoint = { host: '127.0.0.1', port, token_file: file };
  const controller = new AbortController();
  let sawDelta = false;
  let sawReasoning = false;
  try {
    const pending = chat({
      messages: [{ role: 'system', content: 'test contract' }, { role: 'user', content: 'slow request' }],
      stream: true,
      thinking: false,
      timeoutMs: 10000,
      signal: controller.signal,
      endpoint,
      onDelta: (text) => { if (text.includes('partial')) { sawDelta = true; controller.abort(); } },
      onReasoningSummary: (text) => { if (text.includes('partial thought')) sawReasoning = true; },
    });
    const result = await pending;
    assert.equal(result.available, false);
    assert.equal(result.reason, 'CANCELLED');
    assert.equal(result.cancelled, true);
    assert.equal('reply' in result, false, 'a cancelled turn must not return the partial reply as an answer');
    assert.equal(result.reasoning_summary, 'partial thought ', 'reasoning that arrived before the abort is kept');
    assert.equal(sawDelta, true, 'the fake engine really streamed a partial answer first');
    assert.equal(sawReasoning, true, 'the fake engine really streamed reasoning first');
    await Promise.race([
      closed,
      new Promise((_, reject) => setTimeout(() => reject(new Error('engine connection stayed open after abort')), 2000)),
    ]);
    assert.equal(connectionClosed, true, 'the streaming connection must close on abort');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a pre-aborted signal returns CANCELLED without sending a request', async () => {
  const { dir, file } = tempToken();
  let requests = 0;
  const server = http.createServer((req, res) => { requests += 1; res.writeHead(200); res.end('{}'); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const endpoint = { host: '127.0.0.1', port: server.address().port, token_file: file };
  const controller = new AbortController();
  controller.abort();
  try {
    const result = await chat({
      messages: [{ role: 'system', content: 'test contract' }, { role: 'user', content: 'never sent' }],
      timeoutMs: 2000,
      signal: controller.signal,
      endpoint,
    });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'CANCELLED');
    assert.equal(result.cancelled, true);
    assert.equal(requests, 0, 'an already-aborted turn must not reach the engine');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

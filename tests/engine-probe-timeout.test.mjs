// A probe that ABORTS is not an engine that is ABSENT.
//
// MEASURED 2026-12-04: while a turn was live, the 5 s control-plane probe
// aborted and the projection reported the engine as unreachable, so the CHAT
// card drew NOT READY and "no model loaded" while that model was answering the
// turn. The repair classifies the abort and tells the projection whether a turn
// is live.
//
// These tests drive a FAKE SOCKET instead of a real engine, because the defect
// is about what the probe SAW, and a fake socket can produce both events
// exactly: a port that refuses (absent) and a port that accepts and never
// answers (timeout).

import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-probe-'));
process.env.CIPHER_HOME = scratch;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_TOKEN_FILE = path.join(scratch, 'engine-token');

let mode = 'silent';
const ANSWER_BODY = JSON.stringify({
  service: 'covert-engine',
  engine: {
    build_id: 'fake-build-not-the-certified-one',
    model: 'fake-model.gguf',
    model_loaded: true,
    session_phase: 'READY',
  },
  config: { model_path: 'C:/fake/fake-model.gguf' },
});

// Every accepted socket is tracked. A silent socket must stay open until the
// client deadline fires, and it must NOT keep this process alive afterwards -
// an untracked one hung the first run of this file forever.
const openSockets = new Set();
const server = net.createServer((socket) => {
  openSockets.add(socket);
  socket.on('close', () => openSockets.delete(socket));
  socket.on('error', () => {});
  // The mode is read when the REQUEST arrives, never when the socket opens. A
  // pooled connection opened under an earlier mode must not answer a later
  // test with the earlier behaviour - that race made the first run of this
  // file fail with an answer where a timeout was required.
  socket.on('data', () => {
    if (mode === 'refuse') { socket.destroy(); return; }
    if (mode === 'silent') return;
    const body = ANSWER_BODY;
    socket.write(
      'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: '
      + Buffer.byteLength(body) + '\r\nConnection: close\r\n\r\n' + body,
    );
    socket.end();
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
process.env.COVERT_PORT = String(server.address().port);

const { ensureEngineToken } = await import('../src/engine/supervisor.mjs');
const { health } = await import('../src/engine/covert-client.mjs');
const { providerHealth } = await import('../src/engine/provider.mjs');

const token = ensureEngineToken(process.env.COVERT_TOKEN_FILE);
assert.equal(token.ok, true, 'the probe needs a token to reach the socket at all');

test('a refused socket is an ABSENT engine, not a timeout', async () => {
  mode = 'refuse';
  const h = await health({ timeoutMs: 500 });
  assert.equal(h.reachable, false);
  assert.equal(h.probe_timeout, false, 'a refused connection is not a deadline');
});

test('a socket that accepts and never answers is a TIMEOUT', async () => {
  mode = 'silent';
  const h = await health({ timeoutMs: 300 });
  assert.equal(h.reachable, false);
  assert.equal(h.probe_timeout, true);
  assert.equal(h.reason, 'PROBE_TIMEOUT');
});

test('an answered probe is reachable and is NOT a timeout', async () => {
  mode = 'answer';
  const h = await health({ timeoutMs: 2000 });
  assert.equal(h.reachable, true);
  assert.equal(h.probe_timeout, false);
  assert.equal(h.system.engine.model, 'fake-model.gguf');
});

test('a timeout with NO live turn is an honest UNREACHABLE, not busy', async () => {
  mode = 'silent';
  const p = await providerHealth({ turnLive: false });
  assert.equal(p.busy, false);
  assert.equal(p.evaluated, true);
  assert.equal(p.reason, 'PROBE_TIMEOUT');
  assert.equal(p.ready, false);
});

test('a timeout during a LIVE turn is BUSY, keeps the last observation, and evaluates nothing', async () => {
  mode = 'answer';
  const good = await providerHealth({ turnLive: false });
  assert.equal(good.reachable, true, 'the last real observation must be established first');
  assert.equal(good.ready, true);

  mode = 'silent';
  const busy = await providerHealth({ turnLive: true });
  assert.equal(busy.busy, true);
  assert.equal(busy.evaluated, false, 'nothing was evaluated on a busy probe');
  assert.equal(busy.ready, false);
  assert.equal(busy.certified, false);
  assert.equal(busy.reason, 'ENGINE_BUSY_PROBE_TIMEOUT');
  assert.equal(busy.stale, true, 'the last real observation must be kept, not erased');
  assert.ok(typeof busy.stale_age_ms === 'number' && busy.stale_age_ms >= 0);
  // The stale reading must still name the model that was actually observed.
  assert.equal(busy.system.engine.model, 'fake-model.gguf');
  // A verdict read from stale data must never outrank the busy reason.
  assert.equal(busy.identity_mismatch, true, 'the fake build is not the certified one');
  assert.equal(busy.reason, 'ENGINE_BUSY_PROBE_TIMEOUT');
});

test('the fake socket is torn down', async () => {
  for (const socket of openSockets) { try { socket.destroy(); } catch { /* already gone */ } }
  openSockets.clear();
  await new Promise((resolve) => server.close(resolve));
});

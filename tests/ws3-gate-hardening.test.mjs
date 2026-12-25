// WS-3 item 9 - certified engine gate hardening.
//
// Three correctness fixes, each pinned by a boundary test that fails on the
// unmodified code:
//   1. the listener binary hash covers the WHOLE file (it used to stop at
//      64 MiB, so a tampered tail past the cap was never judged);
//   2. reloadEngine() drops the cached gate verdict, so a turn right after a
//      swap cannot be judged on the previous binary;
//   3. rosterKnowsModel() consults the SELECTABLE roster (ROSTER), not the
//      registry, so a registry-only model cannot pass the start gate.
//
// No real engine binary is hashed here (the 64 MiB boundary fixture is a
// temporary file), no token is read from the live home (COVERT_TOKEN_FILE is
// a dummy value for the fake socket), and nothing is started or killed:
// reloadEngine is called with no owned engine, which is refused before any
// spawn.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws3-gate-'));
process.env.CIPHER_HOME = scratch;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
// A dummy bearer for the fake socket. It is not a credential: the fake engine
// never checks it, and no real token file is read anywhere in this file.
process.env.COVERT_TOKEN_FILE = path.join(scratch, 'ws3-gate-test-token');
fs.writeFileSync(process.env.COVERT_TOKEN_FILE, 'ws3-gate-test-token-not-a-credential');

// The fake socket is bound BEFORE any product module is imported: config.mjs
// resolves COVERT_PORT at import time, so importing first would leave the gate
// probing the default port (the live engine port) instead of this fake.
let buildId = null;
let modelSha = null;
let probeHits = 0;

const openSockets = new Set();
const server = net.createServer((socket) => {
  openSockets.add(socket);
  socket.on('close', () => openSockets.delete(socket));
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    probeHits += 1;
    const requestLine = String(chunk).split('\r\n')[0] || '';
    const isModels = requestLine.includes('/v1/models');
    const body = JSON.stringify(isModels
      ? { loaded: { sha256: modelSha, file_name: 'ws3-gate-test-model.gguf' } }
      : { service: 'covert-engine', engine: { build_id: buildId, model: 'ws3-gate-test-model.gguf', model_loaded: true, session_phase: 'READY' } });
    socket.write(
      'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: '
      + Buffer.byteLength(body) + '\r\nConnection: close\r\n\r\n' + body,
    );
    socket.end();
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
process.env.COVERT_PORT = String(port);

const identity = await import('../src/engine/certified-identity.mjs');
const { verifyCertifiedEngine, certifiedEngineGate, resetCertifiedEngineGate } = await import('../src/engine/certified-gate.mjs');
const { reloadEngine, rosterKnowsModel } = await import('../src/engine/supervisor.mjs');
const { ROSTER } = await import('../src/models/roster.mjs');
const { MODEL_REGISTRY } = await import('../src/models/registry.mjs');
buildId = identity.CERTIFIED_BUILD_ID;
modelSha = identity.CERTIFIED_MODEL_SHA256;

function resetModes() {
  buildId = identity.CERTIFIED_BUILD_ID;
  modelSha = identity.CERTIFIED_MODEL_SHA256;
}

const NETSTAT_OWNED = [
  'Active Connections',
  '',
  '  Proto  Local Address          Foreign Address        State           PID',
  '  TCP    127.0.0.1:1            0.0.0.0:0              LISTENING       9999',
  '  TCP    127.0.0.1:' + port + '            0.0.0.0:0              LISTENING       4242',
  '',
].join('\n');

const OK = (stdout) => ({ code: 0, stdout, stderr: '', timedOut: false, error: null, ms: 1 });

function fakeExec(plan) {
  return async (file) => {
    const handler = plan[file];
    return handler ? handler() : { code: 1, stdout: '', stderr: 'unexpected binary', timedOut: false, error: 'NONZERO', ms: 1 };
  };
}

// 1. THE LISTENER HASH IS NOT CAPPED.
//
// A listener binary one byte past the old 64 MiB cap, with a distinct tail.
// The verdict must observe the digest of the WHOLE file; if the gate still
// stops at 64 MiB it reports the prefix digest instead and a tampered tail
// passes unnoticed.
test('the listener binary is hashed whole, not only its first 64 MiB', async () => {
  resetModes();
  const CAP = 64 * 1024 * 1024;
  const head = Buffer.alloc(CAP, 0x41);
  const tail = Buffer.from('WS3-TAMPERED-TAIL-PAST-THE-64MiB-CAP');
  const bigBinary = path.join(scratch, 'big-listener-boundary.bin');
  const fd = fs.openSync(bigBinary, 'w');
  fs.writeSync(fd, head, 0, head.length, 0);
  fs.writeSync(fd, tail, 0, tail.length, CAP);
  fs.closeSync(fd);
  assert.equal(fs.statSync(bigBinary).size, CAP + tail.length, 'fixture is larger than the old cap');

  const fullDigest = crypto.createHash('sha256').update(head).update(tail).digest('hex');
  const prefixDigest = crypto.createHash('sha256').update(head).digest('hex');
  assert.notEqual(fullDigest, prefixDigest, 'the tail changes the digest');

  const execImpl = fakeExec({
    'netstat.exe': () => OK(NETSTAT_OWNED),
    'powershell.exe': () => OK(bigBinary),
  });
  const verdict = await verifyCertifiedEngine({ port, execImpl });
  assert.equal(verdict.certified, false, 'a boundary file is not the certified binary');
  assert.equal(verdict.reason, 'BINARY_HASH_MISMATCH');
  assert.notEqual(verdict.identity_check_incomplete, true, 'the binary WAS judged');
  assert.equal(verdict.binary_sha256_observed, fullDigest, 'the observed digest must cover the whole file, including the tail past 64 MiB');
  assert.notEqual(verdict.binary_sha256_observed, prefixDigest, 'the old capped hash must not be what the gate observed');
});

// 2. THE VERDICT CACHE DOES NOT SURVIVE A RELOAD.
//
// The gate caches its verdict briefly. A reload replaces the listener binary,
// so a verdict cached before it must not answer for the next turn. The build
// id is deliberately wrong so the gate refuses BEFORE any listener lookup
// (no netstat / PowerShell is spawned) and the fake socket counts probes.
test('reloadEngine drops the cached gate verdict', async () => {
  resetModes();
  buildId = 'wrong-build-for-cache-test';
  resetCertifiedEngineGate();
  const hitsBefore = probeHits;

  const first = await certifiedEngineGate({ ttlMs: 60_000 });
  assert.equal(first.reason, 'BUILD_ID_MISMATCH');
  assert.notEqual(first.cached, true, 'the first call is a fresh verification');
  const hitsAfterFirst = probeHits;
  assert.equal(hitsAfterFirst, hitsBefore + 1, 'one probe was made');

  const cached = await certifiedEngineGate({ ttlMs: 60_000 });
  assert.equal(cached.cached, true, 'CONTROL: within the TTL the cached verdict is served');
  assert.equal(probeHits, hitsAfterFirst, 'CONTROL: the cached answer made no probe');

  // This test process owns no engine child, so reloadEngine is refused before
  // any spawn or kill; it still must drop the verdict.
  const reload = await reloadEngine({});
  assert.equal(reload.ok, false, 'no engine child is owned here, so the reload is refused without spawning');
  assert.equal(reload.reason, 'NO_OWNED_ENGINE');

  const afterReload = await certifiedEngineGate({ ttlMs: 60_000 });
  assert.notEqual(afterReload.cached, true, 'a verdict cached before reloadEngine must not survive it');
  assert.equal(afterReload.reason, 'BUILD_ID_MISMATCH');
  assert.equal(probeHits, hitsAfterFirst + 1, 'the gate re-probed the engine instead of reusing the pre-reload verdict');
});

// 3. rosterKnowsModel CHECKS THE SELECTABLE ROSTER.
test('rosterKnowsModel consults the selectable roster, not the registry', () => {
  // The gate refuses by NAME, not by disk: a registry record whose file is not
  // a selectable tier's file is refused whether or not that file still exists.
  // (2026-12-24: the operator deleted the last registry-only artifacts on disk,
  // so requiring one made the fixture depend on a deleted file.)
  const rosterFiles = new Set(ROSTER.map((tier) => tier.file));
  const registryOnly = MODEL_REGISTRY.filter((r) => typeof r.file === 'string' && r.file && !rosterFiles.has(r.file));
  assert.ok(registryOnly.length > 0, 'fixture: the registry names artifacts that are not selectable tiers');
  for (const record of registryOnly) {
    assert.equal(rosterKnowsModel(record.file), false, record.id + ' is in the registry but not selectable, so it must not pass the start gate');
  }
  for (const tier of ROSTER) {
    assert.equal(rosterKnowsModel(tier.file), fs.existsSync(tier.file), tier.id + ' is known exactly when it is selectable and its file exists');
  }
});

// 4. THE DEAD CERTIFICATION EXPORTS ARE GONE (removed, not left unused).
test('certificationFor and allCertifications are no longer exported', async () => {
  const mod = await import('../src/models/certification.mjs');
  assert.equal(mod.certificationFor, undefined, 'certificationFor had zero callers; roster.mjs verificationFromRecord owns the per-tier lookup');
  assert.equal(mod.allCertifications, undefined, 'allCertifications had zero callers');
});

test('teardown: the fake socket is closed and the temp fixture removed', async () => {
  for (const socket of openSockets) { try { socket.destroy(); } catch { /* already gone */ } }
  openSockets.clear();
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* best effort */ }
});

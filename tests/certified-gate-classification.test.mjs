// A check that could not be COMPLETED is not a statement about the engine.
//
// MEASURED 2026-12-04, against the live certified resident under load:
//   - the port-owner lookup took 28 s and returned nothing, and the gate
//     reported LISTENER_UNRESOLVED - the same word it uses when the port has
//     no owner at all;
//   - a control-plane probe that hit its deadline was reported as
//     ENGINE_UNREACHABLE, so the router told the operator it could not reach a
//     model that had answered and matched its build id and model digest.
//
// The security property is unchanged: certified is false on every one of these
// paths. What changed is the CLASSIFICATION - an incomplete check is never
// reported as an absent or wrong engine.
//
// These tests drive a FAKE SOCKET and a fake process lookup, so each event is
// produced exactly: an owner that is found, a lookup that completes with no
// owner, a lookup that never completes, a binary that cannot be read, a probe
// that answers and a probe that never does.

import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-gate-'));
process.env.CIPHER_HOME = scratch;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_TOKEN_FILE = path.join(scratch, 'engine-token');
// A dummy bearer for the fake socket. It is not a credential: the fake engine
// never checks it, and no real token file is read anywhere in this file.
fs.writeFileSync(process.env.COVERT_TOKEN_FILE, 'gate-classification-test-token');

const identity = await import('../src/engine/certified-identity.mjs');

let systemMode = 'answer';
let modelsMode = 'answer';
let buildId = identity.CERTIFIED_BUILD_ID;
let modelSha = identity.CERTIFIED_MODEL_SHA256;

const openSockets = new Set();
const server = net.createServer((socket) => {
  openSockets.add(socket);
  socket.on('close', () => openSockets.delete(socket));
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    const requestLine = String(chunk).split('\r\n')[0] || '';
    const isModels = requestLine.includes('/v1/models');
    // The mode is read when the REQUEST arrives, never when the socket opens,
    // so a pooled connection cannot answer a later test with an earlier mode.
    if ((isModels ? modelsMode : systemMode) === 'silent') return;
    const body = JSON.stringify(isModels
      ? { loaded: { sha256: modelSha, file_name: 'gate-test-model.gguf' } }
      : { service: 'covert-engine', engine: { build_id: buildId, model: 'gate-test-model.gguf', model_loaded: true, session_phase: 'READY' } });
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

const { verifyCertifiedEngine } = await import('../src/engine/certified-gate.mjs');

// Bytes that are certainly not the certified binary.
const wrongBinary = path.join(scratch, 'not-the-certified-engine.bin');
fs.writeFileSync(wrongBinary, 'this is not the certified engine');

const NETSTAT_OWNED = [
  'Active Connections',
  '',
  '  Proto  Local Address          Foreign Address        State           PID',
  '  TCP    127.0.0.1:1            0.0.0.0:0              LISTENING       9999',
  '  TCP    127.0.0.1:' + port + '            0.0.0.0:0              LISTENING       4242',
  '',
].join('\n');

const NETSTAT_NO_OWNER = [
  'Active Connections',
  '',
  '  TCP    127.0.0.1:1            0.0.0.0:0              LISTENING       9999',
  '',
].join('\n');

const OK = (stdout) => ({ code: 0, stdout, stderr: '', timedOut: false, error: null, ms: 1 });
const TIMEOUT = { code: -1, stdout: '', stderr: '', timedOut: true, error: 'TIMEOUT', ms: 1 };

function fakeExec(plan) {
  const calls = [];
  const impl = async (file, args, options = {}) => {
    calls.push({ file, args: [...args], timeoutMs: options.timeoutMs });
    const handler = plan[file];
    return handler ? handler() : { code: 1, stdout: '', stderr: 'unexpected binary', timedOut: false, error: 'NONZERO', ms: 1 };
  };
  return { impl, calls };
}

function reset() {
  systemMode = 'answer';
  modelsMode = 'answer';
  buildId = identity.CERTIFIED_BUILD_ID;
  modelSha = identity.CERTIFIED_MODEL_SHA256;
}

test('the port owner is read from the OS table with netstat, and no shell is spawned for it', async () => {
  reset();
  const { impl, calls } = fakeExec({
    'netstat.exe': () => OK(NETSTAT_OWNED),
    'powershell.exe': () => OK(wrongBinary),
  });
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'BINARY_HASH_MISMATCH', 'a binary that is not the certified one is still refused');
  assert.equal(verdict.certified, false);
  assert.notEqual(verdict.identity_check_incomplete, true, 'this verdict WAS evaluated');
  assert.equal(verdict.listener_pid, 4242);
  assert.equal(calls[0].file, 'netstat.exe', 'the OS table is read first, with no shell');
  assert.equal(calls.filter((c) => c.args.join(' ').includes('Get-NetTCPConnection')).length, 0, 'no port lookup went through PowerShell');
});

test('a lookup that never completes is INCOMPLETE, not a port without an owner', async () => {
  reset();
  const { impl, calls } = fakeExec({ 'netstat.exe': () => TIMEOUT, 'powershell.exe': () => TIMEOUT });
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'LISTENER_LOOKUP_INCOMPLETE');
  assert.equal(verdict.identity_check_incomplete, true);
  assert.equal(verdict.certified, false, 'an incomplete check must never certify');
  assert.equal(verdict.build_id_observed, identity.CERTIFIED_BUILD_ID, 'the engine answered and matched its build id');
  assert.ok(calls.some((c) => c.file === 'netstat.exe'), 'the no-shell lookup is tried before PowerShell');
});

test('a lookup that completes with no owner is still LISTENER_UNRESOLVED', async () => {
  reset();
  const { impl } = fakeExec({ 'netstat.exe': () => OK(NETSTAT_NO_OWNER), 'powershell.exe': () => OK('') });
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'LISTENER_UNRESOLVED');
  assert.equal(verdict.identity_check_incomplete, false);
  assert.equal(verdict.certified, false);
});

test('an owner that is found but whose image path lookup never completes is INCOMPLETE', async () => {
  reset();
  const { impl } = fakeExec({ 'netstat.exe': () => OK(NETSTAT_OWNED), 'powershell.exe': () => TIMEOUT });
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'LISTENER_LOOKUP_INCOMPLETE');
  assert.equal(verdict.identity_check_incomplete, true);
  assert.equal(verdict.listener_pid, 4242);
  assert.equal(verdict.certified, false);
});

test('an owner that is found and whose image path lookup completes with nothing is UNRESOLVED', async () => {
  reset();
  const { impl } = fakeExec({ 'netstat.exe': () => OK(NETSTAT_OWNED), 'powershell.exe': () => OK('') });
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'LISTENER_UNRESOLVED');
  assert.equal(verdict.identity_check_incomplete, false);
  assert.equal(verdict.listener_pid, 4242);
});

test('a binary whose bytes cannot be read was never judged', async () => {
  reset();
  const { impl } = fakeExec({
    'netstat.exe': () => OK(NETSTAT_OWNED),
    'powershell.exe': () => OK(path.join(scratch, 'does-not-exist.bin')),
  });
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'LISTENER_LOOKUP_INCOMPLETE');
  assert.equal(verdict.identity_check_incomplete, true);
  assert.equal(verdict.certified, false);
});

test('a probe that accepts and never answers is a TIMEOUT, not an absent engine', async () => {
  reset();
  systemMode = 'silent';
  const { impl, calls } = fakeExec({});
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'PROBE_TIMEOUT');
  assert.equal(verdict.identity_check_incomplete, true);
  assert.equal(verdict.certified, false);
  assert.equal(calls.length, 0, 'nothing is looked up when the engine never answered');
});

test('a model probe that never answers leaves the identity check INCOMPLETE', async () => {
  reset();
  modelsMode = 'silent';
  const { impl } = fakeExec({});
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'MODEL_IDENTITY_UNAVAILABLE');
  assert.equal(verdict.identity_check_incomplete, true);
  assert.equal(verdict.certified, false);
});

test('CONTROL: a wrong build id is still refused, and is NOT incomplete', async () => {
  reset();
  buildId = 'some-other-build';
  const { impl } = fakeExec({});
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'BUILD_ID_MISMATCH');
  assert.notEqual(verdict.identity_check_incomplete, true);
  assert.equal(verdict.certified, false);
});

test('CONTROL: a model digest that is not certified is still refused, and is NOT incomplete', async () => {
  reset();
  modelSha = 'a'.repeat(64);
  const { impl } = fakeExec({});
  const verdict = await verifyCertifiedEngine({ port, execImpl: impl });
  assert.equal(verdict.reason, 'MODEL_HASH_MISMATCH');
  assert.notEqual(verdict.identity_check_incomplete, true);
  assert.equal(verdict.certified, false);
});

// The operator-facing half of the same defect: the router used to answer "I
// can't reach my certified local model right now" about a model that had
// answered and matched its build id and model digest, when all that failed was
// the deadline on a probe. The engine here accepts the connection and never
// answers, which is exactly the event that was misreported.
test('the operator is told the identity check did not finish, never that the model cannot be reached', async () => {
  reset();
  systemMode = 'silent';
  const { handleMessage } = await import('../src/router.mjs');
  const out = await handleMessage('How many planets are in the solar system?', {});
  assert.equal(out.intent, 'unrouted', 'this message must fall through to the resident model, not to a keyword workflow');
  assert.equal(out.engine_gate.certified, false);
  assert.equal(out.engine_gate.reason, 'PROBE_TIMEOUT');
  assert.equal(out.engine_gate.identity_check_incomplete, true);
  assert.equal(out.failure.kind, 'ENGINE_BUSY', 'an incomplete check is retryable; it is not an absent engine');
  assert.match(out.reply, /did not finish its identity check/);
  assert.match(out.reply, /Nothing was evaluated/);
  assert.doesNotMatch(out.reply, /can't reach my certified local model/);
});

test('the fake socket is torn down', async () => {
  for (const socket of openSockets) { try { socket.destroy(); } catch { /* already gone */ } }
  openSockets.clear();
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* best effort */ }
});

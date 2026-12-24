// WS-2 ITEM 2 - AN APPROVED ACTION'S EXECUTION CONTEXT SURVIVES A PROCESS BOUNDARY.
//
// The execution context used to live only in a process's in-memory contexts Map,
// so an approved durable record answered MISSION_CONTEXT_UNAVAILABLE after a
// restart or in another process. The minimal context is persisted keyed by
// mission_id and verified against the hash the record carries before it is used.
//
// Boundary laws:
//   B1 an approved record executed in a FRESH child process over the same durable
//      store runs the capability exactly once and succeeds;
//   B2 the same record executed a second time from another FRESH process still
//      answers the at-most-once guard from WS-2 item 1;
//   B3 a persisted context whose hash disagrees with the record is refused by
//      name and the capability does not run;
//   B4 a record with no persisted context is refused by name - an in-memory
//      context is never a silent fallback.
//
// Every test runs against a temporary CIPHER_HOME; the live state is never written.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws2-approval-'));
const HOME = path.join(SCRATCH, 'home');
fs.mkdirSync(HOME, { recursive: true });
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = path.join(HOME, 'missions');
process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS = '400';
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';

after(() => {
  try { fs.rmSync(SCRATCH, { recursive: true, force: true }); } catch { /* best effort */ }
});

const pending = await import('../src/pending.mjs');
const { createHarnessService } = await import('../src/harness/service.mjs');
const { createIdempotencyLedger } = await import('../src/harness/idempotency.mjs');
const { sha256Json } = await import('../src/harness/evidence.mjs');

const IDEM_DIR = path.join(HOME, 'state', 'idempotency');
const MISSION_DIR = path.join(HOME, 'state', 'missions');
const LOCAL = { id: 'test-local', tier: 'local', execution: 'local' };

function sha(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function runChildProcess(script, extraEnv = {}) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    env: {
      ...process.env,
      CIPHER_HOME: HOME,
      CIPHER_ROOT: ROOT,
      CIPHER_MISSION_ROOT: path.join(HOME, 'missions'),
      ...extraEnv,
    },
    encoding: 'utf8',
    timeout: 60000,
  });
  if (r.status !== 0) {
    throw new Error('child process failed (' + r.status + '): ' + (r.stdout || '') + ' ' + (r.stderr || ''));
  }
  const line = String(r.stdout || '').trim().split('\n').filter(Boolean).pop();
  return JSON.parse(line);
}

// THE FRESH PROCESS. It constructs its own seam over the SAME durable store and
// executes the approved record from the ledger; nothing is shared in memory.
const CHILD_EXECUTE = `
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
const root = process.env.CIPHER_ROOT;
const pending = await import(pathToFileURL(root + '/src/pending.mjs').href);
const { createHarnessService } = await import(pathToFileURL(root + '/src/harness/service.mjs').href);
const { createIdempotencyLedger } = await import(pathToFileURL(root + '/src/harness/idempotency.mjs').href);
const sha = (text) => crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
const logFile = process.env.CALL_LOG;
function log(entry) {
  if (!logFile) return;
  fs.appendFileSync(logFile, JSON.stringify(entry) + '\\n', 'utf8');
}
const answer = (name, args, approved) => {
  if (name === 'fs_write') {
    const target = path.resolve(String(args.path));
    log({ name, approved, path: target });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const text = String(args.text);
    fs.writeFileSync(target, text, 'utf8');
    return { ok: true, name, result: { sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
  }
  if (name === 'fs_hash') {
    const target = path.resolve(String(args.path));
    if (!fs.existsSync(target)) return { ok: true, name, result: { exists: false } };
    const text = fs.readFileSync(target, 'utf8');
    return { ok: true, name, result: { exists: true, sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
  }
  if (name === 'fs_read') {
    const target = path.resolve(String(args.path));
    const text = fs.readFileSync(target, 'utf8');
    return { ok: true, name, result: { text, sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
  }
  if (name === 'terminal_execute') return { ok: true, name, result: { code: 0, stdout: '', stderr: '' } };
  log({ name, approved });
  return { ok: false, name, error: 'UNKNOWN_CAPABILITY' };
};
const bus = {
  invoke: async (name, args) => answer(name, args || {}, false),
  invokeOperatorApproved: async (name, args) => answer(name, args || {}, true),
};
const dir = process.env.PROJECT_DIR;
const service = createHarnessService({
  ownComputer: { bus, root: dir, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') },
  pending,
  idempotency: createIdempotencyLedger({ dir: process.env.IDEM_DIR }),
  missionJournalDir: process.env.MISSION_DIR,
});
const out = await service.executeApproved(process.env.RECORD_ID);
process.stdout.write(JSON.stringify({
  status: out.status,
  ok: out.ok,
  error: out.error || null,
  result_error: out.result && out.result.error ? out.result.error : null,
  result_ok: !!(out.result && out.result.ok === true),
  tool_id: out.result && out.result.tool_id ? out.result.tool_id : null,
}) + '\\n');
`;

// A BUS OVER REAL FILES for the proposing seam, so the write lands on disk.
function makeBus() {
  const calls = [];
  const answer = (name, args, approved) => {
    calls.push({ name, args, approved });
    try {
      if (name === 'fs_hash') {
        const target = path.resolve(String(args.path));
        if (!fs.existsSync(target)) return { ok: true, name, result: { exists: false } };
        const text = fs.readFileSync(target, 'utf8');
        return { ok: true, name, result: { exists: true, sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
      }
      if (name === 'fs_read') {
        const target = path.resolve(String(args.path));
        const text = fs.readFileSync(target, 'utf8');
        return { ok: true, name, result: { text, sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
      }
      if (name === 'fs_write') {
        const target = path.resolve(String(args.path));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const text = String(args.text);
        fs.writeFileSync(target, text, 'utf8');
        return { ok: true, name, result: { sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
      }
      if (name === 'terminal_execute') return { ok: true, name, result: { code: 0, stdout: '', stderr: '' } };
      return { ok: false, name, error: 'UNKNOWN_CAPABILITY' };
    } catch (err) {
      return { ok: false, name, error: String(err && err.message ? err.message : err) };
    }
  };
  return {
    calls,
    invoke: async (name, args) => answer(name, args || {}, false),
    invokeOperatorApproved: async (name, args) => answer(name, args || {}, true),
  };
}

function makeTarget(label) {
  const dir = fs.mkdtempSync(path.join(SCRATCH, 'target-' + label + '-'));
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  return { dir, target };
}

function makeHarnessService({ dir, bus, withContextStore = true }) {
  const options = {
    ownComputer: { bus, root: dir, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') },
    pending,
    idempotency: createIdempotencyLedger({ dir: IDEM_DIR }),
  };
  if (withContextStore) options.missionJournalDir = MISSION_DIR;
  return createHarnessService(options);
}

async function propose(service, target, text) {
  return service.runMission({
    objective: 'propose one scoped write across a process boundary',
    acceptance_criteria: ['the matrix asked and a record exists'],
    model: LOCAL,
    plan: [{ tool: 'file_write', args: { files: [target], text, test_command: 'node --test t.test.mjs' } }],
  });
}

function openRecordFor(runOut) {
  return pending.listPending({ status: 'open', limit: 50 })
    .find((r) => r.run_id === (runOut.run && runOut.run.run_id)) || null;
}

function findContextFile(missionId) {
  const found = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.name.includes(missionId)) found.push(p);
    }
  };
  walk(MISSION_DIR);
  return found[0] || null;
}

function loggedWrites(callLog, target) {
  if (!fs.existsSync(callLog)) return [];
  return fs.readFileSync(callLog, 'utf8').trim().split('\n').filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((c) => c.name === 'fs_write' && path.resolve(c.path) === path.resolve(target));
}

test('B1 - an approved record runs in a fresh child process over the same durable store', async () => {
  const { dir, target } = makeTarget('fresh');
  const service = makeHarnessService({ dir, bus: makeBus() });
  const out = await propose(service, target, 'fresh-process-write');
  const rec = openRecordFor(out);
  assert.ok(rec, 'the seam must have opened an approval record');
  const missionId = rec.context && rec.context.mission_id;
  assert.ok(missionId, 'the record must name its mission');
  assert.ok(rec.context.mission_context_sha256, 'the record must carry the hash of its execution context');
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  const file = findContextFile(missionId);
  assert.ok(file, 'the minimal execution context must be persisted keyed by mission_id');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(doc.context).sort(), ['acceptance', 'model', 'objective'],
    'only the minimal execution context may be persisted');
  assert.deepEqual(Object.keys(doc.context.model).sort(), ['execution', 'id', 'tier'],
    'the persisted model identity carries no credential or extra field');
  assert.equal(doc.context_sha256, rec.context.mission_context_sha256,
    'the persisted context hash must be the hash the record carries');

  const callLog = path.join(SCRATCH, 'calls-b1.jsonl');
  const child = runChildProcess(CHILD_EXECUTE, {
    RECORD_ID: rec.id, PROJECT_DIR: dir, IDEM_DIR, MISSION_DIR, CALL_LOG: callLog,
  });
  assert.equal(child.status, 200, 'the fresh process must answer the approved record: ' + JSON.stringify(child));
  assert.equal(child.ok, true, 'the approved capability must succeed in the fresh process: ' + JSON.stringify(child));
  assert.notEqual(child.result_error, 'MISSION_CONTEXT_UNAVAILABLE',
    'a fresh process must resolve the persisted context: ' + JSON.stringify(child));
  assert.equal(fs.readFileSync(target, 'utf8'), 'fresh-process-write', 'the approved write must land once');
  assert.equal(loggedWrites(callLog, target).length, 1, 'the capability must run exactly once in the fresh process');
});

test('B2 - the same record executed again from another fresh process answers the at-most-once guard', async () => {
  const { dir, target } = makeTarget('at-most-once');
  const service = makeHarnessService({ dir, bus: makeBus() });
  const out = await propose(service, target, 'at-most-once-write');
  const rec = openRecordFor(out);
  assert.ok(rec, 'the seam must have opened an approval record');
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  const callLog = path.join(SCRATCH, 'calls-b2.jsonl');
  const env = { RECORD_ID: rec.id, PROJECT_DIR: dir, IDEM_DIR, MISSION_DIR, CALL_LOG: callLog };
  const first = runChildProcess(CHILD_EXECUTE, env);
  assert.equal(first.status, 200, 'the first fresh process must execute: ' + JSON.stringify(first));
  assert.equal(first.ok, true, 'the first fresh process must succeed: ' + JSON.stringify(first));
  const second = runChildProcess(CHILD_EXECUTE, env);
  assert.equal(second.status, 409, 'the second fresh process must be refused: ' + JSON.stringify(second));
  assert.equal(second.error, 'PENDING_ALREADY_EXECUTED', 'the refusal must name the at-most-once guard: ' + JSON.stringify(second));
  assert.equal(fs.readFileSync(target, 'utf8'), 'at-most-once-write', 'the target must not be rewritten');
  assert.equal(loggedWrites(callLog, target).length, 1, 'the capability must have run exactly once across both processes');
});

test('B3 - a persisted context whose hash disagrees with the record is refused by name and nothing runs', async () => {
  // (a) A SELF-CONSISTENT REWRITE: the file's own hash is recomputed, so only
  // the comparison against the hash the RECORD carries can catch it.
  const a = makeTarget('mismatch-record-hash');
  const serviceA = makeHarnessService({ dir: a.dir, bus: makeBus() });
  const outA = await propose(serviceA, a.target, 'tampered-must-not-land');
  const recA = openRecordFor(outA);
  assert.ok(recA, 'the seam must have opened an approval record');
  pending.decidePending(recA.id, { decision: 'approved', by: 'operator' });
  const fileA = findContextFile(recA.context.mission_id);
  assert.ok(fileA, 'the persisted context file must exist');
  const docA = JSON.parse(fs.readFileSync(fileA, 'utf8'));
  docA.context.objective = 'a different mission with the same id';
  docA.context_sha256 = sha256Json(docA.context);
  fs.writeFileSync(fileA, JSON.stringify(docA), 'utf8');

  const callLogA = path.join(SCRATCH, 'calls-b3a.jsonl');
  const childA = runChildProcess(CHILD_EXECUTE, {
    RECORD_ID: recA.id, PROJECT_DIR: a.dir, IDEM_DIR, MISSION_DIR, CALL_LOG: callLogA,
  });
  assert.equal(childA.ok, false, 'a context that disagrees with the record must not execute: ' + JSON.stringify(childA));
  assert.equal(childA.result_error, 'MISSION_CONTEXT_MISMATCH', 'the refusal must name the mismatch: ' + JSON.stringify(childA));
  assert.equal(fs.readFileSync(a.target, 'utf8'), 'before', 'nothing may be written on a record-hash mismatch');
  assert.equal(loggedWrites(callLogA, a.target).length, 0, 'the capability must not run on a record-hash mismatch');

  // (b) THE FILE'S OWN HASH NO LONGER MATCHES ITS CONTENT.
  const b = makeTarget('mismatch-file-hash');
  const serviceB = makeHarnessService({ dir: b.dir, bus: makeBus() });
  const outB = await propose(serviceB, b.target, 'tampered-content-must-not-land');
  const recB = openRecordFor(outB);
  assert.ok(recB, 'the seam must have opened an approval record');
  pending.decidePending(recB.id, { decision: 'approved', by: 'operator' });
  const fileB = findContextFile(recB.context.mission_id);
  assert.ok(fileB, 'the persisted context file must exist');
  const docB = JSON.parse(fs.readFileSync(fileB, 'utf8'));
  docB.context.objective = 'rewritten without updating the file hash';
  fs.writeFileSync(fileB, JSON.stringify(docB), 'utf8');

  const callLogB = path.join(SCRATCH, 'calls-b3b.jsonl');
  const childB = runChildProcess(CHILD_EXECUTE, {
    RECORD_ID: recB.id, PROJECT_DIR: b.dir, IDEM_DIR, MISSION_DIR, CALL_LOG: callLogB,
  });
  assert.equal(childB.ok, false, 'a context whose own hash disagrees must not execute: ' + JSON.stringify(childB));
  assert.equal(childB.result_error, 'MISSION_CONTEXT_MISMATCH', 'the refusal must name the mismatch: ' + JSON.stringify(childB));
  assert.equal(fs.readFileSync(b.target, 'utf8'), 'before', 'nothing may be written on a file-hash mismatch');
  assert.equal(loggedWrites(callLogB, b.target).length, 0, 'the capability must not run on a file-hash mismatch');
});

test('B4 - a record with no persisted context refuses by name, with no in-memory fallback', async () => {
  // (a) A FRESH PROCESS and a record naming a mission that was never persisted.
  const a = makeTarget('never-persisted');
  const args = { files: [a.target], text: 'no-persisted-context', test_command: 'node --test t.test.mjs' };
  const recA = pending.openPending({
    kind: 'approval',
    capability: 'file_write',
    args,
    args_sha256: sha256Json(args),
    args_summary: 'write one file',
    reason: 'APPROVAL_REQUIRED',
    run_id: 'run-ws2-never-persisted',
    context: {
      surface: 'harness-seam',
      mission_id: 'mission-never-persisted',
      tool_id: 'file_write',
      tier: 'local',
      execution: 'local',
      mission_context_sha256: sha256Json({ objective: 'x', acceptance: [], model: LOCAL }),
    },
  });
  assert.ok(recA && recA.id, 'the record must open');
  pending.decidePending(recA.id, { decision: 'approved', by: 'operator' });
  const callLogA = path.join(SCRATCH, 'calls-b4a.jsonl');
  const childA = runChildProcess(CHILD_EXECUTE, {
    RECORD_ID: recA.id, PROJECT_DIR: a.dir, IDEM_DIR, MISSION_DIR, CALL_LOG: callLogA,
  });
  assert.equal(childA.ok, false, 'a record with no persisted context must not run: ' + JSON.stringify(childA));
  assert.equal(childA.result_error, 'MISSION_CONTEXT_UNAVAILABLE', 'the refusal must name the missing context: ' + JSON.stringify(childA));
  assert.equal(fs.readFileSync(a.target, 'utf8'), 'before', 'nothing may be written');
  assert.equal(loggedWrites(callLogA, a.target).length, 0, 'the capability must not run');

  // (b) THE MISSION IS IN THIS PROCESS'S IN-MEMORY MAP, BUT NOTHING WAS
  // PERSISTED: the in-memory context is not a silent fallback.
  const b = makeTarget('live-without-store');
  const busB = makeBus();
  const serviceNoStore = makeHarnessService({ dir: b.dir, bus: busB, withContextStore: false });
  const outB = await propose(serviceNoStore, b.target, 'in-memory-must-not-be-used');
  const recB = openRecordFor(outB);
  assert.ok(recB, 'the seam must have opened an approval record');
  assert.ok(recB.context && recB.context.mission_id, 'the record must name the mission this service ran');
  assert.equal(serviceNoStore.invokeForReplay(recB.context.mission_id) !== null, true,
    'the mission context is present in this process in memory');
  pending.decidePending(recB.id, { decision: 'approved', by: 'operator' });

  const execB = await serviceNoStore.executeApproved(recB.id);
  assert.equal(execB.ok, false, 'a record with no persisted context must be refused even when the mission is in memory');
  assert.equal(execB.result && execB.result.error, 'MISSION_CONTEXT_UNAVAILABLE',
    'the refusal must name the missing context, not silently use the in-memory one');
  assert.equal(fs.readFileSync(b.target, 'utf8'), 'before', 'nothing may be written');
  assert.equal(busB.calls.filter((c) => c.name === 'fs_write').length, 0, 'no write may reach the bus');
});

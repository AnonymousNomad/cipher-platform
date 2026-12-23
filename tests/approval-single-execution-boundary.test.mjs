// APPROVAL EXECUTE BOUNDARIES - at most once per durable record, across processes.
//
// Two defects this slice closes:
//   D1  the generic /api/pending/execute route had no result guard, no durable
//       claim and no arguments witness, so a repeated request re-ran the action.
//   D2  the harness seam resolved the mission execution context from an
//       in-memory contexts Map, so a fresh service instance (another process /
//       a restart) answered MISSION_CONTEXT_UNAVAILABLE for an approved record.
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
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-approval-boundary-'));
const HOME = path.join(SCRATCH, 'home');
fs.mkdirSync(HOME, { recursive: true });
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = path.join(HOME, 'missions');
process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS = '400';
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';

after(() => {
  try { fs.rmSync(SCRATCH, { recursive: true, force: true }); } catch { /* best effort */ }
});

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');
const pending = await import('../src/pending.mjs');
const { createHarnessService } = await import('../src/harness/service.mjs');
const { createIdempotencyLedger } = await import('../src/harness/idempotency.mjs');
const { sha256Json } = await import('../src/harness/evidence.mjs');

const IDEM_DIR = path.join(HOME, 'state', 'idempotency');
const MISSION_DIR = path.join(HOME, 'state', 'missions');
const LOCAL = { id: 'test-local', tier: 'local', execution: 'local' };

function sha(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

async function withServer(fn) {
  const access = new HttpAccess();
  const server = createServer({ access, port: 0 });
  const operator = access.issueOperatorSession();
  const headers = {
    cookie: operator.cookie.split(';')[0],
    'x-cipher-csrf': operator.csrf,
    'content-type': 'application/json',
  };
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (route, body) => {
    const r = await fetch(base + route, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: r.status, json, text };
  };
  try {
    return await fn(call);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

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

// A BUS OVER REAL FILES, so a write is measurable on disk and countable.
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

function makeHarnessService({ dir, bus }) {
  return createHarnessService({
    ownComputer: { bus, root: dir, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') },
    pending,
    idempotency: createIdempotencyLedger({ dir: IDEM_DIR }),
    missionJournalDir: MISSION_DIR,
  });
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

test('the generic execute route runs an approved action once across two requests', async () => {
  const note = 'generic-once.md';
  const args = { name: note, text: 'once-only\n' };
  const rec = pending.openPending({
    kind: 'approval',
    capability: 'scratchpad_append',
    args,
    args_sha256: sha256Json(args),
    args_summary: 'append one note',
    reason: 'AUTHORITY_REQUIRED',
    run_id: 'run-generic-once',
    context: { tool: 'scratchpad_append', error: 'AUTHORITY_REQUIRED' },
  });
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  await withServer(async (call) => {
    const first = await call('/api/pending/execute', { id: rec.id });
    assert.equal(first.status, 200, 'the first execute must answer 200: ' + first.text.slice(0, 300));
    assert.equal(first.json && first.json.result && first.json.result.ok, true,
      'the approved append must run: ' + JSON.stringify(first.json));
    const second = await call('/api/pending/execute', { id: rec.id });
    assert.equal(second.status, 409, 'the second request must be refused with 409: ' + second.text.slice(0, 300));
    assert.ok(second.json && typeof second.json.error === 'string' && second.json.error.length > 0,
      'the refusal must name its reason');
  });

  const noteFile = path.join(HOME, 'scratchpad', note);
  assert.equal(fs.readFileSync(noteFile, 'utf8'), 'once-only\n', 'the capability must have run exactly once');
  const ledgerFile = path.join(IDEM_DIR, 'idempotency.json');
  assert.equal(fs.existsSync(ledgerFile), true, 'a durable claim must be recorded for the generic surface');
  const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
  assert.ok(Array.isArray(ledger.entries) && ledger.entries.length >= 1, 'the durable ledger must hold the claim');
});

test('the generic execute route does not re-run an approved action from a fresh process', async () => {
  const note = 'generic-xproc.md';
  const childOpen = `
import { pathToFileURL } from 'node:url';
const root = process.env.CIPHER_ROOT;
const { HttpAccess } = await import(pathToFileURL(root + '/src/http-access.mjs').href);
const { createServer } = await import(pathToFileURL(root + '/src/server.mjs').href);
const pending = await import(pathToFileURL(root + '/src/pending.mjs').href);
const { sha256Json } = await import(pathToFileURL(root + '/src/harness/evidence.mjs').href);
const args = { name: process.env.NOTE_NAME, text: 'xproc-once\\n' };
const rec = pending.openPending({
  kind: 'approval', capability: 'scratchpad_append', args, args_sha256: sha256Json(args),
  args_summary: 'append one note', reason: 'AUTHORITY_REQUIRED', run_id: 'run-generic-xproc',
  context: { tool: 'scratchpad_append', error: 'AUTHORITY_REQUIRED' },
});
pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
const access = new HttpAccess();
const server = createServer({ access, port: 0 });
const operator = access.issueOperatorSession();
await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
const base = 'http://127.0.0.1:' + server.address().port;
const headers = { cookie: operator.cookie.split(';')[0], 'x-cipher-csrf': operator.csrf, 'content-type': 'application/json' };
const r = await fetch(base + '/api/pending/execute', { method: 'POST', headers, body: JSON.stringify({ id: rec.id }) });
const body = await r.json().catch(() => null);
await new Promise((resolve) => server.close(resolve));
process.stdout.write(JSON.stringify({ id: rec.id, status: r.status, error: body && body.error || null, ok: body && body.result && body.result.ok === true }) + '\\n');
`;
  const childExecute = `
import { pathToFileURL } from 'node:url';
const root = process.env.CIPHER_ROOT;
const { HttpAccess } = await import(pathToFileURL(root + '/src/http-access.mjs').href);
const { createServer } = await import(pathToFileURL(root + '/src/server.mjs').href);
const access = new HttpAccess();
const server = createServer({ access, port: 0 });
const operator = access.issueOperatorSession();
await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
const base = 'http://127.0.0.1:' + server.address().port;
const headers = { cookie: operator.cookie.split(';')[0], 'x-cipher-csrf': operator.csrf, 'content-type': 'application/json' };
const r = await fetch(base + '/api/pending/execute', { method: 'POST', headers, body: JSON.stringify({ id: process.env.RECORD_ID }) });
const body = await r.json().catch(() => null);
await new Promise((resolve) => server.close(resolve));
process.stdout.write(JSON.stringify({ id: process.env.RECORD_ID, status: r.status, error: body && body.error || null }) + '\\n');
`;

  const first = runChildProcess(childOpen, { NOTE_NAME: note });
  assert.equal(first.status, 200, 'the first process must execute the approved action: ' + JSON.stringify(first));
  assert.equal(first.ok, true, 'the action must have run');
  const noteFile = path.join(HOME, 'scratchpad', note);
  assert.equal(fs.readFileSync(noteFile, 'utf8'), 'xproc-once\n');

  const second = runChildProcess(childExecute, { RECORD_ID: first.id });
  assert.equal(second.status, 409, 'a fresh process must be refused with 409: ' + JSON.stringify(second));
  assert.equal(second.error, 'PENDING_ALREADY_EXECUTED');
  assert.equal(fs.readFileSync(noteFile, 'utf8'), 'xproc-once\n', 'the capability must still have run once');
});

test('a fresh seam service instance resolves a persisted mission context and executes once', async () => {
  const { dir, target } = makeTarget('boundary');
  const busA = makeBus();
  const serviceA = makeHarnessService({ dir, bus: busA });
  const out = await propose(serviceA, target, 'after-boundary');
  const rec = openRecordFor(out);
  assert.ok(rec, 'the seam must have opened an approval record');
  const missionId = rec.context && rec.context.mission_id;
  assert.ok(missionId, 'the record must name its mission');
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  assert.ok(findContextFile(missionId), 'the minimal execution context must be persisted keyed by mission_id');

  // A FRESH SERVICE INSTANCE: an empty contexts Map, its own in-flight set,
  // its own idempotency-ledger object over the SAME durable directories.
  const busB = makeBus();
  const serviceB = makeHarnessService({ dir, bus: busB });
  const first = await serviceB.executeApproved(rec.id);
  assert.equal(first.status, 200, 'the fresh seam must answer the record: ' + JSON.stringify(first));
  assert.equal(first.ok, true, 'the approved write must run: ' + JSON.stringify(first.result && first.result.error));
  assert.notEqual(first.result && first.result.error, 'MISSION_CONTEXT_UNAVAILABLE',
    'a fresh process must resolve the persisted context');
  assert.equal(fs.readFileSync(target, 'utf8'), 'after-boundary', 'the approved write must land once');

  const busC = makeBus();
  const serviceC = makeHarnessService({ dir, bus: busC });
  const second = await serviceC.executeApproved(rec.id);
  assert.equal(second.status, 409, 'a third instance must be refused');
  assert.equal(second.error, 'PENDING_ALREADY_EXECUTED');
  assert.equal(fs.readFileSync(target, 'utf8'), 'after-boundary', 'the target must not be rewritten');

  const writes = [...busA.calls, ...busB.calls, ...busC.calls]
    .filter((c) => c.name === 'fs_write' && path.resolve(String(c.args.path)) === path.resolve(target));
  assert.equal(writes.length, 1, 'the capability must have run exactly once across the boundary');
});

test('a persisted context that disagrees with the record hash is refused and nothing runs', async () => {
  const { dir, target } = makeTarget('tamper');
  const serviceA = makeHarnessService({ dir, bus: makeBus() });
  const out = await propose(serviceA, target, 'tampered-must-not-land');
  const rec = openRecordFor(out);
  assert.ok(rec, 'the seam must have opened an approval record');
  const missionId = rec.context && rec.context.mission_id;
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const file = findContextFile(missionId);
  assert.ok(file, 'the persisted context file must exist');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  doc.context.objective = 'a different mission with the same id';
  // Even a self-consistent rewrite must not match the hash the RECORD carries.
  doc.context_sha256 = sha256Json(doc.context);
  fs.writeFileSync(file, JSON.stringify(doc), 'utf8');

  const busB = makeBus();
  const serviceB = makeHarnessService({ dir, bus: busB });
  const executed = await serviceB.executeApproved(rec.id);
  assert.equal(executed.ok, false, 'a context that does not match the record must not run');
  assert.equal(executed.result && executed.result.error, 'MISSION_CONTEXT_MISMATCH');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before', 'nothing may be written');
  assert.equal(busB.calls.filter((c) => c.name === 'fs_write').length, 0, 'no write may reach the bus');
});

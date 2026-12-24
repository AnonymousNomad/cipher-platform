// THE SEAM'S APPROVAL EXECUTE ROUTE - the contract.
//
// MEASURED 2026-12-05: the seam opens a record when the matrix asks, and the
// operator's panel decides it - but no route could EXECUTE a seam record. The
// workstation's own /api/pending/execute runs invokeOperatorApproved(rec.capability),
// and a harness tool id is NOT a workstation capability (design D8), so a seam record
// sent there answers UNKNOWN_CAPABILITY: the operator's approval was a dead button.
// This contract drives the REAL server over REAL HTTP against the REAL ledger.
//
// THE LAWS
//  L1  the route exists and answers a seam record
//  L2  an approved local record is executed by the LOCAL seam and the outcome is recorded
//  L3  no response carries the record's arguments
//  L4  a record that is not approved is refused and nothing runs
//  L5  an unknown id is refused by name
//  L6  a workstation record is refused by the seam - the route never falls back
//  L7  exactly once
//  L8  a body may not smuggle a capability or arguments into the execution
//  L9  a cloud record is executed by the CLOUD seam, never by a seam that never ran it
//  L10 a record whose mission no seam owns is refused and nothing runs
//  L11 the production local and cloud seams are bound to the operator's ledger
//  L12 the delegation adapter's per-task service is NOT bound (wiring assertion)

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-harness-execute-route-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';
// A.5 (2026-12-19): a REMOTE mission now waits a bounded window on the record it
// opens (the transport timer killed Phase B attempt 2 while the operator decided).
// This contract drives the EXECUTE route, not that wait, so it pins a short bound
// instead of sitting on the 120 s production default. The laws below - which seam
// runs an approved record - are unchanged.
process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS = '400';

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');
const pending = await import('../src/pending.mjs');
const { localService } = await import('../src/harness/local-routes.mjs');
const { cloudService } = await import('../src/cloud/routes.mjs');

const CANARY = 'ROUTE-ARG-CANARY-' + 'badc0de'.repeat(4);

const access = new HttpAccess();
const server = createServer({ access, port: 0 });
const operator = access.issueOperatorSession();
const HEADERS = {
  cookie: operator.cookie.split(';')[0],
  'x-cipher-csrf': operator.csrf,
  'content-type': 'application/json',
};

async function listen() {
  if (!server.listening) {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  }
  return 'http://127.0.0.1:' + server.address().port;
}

async function call(base, method, route, body) {
  const r = await fetch(base + route, {
    method,
    headers: HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, text, json };
}

function makeTarget() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-route-target-'));
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  return { dir, target };
}

// ONE ASK. The mission proposes a scoped write, the matrix asks, and the seam
// must open exactly one record naming this run.
async function ask(service, tier, target) {
  const out = await service.runMission({
    objective: 'propose one scoped write',
    acceptance_criteria: ['the matrix asked and a record exists'],
    model: { id: 'route-' + tier, tier, execution: tier === 'cloud' ? 'remote' : 'local' },
    plan: [{ tool: 'file_write', args: { files: [target], text: CANARY, test_command: 'node --test t.test.mjs' } }],
    // 2026-12-23: a provider-less cloud mission is refused (the deterministic
    // fixture is a test instrument). This contract's subject is WHICH seam owns
    // the record, so the cloud ask declares the fixture explicitly.
    ...(tier === 'cloud' ? { fixture: true } : {}),
  });
  const rows = out.run && out.run.calls ? out.run.calls : [];
  const rec = pending.listPending({ status: 'open', limit: 50 }).find((r) => r.run_id === (out.run && out.run.run_id));
  assert.ok(rec, 'the seam must have opened a record for the run: ' + JSON.stringify(rows.map((r) => ({ tool: r.tool_id, decision: r.policy_decision, error: r.error, record_error: r.approval_record_error }))));
  return { out, rec };
}

function approve(rec) {
  return pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
}

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('L1 - the route exists and answers a seam record', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(localService, 'local', target);
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 200, 'the seam route must answer: ' + out.text.slice(0, 300));
  assert.ok(out.json, 'the answer must be JSON');
  assert.equal(out.json.executed_by, 'local');
});

test('L2 - an approved local record is executed by the LOCAL seam and the outcome is recorded', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(localService, 'local', target);
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 200);
  assert.equal(out.json.executed_by, 'local');
  assert.ok(out.json.result, 'the projected execution must be present');
  assert.equal(out.json.result.tool_id, 'file_write');
  assert.notEqual(out.json.result.error, 'UNKNOWN_CAPABILITY', 'the SEAM ran it, not the workstation');
  const after = pending.getPending(rec.id);
  assert.ok(after.result_at, 'the outcome must be recorded on the record');
});

test('L3 - no response carries the record arguments', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(localService, 'local', target);
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 200);
  assert.equal(out.text.includes(CANARY), false, 'the response body must not carry the argument text');
  assert.equal(Object.prototype.hasOwnProperty.call(out.json.pending, 'args'), false,
    'no record may carry args, got fields: ' + Object.keys(out.json.pending).join(','));
  assert.equal(out.json.pending.args_withheld, true, 'the projection must say the arguments are held back');
});

test('L4 - a record that is not approved is refused and nothing runs', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(localService, 'local', target);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 409);
  assert.equal(out.json.error, 'NOT_APPROVED');
  assert.equal(pending.getPending(rec.id).result_at, undefined, 'a refused record must carry no outcome');
});

test('L5 - an unknown id is refused by name', async () => {
  const base = await listen();
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: 'p_does_not_exist' });
  assert.equal(out.status, 404);
  assert.equal(out.json.error, 'PENDING_NOT_FOUND');
});

test('L6 - a workstation record is refused by the seam: the route never falls back', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const rec = pending.openPending({
    kind: 'approval',
    capability: 'fs_write',
    args: { path: target, text: CANARY },
    context: { tool: 'fs_write' },
  });
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 400);
  assert.equal(out.json.error, 'NOT_A_HARNESS_APPROVAL');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before', 'the seam must never run a workstation capability');
});

test('L7 - exactly once', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(localService, 'local', target);
  approve(rec);
  const first = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(first.status, 200);
  const second = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(second.status, 409);
  assert.equal(second.json.error, 'PENDING_ALREADY_EXECUTED');
});

test('L8 - a body may not smuggle a capability or arguments into the execution', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(localService, 'local', target);
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', {
    id: rec.id,
    capability: 'terminal_execute',
    args: { files: [target], text: 'TAMPERED-BY-THE-BODY', test_command: 'node -e 1' },
  });
  assert.equal(out.status, 200);
  assert.equal(out.text.includes('TAMPERED-BY-THE-BODY'), false, 'the body must never reach the execution');
  assert.equal(out.json.result.tool_id, 'file_write', 'the RECORD names the tool, not the body');
  const after = pending.getPending(rec.id);
  assert.equal(after.args_sha256, rec.args_sha256, 'the record must still hash its own arguments');
  assert.equal(JSON.stringify(after.args).includes('TAMPERED-BY-THE-BODY'), false);
});

test('L9 - a cloud record is executed by the CLOUD seam, never by a seam that never ran it', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const { rec } = await ask(cloudService, 'cloud', target);
  const missionId = rec.context && rec.context.mission_id;
  assert.ok(missionId, 'the record must name the mission that asked');
  assert.notEqual(cloudService.invokeForReplay(missionId), null, 'the CLOUD seam owns this mission');
  assert.equal(localService.invokeForReplay(missionId), null, 'the local seam never ran it');
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 200);
  assert.equal(out.json.executed_by, 'cloud');
  assert.notEqual(out.json.result.error, 'MISSION_CONTEXT_UNAVAILABLE', 'the owning seam must be the one that ran it');
});

test('L10 - a record whose mission no seam owns is refused and nothing runs', async () => {
  const base = await listen();
  const { target } = makeTarget();
  const args = { files: [target], text: CANARY, test_command: 'node --test t.test.mjs' };
  const rec = pending.openPending({
    kind: 'approval',
    capability: 'file_write',
    args,
    context: { surface: 'harness-seam', mission_id: 'mission-no-seam-owns', tool_id: 'file_write', tier: 'local' },
  });
  approve(rec);
  const out = await call(base, 'POST', '/api/harness/pending/execute', { id: rec.id });
  assert.equal(out.status, 200, 'the route answered');
  assert.equal(out.json.ok, false, 'a call with no mission behind it must not run');
  assert.equal(out.json.result.error, 'MISSION_CONTEXT_UNAVAILABLE');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before', 'nothing may be written');
});

test('L11 - the production local and cloud seams are bound to the operator ledger', async () => {
  const local = await localService.executeApproved('p_unknown');
  assert.equal(local.error, 'PENDING_NOT_FOUND', 'the local seam must answer from the ledger, not from a missing binding');
  assert.equal(local.status, 404);
  const cloud = await cloudService.executeApproved('p_unknown');
  assert.equal(cloud.error, 'PENDING_NOT_FOUND', 'the cloud seam must answer from the ledger, not from a missing binding');
  assert.equal(cloud.status, 404);
});

test('L12 - the delegation adapter per-task service is NOT bound (wiring assertion)', async () => {
  // Its service is created per task and its contexts die with the task, so a record
  // it opened could never be executed: a dead-end approval. It must refuse by name
  // instead of opening one.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'delegation', 'cloud-adapter.mjs'), 'utf8');
  const call = src.match(/createHarnessService\(\{([^}]*)\}\)/);
  assert.ok(call, 'the adapter must still build its service this way');
  assert.equal(/\bpending\b/.test(call[1]), false, 'the per-task service must not bind the ledger: ' + call[1]);
});
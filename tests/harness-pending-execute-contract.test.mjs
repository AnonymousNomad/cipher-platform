// THE SEAM'S APPROVAL SURFACE - the contract.
//
// MEASURED 2026-12-05: no product route supplied a mission approval, the seam opened
// no pending record when the matrix asked, and the write path was therefore
// unreachable. This contract drives the WHOLE chain over REAL files: the kernel asks,
// the seam opens the record, the operator decides, and the seam's own execute path
// runs exactly that call through the same matrix and the same bindings.
//
// THE LAWS
//  L1  the bridge module exists and exports its factory
//  L2  the seam refuses a hand-built mission approval by name and runs nothing
//  L3  an ASK-class call opens exactly one record carrying the arguments byte-exact
//  L4  the record names the seam surface, the run and the hash of its own arguments
//  L5  the record's summary names the file and the keys and never carries the text
//  L6  an approved record runs exactly that call and the file on disk changes
//  L7  the approval the execute path builds is bound and the evidence names the record
//  L8  exactly once - a second execute is refused and the file is not rewritten
//  L9  a denied record is refused and nothing runs
//  L10 an unknown id is refused by name
//  L11 a workstation record is refused - the seam never runs a workstation capability
//  L12 the arguments cannot be rewritten between the decision and the execution
//  L13 with no ledger bound the refusal says so and nothing is written
//  L14 a repeated identical ASK inside one run reuses the OPEN record
//  L15 the lower gate's verdict reaches the operator instead of being flattened
//  L16 a record whose mission this seam never ran is refused and nothing runs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// ISOLATED STATE. The seam reads the Cipher home; the scratch home keeps the
// production CipherHome untouched.
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seam-approval-'));
process.env.CIPHER_HOME = path.join(SCRATCH, 'home');
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..');
const { createHarnessService } = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'service.mjs')).href);
const bridgeMod = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'pending-approval.mjs')).href);
const { sha256Json } = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'evidence.mjs')).href);

const LOCAL = { id: 'test-local', tier: 'local', execution: 'local' };

function sha(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

// A LEDGER WITH THE REAL ONE'S SEMANTICS: append-only state per id, a decision
// cannot be taken twice, and the arguments survive a JSON round trip byte-exact.
function fakeLedger() {
  const rows = new Map();
  let seq = 0;
  const now = () => new Date().toISOString();
  const copy = (value) => JSON.parse(JSON.stringify(value));
  return {
    rows,
    openPending(input) {
      seq += 1;
      const rec = Object.assign({ schema: 'cipher.pending/1', id: 'p_' + seq, status: 'open', created_at: now() }, copy(input));
      rows.set(rec.id, rec);
      return copy(rec);
    },
    getPending(id) {
      const rec = rows.get(id);
      return rec ? copy(rec) : null;
    },
    decidePending(id, { decision, by = 'operator' } = {}) {
      const current = rows.get(id);
      if (!current) { const e = new Error('PENDING_NOT_FOUND'); e.code = 'PENDING_NOT_FOUND'; throw e; }
      if (current.status !== 'open') { const e = new Error('PENDING_ALREADY_DECIDED'); e.code = 'PENDING_ALREADY_DECIDED'; throw e; }
      const rec = Object.assign({}, current, { status: decision, decided_at: now(), decided_by: by });
      rows.set(id, rec);
      return copy(rec);
    },
    recordResult(id, result) {
      const current = rows.get(id);
      if (!current) { const e = new Error('PENDING_NOT_FOUND'); e.code = 'PENDING_NOT_FOUND'; throw e; }
      const rec = Object.assign({}, current, { result: result === null || result === undefined ? null : copy(result), result_at: now(), result_by: 'operator' });
      rows.set(id, rec);
      return copy(rec);
    },
  };
}

// A BUS OVER REAL FILES, so every hash in the receipt is measured.
function makeBus({ testExitCode = 0, writeRefusal = null } = {}) {
  const calls = [];
  const answer = (name, args, approved) => {
    calls.push({ name, args, approved });
    if (name === 'fs_write' && writeRefusal) return writeRefusal;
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
      if (name === 'terminal_execute') return { ok: true, name, result: { code: testExitCode, stdout: '', stderr: '' } };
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

function makeTarget() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seam-approval-target-'));
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  return { dir, target };
}

function makeService({ dir, bus, ledger }) {
  // The approval execution context now resolves ONLY from the durable store
  // (production seams bind this directory); an in-memory context is never a
  // silent fallback, so this harness binds a scratch mission directory too.
  const options = {
    ownComputer: { bus, root: dir, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') },
    missionJournalDir: path.join(process.env.CIPHER_HOME, 'state', 'missions'),
  };
  if (ledger) options.pending = ledger;
  return createHarnessService(options);
}

function writeArgs(target) {
  return { files: [target], text: 'after', test_command: 'node --test t.test.mjs' };
}

async function propose(service, target, plan) {
  return service.runMission({
    objective: 'propose one scoped write',
    acceptance_criteria: ['the matrix asked and a record exists'],
    model: LOCAL,
    plan: plan || [{ tool: 'file_write', args: writeArgs(target) }],
  });
}

test('L1 - the bridge module exists and exports its factory', () => {
  assert.equal(typeof bridgeMod.createSeamApprovalBridge, 'function');
  assert.equal(typeof bridgeMod.SEAM_APPROVAL_SURFACE, 'string');
  assert.equal(typeof bridgeMod.projectExecution, 'function');
});

test('L2 - the seam refuses a hand-built mission approval by name and runs nothing', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const service = makeService({ dir, bus: makeBus(), ledger });
  const out = await service.runMission({
    objective: 'propose one scoped write',
    acceptance_criteria: ['the matrix asked'],
    model: LOCAL,
    plan: [{ tool: 'file_write', args: writeArgs(target) }],
    approval: { by: 'operator', scope: 'mission' },
  });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'MISSION_APPROVAL_NOT_ACCEPTED');
  assert.equal(ledger.rows.size, 0, 'a refused mission must not open a record');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before', 'nothing may be written');
});

test('L3 - an ASK-class call opens exactly one record carrying the arguments byte-exact', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const service = makeService({ dir, bus: makeBus(), ledger });
  const args = writeArgs(target);
  const out = await propose(service, target);
  const call = out.run.calls[0];
  assert.equal(call.tool_id, 'file_write');
  assert.equal(call.policy_decision, 'ASK');
  assert.equal(call.error, 'APPROVAL_REQUIRED');
  assert.equal(ledger.rows.size, 1, 'exactly one record');
  const rec = [...ledger.rows.values()][0];
  assert.equal(call.approval_request_id, rec.id, 'the run evidence must name the record');
  assert.equal(rec.kind, 'approval');
  assert.equal(rec.capability, 'file_write');
  assert.equal(JSON.stringify(rec.args), JSON.stringify(args), 'the arguments must be byte-exact');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before', 'an ASK must never write');
});

test('L4 - the record names the seam surface, the run and the hash of its own arguments', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const service = makeService({ dir, bus: makeBus(), ledger });
  const out = await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  assert.equal(rec.context.surface, bridgeMod.SEAM_APPROVAL_SURFACE);
  assert.equal(rec.run_id, out.run.run_id, 'the record must name the run that asked');
  assert.equal(rec.args_sha256, sha256Json(rec.args), 'the hash must be the hash of the stored arguments');
  assert.equal(rec.reason, 'APPROVAL_REQUIRED');
});

test('L5 - the summary names the file and the keys and never carries the text', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const service = makeService({ dir, bus: makeBus(), ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  assert.equal(typeof rec.args_summary, 'string');
  assert.equal(rec.args_summary.includes('note.txt'), true, 'the summary must name the file: ' + rec.args_summary);
  assert.equal(rec.args_summary.includes('files'), true, 'the summary must name the argument keys');
  assert.equal(rec.args_summary.includes('after'), false, 'the summary must never carry the text');
});

test('L6 - an approved record runs exactly that call and the file on disk changes', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const bus = makeBus();
  const service = makeService({ dir, bus, ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const out = await service.executeApproved(rec.id);
  assert.equal(out.ok, true, JSON.stringify(out.result && out.result.error));
  assert.equal(fs.readFileSync(target, 'utf8'), 'after', 'the approved write must land');
  assert.equal(out.result.result.state, 'COMPLETE');
  assert.equal(out.result.result.before.sha256, sha('before'));
  assert.equal(out.result.result.after.sha256, sha('after'));
  assert.equal(ledger.getPending(rec.id).result_at !== undefined, true, 'the outcome must be recorded on the record');
});

test('L7 - the approval the execute path builds is bound and the evidence names the record', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const service = makeService({ dir, bus: makeBus(), ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const out = await service.executeApproved(rec.id);
  assert.equal(out.approval.by, 'operator');
  assert.equal(out.approval.pending_id, rec.id);
  assert.equal(out.approval.tool_id, 'file_write');
  assert.equal(out.approval.args_sha256, rec.args_sha256);
  assert.equal(out.result.call.approval_by, 'operator');
  assert.equal(out.result.call.approval_pending_id, rec.id);
  assert.equal(out.result.call.approval_scope, null, 'a valid bound approval has no scope error');
});

test('L8 - exactly once: a second execute is refused and the file is not rewritten', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const bus = makeBus();
  const service = makeService({ dir, bus, ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  await service.executeApproved(rec.id);
  const second = await service.executeApproved(rec.id);
  assert.equal(second.ok, false);
  assert.equal(second.status, 409);
  assert.equal(second.error, 'PENDING_ALREADY_EXECUTED');
  const writes = bus.calls.filter((c) => c.name === 'fs_write' && path.resolve(String(c.args.path)) === path.resolve(target));
  assert.equal(writes.length, 1, 'the target may be written exactly once');
});

test('L9 - a denied record is refused and nothing runs', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const bus = makeBus();
  const service = makeService({ dir, bus, ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  ledger.decidePending(rec.id, { decision: 'denied', by: 'operator' });
  // MEASURED 2026-12-05: the mission's own machine-context observation already used
  // this bus (six read-class capabilities, twice), so an absolute zero measures the
  // mission, not the refusal. The law measures what the EXECUTE PATH adds - zero - and
  // separately that no write ever reached the bus at all.
  const before = bus.calls.length;
  const out = await service.executeApproved(rec.id);
  assert.equal(out.ok, false);
  assert.equal(out.status, 409);
  assert.equal(out.error, 'NOT_APPROVED');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
  assert.equal(bus.calls.length, before, 'a denied record must never touch the bus');
  assert.equal(bus.calls.filter((c) => c.name === 'fs_write').length, 0, 'no write may ever reach the bus');
});

test('L10 - an unknown id is refused by name', async () => {
  const { dir } = makeTarget();
  const service = makeService({ dir, bus: makeBus(), ledger: fakeLedger() });
  const out = await service.executeApproved('p_does_not_exist');
  assert.equal(out.ok, false);
  assert.equal(out.status, 404);
  assert.equal(out.error, 'PENDING_NOT_FOUND');
});

test('L11 - a workstation record is refused: the seam never runs a workstation capability', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const bus = makeBus();
  const service = makeService({ dir, bus, ledger });
  const rec = ledger.openPending({ kind: 'approval', capability: 'fs_write', args: { path: target }, context: { tool: 'fs_write' } });
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const out = await service.executeApproved(rec.id);
  assert.equal(out.ok, false);
  assert.equal(out.status, 400);
  assert.equal(out.error, 'NOT_A_HARNESS_APPROVAL');
  assert.equal(bus.calls.length, 0);
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('L12 - the arguments cannot be rewritten between the decision and the execution', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const bus = makeBus();
  const service = makeService({ dir, bus, ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  ledger.rows.get(rec.id).args.text = 'tampered';
  const before = bus.calls.length;
  const out = await service.executeApproved(rec.id);
  assert.equal(out.ok, false);
  assert.equal(out.status, 409);
  assert.equal(out.error, 'PENDING_ARGS_CHANGED');
  assert.equal(bus.calls.length, before, 'a rewritten record must never run');
  assert.equal(bus.calls.filter((c) => c.name === 'fs_write').length, 0, 'no write may ever reach the bus');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('L13 - with no ledger bound the refusal says so and nothing is written', async () => {
  const { dir, target } = makeTarget();
  const service = makeService({ dir, bus: makeBus(), ledger: null });
  const out = await propose(service, target);
  const call = out.run.calls[0];
  assert.equal(call.error, 'APPROVAL_REQUIRED');
  assert.equal(call.approval_request_id, null);
  assert.equal(call.approval_record_error, 'NO_PENDING_LEDGER_BOUND');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
  const exec = await service.executeApproved('p_anything');
  assert.equal(exec.ok, false);
  assert.equal(exec.error, 'NO_PENDING_LEDGER_BOUND');
});

test('L14 - a repeated identical ASK inside one run reuses the OPEN record', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const service = makeService({ dir, bus: makeBus(), ledger });
  const args = writeArgs(target);
  const out = await propose(service, target, [{ tool: 'file_write', args }, { tool: 'file_write', args }]);
  assert.equal(out.run.calls.length, 2);
  assert.equal(ledger.rows.size, 1, 'one record, not two');
  const rec = [...ledger.rows.values()][0];
  assert.equal(out.run.calls[0].approval_request_id, rec.id);
  assert.equal(out.run.calls[1].approval_request_id, rec.id);
});

test('L15 - the lower gate verdict reaches the operator instead of being flattened', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const refusal = {
    ok: false,
    name: 'fs_write',
    error: 'PROJECT_NOT_ASSIGNED',
    assignment: { actor: 'unassigned', project: 'pc-manager', live_owner: 'minimax', assignment_status: 'active', tier: 'worker', decision: 'DENIED', reason: 'PROJECT_NOT_ASSIGNED', detail: 'owned by minimax' },
    authority: { class: 1, via: 'assignment-gate', assignment: 'DENIED' },
  };
  const bus = makeBus({ writeRefusal: refusal });
  const service = makeService({ dir, bus, ledger });
  await propose(service, target);
  const rec = [...ledger.rows.values()][0];
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const out = await service.executeApproved(rec.id);
  assert.equal(out.ok, false, 'the lower gate refused, so the write did not happen');
  const projected = bridgeMod.projectExecution(out.result);
  assert.ok(projected.gate, 'the gate verdict must reach the operator: ' + JSON.stringify(projected));
  assert.equal(projected.gate.refused_by, 'assignment');
  assert.equal(projected.gate.assignment.live_owner, 'minimax');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('L16 - a record whose mission this seam never ran is refused and nothing runs', async () => {
  const { dir, target } = makeTarget();
  const ledger = fakeLedger();
  const bus = makeBus();
  const service = makeService({ dir, bus, ledger });
  // THE APPROVAL IS REAL, THE ARGUMENTS ARE REAL AND THIS SEAM HAS A BINDING - but no
  // mission stands behind the call. Executing it anyway would run a write no mission
  // asked for, and the evidence could not name the mission that authorised it.
  const args = writeArgs(target);
  const rec = ledger.openPending({
    kind: 'approval',
    capability: 'file_write',
    args,
    args_sha256: sha256Json(args),
    context: { surface: bridgeMod.SEAM_APPROVAL_SURFACE, mission_id: 'mission-never-ran', tool_id: 'file_write', tier: 'local' },
  });
  ledger.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const before = bus.calls.length;
  const out = await service.executeApproved(rec.id);
  assert.equal(out.ok, false, 'a call with no mission behind it must not run');
  assert.equal(out.result.error, 'MISSION_CONTEXT_UNAVAILABLE');
  assert.equal(bus.calls.length, before, 'nothing may reach the bus');
  assert.equal(bus.calls.filter((c) => c.name === 'fs_write').length, 0, 'no write may ever reach the bus');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

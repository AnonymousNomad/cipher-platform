// THE BOUND APPROVAL - the kernel contract.
//
// MEASURED 2026-12-05: src/harness/kernel.mjs read approval.by and nothing else
// (policyVerdict), so ONE mission-level { by } authorised EVERY ASK-class call in
// that mission, including a write the operator never saw. The design record
// docs/design/2026-12-05-operator-approval-surface.md decides D1: an approval
// carries { by, pending_id, tool_id, args_sha256 } and the kernel refuses an
// approval that does not name THIS tool and THESE arguments.
//
// THE FIELDS ARE ALWAYS PRESENT. A missing key would read as 'not applicable',
// which is the reading these laws exist to prevent.
//
// THE LAWS
//  L1  an unbound { by } approval does not satisfy an ASK class - APPROVAL_SCOPE_MISMATCH / UNBOUND
//  L2  an approval naming a different tool is refused - TOOL_MISMATCH
//  L3  an approval whose args_sha256 is not the hash of the arguments passed is refused - ARGS_MISMATCH
//  L4  a bound approval for exactly this tool and these arguments authorises the call
//  L5  an ASK-class refusal asks the injected hook to open a record with the arguments byte-exact
//  L6  the hash check survives a JSON round trip of the arguments
//  L7  a DENY class is still refused with a bound approval and opens no record
//  L8  a refused approval does not abort the mission - the next step still runs
//  L9  every call row and every refusal carries the five approval fields
//  L10 a hook that fails leaves no record, the row says why, and the call is still refused
//  L11 an ALLOW policy the binding overrides names BOTH rules
//  L12 the record the hook receives names the kernel's own run id and mission id

import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries, createKernel, sha256Json } from '../src/harness/index.mjs';

const WRITE_TOOL = { id: 'write_probe', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'write_probe' }, egress: 'none' };
const OTHER_WRITE_TOOL = { id: 'other_write', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'other_write' }, egress: 'none' };
const READ_TOOL = { id: 'read_probe', capability_class: 'read', execution: 'local', binding: { kind: 'internal', name: 'read_probe' }, egress: 'none' };
const DENY_TOOL = { id: 'provider_change', capability_class: 'provider-change', execution: 'local', binding: { kind: 'internal', name: 'provider_change' }, egress: 'none' };

function registries(writeDecision = 'ASK') {
  const regs = new Registries();
  regs.register('tool', WRITE_TOOL);
  regs.register('tool', OTHER_WRITE_TOOL);
  regs.register('tool', READ_TOOL);
  regs.register('tool', DENY_TOOL);
  regs.register('policy', { id: 'write-file', capability_class: 'write-file', decision: writeDecision, receipt_required: true });
  regs.register('policy', { id: 'read', capability_class: 'read', decision: 'ALLOW', receipt_required: false });
  regs.register('policy', { id: 'provider-change', capability_class: 'provider-change', decision: 'DENY', receipt_required: true });
  regs.register('mission', { id: 'm1', goal: 'prove an approval is bound to what it authorises', acceptance: ['a run record exists'], steps: [] });
  return regs;
}

function kernelWith(regs, options = {}) {
  const seen = { reached: 0, approvals: [] };
  const kernel = createKernel(Object.assign({
    registries: regs,
    invoke: async ({ approval }) => { seen.reached += 1; seen.approvals.push(approval || null); return { ok: true, done: true }; },
  }, options));
  return { kernel, seen };
}

function bound(toolId, args, extra = {}) {
  return Object.assign({
    by: 'operator',
    pending_id: 'p_1',
    tool_id: toolId,
    args_sha256: sha256Json(args),
    mission_id: 'm1',
    issued_at: '2026-12-05T00:00:00.000Z',
  }, extra);
}

function provider(steps) {
  let index = 0;
  return {
    id: 'bound-approval-fixture',
    model_result: 'NOT_A_MODEL_RESULT',
    async next() {
      if (index >= steps.length) return { done: true, text: 'plan complete' };
      const step = steps[index];
      index += 1;
      return step;
    },
  };
}

test('L1 - an unbound approval does not satisfy an ASK class', async () => {
  const regs = registries();
  const opened = [];
  const { kernel, seen } = kernelWith(regs, { onApprovalRequired: (payload) => { opened.push(payload); return { id: 'p_9' }; } });
  const res = await kernel.invokeTool('write_probe', { path: 'a.txt' }, { approval: { by: 'operator', scope: 'mission' } });
  assert.equal(res.ok, false, 'an unbound approval must not authorise the write');
  assert.equal(res.error, 'APPROVAL_SCOPE_MISMATCH');
  assert.equal(res.approval_scope, 'UNBOUND');
  assert.equal(seen.reached, 0, 'the binding must never be reached on an unbound approval');
  assert.equal(kernel.calls[0].approval_by, null, 'no approval was granted, so the evidence must not name one');
  assert.equal(opened.length, 1, 'the matrix still asks, so the seam must still be able to open a record');
});

test('L2 - an approval naming a different tool is refused', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const args = { path: 'a.txt' };
  const res = await kernel.invokeTool('write_probe', args, { approval: bound('other_write', args) });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'APPROVAL_SCOPE_MISMATCH');
  assert.equal(res.approval_scope, 'TOOL_MISMATCH');
  assert.equal(seen.reached, 0, 'an approval for another tool must not authorise this one');
});

test('L3 - an approval whose argument hash differs is refused', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const approved = bound('write_probe', { path: 'a.txt' });
  const res = await kernel.invokeTool('write_probe', { path: 'b.txt' }, { approval: approved });
  assert.equal(res.ok, false, 'the arguments must not be rewritable between approval and execution');
  assert.equal(res.error, 'APPROVAL_SCOPE_MISMATCH');
  assert.equal(res.approval_scope, 'ARGS_MISMATCH');
  assert.equal(seen.reached, 0);
});

test('L4 - a bound approval for exactly this tool and these arguments authorises the call', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const args = { path: 'a.txt' };
  const res = await kernel.invokeTool('write_probe', args, { approval: bound('write_probe', args, { pending_id: 'p_42' }) });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(seen.reached, 1);
  assert.equal(kernel.calls[0].approval_by, 'operator');
  assert.equal(kernel.calls[0].approval_pending_id, 'p_42', 'the evidence must name the record that authorised the call');
  assert.equal(kernel.calls[0].approval_scope, null);
});

test('L5 - an ASK refusal asks the hook to open a record with the arguments byte-exact', async () => {
  const regs = registries();
  const opened = [];
  const { kernel } = kernelWith(regs, { onApprovalRequired: (payload) => { opened.push(payload); return { id: 'p_2' }; } });
  const args = { files: ['E:/x/note.txt'], text: 'hello', test_command: 'node --test t.test.mjs' };
  const res = await kernel.invokeTool('write_probe', args, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'APPROVAL_REQUIRED');
  assert.equal(res.approval_request_id, 'p_2', 'the refusal must name the record the operator decides');
  assert.equal(opened.length, 1, 'exactly one record per refused call');
  assert.equal(opened[0].tool_id, 'write_probe');
  assert.equal(opened[0].capability_class, 'write-file');
  assert.equal(JSON.stringify(opened[0].args), JSON.stringify(args), 'the proposed arguments must reach the record byte-exact');
  assert.equal(kernel.calls[0].approval_request_id, 'p_2');
});

test('L6 - the hash check survives a JSON round trip of the arguments', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const args = { files: ['a'], text: 'x', nested: { b: 1, a: 2 } };
  const stored = JSON.parse(JSON.stringify(args));
  const res = await kernel.invokeTool('write_probe', stored, { approval: bound('write_probe', stored) });
  assert.equal(res.ok, true, 'an approval built from the ledger copy must authorise the ledger copy');
  assert.equal(seen.reached, 1);
});

test('L7 - a DENY class is still refused with a bound approval and opens no record', async () => {
  const regs = registries();
  const opened = [];
  const { kernel, seen } = kernelWith(regs, { onApprovalRequired: (payload) => { opened.push(payload); return { id: 'p_3' }; } });
  const args = { provider: 'other' };
  const res = await kernel.invokeTool('provider_change', args, { approval: bound('provider_change', args) });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'HARNESS_POLICY_DENIED');
  assert.equal(res.approval_request_id, null, 'a denied class has nothing for the operator to approve');
  assert.equal(opened.length, 0);
  assert.equal(seen.reached, 0);
});

test('L8 - a refused approval does not abort the mission', async () => {
  const regs = registries();
  const opened = [];
  const { kernel } = kernelWith(regs, { onApprovalRequired: (payload) => { opened.push(payload); return { id: 'p_' + opened.length }; } });
  const run = await kernel.runMission('m1', {
    provider: provider([{ tool: 'write_probe', args: { path: 'a.txt' } }, { tool: 'read_probe', args: {} }]),
    model: 'cipher', role: 'resident', maxSteps: 6,
  });
  assert.equal(run.calls.length, 2, 'the mission must continue after the refusal');
  assert.equal(run.calls[0].ok, false);
  assert.equal(run.calls[1].ok, true, 'the read after a refused write must still run');
  assert.equal(opened.length, 1);
});

test('L9 - every call row and every refusal carries the five approval fields', async () => {
  const regs = registries();
  const { kernel } = kernelWith(regs);
  const refusal = await kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  await kernel.invokeTool('read_probe', {}, {});
  const keys = ['approval_scope', 'approval_pending_id', 'approval_request_id', 'approval_record_error', 'overridden_by'];
  for (const key of keys) {
    assert.equal(Object.prototype.hasOwnProperty.call(refusal, key), true, 'the refusal must carry ' + key);
    for (const row of kernel.calls) {
      assert.equal(Object.prototype.hasOwnProperty.call(row, key), true, 'every call row must carry ' + key);
    }
  }
  assert.equal(kernel.calls[0].approval_request_id, null, 'no hook was bound, so no record was opened');
});

test('L10 - a hook that fails leaves no record and the row says why', async () => {
  const regs = registries();
  const throwing = kernelWith(regs, { onApprovalRequired: () => { throw new Error('LEDGER_DOWN'); } });
  const refused = await throwing.kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(refused.ok, false, 'a record that cannot be opened must not become a write');
  assert.equal(refused.error, 'APPROVAL_REQUIRED');
  assert.equal(refused.approval_request_id, null);
  assert.equal(refused.approval_record_error, 'PENDING_OPEN_FAILED');
  assert.equal(throwing.seen.reached, 0);

  const silent = kernelWith(regs, { onApprovalRequired: () => ({}) });
  const noId = await silent.kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(noId.approval_request_id, null);
  assert.equal(noId.approval_record_error, 'PENDING_OPEN_RETURNED_NO_ID');
});

test('L11 - an ALLOW policy the binding overrides names BOTH rules', async () => {
  const regs = registries('ALLOW');
  const kernel = createKernel({ registries: regs, invoke: async () => ({ ok: false, error: 'FILE_WRITE_APPROVAL_REQUIRED' }) });
  const res = await kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.policy_overridden, true);
  assert.equal(res.overridden_by, 'FILE_WRITE_APPROVAL_REQUIRED', 'the refusal must name the rule that refused');
  assert.equal(res.call.policy_reason, 'POLICY_ALLOW', 'and the rule that had allowed it');
});

test('L12 - the hook payload names the kernel run id and mission id', async () => {
  const regs = registries();
  const opened = [];
  const { kernel } = kernelWith(regs, {
    runId: 'harness-run-fixed',
    missionId: 'mission-x',
    onApprovalRequired: (payload) => { opened.push(payload); return { id: 'p_5' }; },
  });
  const run = await kernel.runMission('m1', { provider: provider([{ tool: 'write_probe', args: {} }]), model: 'cipher', maxSteps: 2 });
  assert.equal(run.run_id, 'harness-run-fixed', 'the evidence must carry the run id the seam chose');
  assert.equal(opened.length, 1);
  assert.equal(opened[0].run_id, 'harness-run-fixed');
  assert.equal(opened[0].mission_id, 'mission-x');
});

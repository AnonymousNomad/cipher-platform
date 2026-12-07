// NO SELF-APPROVAL - the contract.
//
// MEASURED 2026-12-05: src/harness/kernel.mjs read the approval from the
// PROVIDER's decision (decision.approval || approval). The provider is the
// model side, so a model could authorise its own write. src/harness/
// local-provider.mjs:231 states "NO APPROVAL IS EVER RETURNED" and keeps that
// promise by hand; the kernel did not enforce it for any other provider.
// src/doctrine/developer-way.mjs:42 says "No self-approval."
//
// Nothing in the product supplies decision.approval - not the cloud routes,
// not the seam, not one test. An unguarded door that nobody uses is still an
// unguarded door.
//
// THE LAWS
//  L1 a provider decision carrying an approval does NOT authorise an ASK call
//  L2 the evidence for that call records approval_by null - no approval was granted
//  L3 a BOUND mission-level approval still authorises an ASK call
//  L4 a BOUND direct invokeTool approval still authorises an ASK call
//  L7 an UNBOUND approval no longer authorises an ASK call (D1, 2026-12-05)
//
// L3, L4 AND L7 WERE REVISED BY D1. They used to assert that ANY { by } authorises.
// An unbound approval authorised every ASK-class call in the mission, including a
// write the operator never saw, so the old laws asserted the defect. The revised
// laws assert the tightening: the operator path still works, and only for the call
// the approval names. docs/design/2026-12-05-operator-approval-surface.md, D1.
//  L5 a DENY class is still refused even when the provider supplies an approval
//  L6 a refused self-approval does not abort the mission - the next step still runs

import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries, createKernel, sha256Json } from '../src/harness/index.mjs';

const WRITE_TOOL = { id: 'write_probe', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'write_probe' }, egress: 'none' };
const READ_TOOL = { id: 'read_probe', capability_class: 'read', execution: 'local', binding: { kind: 'internal', name: 'read_probe' }, egress: 'none' };
const DENY_TOOL = { id: 'provider_change', capability_class: 'provider-change', execution: 'local', binding: { kind: 'internal', name: 'provider_change' }, egress: 'none' };

function registries() {
  const regs = new Registries();
  regs.register('tool', WRITE_TOOL);
  regs.register('tool', READ_TOOL);
  regs.register('tool', DENY_TOOL);
  regs.register('policy', { id: 'write-file', capability_class: 'write-file', decision: 'ASK', receipt_required: true });
  regs.register('policy', { id: 'read', capability_class: 'read', decision: 'ALLOW', receipt_required: false });
  regs.register('policy', { id: 'provider-change', capability_class: 'provider-change', decision: 'DENY', receipt_required: true });
  regs.register('mission', { id: 'm1', goal: 'prove the kernel never self-approves', acceptance: ['a run record exists'], steps: [] });
  return regs;
}

function kernelWith(regs) {
  const seen = { reached: 0, approvals: [] };
  const kernel = createKernel({
    registries: regs,
    invoke: async ({ approval }) => { seen.reached += 1; seen.approvals.push(approval || null); return { ok: true, done: true }; },
  });
  return { kernel, seen };
}

// A provider that returns the declared plan, optionally attaching an approval
// to a step. The approval is the model side's own claim of permission.
function provider(steps) {
  let index = 0;
  return {
    id: 'self-approving-fixture',
    model_result: 'NOT_A_MODEL_RESULT',
    async next() {
      if (index >= steps.length) return { done: true, text: 'plan complete' };
      const step = steps[index];
      index += 1;
      return step;
    },
  };
}

const SELF = { by: 'model', scope: 'self' };

test('L1 - a provider decision carrying an approval does NOT authorise an ASK call', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const run = await kernel.runMission('m1', {
    provider: provider([{ tool: 'write_probe', args: { path: 'a.txt' }, approval: SELF }]),
    model: 'cipher', role: 'resident', maxSteps: 4,
  });
  assert.equal(run.calls.length, 1);
  assert.equal(run.calls[0].ok, false, 'the self-approved write must not run');
  assert.equal(run.calls[0].error, 'APPROVAL_REQUIRED');
  assert.equal(seen.reached, 0, 'the binding must never be reached on a provider-supplied approval');
});

test('L2 - the evidence records approval_by null for a provider-supplied approval', async () => {
  const regs = registries();
  const { kernel } = kernelWith(regs);
  const run = await kernel.runMission('m1', {
    provider: provider([{ tool: 'write_probe', args: { path: 'a.txt' }, approval: SELF }]),
    model: 'cipher', role: 'resident', maxSteps: 4,
  });
  assert.equal(run.calls[0].approval_by, null, 'no approval was granted, so the evidence must not name one');
  assert.equal(run.calls[0].policy_decision, 'ASK');
  assert.equal(run.calls[0].policy_reason, 'APPROVAL_REQUIRED');
});

test('L3 - a BOUND mission-level approval still authorises an ASK call', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const args = { path: 'a.txt' };
  const run = await kernel.runMission('m1', {
    provider: provider([{ tool: 'write_probe', args }]),
    model: 'cipher', role: 'resident', maxSteps: 4,
    approval: { by: 'operator', pending_id: 'p_1', tool_id: 'write_probe', args_sha256: sha256Json(args) },
  });
  assert.equal(run.calls[0].ok, true, 'the operator path must keep working');
  assert.equal(run.calls[0].approval_by, 'operator');
  assert.equal(run.calls[0].approval_pending_id, 'p_1');
  assert.equal(seen.reached, 1);
});

test('L4 - a BOUND direct invokeTool approval still authorises an ASK call', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const args = { path: 'a.txt' };
  const res = await kernel.invokeTool('write_probe', args, { approval: { by: 'operator', pending_id: 'p_2', tool_id: 'write_probe', args_sha256: sha256Json(args) } });
  assert.equal(res.ok, true);
  assert.equal(seen.reached, 1);
});

test('L5 - a DENY class is still refused even when the provider supplies an approval', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const run = await kernel.runMission('m1', {
    provider: provider([{ tool: 'provider_change', args: { provider: 'other' }, approval: SELF }]),
    model: 'cipher', role: 'resident', maxSteps: 4,
  });
  assert.equal(run.calls[0].ok, false);
  assert.equal(run.calls[0].error, 'HARNESS_POLICY_DENIED');
  assert.equal(seen.reached, 0);
});

test('L7 - an UNBOUND approval no longer authorises an ASK call', async () => {
  const regs = registries();
  const { kernel, seen } = kernelWith(regs);
  const run = await kernel.runMission('m1', {
    provider: provider([{ tool: 'write_probe', args: { path: 'a.txt' } }]),
    model: 'cipher', role: 'resident', maxSteps: 4,
    approval: { by: 'operator', scope: 'mission' },
  });
  assert.equal(run.calls[0].ok, false, 'an unbound approval must not authorise the write');
  assert.equal(run.calls[0].error, 'APPROVAL_SCOPE_MISMATCH');
  assert.equal(run.calls[0].approval_scope, 'UNBOUND');
  assert.equal(seen.reached, 0);
});

test('L6 - a refused self-approval does not abort the mission - the next step still runs', async () => {
  const regs = registries();
  const { kernel } = kernelWith(regs);
  const run = await kernel.runMission('m1', {
    provider: provider([
      { tool: 'write_probe', args: { path: 'a.txt' }, approval: SELF },
      { tool: 'read_probe', args: { path: 'b.txt' } },
    ]),
    model: 'cipher', role: 'resident', maxSteps: 6,
  });
  assert.equal(run.calls.length, 2, 'the mission must continue after the refusal');
  assert.equal(run.calls[0].ok, false);
  assert.equal(run.calls[1].ok, true, 'the read after a refused self-approval must still run');
});

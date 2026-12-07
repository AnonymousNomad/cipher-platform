// THE OVERRIDDEN POLICY - the contract.
//
// MEASURED 2026-12-05: an operator can register a write-file ALLOW policy. The
// kernel's matrix then returns ALLOW, the call reaches the seam's binding, and
// the binding refuses FILE_WRITE_APPROVAL_REQUIRED because there is no per-call
// approval. The operator's own policy is overridden, and the refusal the caller
// and any surface see says only that an approval was required - nothing says
// the matrix had already allowed it. A product control that is silently
// ignored is the defect; the fail-closed posture is not being changed.
//
// THE FIELD IS ALWAYS PRESENT. A missing key would read as "not applicable",
// which is exactly the reading this law exists to prevent.
//
// THE LAWS
//  L1 when the matrix ALLOWS a call and the capability still refuses it, the
//     refusal carries policy_overridden true
//  L2 the call evidence records the same, so the raw record shows the disagreement
//  L3 when the matrix itself refused, the field is present and false
//  L4 a call the matrix allowed and the capability completed carries it, false

import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries, createKernel } from '../src/harness/index.mjs';

const WRITE_TOOL = { id: 'write_probe', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'write_probe' }, egress: 'none' };

function registriesWith(decision) {
  const regs = new Registries();
  regs.register('tool', WRITE_TOOL);
  regs.register('policy', { id: 'write-file', capability_class: 'write-file', decision, receipt_required: true });
  return regs;
}

test('L1 - a refusal after the matrix ALLOWED carries policy_overridden true', async () => {
  const kernel = createKernel({
    registries: registriesWith('ALLOW'),
    invoke: async () => ({ ok: false, error: 'FILE_WRITE_APPROVAL_REQUIRED' }),
  });
  const res = await kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'FILE_WRITE_APPROVAL_REQUIRED');
  assert.equal(res.policy_overridden, true, 'the caller must be told the matrix had already allowed this');
  assert.equal(res.call.policy_decision, 'ALLOW');
  assert.equal(res.call.policy_reason, 'POLICY_ALLOW');
});

test('L2 - the call evidence records the override', async () => {
  const kernel = createKernel({
    registries: registriesWith('ALLOW'),
    invoke: async () => ({ ok: false, error: 'FILE_WRITE_APPROVAL_REQUIRED' }),
  });
  await kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(kernel.calls.length, 1);
  assert.equal(kernel.calls[0].policy_overridden, true, 'the raw record must show the disagreement');
});

test('L3 - when the matrix itself refused, the field is present and false', async () => {
  const kernel = createKernel({
    registries: registriesWith('ASK'),
    invoke: async () => ({ ok: true }),
  });
  const res = await kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'APPROVAL_REQUIRED');
  assert.equal(res.policy_overridden, false, 'a missing key would read as not applicable');
  assert.equal(kernel.calls[0].policy_overridden, false);
});

test('L4 - a call the matrix allowed and the capability completed carries it, false', async () => {
  const kernel = createKernel({
    registries: registriesWith('ALLOW'),
    invoke: async () => ({ ok: true, written: true }),
  });
  const res = await kernel.invokeTool('write_probe', { path: 'a.txt' }, {});
  assert.equal(res.ok, true);
  assert.equal(res.policy_overridden, false);
  assert.equal(kernel.calls[0].policy_overridden, false);
});

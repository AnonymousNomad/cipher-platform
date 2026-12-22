import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Registries,
  createKernel,
  sha256Json,
} from '../src/harness/index.mjs';
import { createSeamApprovalBridge } from '../src/harness/pending-approval.mjs';

// THE ATTEMPT-2 CONTRACT (2026-12-19). A cloud mission asked for a write, the
// operator approved and executed it out-of-band, and the mission still died
// PROVIDER_TIMEOUT with the launch recorded as a refusal. Root cause: the
// kernel never waits on the record it opens, and the executed result never
// folds back into the run. These tests bind the fix: a BOUNDED wait on the
// record (never a hang - D4 stands), the executed result entering the call
// list exactly once, and no double execution by the kernel.

function askRegs() {
  const regs = new Registries();
  regs.register('tool', { id: 'computer_app_launch', capability_class: 'write-process', execution: 'local', binding: { kind: 'internal', name: 'computer_app_launch' }, egress: 'none' });
  regs.register('policy', { id: 'write-process', capability_class: 'write-process', decision: 'ASK', receipt_required: true });
  return regs;
}

function kernelWith(regs, invoke, onApprovalRequired) {
  return createKernel({ registries: regs, invoke, onApprovalRequired, approvalWaitMs: 120000 });
}

test('an executed approval folds back into the run as the real call, with no double execution', async () => {
  const regs = askRegs();
  let kernelInvocations = 0;
  const args = { path: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' };
  const kernel = kernelWith(regs, async () => { kernelInvocations += 1; return { ok: true }; }, async () => ({
    id: 'p_test_1',
    wait: async () => ({ resolved: true, status: 'approved', executed: true, ok: true, result: { ok: true, tool_id: 'computer_app_launch', result: { ok: true, pid: 19504 } }, decided_by: 'operator', decided_at: '2026-12-19T17:08:43.533Z' }),
  }));
  const res = await kernel.invokeTool('computer_app_launch', args, {});
  assert.equal(res.ok, true, 'the operator-approved execution must be the call result');
  assert.equal(res.call.policy_reason, 'EXPLICIT_APPROVAL');
  assert.equal(res.call.approval_by, 'operator');
  assert.equal(res.call.approval_pending_id, 'p_test_1');
  assert.equal(res.call.result_sha256, sha256Json({ ok: true, pid: 19504 }));
  assert.equal(kernelInvocations, 0, 'the kernel must never re-run what the execute route already ran');
  const ev = kernel.evidence();
  assert.equal(ev.calls.length, 1);
  assert.equal(ev.calls[0].ok, true);
});

test('a denied record keeps the refusal and never invokes the capability', async () => {
  const regs = askRegs();
  let kernelInvocations = 0;
  const kernel = kernelWith(regs, async () => { kernelInvocations += 1; return { ok: true }; }, async () => ({
    id: 'p_test_2',
    wait: async () => ({ resolved: true, status: 'denied', executed: false, ok: false, result: null, decided_by: 'operator' }),
  }));
  const res = await kernel.invokeTool('computer_app_launch', { path: 'x' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'APPROVAL_REQUIRED');
  assert.equal(kernelInvocations, 0);
  const ev = kernel.evidence();
  assert.equal(ev.calls[0].ok, false);
});

test('an executed-but-failed approval records the failure, not a fake success', async () => {
  const regs = askRegs();
  const kernel = kernelWith(regs, async () => ({ ok: true }), async () => ({
    id: 'p_test_3',
    wait: async () => ({ resolved: true, status: 'approved', executed: true, ok: false, result: { ok: false, error: 'LAUNCH_FAILED' }, decided_by: 'operator' }),
  }));
  const res = await kernel.invokeTool('computer_app_launch', { path: 'x' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'LAUNCH_FAILED');
  const ev = kernel.evidence();
  assert.equal(ev.calls[0].ok, false);
  assert.equal(ev.calls[0].policy_reason, 'EXPLICIT_APPROVAL');
});

test('a wait that times out keeps the refusal and names APPROVAL_WAIT_TIMEOUT', async () => {
  const regs = askRegs();
  let kernelInvocations = 0;
  const kernel = kernelWith(regs, async () => { kernelInvocations += 1; return { ok: true }; }, async () => ({
    id: 'p_test_4',
    wait: async () => ({ resolved: false, timeout: true }),
  }));
  const res = await kernel.invokeTool('computer_app_launch', { path: 'x' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'APPROVAL_REQUIRED');
  assert.equal(res.approval_record_error, 'APPROVAL_WAIT_TIMEOUT');
  assert.equal(kernelInvocations, 0);
});

test('a provider abort must finalise honest evidence: run.ok false and the abort named', async () => {
  const regs = askRegs();
  regs.register('policy', { id: 'wp', capability_class: 'write-process', decision: 'ALLOW', receipt_required: false });
  regs.register('mission', { id: 'm_abort', goal: 'prove honesty', acceptance: ['one call'], steps: [] });
  const provider = {
    id: 'fixture',
    model_result: 'REAL_MODEL_RESULT',
    async next() {
      if (provider.throws) throw new Error('PROVIDER_TIMEOUT');
      provider.throws = true;
      return { tool: 'computer_app_launch', args: { path: 'x' } };
    },
  };
  const kernel = kernelWith(regs, async () => ({ ok: true }), null);
  const run = await kernel.runMission('m_abort', { provider, maxSteps: 4 });
  assert.equal(run.ok, false, 'an aborted run must not report ok');
  assert.equal(run.error, 'PROVIDER_TIMEOUT');
  assert.ok(Array.isArray(run.calls), 'the evidence must still be built');
});

test('with approvalWaitMs 0 the local D4 law stands: the wait is never entered', async () => {
  const regs = askRegs();
  let waited = 0;
  let kernelInvocations = 0;
  const kernel = createKernel({
    registries: regs,
    invoke: async () => { kernelInvocations += 1; return { ok: true }; },
    onApprovalRequired: async () => ({ id: 'p_d4', wait: async () => { waited += 1; return { resolved: true, executed: true, ok: true, result: { ok: true } }; } }),
    approvalWaitMs: 0,
  });
  const res = await kernel.invokeTool('computer_app_launch', { path: 'x' }, {});
  assert.equal(res.ok, false, 'without the wait bound the call stays a refusal');
  assert.equal(waited, 0, 'the mission must not suspend when no wait bound is set');
  assert.equal(kernelInvocations, 0);
});

test('the wait does not fold back an approval whose execution has not completed yet', async () => {
  const records = new Map();
  let seq = 0;
  const bridge = createSeamApprovalBridge({
    openPending: (rec) => { const id = 'p_race_' + (++seq); records.set(id, { id, status: 'open', ...rec }); return { id }; },
    getPending: (id) => records.get(id) || null,
    recordResult: (id, result) => { const rec = records.get(id); rec.result = result; rec.result_at = '2026-12-19T20:00:00.000Z'; return rec; },
    waitTimeoutMs: 4000,
    waitIntervalMs: 25,
  });
  const opened = bridge.openForAsk({ tool_id: 'computer_app_launch', args: { path: 'x' }, run_id: 'r_race' });
  let settled = false;
  const pending = opened.wait().then((r) => { settled = true; return r; });
  // The operator DECIDES, but the execution has NOT run yet.
  const rec = records.get(opened.id);
  rec.status = 'approved'; rec.decided_by = 'operator'; rec.decided_at = '2026-12-19T19:59:59.000Z';
  // Several poll cycles pass while the execution is still pending.
  await new Promise((res) => setTimeout(res, 150));
  assert.equal(settled, false, 'the wait must NOT resolve while the approval is decided but not yet executed');
  // Now the execution completes and records its result.
  const exec = await bridge.executeApproved({ id: opened.id, invokeTool: async () => ({ ok: true, tool_id: 'computer_app_launch', result: { ok: true, pid: 9 } }) });
  assert.equal(exec.ok, true);
  const resolution = await pending;
  assert.equal(resolution.resolved, true);
  assert.equal(resolution.executed, true);
  assert.equal(resolution.ok, true);
});

test('the seam bridge returns a bounded wait that resolves when the record is decided', async () => {
  const records = new Map();
  let seq = 0;
  const bridge = createSeamApprovalBridge({
    openPending: (rec) => { const id = 'p_bridge_' + (++seq); records.set(id, { id, status: 'open', ...rec }); return { id }; },
    getPending: (id) => records.get(id) || null,
    recordResult: (id, result) => { const rec = records.get(id); rec.result = result; rec.result_at = '2026-12-19T18:00:00.000Z'; return rec; },
    waitTimeoutMs: 4000,
    waitIntervalMs: 25,
  });
  const opened = bridge.openForAsk({ tool_id: 'computer_app_launch', args: { path: 'x' }, run_id: 'r1' });
  assert.equal(typeof opened.wait, 'function', 'the record must carry a bounded wait');
  const pending = (async () => opened.wait())();
  // decide + execute out-of-band, the operator's path:
  const rec = records.get(opened.id);
  rec.status = 'approved'; rec.decided_by = 'operator'; rec.decided_at = '2026-12-19T17:59:59.000Z';
  const exec = await bridge.executeApproved({ id: opened.id, invokeTool: async () => ({ ok: true, tool_id: 'computer_app_launch', result: { ok: true, pid: 7 } }) });
  assert.equal(exec.ok, true);
  const resolution = await pending;
  assert.equal(resolution.resolved, true);
  assert.equal(resolution.executed, true);
  assert.equal(resolution.ok, true);
  assert.equal(resolution.decided_by, 'operator');
});

test('the seam bridge wait times out bounded when nobody decides', async () => {
  const records = new Map();
  const bridge = createSeamApprovalBridge({
    openPending: (rec) => { const id = 'p_to_' + records.size; records.set(id, { id, status: 'open', ...rec }); return { id }; },
    getPending: (id) => records.get(id) || null,
    recordResult: () => { throw new Error('NOT_USED'); },
    waitTimeoutMs: 120,
    waitIntervalMs: 20,
  });
  const opened = bridge.openForAsk({ tool_id: 'computer_app_launch', args: { path: 'x' }, run_id: 'r2' });
  const t0 = Date.now();
  const resolution = await opened.wait();
  assert.equal(resolution.resolved, false);
  assert.equal(resolution.timeout, true);
  assert.ok(Date.now() - t0 < 5000, 'the wait must be bounded, never a hang');
});
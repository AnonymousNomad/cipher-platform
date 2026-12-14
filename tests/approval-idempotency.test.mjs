// The approval executes at most once per durable record - proven at the layer
// where approvals actually execute.
//
// Two bridges with SEPARATE in-process state and SEPARATE views of the pending
// ledger, sharing one durable idempotency directory. That is the real failure the
// claim exists for: each process believes it is first, and only the durable
// claim can tell them otherwise.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { createSeamApprovalBridge } = await import('../src/harness/pending-approval.mjs');
const { createIdempotencyLedger } = await import('../src/harness/idempotency.mjs');

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-approval-idem-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

function pendingLedger() {
  const records = new Map();
  let seq = 0;
  return {
    openPending(rec) { const id = 'p' + (++seq); records.set(id, { ...rec, id, status: 'open' }); return { id }; },
    getPending(id) { return records.get(id) || null; },
    recordResult(id, res) {
      const r = records.get(id);
      if (!r) throw new Error('PENDING_NOT_FOUND');
      r.result_at = new Date().toISOString();
      r.result = res;
      return r;
    },
    approve(id) { const r = records.get(id); r.status = 'approved'; r.decided_by = 'operator'; return r; },
  };
}

async function approvedRecord() {
  const pending = pendingLedger();
  const bridge = createSeamApprovalBridge({ openPending: pending.openPending, getPending: pending.getPending, recordResult: pending.recordResult });
  const opened = bridge.openForAsk({ tool_id: 'fs_write', args: { path: 'a.txt', text: 'hello' }, run_id: 'run-1' });
  const record = pending.getPending(opened.id);
  pending.approve(opened.id);
  return { pending, id: opened.id, record };
}

test('a second process that believes it is first is refused by the durable claim', async () => {
  const dir = tmp();
  const { id, record } = await approvedRecord();

  // Two bridges, two separate in-process sets, two separate pending views.
  const ledger = createIdempotencyLedger({ dir });
  const makeBridge = () => {
    const pending = pendingLedger();
    pending.records = undefined;
    const local = pendingLedger();
    // Give this process its OWN view of the same record.
    const view = { id: record.id, kind: record.kind, capability: record.capability, args: record.args, args_sha256: record.args_sha256, context: record.context, status: 'approved' };
    const store = new Map([[view.id, view]]);
    return createSeamApprovalBridge({
      openPending: (r) => { store.set('x', r); return { id: 'x' }; },
      getPending: (pid) => store.get(pid) || null,
      recordResult: (pid, res) => { const r = store.get(pid); r.result_at = new Date().toISOString(); return r; },
      idempotency: ledger,
    });
  };

  const a = makeBridge();
  const b = makeBridge();

  let ran = 0;
  const invokeTool = async () => { ran += 1; return { ok: true, tool_id: 'fs_write' }; };

  const first = await a.executeApproved({ id, invokeTool });
  assert.equal(first.status, 200);
  assert.equal(first.ok, true);

  const second = await b.executeApproved({ id, invokeTool });
  assert.equal(second.status, 409);
  assert.equal(second.error, 'PENDING_ALREADY_CLAIMED');
  assert.equal(ran, 1, 'the tool ran exactly once across both processes');
});

test('a tool that throws releases the claim, so a retry is not refused forever', async () => {
  const dir = tmp();
  const { id, record } = await approvedRecord();
  const ledger = createIdempotencyLedger({ dir });
  const store = new Map([[record.id, { ...record, status: 'approved' }]]);
  const bridge = createSeamApprovalBridge({
    openPending: (r) => ({ id: 'x' }),
    getPending: (pid) => store.get(pid) || null,
    recordResult: (pid) => store.get(pid),
    idempotency: ledger,
  });

  await assert.rejects(
    () => bridge.executeApproved({ id, invokeTool: async () => { throw new Error('transport failed'); } }),
    /transport failed/,
  );

  const retry = await bridge.executeApproved({ id, invokeTool: async () => ({ ok: true }) });
  assert.equal(retry.status, 200, 'a failed preparation may be retried');
  assert.equal(retry.ok, true);
});

test('without a durable ledger the bridge behaves exactly as before', async () => {
  const { id, record } = await approvedRecord();
  const store = new Map([[record.id, { ...record, status: 'approved' }]]);
  const bridge = createSeamApprovalBridge({
    openPending: (r) => ({ id: 'x' }),
    getPending: (pid) => store.get(pid) || null,
    recordResult: (pid) => store.get(pid),
  });
  const out = await bridge.executeApproved({ id, invokeTool: async () => ({ ok: true }) });
  assert.equal(out.status, 200);
  assert.equal(out.claim_key, undefined, 'no claim is reported when no ledger is bound');
});

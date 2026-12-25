// RANKED CHANGE #5 - AN APPROVAL RESUMES THE TURN.
//
// MEASURED 2026-12-24 (harness comparison, item 5): the resident opened an
// approval record and ENDED the turn with a message saying approving it would
// continue the work; it never did. These tests bind the fix:
//   R1 an approval granted while the turn waits executes the record exactly
//      once, pushes the result as a TOOL RESULT and the turn finishes on it;
//   R2 a denial pushes a TOOL RESULT naming the pending_id, executes nothing,
//      and reports the pending_id;
//   R3 a timeout ends the turn truthfully, names the pending_id, and never
//      continues;
//   R4 approving/executing the same record twice still executes it once;
//   R5 an approval executed out-of-band (the operator execute route's guard)
//      is folded into the turn, never executed a second time;
//   R6 the wait stops when the turn signal aborts.
//
// Offline: scripted chat, scripted exec, a temp CIPHER_HOME for the ledger.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-approval-resume-'));
process.env.CIPHER_HOME = HOME;

const { residentTurn } = await import('../src/resident.mjs');
const pending = await import('../src/pending.mjs');
const { createApprovalExecutionGuard } = await import('../src/harness/pending-approval.mjs');
const { createIdempotencyLedger } = await import('../src/harness/idempotency.mjs');

test.after(() => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* temp */ } });

const PROJECTION = { generated_at: '2026-12-24T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const LEGAL = [
  { name: 'workspace_write', class: 1 },
  { name: 'fs_read', class: 0 },
];
const PROSE = 'A short answer that actually addresses what the operator asked for, in plain prose.';
const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });
const IDEM_DIR = path.join(HOME, 'state', 'idempotency');

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 3,
    record: () => ({ id: 'stub' }),
    approvalPollMs: 10,
    // No test waits the production fold floor: the behaviour under test is the
    // fold itself, not its duration.
    approvalRaceFoldMinMs: 50,
    approvalRaceFoldMaxMs: 3000,
    ...extra,
  };
}

function scriptChat(replies) {
  let i = 0;
  const msgs = [];
  const chat = async (payload) => {
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    msgs.push((payload?.messages || []).map((m) => ({ role: m.role, content: m.content })));
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.msgs = msgs;
  chat.calls = () => i;
  return chat;
}

// The model path refuses (AUTHORITY_REQUIRED). The approved path (the shared
// guard passes { approval }) succeeds and records the call.
function scriptExec() {
  const calls = [];
  const exec = async (name, args, callCtx) => {
    const approved = !!(callCtx && callCtx.approval);
    calls.push({ name, args, approved });
    if (approved) return { ok: true, name, result: { wrote: args.path, text: args.text, via: 'approved' } };
    return { ok: false, name, error: 'AUTHORITY_REQUIRED' };
  };
  exec.calls = calls;
  return exec;
}

const openRecordIds = () => new Set(pending.listPending({ status: 'open', limit: 50 }).map((r) => r.id));

async function waitForOpenRecord(capability, exclude = new Set(), ms = 4000) {
  const start = Date.now();
  for (;;) {
    const rec = pending.listPending({ status: 'open', limit: 50 })
      .find((r) => r.kind === 'approval' && r.capability === capability && !exclude.has(r.id));
    if (rec) return rec;
    if (Date.now() - start > ms) throw new Error('approval record never opened');
    await new Promise((r) => setTimeout(r, 10));
  }
}

const lastUserMessage = (messages) => {
  const user = (messages || []).filter((m) => m.role === 'user');
  return String(user[user.length - 1]?.content || '');
};

const WRITE_ARGS = { path: 'E:/approval-demo.txt', text: 'hello' };
const PROMPT = 'Write the text hello into E:/approval-demo.txt using the workspace_write tool.';

test('R1: an approval granted while the turn waits finishes the turn with the tool result and executes exactly once', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 5000 }));

  const rec = await waitForOpenRecord('workspace_write');
  assert.deepEqual(rec.args, WRITE_ARGS, 'the record carries the exact proposed arguments');
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  const out = await turn;
  assert.equal(exec.calls.filter((c) => c.approved).length, 1, 'the approved call must execute exactly once');
  assert.equal(exec.calls.length, 2, 'one refused model call + one approved execution');
  assert.equal(chat.calls(), 2, 'the turn continued to a second model call with the approved result');
  assert.equal(out.data.failure, null, 'the resumed turn finishes cleanly');

  const resultText = lastUserMessage(chat.msgs[1]);
  assert.match(resultText, /^TOOL RESULT \(workspace_write\): /, 'the approved result is fed back as a TOOL RESULT');
  const payload = JSON.parse(resultText.slice('TOOL RESULT (workspace_write): '.length));
  assert.equal(payload.ok, true);
  assert.equal(payload.result.via, 'approved');
  assert.equal(payload.result.wrote, WRITE_ARGS.path);

  const approvedEntries = out.data.tool_calls.filter((c) => c.approved === true);
  assert.equal(approvedEntries.length, 1);
  assert.equal(approvedEntries[0].ok, true);
  assert.equal(approvedEntries[0].pending_id, rec.id);
  const reported = out.data.pending_approvals.find((p) => p.id === rec.id);
  assert.equal(reported.decision, 'approved');
  assert.ok(pending.getPending(rec.id).result_at, 'the outcome is recorded on the pending record');
});

test('R2: a denial reports the pending_id, executes nothing, and the turn continues', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 5000 }));

  const rec = await waitForOpenRecord('workspace_write');
  pending.decidePending(rec.id, { decision: 'denied', by: 'operator', reason: 'not now' });

  const out = await turn;
  assert.equal(exec.calls.filter((c) => c.approved).length, 0, 'a denied record must execute nothing');
  assert.equal(exec.calls.length, 1, 'only the original refused call');
  assert.equal(chat.calls(), 2, 'the turn continued with the denial as a TOOL RESULT');

  const denialText = lastUserMessage(chat.msgs[1]);
  assert.match(denialText, /^TOOL RESULT \(workspace_write\): /);
  const payload = JSON.parse(denialText.slice('TOOL RESULT (workspace_write): '.length));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'APPROVAL_DENIED');
  assert.equal(payload.pending_id, rec.id, 'the TOOL RESULT carries the pending_id');

  assert.ok(out.reply.includes(rec.id), 'the turn reports the pending_id of the denial');
  const reported = out.data.pending_approvals.find((p) => p.id === rec.id);
  assert.equal(reported.decision, 'denied');
  const after = pending.getPending(rec.id);
  assert.equal(after.status, 'denied');
  assert.ok(!after.result_at, 'nothing was executed for a denied record');
});

test('R3: a timeout ends the turn truthfully and names the pending_id', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const t0 = Date.now();
  const out = await residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 150 }));
  const elapsed = Date.now() - t0;

  assert.ok(elapsed < 5000, 'the wait must be bounded');
  assert.equal(chat.calls(), 1, 'the turn did not continue after the timeout');
  assert.equal(exec.calls.filter((c) => c.approved).length, 0, 'nothing is executed on timeout');
  assert.equal(out.state, 'concerned');
  assert.equal(out.failure.kind, 'APPROVAL_WAIT_TIMEOUT');
  const rec = pending.listPending({ status: 'open', limit: 50 }).find((r) => r.capability === 'workspace_write');
  assert.ok(rec, 'the request stays open for the operator');
  assert.equal(out.pending_id, rec.id);
  assert.ok(out.reply.includes(rec.id), 'the reply names the pending_id');
  assert.match(out.reply, /did not continue/i, 'the reply states the turn did not continue');
  assert.doesNotMatch(out.reply, /work continues/i, 'the reply never claims continuation');
});

test('R4: two approvals of the same record execute once', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const before = openRecordIds();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 5000 }));

  const rec = await waitForOpenRecord('workspace_write', before);
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  const out = await turn;
  assert.equal(exec.calls.filter((c) => c.approved).length, 1, 'the approved call executes once');

  // A second decision is refused by the ledger.
  assert.throws(() => pending.decidePending(rec.id, { decision: 'approved', by: 'operator' }), (err) => err.code === 'PENDING_ALREADY_DECIDED');

  // A second execution attempt through the shared at-most-once guard is refused
  // and invokes nothing.
  let secondInvokes = 0;
  const guard = createApprovalExecutionGuard({
    getPending: pending.getPending,
    recordResult: pending.recordResult,
    idempotency: createIdempotencyLedger({ dir: IDEM_DIR }),
  });
  const second = await guard.executeApproved({
    id: rec.id,
    invokeTool: async (capability, args) => {
      secondInvokes += 1;
      return { ok: true, name: capability, result: { wrote: args.path } };
    },
  });
  assert.equal(second.status, 409, 'a second execution is refused with 409');
  assert.equal(secondInvokes, 0, 'the second execution attempt invokes nothing');
  assert.equal(exec.calls.filter((c) => c.approved).length, 1, 'the record still ran exactly once');
  assert.equal(out.data.tool_calls.filter((c) => c.approved === true).length, 1);
});

test('R5: an approval executed out-of-band by the execute path is folded, never re-executed', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const before = openRecordIds();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 5000 }));

  const rec = await waitForOpenRecord('workspace_write', before);
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  // What /api/pending/execute does: the shared guard claims and executes the
  // record's capability and args, then records the result on the record.
  let routeInvokes = 0;
  const guard = createApprovalExecutionGuard({
    getPending: pending.getPending,
    recordResult: pending.recordResult,
    idempotency: createIdempotencyLedger({ dir: IDEM_DIR }),
  });
  const routeOut = await guard.executeApproved({
    id: rec.id,
    invokeTool: async (capability, args) => {
      routeInvokes += 1;
      return { ok: true, name: capability, result: { wrote: args.path, text: args.text, via: 'operator-route' } };
    },
  });
  assert.equal(routeOut.status, 200);
  assert.equal(routeInvokes, 1);

  const out = await turn;
  assert.equal(exec.calls.filter((c) => c.approved).length, 0, 'the turn must never re-run a record executed out-of-band');
  assert.equal(routeInvokes, 1, 'the record executed exactly once, on the execute path');
  const resultText = lastUserMessage(chat.msgs[1]);
  assert.match(resultText, /^TOOL RESULT \(workspace_write\): /);
  const payload = JSON.parse(resultText.slice('TOOL RESULT (workspace_write): '.length));
  assert.equal(payload.ok, true);
  assert.equal(payload.result.via, 'operator-route', 'the out-of-band result is what the turn receives');
  assert.equal(out.data.failure, null);
});

test('R6: the wait is cancelled when the turn signal aborts', async () => {
  const controller = new AbortController();
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const t0 = Date.now();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 10000, signal: controller.signal }));

  const rec = await waitForOpenRecord('workspace_write');
  controller.abort();
  const out = await turn;

  assert.ok(Date.now() - t0 < 5000, 'an aborted wait must not wait out its bound');
  assert.equal(out.cancelled, true);
  assert.equal(out.failure.kind, 'CANCELLED');
  assert.equal(exec.calls.filter((c) => c.approved).length, 0, 'nothing executes for a cancelled wait');
  assert.equal(chat.calls(), 1, 'no further model call after cancellation');
  assert.equal(pending.getPending(rec.id).status, 'open', 'the record stays open for the operator');
});
test('R7: an approval executed out-of-band WHILE the turn waits is folded when its result lands', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const before = openRecordIds();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 5000 }));

  const rec = await waitForOpenRecord('workspace_write', before);
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  // The operator execute route claims the record at once and its capability
  // takes 200 ms, so the attempt inside the turn loses the race while the
  // other execution is IN FLIGHT. That is the live case, not the finished one.
  let routeInvokes = 0;
  const guard = createApprovalExecutionGuard({
    getPending: pending.getPending,
    recordResult: pending.recordResult,
    idempotency: createIdempotencyLedger({ dir: IDEM_DIR }),
  });
  const routeOut = await guard.executeApproved({
    id: rec.id,
    invokeTool: async (capability, args) => {
      routeInvokes += 1;
      await new Promise((r) => setTimeout(r, 200));
      return { ok: true, name: capability, result: { wrote: args.path, text: args.text, via: 'operator-route' } };
    },
  });
  assert.equal(routeOut.status, 200);

  const out = await turn;
  assert.equal(routeInvokes, 1, 'the record executed exactly once');
  assert.equal(exec.calls.filter((c) => c.approved).length, 0, 'the turn never re-runs a record another executor owns');
  const resultText = lastUserMessage(chat.msgs[1]);
  assert.match(resultText, /^TOOL RESULT \(workspace_write\): /);
  const payload = JSON.parse(resultText.slice('TOOL RESULT (workspace_write): '.length));
  assert.equal(payload.ok, true, 'an in-flight result is folded, never reported as a failure');
  assert.equal(payload.result.via, 'operator-route');
  assert.equal(out.data.failure, null);
});

test('R8: a lost race whose result never lands is UNKNOWN, never a reported failure', async () => {
  const chat = scriptChat([toolCall('workspace_write', WRITE_ARGS), PROSE]);
  const exec = scriptExec();
  const before = openRecordIds();
  const turn = residentTurn(PROMPT, opts({ chat, invoke: exec, approvalWaitMs: 5000, approvalRaceFoldMinMs: 50, approvalRaceFoldMaxMs: 200 }));

  const rec = await waitForOpenRecord('workspace_write', before);
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });

  let routeInvokes = 0;
  const guard = createApprovalExecutionGuard({
    getPending: pending.getPending,
    recordResult: pending.recordResult,
    idempotency: createIdempotencyLedger({ dir: IDEM_DIR }),
  });
  const routePromise = guard.executeApproved({
    id: rec.id,
    invokeTool: async (capability, args) => {
      routeInvokes += 1;
      await new Promise((r) => setTimeout(r, 1500));
      return { ok: true, name: capability, result: { wrote: args.path, text: args.text, via: 'operator-route' } };
    },
  });

  const out = await turn;
  assert.equal(exec.calls.filter((c) => c.approved).length, 0);
  const resultText = lastUserMessage(chat.msgs[1]);
  const payload = JSON.parse(resultText.slice('TOOL RESULT (workspace_write): '.length));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'APPROVAL_EXECUTION_RESULT_UNKNOWN');
  assert.equal(payload.pending_id, rec.id);
  assert.doesNotMatch(JSON.stringify(payload), /PENDING_ALREADY_CLAIMED/);
  assert.equal(out.data.failure, null);
  await routePromise;
  assert.equal(routeInvokes, 1);
});

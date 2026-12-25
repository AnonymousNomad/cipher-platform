// THE SEAM'S APPROVAL BRIDGE - the record an ASK opens, and the one path that
// executes an approved record.
//
// WHY THIS FILE EXISTS
// --------------------
// MEASURED 2026-12-05: the harness matrix answered ASK for a write-file call and
// the seam did nothing with it. No record was opened, so the operator had nothing
// to decide, and an approved write could never run. The product already owns the
// approval surface - src/pending.mjs - and its central law is the one the seam was
// missing: the arguments are stored BYTE-EXACT and come from the RECORD, never from
// the operator's approval request.
//
// D0: this is that surface. No second ledger, no second vocabulary.
// D3: the seam never constructs an approval in memory - it builds one from a record.
// D4 (revised): the seam OPENS the record and names it; the operator's existing
//   surface decides it and this module's execute path runs it. The mission does not
//   suspend and does not hang.
//
// WHAT THIS MODULE DOES NOT DO. It does not decide anything, it does not widen who
// may write, and it never runs a workstation capability: a record that does not
// carry the seam's own surface marker is refused by name.

import { sha256Json } from './evidence.mjs';
import { idempotencyKey } from './idempotency.mjs';

export const SEAM_APPROVAL_SCHEMA = 'cipher-harness-seam-approval/1';
export const SEAM_APPROVAL_SURFACE = 'harness-seam';
// THE HARD CEILING FOR ANY APPROVAL WAIT. A wait is always bounded: no caller
// can ask for an unbounded poll of a pending record.
export const APPROVAL_WAIT_MAX_MS = 600000;

// THE ARGUMENTS ARE STORED AS JSON, SO THE HASH THE OPERATOR APPROVES IS THE HASH
// OF WHAT THE LEDGER HOLDS. An in-memory object may carry undefined values that
// JSON drops; hashing the normalised copy means the record and the approval can
// never disagree about what was approved.
function jsonNormalise(value) {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

// THE SUMMARY IS WHAT THE OPERATOR READS. It names the file and the argument keys;
// it never carries the text, which is the thing the record withholds.
function summarise(toolId, args) {
  const parts = [String(toolId)];
  const a = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const named = Array.isArray(a.paths) ? a.paths : (Array.isArray(a.files) ? a.files : (a.path ? [a.path] : []));
  if (named.length) parts.push('file: ' + String(named[0]));
  const keys = Object.keys(a).sort();
  if (keys.length) parts.push('keys: ' + keys.join(','));
  return parts.join(' | ');
}

export function createSeamApprovalBridge({ openPending, getPending, recordResult, idempotency = null, waitTimeoutMs = 120000, waitIntervalMs = 250 } = {}) {
  if (typeof openPending !== 'function') throw new Error('SEAM_APPROVAL_OPEN_REQUIRED');
  if (typeof getPending !== 'function') throw new Error('SEAM_APPROVAL_GET_REQUIRED');
  if (typeof recordResult !== 'function') throw new Error('SEAM_APPROVAL_RESULT_REQUIRED');

  // A REPEATED IDENTICAL ASK INSIDE ONE RUN REUSES THE RECORD THAT IS STILL OPEN.
  // A mission that asks for the same call on every remaining step would otherwise
  // fill the operator's queue with copies of one decision. A record that has been
  // decided is NOT reused: the operator may answer differently the second time.
  const openByRun = new Map();
  const OPEN_INDEX_CAP = 512;

  // THE SHARED GUARD OWNS AT-MOST-ONCE FOR THIS BRIDGE (record result + in-flight
  // set + the durable claim when supplied). One guard for both approval surfaces.
  const guard = createApprovalExecutionGuard({ getPending, recordResult, idempotency });

  // THE BOUNDED WAIT (A.5, 2026-12-19). MEASURED in Phase B attempt 2: a mission
  // that opened a record died on its provider transport timer while the operator's
  // approved execution succeeded out-of-band - two truths that never met. A record
  // now carries a wait that polls the live ledger until it is decided, up to a hard
  // deadline. NEVER A HANG (D4 stands): the wait resolves with the outcome, or with
  // timeout:true, and the caller decides what an unanswered ask means.
  function makeWait(id) {
    return async (opts = {}) => {
      const boundMs = Number(opts && opts.timeoutMs) || waitTimeoutMs;
      const deadline = Date.now() + boundMs;
      for (;;) {
        let rec = null;
        try { rec = getPending(id); } catch { rec = null; }
        // RESOLVE ONLY ON A TERMINAL STATE. MEASURED 2026-12-19: resolving on
        // status !== 'open' fired the instant the operator DECIDED, before the
        // execute had recorded its result - so an approved-and-executed launch
        // folded back as executed:false, the very desync this wait exists to end.
        // The wait now holds until the record is truly decided: denied, or
        // approved WITH its recorded result. Approved-but-still-executing keeps
        // polling; the deadline bounds it, never a hang (D4 stands).
        if (rec && rec.status === 'denied') {
          return { resolved: true, status: 'denied', executed: false, ok: false, result: null, decided_by: rec.decided_by || null, decided_at: rec.decided_at || null };
        }
        if (rec && rec.status === 'approved' && rec.result_at) {
          const ok = !!(rec.result && rec.result.ok === true);
          return { resolved: true, status: 'approved', executed: true, ok, result: rec.result || null, decided_by: rec.decided_by || null, decided_at: rec.decided_at || null };
        }
        if (Date.now() >= deadline) {
          return { resolved: false, timeout: true, status: rec && rec.status ? rec.status : null };
        }
        await new Promise((resolve) => setTimeout(resolve, waitIntervalMs));
      }
    };
  }

  function openForAsk({ tool_id, args, capability_class = null, mission_id = null, run_id = null, tier = null, execution = null, mission_context_sha256 = null, policy_reason = 'APPROVAL_REQUIRED' } = {}) {
    const stored = jsonNormalise(args === undefined ? {} : args);
    const args_sha256 = sha256Json(stored);
    const key = [run_id || '', tool_id || '', args_sha256].join('|');
    const known = openByRun.get(key);
    if (known) {
      const current = getPending(known);
      if (current && current.status === 'open') return { id: known, reused: true, wait: makeWait(known) };
      openByRun.delete(key);
    }
    if (openByRun.size >= OPEN_INDEX_CAP) {
      const oldest = openByRun.keys().next();
      if (!oldest.done) openByRun.delete(oldest.value);
    }
    const rec = openPending({
      kind: 'approval',
      capability: tool_id,
      // BYTE-EXACT. The approved action must run exactly what was proposed.
      args: stored,
      args_sha256,
      args_summary: summarise(tool_id, stored),
      run_id: run_id || null,
      reason: policy_reason,
      context: {
        surface: SEAM_APPROVAL_SURFACE,
        mission_id: mission_id || null,
        tool_id: tool_id || null,
        capability_class: capability_class || null,
        // THE TIER THAT ASKED. The execute route runs the seam that owns the mission,
        // and only the record can say which seam that is.
        tier: tier || null,
        execution: execution || null,
        // THE HASH OF THE MISSION EXECUTION CONTEXT THIS RECORD WAS OPENED UNDER.
        // An executor that resolves a persisted context verifies it against this.
        mission_context_sha256: mission_context_sha256 || null,
      },
    });
    const id = rec && typeof rec.id === 'string' && rec.id ? rec.id : null;
    if (!id) return { error: 'PENDING_OPEN_RETURNED_NO_ID' };
    openByRun.set(key, id);
    return { id, reused: false, wait: makeWait(id) };
  }

  function executeApproved({ id, invokeTool } = {}) {
    return guard.executeApproved({ id, invokeTool, requireSurface: SEAM_APPROVAL_SURFACE });
  }

  return { openForAsk, executeApproved, approvalFor, schema: SEAM_APPROVAL_SCHEMA };
}

// THE BOUNDED, CANCELLABLE WAIT FOR ONE PENDING RECORD (ranked change #5).
//
// MEASURED 2026-12-24 (harness comparison, item 5): a turn that opened an
// approval record ENDED while telling the operator that approving it would
// continue the work - it did not. This wait is the missing bridge: it polls
// the live record without blocking the event loop, stops the moment the record
// is decided, on the caller's abort signal, or at a hard deadline. It NEVER
// waits past APPROVAL_WAIT_MAX_MS, and a missing/invalid bound falls back to
// the default, so no caller can ask for an unbounded wait.
function boundedSleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal && signal.aborted === true) { resolve(); return; }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal && typeof signal.removeEventListener === 'function') {
        try { signal.removeEventListener('abort', onAbort); } catch { /* non-abort signal */ }
      }
      resolve();
    };
    const onAbort = () => finish();
    const timer = setTimeout(finish, Math.max(1, Number(ms) || 1));
    if (signal && typeof signal.addEventListener === 'function') {
      try { signal.addEventListener('abort', onAbort, { once: true }); } catch { /* non-abort signal */ }
    }
  });
}

export async function waitForPendingDecision({ id, getPending, timeoutMs = 120000, intervalMs = 100, signal = null } = {}) {
  if (typeof getPending !== 'function') throw new Error('SEAM_APPROVAL_GET_REQUIRED');
  if (!id) return { resolved: false, timeout: false, aborted: false, error: 'PENDING_ID_REQUIRED', pending_id: null };
  const requested = Number(timeoutMs);
  const boundMs = Number.isFinite(requested) && requested >= 0
    ? Math.min(requested, APPROVAL_WAIT_MAX_MS)
    : Math.min(120000, APPROVAL_WAIT_MAX_MS);
  const pollMs = Math.max(5, Math.min(1000, Number(intervalMs) || 100));
  const deadline = Date.now() + boundMs;
  for (;;) {
    let rec = null;
    try { rec = getPending(id) || null; } catch { rec = null; }
    if (rec && rec.status === 'denied') {
      return {
        resolved: true, timeout: false, aborted: false, status: 'denied',
        executed: false, ok: false, result: null, pending_id: id,
        decided_by: rec.decided_by || null, decided_at: rec.decided_at || null,
      };
    }
    if (rec && rec.status === 'approved') {
      // APPROVED IS A DECISION, NOT NECESSARILY AN EXECUTION. The record may
      // already carry its result (executed by the operator's execute route) or
      // not yet (the caller executes it at most once through the shared guard).
      return {
        resolved: true, timeout: false, aborted: false, status: 'approved',
        executed: Boolean(rec.result_at),
        ok: Boolean(rec.result_at && rec.result && rec.result.ok === true),
        result: rec.result_at ? (rec.result ?? null) : null,
        pending_id: id,
        decided_by: rec.decided_by || null, decided_at: rec.decided_at || null,
      };
    }
    if (rec && (rec.status === 'expired' || rec.status === 'answered')) {
      return {
        resolved: true, timeout: false, aborted: false, status: rec.status,
        executed: false, ok: false, result: null, pending_id: id,
        decided_by: rec.decided_by || null, decided_at: rec.decided_at || null,
      };
    }
    if (signal && signal.aborted === true) {
      return { resolved: false, timeout: false, aborted: true, status: rec && rec.status ? rec.status : null, pending_id: id };
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return { resolved: false, timeout: true, aborted: false, status: rec && rec.status ? rec.status : null, pending_id: id };
    }
    await boundedSleep(Math.min(pollMs, remaining), signal);
  }
}

// THE WAIT FOR THE RESULT OF ANOTHER EXECUTOR (ranked change #5).
//
// A decision wait stops the moment the record is APPROVED. An execution wait
// stops the moment the record carries a RESULT. They are different moments:
// the operator surface decides, then runs, and the run takes real time. A
// caller that waits for a decision when it needs a result returns at once
// with nothing, and a running action is reported as a failure.
export async function waitForPendingResult({ id, getPending, timeoutMs = 60000, intervalMs = 100, signal = null } = {}) {
  if (typeof getPending !== 'function') throw new Error('SEAM_APPROVAL_GET_REQUIRED');
  if (!id) return { resolved: false, timeout: false, aborted: false, error: 'PENDING_ID_REQUIRED', pending_id: null };
  const requested = Number(timeoutMs);
  const boundMs = Number.isFinite(requested) && requested >= 0
    ? Math.min(requested, APPROVAL_WAIT_MAX_MS)
    : Math.min(60000, APPROVAL_WAIT_MAX_MS);
  const pollMs = Math.max(5, Math.min(1000, Number(intervalMs) || 100));
  const deadline = Date.now() + boundMs;
  for (;;) {
    let rec = null;
    try { rec = getPending(id) || null; } catch { rec = null; }
    if (rec && rec.result_at) {
      return {
        resolved: true, timeout: false, aborted: false, status: rec.status || null,
        executed: true,
        ok: Boolean(rec.result && rec.result.ok === true),
        result: rec.result ?? null,
        pending_id: id,
        result_at: rec.result_at,
        result_by: rec.result_by || null,
      };
    }
    if (rec && (rec.status === 'denied' || rec.status === 'expired' || rec.status === 'answered')) {
      return {
        resolved: true, timeout: false, aborted: false, status: rec.status,
        executed: false, ok: false, result: null, pending_id: id,
      };
    }
    if (signal && signal.aborted === true) {
      return { resolved: false, timeout: false, aborted: true, status: rec && rec.status ? rec.status : null, pending_id: id };
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return { resolved: false, timeout: true, aborted: false, status: rec && rec.status ? rec.status : null, pending_id: id };
    }
    await boundedSleep(Math.min(pollMs, remaining), signal);
  }
}
// THE BOUND APPROVAL FOR ONE RECORD. Shared by both approval surfaces: the
// harness seam and the workstation execute route.
export function approvalFor(rec, args_sha256) {
  const context = rec && rec.context && typeof rec.context === 'object' ? rec.context : {};
  return {
    by: rec.decided_by || 'operator',
    pending_id: rec.id,
    tool_id: rec.capability,
    args_sha256,
    mission_id: context.mission_id || null,
    issued_at: rec.decided_at || null,
    mission_context_sha256: context.mission_context_sha256 || null,
  };
}

// THE ONE GUARD BOTH APPROVAL SURFACES USE. A record's status, its recorded
// result, its in-flight slot, its arguments witness and the durable claim are
// checked HERE, once, so the generic route and the harness seam cannot drift.
// A second execution of one durable record is refused with 409.
export function createApprovalExecutionGuard({ getPending, recordResult, idempotency = null } = {}) {
  if (typeof getPending !== 'function') throw new Error('SEAM_APPROVAL_GET_REQUIRED');
  if (typeof recordResult !== 'function') throw new Error('SEAM_APPROVAL_RESULT_REQUIRED');
  // The in-process set answers for two requests that arrive while the first is
  // still running. It is process-level; the durable claim is the cross-process
  // guarantee when an idempotency ledger is supplied.
  const inFlight = new Set();

  async function executeApproved({ id, invokeTool, requireSurface = null, rejectSurface = null } = {}) {
    if (typeof invokeTool !== 'function') return { ok: false, status: 500, error: 'SEAM_APPROVAL_INVOKE_REQUIRED' };
    const rec = getPending(id);
    if (!rec) return { ok: false, status: 404, error: 'PENDING_NOT_FOUND' };
    if (rec.kind !== 'approval' || !rec.capability) return { ok: false, status: 400, error: 'NOT_AN_APPROVAL' };
    const context = rec.context && typeof rec.context === 'object' ? rec.context : {};
    if (requireSurface && context.surface !== requireSurface) return { ok: false, status: 400, error: 'NOT_A_HARNESS_APPROVAL' };
    if (rejectSurface && context.surface === rejectSurface) return { ok: false, status: 400, error: 'NOT_A_WORKSTATION_APPROVAL' };
    if (rec.status !== 'approved') return { ok: false, status: 409, error: 'NOT_APPROVED' };
    if (rec.result_at) return { ok: false, status: 409, error: 'PENDING_ALREADY_EXECUTED' };
    if (inFlight.has(rec.id)) return { ok: false, status: 409, error: 'PENDING_EXECUTION_IN_FLIGHT' };
    if (rec.args === null || rec.args === undefined) return { ok: false, status: 400, error: 'PENDING_ARGS_ABSENT' };
    // THE RECORD'S OWN HASH IS THE WITNESS. If the arguments in the ledger no longer
    // hash to what was proposed, the record was rewritten and nothing may run.
    const args_sha256 = sha256Json(rec.args);
    if (rec.args_sha256 && rec.args_sha256 !== args_sha256) return { ok: false, status: 409, error: 'PENDING_ARGS_CHANGED' };
    const approval = approvalFor(rec, args_sha256);

    // THE DURABLE CLAIM. The in-process set above cannot see another process;
    // the ledger can. A claim refused here means this record already ran
    // somewhere else, and the refusal says so rather than running it twice.
    const claimKey = idempotencyKey({ pendingId: rec.id, toolId: rec.capability, argsSha256: args_sha256 });
    let claimed = false;
    if (idempotency) {
      const claim = idempotency.claim(claimKey, { recordId: rec.id });
      if (!claim.ok) {
        return {
          ok: false,
          status: 409,
          error: 'PENDING_ALREADY_CLAIMED',
          claim_key: claimKey,
          claimed_by: claim.claimed_by ?? null,
          approval,
        };
      }
      claimed = true;
    }

    inFlight.add(rec.id);
    let res;
    try {
      res = await invokeTool(rec.capability, rec.args, { approval });
    } catch (err) {
      // The action never ran, so the claim is a failed preparation, not a
      // result: release it or a retry would be refused forever.
      if (claimed) idempotency.release(claimKey);
      throw err;
    } finally {
      inFlight.delete(rec.id);
    }
    if (claimed) idempotency.complete(claimKey, { resultDigest: sha256Json(res ?? null) });
    let recorded = null;
    let recordError = null;
    try {
      recorded = recordResult(rec.id, res);
    } catch (err) {
      // THE ACTION ALREADY RAN. A ledger that cannot record the outcome must say so
      // rather than turn a real execution into a reported failure.
      recordError = String(err && err.code ? err.code : (err && err.message ? err.message : err));
    }
    return { ok: !!(res && res.ok === true), status: 200, result: res, pending: recorded, approval, record_error: recordError };
  }

  return { executeApproved };
}

// WHAT THE OPERATOR'S SURFACE IS ALLOWED TO SEE. The record's arguments never
// travel to a browser - not in the pending projection, and not in the result of an
// execution. The gate verdict IS included: a refusal that hides which gate refused
// is the flattening this whole surface exists to remove.
export function projectExecution(res) {
  const call = res && typeof res.call === 'object' && res.call ? res.call : {};
  const detail = call.refusal_detail && typeof call.refusal_detail === 'object' ? call.refusal_detail : {};
  return {
    ok: !!(res && res.ok === true),
    tool_id: res && res.tool_id ? res.tool_id : (call.tool_id || null),
    error: res && res.error ? res.error : null,
    policy_decision: call.policy_decision || null,
    policy_reason: call.policy_reason || null,
    policy_overridden: !!(res && res.policy_overridden === true),
    overridden_by: call.overridden_by || null,
    approval_by: call.approval_by || null,
    approval_pending_id: call.approval_pending_id || null,
    approval_scope: call.approval_scope || null,
    result_sha256: call.result_sha256 || null,
    gate: detail.gate || null,
    result: res && res.result !== undefined ? res.result : null,
  };
}

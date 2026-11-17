// PENDING — the suspended state.
//
// WHY THIS EXISTS
// ---------------
// The resident is told it may ask the operator a clarifying question. Today
// it does exactly that: it writes the question into its reply and the turn
// ENDS. There is no pending state, nothing knows a turn is suspended, nothing
// resumes it, and the operator is left guessing whether the system is still
// thinking or has simply stopped. `voice/confidence.mjs` even computes a
// `needs_clarification` flag that nothing consumes.
//
// The same is true of approvals. The authority layer correctly refuses a
// class-1 action without a grant and returns an envelope - but the refusal
// is transient. The action is simply lost. The constellation shell even
// carries approve/deny buttons that are wired to nothing.
//
// This module is the durable, observable answer to both:
//   * kind 'question'  - the resident asked something and is WAITING.
//   * kind 'approval'  - an action is BLOCKED and waiting for the operator.
//
// EVERYTHING IS APPEND-ONLY. The store is a JSONL ledger; a decision appends a
// new line rather than mutating the old one, so the history of what was asked
// and what was decided is itself evidence.

import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { appendJsonl, readJsonl } from './store.mjs';

export const PENDING_SCHEMA = 'cipher.pending/1';
const LEDGER = () => homePath('state', 'pending.jsonl');
const OPEN_CAP = 32;          // at most 32 suspended things at once
const OPEN_TTL_MS = 24 * 60 * 60 * 1000;

const now = () => new Date().toISOString();

function all() {
  return readJsonl(LEDGER(), 500).map((r) => ({ ...r }));
}

/** The newest line for each id wins: the ledger is append-only, so the last
 *  line for an id IS its current state. */
function collapse(rows) {
  const byId = new Map();
  for (const r of rows) byId.set(r.id, r);
  return [...byId.values()];
}

export function listPending({ status = 'open', limit = 50 } = {}) {
  const rows = collapse(all()).filter((r) => (status === 'all' ? true : r.status === status));
  rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return rows.slice(0, limit);
}

export function getPending(id) {
  return collapse(all()).find((r) => r.id === id) || null;
}

/** Is anything waiting on the operator right now? */
export function pendingCount() {
  return collapse(all()).filter((r) => r.status === 'open').length;
}

/**
 * Suspend something and make it visible.
 * kind: 'question' | 'approval'
 */
export function openPending({
  kind = 'question', question = null, capability = null, args = null, args_summary = null,
  run_id = null, options = null, reason = null, envelope = null, context = null,
} = {}) {
  const open = listPending({ status: 'open', limit: OPEN_CAP + 1 });
  if (open.length >= OPEN_CAP) {
    // Refuse to grow without bound. The oldest is expired and reported.
    const oldest = open[open.length - 1];
    appendJsonl(LEDGER(), { ...oldest, status: 'expired', decided_at: now(), reason: 'OPEN_CAP_REACHED' });
  }
  const rec = {
    schema: PENDING_SCHEMA,
    id: 'p_' + crypto.randomUUID(),
    kind,
    status: 'open',
    created_at: now(),
    question: question ?? null,
    capability: capability ?? null,
    // The arguments the APPROVED action will run with. They come from the
    // record, never from the operator's approval request - so approving a
    // pending action cannot smuggle in different arguments.
    args: args ?? null,
    args_summary: args_summary ?? null,
    run_id: run_id ?? null,
    options: options ?? null,
    reason: reason ?? null,
    envelope: envelope ?? null,
    context: context ?? null,
  };
  appendJsonl(LEDGER(), rec);
  return rec;
}

/**
 * Decide a suspended thing.
 * decision: 'approved' | 'denied' | 'answered' | 'expired'
 */
/**
 * Make a value safe to store in the append-only ledger.
 *
 * A capability result can carry anything the runtime produced, including
 * circular references. `JSON.stringify` throws on those, and the ledger is
 * append-only: a record that cannot be written is a decision that cannot be
 * recorded, which is worse than recording a bounded summary.
 *
 * Cycles become "[circular]", functions become "[function]", and depth and
 * breadth are bounded so a large result cannot bloat the ledger.
 */
export function jsonSafe(value, seen = new WeakSet(), depth = 0) {
  if (value === null || value === undefined) return value ?? null;
  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') return value;
  if (t === 'function') return '[function]';
  if (t === 'bigint') return value.toString();
  if (t === 'symbol') return '[symbol]';
  if (depth > 6) return '[depth limit]';
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  if (Array.isArray(value)) {
    const out = value.slice(0, 200).map((v) => jsonSafe(v, seen, depth + 1));
    if (value.length > 200) out.push(`[+${value.length - 200} more]`);
    return out;
  }
  if (value instanceof Error) return { name: value.name, message: value.message };
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = jsonSafe(v, seen, depth + 1);
  }
  return out;
}

export function decidePending(id, { decision, by = 'operator', reason = null, answer = null, result = null } = {}) {
  const current = getPending(id);
  if (!current) { const e = new Error('PENDING_NOT_FOUND'); e.code = 'PENDING_NOT_FOUND'; throw e; }
  if (current.status !== 'open') {
    const e = new Error('PENDING_ALREADY_DECIDED');
    e.code = 'PENDING_ALREADY_DECIDED';
    e.current = current;
    throw e;
  }
  const allowed = ['approved', 'denied', 'answered', 'expired'];
  if (!allowed.includes(decision)) {
    const e = new Error('INVALID_DECISION');
    e.code = 'INVALID_DECISION';
    throw e;
  }
  const rec = {
    ...current,
    status: decision,
    decided_at: now(),
    decided_by: by,
    reason: reason ?? null,
    answer: answer ?? null,
    result: result === null || result === undefined ? null : jsonSafe(result),
  };
  appendJsonl(LEDGER(), rec);
  return rec;
}

/**
 * Record the OUTCOME of an approved action on an already-decided record.
 *
 * The decision and the result are two moments: the operator decides, then the
 * action runs. Recording the result must not try to decide the record a
 * second time - that would be a second decision, and it throws.
 */
export function recordResult(id, result, { by = 'operator' } = {}) {
  const current = getPending(id);
  if (!current) { const e = new Error('PENDING_NOT_FOUND'); e.code = 'PENDING_NOT_FOUND'; throw e; }
  const rec = {
    ...current,
    result: result === null || result === undefined ? null : jsonSafe(result),
    result_at: now(),
    result_by: by,
  };
  appendJsonl(LEDGER(), rec);
  return rec;
}

/** Close a suspended question because the operator answered it in the chat. */
export function resolveByAnswer({ run_id = null, answer, by = 'operator' } = {}) {
  const open = listPending({ status: 'open', limit: OPEN_CAP + 1 })
    .filter((r) => r.kind === 'question' && (!run_id || !r.run_id || r.run_id === run_id));
  const target = open[0];
  if (!target) return null;
  return decidePending(target.id, { decision: 'answered', by, answer });
}

/** Expire anything that has waited too long. Called on read. */
export function expireStale() {
  const cutoff = Date.now() - OPEN_TTL_MS;
  const expired = [];
  for (const r of listPending({ status: 'open', limit: OPEN_CAP + 1 })) {
    const t = Date.parse(r.created_at || '');
    if (Number.isFinite(t) && t < cutoff) {
      appendJsonl(LEDGER(), { ...r, status: 'expired', decided_at: now(), reason: 'TTL_EXPIRED' });
      expired.push(r.id);
    }
  }
  return expired;
}

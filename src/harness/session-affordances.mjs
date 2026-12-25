// THE CONVERSATION AFFORDANCES.
//
// Four mechanisms, and each exists because the alternative is a message that
// goes somewhere the operator did not ask for.
//
//   STEER vs QUEUE. While a turn is running, an incoming message either
//   reaches the running turn (steer) or waits for it to close (queue). A
//   queued message is NEVER delivered early, and a steer is never silently
//   dropped: both are recorded, and the delivery mode is the caller's choice,
//   not a default that happens to suit the harness.
//
//   SIDE CHAT. A conversation that runs alongside. It never touches the main
//   transcript, and that is proved by digest, not by assertion.
//
//   MANUAL COMPACT. Compaction happens when the operator asks for it, and only
//   then. It is REFUSED while a turn is live: compacting the context a running
//   turn is reasoning over is how a model loses the round it was in the middle
//   of.
//
//   FORK. A child session starts from a checkpoint of the parent. The parent is
//   byte-identical afterwards, and the child has its own identity and its own
//   queue.

import { createHash } from 'node:crypto';
import { compactStage1, COMPACTION_SCHEMA } from './compaction.mjs';
import { readHooks, handlersFor } from '../hooks/config.mjs';
import { runHooks } from '../hooks/runner.mjs';

export const AFFORDANCE_SCHEMA = 'cipher-harness-affordance/1';

// A FORK IS A SNAPSHOT (owner decision 2026-12-23, WS-2 item 10). There is no
// select, send-to or resume path for a fork yet, so every surface that reports
// it says snapshot and the unit refuses to continue it.
export const FORK_SNAPSHOT_LABEL = 'snapshot (not continuable)';

export const DELIVERY = Object.freeze({
  IMMEDIATE: 'immediate',
  STEER: 'steer',
  QUEUED: 'queued',
});

export function transcriptDigest(items = []) {
  const h = createHash('sha256');
  for (const item of items) {
    h.update(String(item?.id ?? ''));
    h.update('\u0000');
    h.update(String(item?.text ?? ''));
    h.update('\u0000');
  }
  return h.digest('hex');
}

export function createSession({ id, items = [], checkpoint = null } = {}) {
  if (typeof id !== 'string' || !id) throw new Error('SESSION_ID_REQUIRED');
  return {
    schema: AFFORDANCE_SCHEMA,
    id,
    items: items.map((i) => ({ ...i })),
    live: false,
    queue: [],
    steers: [],
    checkpoint: checkpoint || null,
    receipts: [],
  };
}

export function startTurn(session) {
  if (session.snapshot === true) return { ok: false, reason: 'SNAPSHOT_NOT_CONTINUABLE' };
  if (session.live) return { ok: false, reason: 'TURN_ALREADY_LIVE' };
  session.live = true;
  return { ok: true, reason: null };
}

export function closeTurn(session, { outcome = 'ok' } = {}) {
  session.live = false;
  const delivered = session.queue.slice();
  session.queue = [];
  for (const message of delivered) {
    session.items.push({ id: message.id, kind: 'user', text: message.text, delivered_after_turn: true });
  }
  // A STEER THE TURN NEVER READ IS NOT A STEER. Leftover steers are recorded
  // as NOT_SEEN and cleared, so they cannot leak into the next turn.
  const notSeen = session.steers.slice();
  session.steers = [];
  for (const steer of notSeen) {
    session.receipts.push({ kind: 'STEER_NOT_SEEN', id: steer.id, text: steer.text, outcome });
  }
  session.receipts.push({ kind: 'TURN_CLOSED', outcome, queued_delivered: delivered.length, steers_not_seen: notSeen.length });
  return { ok: true, outcome, delivered, not_seen: notSeen };
}

/**
 * Send a message. `mode` is required while a turn is live: choosing between
 * steering and queueing is the operator's decision, not a harness default.
 */
export function sendMessage(session, { text, mode = null, id = null } = {}) {
  if (typeof text !== 'string' || !text) throw new Error('MESSAGE_TEXT_REQUIRED');
  // A SNAPSHOT CANNOT BE CONTINUED. A fork that looks like a live session but
  // has no continuation path is the exact pretence WS-2 item 10 removes.
  if (session.snapshot === true) {
    return { ok: false, reason: 'SNAPSHOT_NOT_CONTINUABLE', detail: 'A fork is a snapshot of the conversation; it cannot be continued.' };
  }
  const messageId = id || `msg-${session.items.length + session.queue.length + 1}`;

  if (!session.live) {
    session.items.push({ id: messageId, kind: 'user', text });
    session.receipts.push({ kind: 'DELIVERED', delivery: DELIVERY.IMMEDIATE, id: messageId });
    return { ok: true, delivery: DELIVERY.IMMEDIATE, id: messageId };
  }

  if (mode !== DELIVERY.STEER && mode !== DELIVERY.QUEUED) {
    return { ok: false, reason: 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE', id: messageId };
  }

  if (mode === DELIVERY.STEER) {
    session.steers.push({ id: messageId, text });
    session.receipts.push({ kind: 'DELIVERED', delivery: DELIVERY.STEER, id: messageId });
    return { ok: true, delivery: DELIVERY.STEER, id: messageId };
  }

  session.queue.push({ id: messageId, text });
  session.receipts.push({ kind: 'DELIVERED', delivery: DELIVERY.QUEUED, id: messageId });
  return { ok: true, delivery: DELIVERY.QUEUED, id: messageId };
}

/** A conversation beside the main one. The main transcript does not move. */
export function sideChat(session, { text, id = null } = {}) {
  const before = transcriptDigest(session.items);
  const side = {
    schema: AFFORDANCE_SCHEMA,
    id: id || `side-${session.id}`,
    items: [{ id: 'side-1', kind: 'user', text: String(text ?? '') }],
    parent: session.id,
  };
  return {
    side,
    main_digest_before: before,
    main_digest_after: transcriptDigest(session.items),
    main_unchanged: before === transcriptDigest(session.items),
  };
}

/**
 * Compact on request. Refused while a turn is live, and it records a
 * checkpoint so the state before it is recoverable.
 */
export function manualCompact(session, { archiveDir, requestedBy = 'operator', now = () => new Date().toISOString() } = {}) {
  if (session.live) {
    return { ok: false, reason: 'COMPACT_REFUSED_WHILE_A_TURN_IS_LIVE' };
  }
  const before = transcriptDigest(session.items);
  const result = compactStage1({ items: session.items, archiveDir, now });
  session.items = result.items;
  const checkpoint = {
    id: `ckpt-${session.id}-${session.receipts.length + 1}`,
    at: now(),
    transcript_sha256: before,
    archived: result.archived.length,
    archived_bytes: result.archived_bytes,
  };
  session.checkpoint = checkpoint;
  session.receipts.push({ kind: 'MANUAL_COMPACT', requested_by: requestedBy, checkpoint: checkpoint.id, archived: result.archived.length });
  // POSTCOMPACT (ranked change #9). Observation only: it is fired after the
  // fact and never awaited, so no hook can veto or delay a compaction that has
  // already run. A hook that fails is not allowed to affect the result.
  try {
    const handlers = handlersFor(readHooks(), 'PostCompact');
    if (handlers.length) {
      runHooks(handlers, {
        event: 'PostCompact',
        session_id: session.id,
        checkpoint_id: checkpoint.id,
        archived: result.archived.length,
        archived_bytes: result.archived_bytes,
        transcript_sha256_before: before,
        items_after: session.items.length,
        requested_by: requestedBy,
        at: now(),
      }).catch(() => { /* best effort */ });
    }
  } catch { /* hooks are best effort */ }
  return {
    ok: true,
    reason: null,
    checkpoint,
    prefix_unchanged: result.prefix_unchanged,
    archived: result.archived,
    schema: COMPACTION_SCHEMA,
  };
}

/** A child session from a point in the parent. The parent does not change. */
export function forkSession(session, { at = null, id = null } = {}) {
  const before = transcriptDigest(session.items);
  const cut = at === null ? session.items.length : session.items.findIndex((i) => i.id === at) + 1;
  const child = createSession({
    id: id || `${session.id}-fork-${session.items.length}`,
    items: session.items.slice(0, Math.max(0, cut)),
    checkpoint: session.checkpoint,
  });
  // THE CHILD IS A SNAPSHOT, NOT A RESUMABLE SESSION.
  child.snapshot = true;
  child.continuable = false;
  child.label = FORK_SNAPSHOT_LABEL;
  child.kind = 'fork_snapshot';
  return {
    child,
    kind: 'fork_snapshot',
    snapshot: true,
    continuable: false,
    label: FORK_SNAPSHOT_LABEL,
    parent_digest_before: before,
    parent_digest_after: transcriptDigest(session.items),
    parent_unchanged: before === transcriptDigest(session.items),
  };
}

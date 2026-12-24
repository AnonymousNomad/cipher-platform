// THE CONVERSATION AFFORDANCES, WIRED.
//
// src/harness/session-affordances.mjs already implements Steer versus Queue,
// Side Chat, manual Compact and Fork, and it is verified. Nothing called it.
//
// This module binds that unit to the product's REAL chat thread, so the
// affordances act on the conversation the operator actually sees instead of on
// a test fixture.
//
// THE LAWS, AS WIRED:
//
//   1. WHILE A TURN IS LIVE, AN INCOMING MESSAGE MUST CHOOSE. It either
//      reaches the running turn (steer) or waits for it to close (queue). The
//      mode is the operator's call; the platform refuses to guess.
//   2. A QUEUED MESSAGE IS NEVER DELIVERED EARLY. It is delivered when the
//      turn closes, and the delivery is recorded.
//   3. A STEER REACHES THE RUNNING TURN. The resident reads the pending steers
//      between its model calls and puts them into the conversation. A steer
//      that arrives after the turn's last model call is recorded as NOT SEEN,
//      because a steer the model never read is not a steer.
//   4. A SIDE CHAT NEVER TOUCHES THE MAIN TRANSCRIPT, and a FORK NEVER CHANGES
//      ITS PARENT. Both are proved by digest, not by assertion.
//   5. A MANUAL COMPACT IS REFUSED WHILE A TURN IS LIVE. Compacting the
//      context a running turn is reasoning over is how a model loses the round
//      it was in the middle of.

import {
  createSession,
  startTurn,
  closeTurn,
  sendMessage,
  manualCompact,
  forkSession,
  transcriptDigest,
  FORK_SNAPSHOT_LABEL,
  DELIVERY,
  AFFORDANCE_SCHEMA,
} from './session-affordances.mjs';
import { recentChatTurns } from '../session.mjs';
import { homePath } from '../home.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ExecutionTrace, sanitizeTraceValue, withExecutionTraceContext } from '../execution-trace.mjs';
import { normalizeChatMode, DEFAULT_CHAT_MODE, chatModeContext } from '../chat-mode.mjs';
import { providerGate } from '../engine/provider.mjs';
import { residentTurn } from '../resident.mjs';
import { buildMarkFacts } from '../mark.mjs';
import { runWithDelegation } from './delegation-turn.mjs';

export const CONVERSATION_AFFORDANCE_SCHEMA = 'cipher-harness-conversation-affordance/1';

const SESSION_ID = 'main';

let session = createSession({ id: SESSION_ID });

// SIDE CHATS AND FORKS ARE DURABLE, bounded and sanitized. The main chat log
// remains authoritative; these children are additional sessions, not a second
// main transcript. A live turn is NEVER resurrected after a process restart.
const STORE_FILE = () => homePath('state', 'conversation-affordances.json');
const STORE_SCHEMA = 'cipher-conversation-affordance-store/1';
let children = { side_chats: [], forks: [] };

function persist() {
  const record = sanitizeTraceValue({
    schema: STORE_SCHEMA,
    main: { ...session, live: false, owner: null },
    side_chats: children.side_chats.slice(-32),
    forks: children.forks.slice(-32),
  }, { maxDepth: 10, maxCollection: 10000 });
  const file = STORE_FILE();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(record, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function restore() {
  try {
    const saved = JSON.parse(fs.readFileSync(STORE_FILE(), 'utf8'));
    if (!saved || saved.schema !== STORE_SCHEMA) return;
    // RESTORE CHILDREN BEFORE ANY DROP/PERSIST. Persisting the interrupted
    // main state first would overwrite the store with the initial EMPTY child
    // list and destroy saved side chats and forks in the combined state.
    children = {
      side_chats: Array.isArray(saved.side_chats) ? saved.side_chats : [],
      forks: Array.isArray(saved.forks) ? saved.forks : [],
    };
    if (saved.main && typeof saved.main === 'object') {
      session = { ...createSession({ id: SESSION_ID }), ...saved.main, live: false, owner: null };
      // AN INTERRUPT IS NOT A DELIVERY. A dead process's queued messages and
      // steers must never reach a different turn. Drop them and record the loss
      // explicitly instead of carrying them silently into the next session.
      const queued = Array.isArray(session.queue) ? session.queue.length : 0;
      const steers = Array.isArray(session.steers) ? session.steers.length : 0;
      if (queued || steers) {
        session.receipts.push({ kind: 'INTERRUPTED_STATE_DROPPED', queued, steers });
        session.queue = [];
        session.steers = [];
        persist();
      }
    }
  } catch { /* a missing or unreadable store starts empty and stays truthful */ }
}
restore();

// The thread the operator sees, mapped into the affordance session's shape.
// The affordance session mirrors the DURABLE chat log; it is not a second copy
// of the conversation that can drift from it.
function threadItems(limit = 100) {
  const out = [];
  const legacyOccurrences = new Map();
  for (const turn of recentChatTurns(limit)) {
    if (!turn || typeof turn !== 'object') continue;
    const at = String(turn.ts || '');
    const op = String(turn.operator || '');
    const rp = String(turn.reply || '');
    // A position in a bounded read is NOT an identity: after 100 turns every
    // position moves. New records carry a UUID; legacy records get a stable
    // content fingerprint plus an occurrence number for duplicate lines.
    const fingerprint = createHash('sha256').update(JSON.stringify([at, op, rp])).digest('hex');
    const occurrence = (legacyOccurrences.get(fingerprint) || 0) + 1;
    legacyOccurrences.set(fingerprint, occurrence);
    const sourceId = turn.id ? String(turn.id) : 'legacy-' + fingerprint + '-' + occurrence;
    if (op.trim()) out.push({ id: sourceId + '-user', source_id: sourceId, kind: 'user', text: op, at, durable: true });
    if (rp.trim()) out.push({ id: sourceId + '-assistant', source_id: sourceId, kind: 'assistant', text: rp, at, durable: true });
  }
  return out;
}

/** Bring the affordance session back in line with the durable thread. */
function syncFromThread() {
  const latest = threadItems();
  if (!session.checkpoint) {
    session.items = latest;
    return session;
  }
  // A MANUAL COMPACT IS NOT UNDONE BY THE NEXT TURN. Keep the compacted
  // projection and append durable turns by IDENTITY, never by timestamp or by
  // their position in the latest-100 read. Delivery items have no source_id:
  // they describe an unresolved prompt and must never become earlier history.
  // The persisted mirror is sanitized and may truncate long strings. The
  // durable chat is authoritative: rehydrate every retained round that is in
  // the current read instead of restoring its truncated mirror text.
  const latestByIdentity = new Map();
  for (const item of latest) latestByIdentity.set(String(item.source_id) + '\u0000' + item.kind, item);
  const retained = session.items
    .filter((item) => item && (item.source_id || item.conversation_archived))
    .map((item) => item.source_id
      ? (latestByIdentity.get(String(item.source_id) + '\u0000' + item.kind) || item)
      : item);
  const known = new Set();
  for (const item of retained) {
    if (item.source_id) known.add(String(item.source_id));
    if (item.id) known.add(String(item.id));
  }
  // Everything at or before the compacted-through cursor is already
  // represented by the archive/projection. Without this cursor, archived IDs
  // look unknown and are immediately appended again behind the recent rounds.
  const cursor = session.checkpoint.compacted_through_source_id || null;
  let candidates = latest;
  if (cursor) {
    let cursorIndex = -1;
    for (let i = 0; i < latest.length; i += 1) {
      if (String(latest[i].source_id) === String(cursor)) cursorIndex = i;
    }
    // If the cursor has fallen outside the bounded read, every returned
    // record is newer than it. Otherwise only records AFTER it are candidates.
    if (cursorIndex >= 0) candidates = latest.slice(cursorIndex + 1);
  }
  const additions = candidates.filter((item) => !known.has(String(item.source_id)) && !known.has(String(item.id)));
  session.items = [...retained, ...additions];
  return session;
}

export function affordanceState() {
  syncFromThread();
  return {
    schema: CONVERSATION_AFFORDANCE_SCHEMA,
    session_id: session.id,
    live: session.live,
    queued: session.queue.length,
    steers_pending: session.steers.length,
    items: session.items.length,
    transcript_sha256: transcriptDigest(session.items),
    checkpoint: session.checkpoint,
    receipts: session.receipts.slice(-20),
    side_chats: children.side_chats.map((s) => ({
      id: s.id,
      parent: s.parent ?? session.id,
      kind: 'side_chat',
      items: s.items?.length ?? 0,
      model_turns: (s.items || []).filter((item) => item && item.kind === 'assistant').length,
      mode: s.last_turn?.mode ?? s.mode ?? null,
      state: s.last_turn?.state ?? s.state ?? null,
      transcript_sha256: transcriptDigest(s.items || []),
    })),
    // FORK IS A SNAPSHOT (owner decision 2026-12-23). There is no select,
    // send or resume path for a fork yet, so the state projection says so
    // instead of presenting it as a session the operator can continue.
    forks: children.forks.map((s) => ({
      id: s.id,
      parent: s.parent ?? session.id,
      kind: 'fork_snapshot',
      snapshot: true,
      continuable: false,
      label: FORK_SNAPSHOT_LABEL,
      items: s.items?.length ?? 0,
      checkpoint: s.checkpoint ?? null,
      transcript_sha256: transcriptDigest(s.items || []),
    })),
    delivery_modes: [DELIVERY.STEER, DELIVERY.QUEUED],
    default_mode_when_idle: DELIVERY.IMMEDIATE,
  };
}

/**
 * Deliver a message that arrived while a turn may be live.
 *
 * With no turn live the message is delivered immediately and the caller runs
 * the turn. With a turn live the mode is required and the message either
 * steers the running turn or waits for it.
 */
export function deliverForTurn({ text, mode = null } = {}) {
  syncFromThread();
  const result = sendMessage(session, { text, mode });
  persist();
  return { ...result, schema: CONVERSATION_AFFORDANCE_SCHEMA };
}

/**
 * The turn started. It receives a TOKEN, and only the turn holding that token
 * may take the pending steers.
 *
 * Without this, a BACKGROUND turn that happens to run while the operator's chat
 * turn is live would take the operator's steer and deliver it into the wrong
 * conversation. The token is what binds a steer to the turn it was aimed at.
 */
export function beginTurn() {
  syncFromThread();
  const result = startTurn(session);
  const token = 'turn-token-' + (session.receipts.length + 1) + '-' + Date.now();
  session.owner = token;
  persist();
  return { ...result, token };
}

/**
 * The turn closed. Anything queued is delivered now - after the turn, never
 * during it - and the delivery is recorded. Any steer the model never read is
 * recorded as STEER_NOT_SEEN and cleared; the next turn sees none of it.
 */
export function endTurn({ outcome = 'ok', token = null } = {}) {
  // A turn that does not hold the token does not close the session. A stale
  // turn must not close the turn that came after it.
  if (token && session.owner && token !== session.owner) {
    return { ok: false, reason: 'TURN_TOKEN_MISMATCH', outcome, delivered: [] };
  }
  const result = closeTurn(session, { outcome });
  session.owner = null;
  persist();
  return { ...result, delivered: result.delivered || [], steers_not_seen: result.not_seen || [] };
}

/**
 * The steers the running turn has not seen yet.
 *
 * The resident calls this between its model calls. A steer the turn never got
 * to read is returned as pending and reported as NOT SEEN when the turn ends.
 */
export function takePendingSteers(token = null) {
  // ONLY THE OWNING TURN TAKES THE STEERS, AND IT MUST PROVE IT OWNS THEM.
  // A turn with no token - a background goal turn, for instance - receives
  // nothing, so it cannot swallow a steer that was aimed at the operator's
  // chat turn. The rule is strict equality, not a fallback.
  if (!token || session.owner !== token) return [];
  if (!session.steers.length) return [];
  const steers = session.steers.splice(0, session.steers.length);
  persist();
  return steers.map((s) => ({ id: s.id, text: s.text }));
}

/**
 * Steers awaiting the running turn's next read. Leftovers are reported as
 * STEER_NOT_SEEN and cleared when the turn ends, so this is empty between turns.
 */
export function pendingSteers() {
  return session.steers.map((s) => ({ id: s.id, text: s.text }));
}

// THE SAME CERTIFIED-ENGINE ADMISSION THE MAIN TURN PATH USES (router.mjs
// admitCertifiedEngine). A side chat enters the model, so it crosses the same
// gate. A caller-supplied model seam is treated as not applicable exactly as on
// the main path. This is what keeps Side Chat from becoming a gate bypass.
async function admitSideEngine({ chat, trace } = {}) {
  if (typeof chat === 'function') {
    return {
      gate: {
        certified: null,
        provider: 'caller-model-seam',
        build_id_observed: null,
        model_sha256_observed: null,
        model_tie: null,
        reason: 'CALLER_MODEL_SEAM',
      },
      seam: true,
    };
  }
  const gate = await providerGate();
  const gateIncomplete = gate.identity_check_incomplete === true;
  if (!gate.certified) {
    const refusal = {
      intent: 'unrouted',
      state: 'concerned',
      engine_gate: {
        certified: false,
        provider: gate.provider ?? 'covert-engine',
        reason: gate.reason,
        identity_check_incomplete: gateIncomplete,
        detail: gate.admission?.detail ?? gate.detail ?? null,
        admission: gate.admission ?? null,
      },
      failure: {
        kind: gateIncomplete ? 'ENGINE_BUSY' : 'ENGINE_UNAVAILABLE',
        cause: [gateIncomplete
          ? `the certified engine's identity check did not complete (${gate.reason}); nothing was evaluated`
          : `the certified engine gate is not satisfied (${gate.reason})`],
        observed: [gateIncomplete
          ? 'the engine was not judged: the identity check did not finish, so this says nothing about the engine'
          : 'the resident model was not reached; the turn was answered by the engine-down fallback'],
        next: [gateIncomplete ? 'retry the turn' : 'start the certified engine, then retry'],
      },
      reply: gateIncomplete
        ? 'My certified local model did not finish its identity check in time, so I have not asked it anything yet. Nothing was evaluated - retry the turn.'
        : "I can't reach my certified local model right now, so I can only do the concrete things — device state, documents, notes, tasks. Say \"what can you do?\" for the list.",
    };
    return { refusal };
  }
  return { gate };
}

function engineGateReceipt(gate) {
  return {
    certified: gate.certified ?? null,
    provider: gate.provider ?? 'covert-engine',
    build_id: gate.build_id_observed ?? gate.build_id ?? gate.runtime ?? null,
    model_sha256: gate.model_sha256_observed ?? gate.model_sha256 ?? null,
    model_tie: gate.model_tie ?? null,
    reason: gate.reason,
  };
}

/** The side transcript as user/assistant pairs, never the main thread. */
function sideTranscriptPairs(side) {
  const pairs = [];
  for (const item of (side.items || [])) {
    if (!item) continue;
    if (item.kind === 'user') pairs.push({ user: String(item.text ?? ''), assistant: '' });
    else if (item.kind === 'assistant') {
      if (!pairs.length) pairs.push({ user: '', assistant: String(item.text ?? '') });
      else pairs[pairs.length - 1].assistant = String(item.text ?? '');
    }
  }
  return pairs;
}

/**
 * A conversation beside the main one. The main transcript does not move.
 *
 * A side message runs a REAL model turn through the same governed seam as a
 * main turn: the certified-engine gate, the chat-mode narrowing, delegation and
 * the resident. It runs on the side chat's OWN transcript (prior side turns
 * only), never reads or writes the main thread, and returns the same receipt
 * shape as a main turn.
 */
export async function sideChatFor({
  text,
  id = null,
  chatMode = null,
  chat = null,
  projection = null,
  legalTools,
  actor = null,
  record = null,
  maxTools,
  maxTokens,
  timeoutMs,
  turnTimeoutMs,
  thinking,
  identityState = null,
  signal = null,
} = {}) {
  syncFromThread();
  const mainBefore = transcriptDigest(session.items);
  const message = String(text ?? '');
  const sideId = id || `side-${session.id}`;
  let side = children.side_chats.find((s) => s && s.id === sideId);
  if (!side) {
    side = {
      schema: AFFORDANCE_SCHEMA,
      id: sideId,
      parent: session.id,
      kind: 'side_chat',
      items: [],
      live: false,
    };
    children.side_chats.push(side);
    children.side_chats = children.side_chats.slice(-32);
  }
  if (!Array.isArray(side.items)) side.items = [];
  // Prior side turns only: the transcript the model sees is isolated.
  const priorTurns = sideTranscriptPairs(side);
  const userIndex = side.items.filter((item) => item && item.kind === 'user').length + 1;
  side.items.push({ id: `side-${userIndex}-user`, kind: 'user', text: message });
  // The aside is durable as soon as it is spoken; the turn below records the
  // answer into the SAME side transcript. The main transcript is never written.
  persist();

  const mode = normalizeChatMode(chatMode) || DEFAULT_CHAT_MODE;
  const trace = new ExecutionTrace();
  trace.add('turn.started', { status: 'accepted', side_chat: side.id });
  trace.progress('Cipher accepted the side-chat request and is handing it to the resident.', {
    stage: 'request-routing', status: 'running',
  });

  const baseCtx = {
    projection,
    actor,
    record,
    maxTools,
    maxTokens,
    timeoutMs,
    turnTimeoutMs,
    thinking,
    identityState,
    signal,
    executionTrace: trace,
    ...(typeof chat === 'function' ? { chat } : {}),
  };
  const cleaned = {};
  for (const [key, value] of Object.entries(baseCtx)) {
    if (value !== null && value !== undefined) cleaned[key] = value;
  }
  if (Array.isArray(legalTools)) cleaned.legalTools = legalTools;
  const modeCtx = chatModeContext(cleaned, mode);

  let out;
  const admission = await admitSideEngine({ chat, trace });
  if (admission.refusal) {
    out = admission.refusal;
  } else {
    const { gate } = admission;
    try {
      out = await withExecutionTraceContext(trace, () => runWithDelegation({
        raw: message,
        ctx: modeCtx,
        run: (runCtx) => residentTurn(message, {
          ...runCtx,
          // ISOLATED TRANSCRIPT: the resident sees the side conversation only.
          turns: priorTurns,
          // The side exchange never enters the resident's in-memory main history.
          noRemember: true,
        }),
      }));
    } catch (error) {
      out = {
        intent: 'model',
        state: 'concerned',
        reply: '',
        failure: { kind: 'SIDE_TURN_FAILED', cause: String(error?.message ?? error).slice(0, 200) },
      };
    }
    if (out && typeof out === 'object') {
      out = { ...out, mode, engine_gate: engineGateReceipt(gate) };
    }
  }

  const shaped = out && typeof out === 'object' ? out : { intent: 'model', state: 'concerned', reply: String(out ?? '') };
  const replyText = String(shaped.reply ?? '');
  if (replyText.trim()) {
    const assistantIndex = side.items.filter((item) => item && item.kind === 'assistant').length + 1;
    side.items.push({ id: `side-${assistantIndex}-assistant`, kind: 'assistant', text: replyText });
  }
  side.mode = shaped.mode ?? mode;
  side.state = shaped.state ?? null;
  side.last_turn = {
    intent: shaped.intent ?? null,
    state: shaped.state ?? null,
    mode: side.mode,
    engine_gate: shaped.engine_gate ? {
      certified: shaped.engine_gate.certified ?? null,
      provider: shaped.engine_gate.provider ?? null,
      build_id: shaped.engine_gate.build_id ?? shaped.engine_gate.build_id_observed ?? null,
      model_sha256: shaped.engine_gate.model_sha256 ?? shaped.engine_gate.model_sha256_observed ?? null,
      model_tie: shaped.engine_gate.model_tie ?? null,
      reason: shaped.engine_gate.reason ?? null,
      identity_check_incomplete: shaped.engine_gate.identity_check_incomplete === true ? true : undefined,
    } : null,
    failure_kind: shaped.failure?.kind ?? null,
  };
  side.live = false;
  if (!shaped.mark) {
    try { shaped.mark = buildMarkFacts(shaped); } catch { /* a missing mark never fails a turn */ }
  }
  if (trace.status === 'active') {
    trace.add('route.completed', {
      intent: shaped.intent ?? 'unknown',
      state: shaped.state ?? 'unknown',
      hasFailure: Boolean(shaped.failure),
      side_chat: side.id,
    });
    shaped.execution_trace = trace.complete({ status: shaped.failure ? 'completed-with-failure' : 'completed' });
  }
  persist();
  const mainAfter = transcriptDigest(session.items);
  return {
    ...shaped,
    side,
    main_digest_before: mainBefore,
    main_digest_after: mainAfter,
    main_unchanged: mainBefore === mainAfter,
  };
}

/**
 * Compact on request. Refused while a turn is live.
 *
 * The visible durable chat is never rewritten. Older DURABLE rounds move into
 * one lossless JSON archive behind ONE control receipt; the resident receives
 * that receipt and the latest two rounds, which fits its three-pair bound.
 * No model is called and no summary is invented.
 */
function archiveOlderConversation(items, archiveDir, checkpoint) {
  const rounds = [];
  const bySource = new Map();
  const other = [];
  for (const item of items) {
    const durableChat = item && item.source_id && (item.kind === 'user' || item.kind === 'assistant');
    if (!durableChat) {
      other.push(item);
      continue;
    }
    const sourceId = String(item.source_id);
    if (!bySource.has(sourceId)) {
      const round = { source_id: sourceId, items: [] };
      bySource.set(sourceId, round);
      rounds.push(round);
    }
    bySource.get(sourceId).items.push(item);
  }
  if (rounds.length <= 2) return { items, archived: [], latest_source_id: rounds.length ? rounds[rounds.length - 1].source_id : null };
  if (!checkpoint?.id) throw new Error('CONVERSATION_ARCHIVE_CHECKPOINT_REQUIRED');

  const older = rounds.slice(0, -2);
  const recent = rounds.slice(-2);
  const safeCheckpoint = String(checkpoint.id).replace(/[^A-Za-z0-9_.-]/g, '_');
  const filename = safeCheckpoint + '.json';
  const file = path.join(archiveDir, filename);
  const homeRelative = 'state/compaction/chat/' + filename;
  const bytes = older.reduce(
    (sum, round) => sum + round.items.reduce((n, item) => n + Buffer.byteLength(String(item.text ?? ''), 'utf8'), 0),
    0,
  );
  const payload = {
    schema: 'cipher-conversation-archive/1',
    session_id: SESSION_ID,
    checkpoint: checkpoint.id,
    archived_at: checkpoint.at,
    rounds: older,
  };
  fs.mkdirSync(archiveDir, { recursive: true });
  // wx IS A NO-OVERWRITE LAW. A checkpoint collision must fail, never replace
  // the only archived copy of an earlier conversation.
  fs.writeFileSync(file, JSON.stringify(payload, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });

  const receiptPath = 'CIPHER_HOME/' + homeRelative;
  const receipt = {
    id: 'archive-' + checkpoint.id,
    kind: 'control',
    text: 'conversation archived: ' + receiptPath + ' (' + older.length + ' rounds, ' + bytes + ' bytes)',
    archived: true,
    conversation_archived: true,
    bytes_original: bytes,
    rounds: older.length,
    home_relative: homeRelative,
    at: checkpoint.at,
  };
  const archived = [{
    id: checkpoint.id,
    path: file,
    home_relative: homeRelative,
    bytes,
    rounds: older.length,
    source_ids: older.map((round) => round.source_id),
  }];
  return {
    items: [...other, receipt, ...recent.flatMap((round) => round.items)],
    archived,
    latest_source_id: rounds[rounds.length - 1].source_id,
  };
}

export function compactFor({ requestedBy = 'operator' } = {}) {
  syncFromThread();
  const previousCursor = session.checkpoint?.compacted_through_source_id || null;
  const result = manualCompact(session, {
    archiveDir: homePath('state', 'compaction'),
    requestedBy,
  });
  if (result.ok) {
    // compactStage1 marks ordinary items archived:false. A conversation receipt
    // is a CONTROL STATE, so its durable meaning survives later Compacts.
    session.items = session.items.map((item) => item.conversation_archived ? { ...item, archived: true } : item);
    const conversation = archiveOlderConversation(
      session.items,
      homePath('state', 'compaction', 'chat'),
      result.checkpoint,
    );
    session.items = conversation.items;
    result.conversation_archived = conversation.archived;
    result.conversation_archived_count = conversation.archived.length;
    result.conversation_archived_bytes = conversation.archived.reduce((sum, item) => sum + item.bytes, 0);
    result.checkpoint.conversation_archived = result.conversation_archived_count;
    result.checkpoint.conversation_archived_bytes = result.conversation_archived_bytes;
    result.checkpoint.compacted_through_source_id = conversation.archived.length
      ? conversation.archived[conversation.archived.length - 1].source_ids[conversation.archived[conversation.archived.length - 1].source_ids.length - 1]
      : (previousCursor || conversation.latest_source_id || null);
    const receipt = session.receipts.findLast((item) => item.kind === 'MANUAL_COMPACT' && item.checkpoint === result.checkpoint.id);
    if (receipt) {
      receipt.conversation_archived = result.conversation_archived_count;
      receipt.conversation_archived_bytes = result.conversation_archived_bytes;
    }
  }
  persist();
  return result;
}

/** Resolve a relative archive reference only at the model-context boundary. */
function archiveReceiptText(item) {
  if (!item.home_relative) return String(item.text ?? '');
  // Only the basename crosses the persistence boundary. A tampered store
  // cannot turn an archive receipt into a path outside the compaction folder.
  const filename = path.win32.basename(String(item.home_relative));
  const file = homePath('state', 'compaction', 'chat', filename);
  return 'conversation archived: ' + file + ' (' + String(item.rounds ?? '?') + ' rounds, ' + String(item.bytes_original ?? 0) + ' bytes)';
}

/** The compacted conversation the resident actually sees, as user/assistant pairs. */
export function affordanceHistory(limit = 4) {
  syncFromThread();
  const pairs = [];
  const archives = [];
  for (const item of session.items) {
    if (item.kind === 'control' && item.archived) {
      archives.push({
        user: 'Earlier conversation context was archived.',
        assistant: archiveReceiptText(item),
        archived: true,
        kind: 'archive_receipt',
      });
    } else if (item.source_id && item.kind === 'user') {
      pairs.push({ user: String(item.text ?? ''), assistant: '' });
    } else if (item.source_id && item.kind === 'assistant') {
      if (!pairs.length) pairs.push({ user: '', assistant: String(item.text ?? '') });
      else pairs[pairs.length - 1].assistant = String(item.text ?? '');
    }
  }
  const n = Math.max(1, Math.min(20, Number(limit) || 4));
  const archive = archives.length ? archives[archives.length - 1] : null;
  // boundedHistory keeps three pairs. Reserve one for the control receipt and
  // two for the actual recent conversation; do not let the receipt consume a
  // fourth slot that the resident would slice away.
  if (archive && n >= 3) return [archive, ...pairs.slice(-Math.min(2, n - 1))];
  return pairs.slice(-n);
}

/**
 * A snapshot from a point in the parent. The parent does not change.
 *
 * FORK IS A SNAPSHOT (owner decision 2026-12-23): there is no select, send or
 * resume path for a fork yet, so the result and the child say snapshot and the
 * state projection reports it as not continuable.
 */
export function forkFor({ at = null, id = null } = {}) {
  syncFromThread();
  const result = forkSession(session, { at, id });
  result.child.parent = session.id;
  result.child.snapshot = true;
  result.child.continuable = false;
  result.child.label = FORK_SNAPSHOT_LABEL;
  result.child.kind = 'fork_snapshot';
  children.forks.push(result.child);
  children.forks = children.forks.slice(-32);
  persist();
  return {
    ...result,
    kind: 'fork_snapshot',
    snapshot: true,
    continuable: false,
    label: FORK_SNAPSHOT_LABEL,
  };
}

/** Reset for tests. */
export function resetAffordanceSession() {
  session = createSession({ id: SESSION_ID });
  children = { side_chats: [], forks: [] };
  persist();
  return session;
}

export { DELIVERY, AFFORDANCE_SCHEMA };

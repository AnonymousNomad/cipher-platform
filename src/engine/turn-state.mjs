// TRUTH LAYER - the one honest record of whether the model is actually working.
//
// The owner's contract (PROPOSALS.md addendum H, v05, 2026-11-23) is the
// smallest thing that makes a live heart possible:
//
//   a `turn` event on the existing bus//api/events lane with
//   `open|closed`, `phase prefill|decode|null`, `at`, `tokens`, `tps`;
//   `phase/tokens/tps` MUST be null when unpublished;
//   advertise `turns: { live, phase }` on /api/engine.
//
// Everything below exists so that contract cannot lie:
//
//   * A phase is only ever set from a real engine event. There is no timer in
//     this file. A heartbeat that runs on a clock is decoration, not truth.
//   * A turn that never closes is a FAULT, not a green light. The close sits
//     in a finally block at the one choke point every turn passes through.
//   * tokens and tps are receipts of FINISHED model calls. Before the engine
//     reports them they are null - never zero, never a guess.
//   * The state lives in memory only. A daemon restart starts honest
//     (live:false); a persisted turn would be a turn that never happened.
//   * Concurrent turns are counted, not merged: a background goal and the
//     operator's chat are two real turns, and closing one never closes the
//     other.

import { bus } from '../events.mjs';

const VALID_PHASES = new Set(['prefill', 'decode']);

function isoNow() { return new Date().toISOString(); }

// tps is DERIVED from measured numbers only.
//
// The ENGINE's own report wins: it measures decode_ms and tokens_per_sec
// inside the inference loop, where the truth lives. A wall-clock window
// taken around the HTTP call measures CHUNK ARRIVAL, not generation - an
// early build derived 150 tok/s from a 6-token reply that the engine itself
// reported as 27.68 tok/s. So the fallback is used only when the engine
// reports nothing, and it is LABELLED, so the operator always knows which
// number he is looking at.
function round1(n) { return Math.round(n * 10) / 10; }

function derivedTps(tokens, ms) {
  if (!Number.isFinite(tokens) || tokens <= 0) return null;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return round1(tokens / (ms / 1000));
}

export function createTurnState({ publish = () => {} } = {}) {
  // turn_id -> record. More than one entry is a real state: the operator's
  // chat and a background goal can be in flight at the same time.
  const active = new Map();
  let seq = 0;
  let lastClosed = null;

  const primaryActive = () => {
    let best = null;
    for (const r of active.values()) if (!best || r.seq > best.seq) best = r;
    return best;
  };

  // The machine is decoding if ANY live turn is decoding. A background turn
  // that is generating tokens is real work and the face must show it.
  const aggregatePhase = () => {
    let phase = null;
    for (const r of active.values()) {
      if (r.phase === 'decode') return 'decode';
      if (r.phase === 'prefill') phase = 'prefill';
    }
    return phase;
  };

  function emit(event) {
    publish(event);
    return event;
  }

  // OPEN a turn. Every turn the platform answers - HTTP chat, background
  // goal, voice - opens one here and closes it in a finally block.
  function open({ source = 'chat' } = {}) {
    seq += 1;
    const id = `turn-${seq}-${Date.now().toString(36)}`;
    const record = {
      id,
      seq,
      source: String(source || 'chat'),
      opened_at: isoNow(),
      phase: null,
      activity: null,
      tokens: null,
      engine_tps: null,
      ttft_ms: null,
      // The PLATFORM's own time-to-first-chunk, measured from before the
      // request to the first delta that arrives. It answers a different
      // question from the engine's ttft_ms, which is measured inside the
      // inference loop, so both are kept and neither is derived from the
      // other.
      platform_ttft_ms: null,
      // The receipts this turn produced. A turn that ran no governed action
      // has an empty list, which is a measurement and not a zero.
      receipt_ids: [],
      // The reasoning/output/ceiling accounting for this turn. Null until the
      // turn reports it; never a zero standing in for an unmeasured turn.
      ceiling: null,
      decode_ms: 0,
      wall_ms: 0,
      calls: 0,
      model_calls: 0,
    };
    active.set(id, record);
    emit({
      type: 'turn',
      state: 'open',
      phase: null,
      at: record.opened_at,
      tokens: null,
      tps: null,
      tps_source: null,
      ttft_ms: null,
      activity: null,
      turn_id: id,
      source: record.source,
      outcome: null,
      reason: null,
    });
    return id;
  }

  // SET the phase of a live turn. `prefill` = the request is with the engine
  // and no output has arrived. `decode` = output is arriving. null = the turn
  // is live but not currently inside the engine (tools are running).
  function setPhase(phase, turnId = null) {
    const record = turnId ? active.get(turnId) : primaryActive();
    if (!record) return false;
    if (phase !== null && !VALID_PHASES.has(phase)) {
      throw new TypeError(`TURN_PHASE_INVALID: ${String(phase)}`);
    }
    if (record.phase === phase) return true;
    record.phase = phase;
    emit({
      type: 'turn',
      state: 'open',
      phase,
      at: isoNow(),
      tokens: record.tokens,
      tps: null,
      tps_source: null,
      ttft_ms: record.ttft_ms,
      activity: record.activity,
      turn_id: record.id,
      source: record.source,
      outcome: null,
      reason: null,
    });
    return true;
  }

  // WHAT KIND OF WORK IS HAPPENING.
  //
  // The phase says where the engine is (prefill / decode). It does not say
  // whether the model is TALKING to the operator or DOING a task. Those are
  // different things and the operator must be able to tell them apart at a
  // glance: a turn that runs a tool is a TASK turn, even while it is also
  // decoding.
  //
  // 'task' WINS over 'conversation' for the life of the turn: once the model
  // has touched a tool, the turn is a task turn.
  function markActivity(turnId, kind) {
    const record = active.get(turnId);
    if (!record) return false;
    if (kind !== 'task' && kind !== 'conversation') return false;
    if (record.activity === 'task') return true;
    if (record.activity === kind) return true;
    record.activity = kind;
    emit({
      type: 'turn',
      state: 'open',
      phase: record.phase,
      at: isoNow(),
      tokens: record.tokens,
      tps: null,
      tps_source: null,
      ttft_ms: record.ttft_ms,
      activity: record.activity,
      turn_id: record.id,
      source: record.source,
      outcome: null,
      reason: null,
    });
    return true;
  }

  // Tokens are counted ONLY from the engine's own usage report. A stream chunk
  // is not a token, so a chunk count would be a different number wearing the
  // same label.
  function addTokens(turnId, n) {
    const record = active.get(turnId);
    if (!record) return false;
    if (!Number.isFinite(n) || n < 0) return false;
    record.tokens = (record.tokens ?? 0) + n;
    record.calls += 1;
    record.model_calls += 1;
    return true;
  }

  // The engine's OWN measurements for that model call: its decode window, its
  // token rate and its time-to-first-token. They are recorded separately from
  // the wall clock so a rate can always say where it came from.
  function addTiming(turnId, { tps = null, ttftMs = null, platformTtftMs = null, decodeMs = null, wallMs = null } = {}) {
    const record = active.get(turnId);
    if (!record) return false;
    if (Number.isFinite(tps) && tps > 0) record.engine_tps = tps;
    if (Number.isFinite(ttftMs) && ttftMs >= 0 && record.ttft_ms === null) record.ttft_ms = ttftMs;
    // The platform figure is set once, from the FIRST chunk of the turn, and
    // stays null when no chunk ever arrived - never zero, never a guess.
    if (Number.isFinite(platformTtftMs) && platformTtftMs >= 0 && record.platform_ttft_ms === null) {
      record.platform_ttft_ms = platformTtftMs;
    }
    if (Number.isFinite(decodeMs) && decodeMs > 0) record.decode_ms += decodeMs;
    if (Number.isFinite(wallMs) && wallMs > 0) record.wall_ms += wallMs;
    return true;
  }

  // THE REASONING-VOLUME RECEIPT. The turn says how much of its allowance went
  // to thinking and how much to the answer, so the reasoning is never folded
  // away behind a collapsed pill.
  function setCeiling(turnId, receipt) {
    const record = active.get(turnId);
    if (!record) return false;
    if (!receipt || typeof receipt !== 'object') return false;
    record.ceiling = { ...receipt };
    return true;
  }

  // The window in which the engine's output actually arrived.
  function addDecodeMs(turnId, ms) {
    const record = active.get(turnId);
    if (!record) return false;
    if (!Number.isFinite(ms) || ms <= 0) return false;
    record.decode_ms += ms;
    return true;
  }

  // CLOSE a turn. Idempotent: closing a turn that is not open changes
  // nothing and returns null, so a double close cannot invent a second
  // receipt.
  function close(turnId, { outcome = 'ok', reason = null, receiptIds = null } = {}) {
    const record = active.get(turnId);
    if (!record) return null;
    active.delete(turnId);

    // The receipts this turn produced, if the caller collected them. An empty
    // list means the turn ran no governed action; it is never a missing value.
    if (Array.isArray(receiptIds)) {
      record.receipt_ids = receiptIds
        .filter((id) => typeof id === 'string' && id.length > 0)
        .slice(0, 64);
    }
    const resolvedOutcome = outcome ?? 'ok';
    // The turn's terminal code: 0 answered, 1 faulted. `outcome` stays the
    // authoritative string; this is the numeric form a log reader expects.
    const exitCode = resolvedOutcome === 'ok' ? 0 : 1;

    // WHERE THE RATE CAME FROM. The operator can always tell.
    let tps = null;
    let tpsSource = null;
    if (record.calls === 1 && Number.isFinite(record.engine_tps) && record.engine_tps > 0) {
      tps = round1(record.engine_tps);
      tpsSource = 'engine';
    } else if (record.tokens > 0 && record.decode_ms > 0) {
      tps = derivedTps(record.tokens, record.decode_ms);
      tpsSource = 'engine-decode';
    } else if (record.tokens > 0 && record.wall_ms > 0) {
      tps = derivedTps(record.tokens, record.wall_ms);
      tpsSource = 'derived-wall';
    }

    const closed = {
      ...record,
      closed_at: isoNow(),
      outcome: resolvedOutcome,
      reason: reason ?? null,
      exit_code: exitCode,
      tps,
      tps_source: tpsSource,
    };
    lastClosed = closed;
    emit({
      type: 'turn',
      state: 'closed',
      phase: null,
      at: closed.closed_at,
      tokens: closed.tokens,
      tps,
      tps_source: tpsSource,
      ttft_ms: closed.ttft_ms,
      activity: closed.activity,
      turn_id: record.id,
      source: record.source,
      outcome: closed.outcome,
      reason: closed.reason,
    });
    return closed;
  }

  // The snapshot is what /api/turn returns and what rides in the SSE hello.
  // `live` is always present, so a reader never has to guess whether the
  // numbers beside it belong to a running turn or to the last finished one.
  function snapshot() {
    const live = active.size > 0;
    const primary = primaryActive();
    if (live) {
      return {
        live: true,
        phase: aggregatePhase(),
        activity: primary?.activity ?? null,
        tokens: primary?.tokens ?? null,
        tps: null,
        tps_source: null,
        ttft_ms: primary?.ttft_ms ?? null,
        platform_ttft_ms: primary?.platform_ttft_ms ?? null,
        receipt_ids: primary?.receipt_ids ?? [],
        ceiling: primary?.ceiling ?? null,
        exit_code: null,
        opened_at: primary?.opened_at ?? null,
        closed_at: null,
        source: primary?.source ?? null,
        turn_id: primary?.id ?? null,
        outcome: null,
        reason: null,
        active_turns: active.size,
        model_calls: primary?.model_calls ?? 0,
      };
    }
    const last = lastClosed;
    return {
      live: false,
      phase: null,
      activity: last?.activity ?? null,
      tokens: last?.tokens ?? null,
      tps: last?.tps ?? null,
      tps_source: last?.tps_source ?? null,
      ttft_ms: last?.ttft_ms ?? null,
      platform_ttft_ms: last?.platform_ttft_ms ?? null,
      receipt_ids: last?.receipt_ids ?? [],
      ceiling: last?.ceiling ?? null,
      exit_code: last?.exit_code ?? null,
      opened_at: last?.opened_at ?? null,
      closed_at: last?.closed_at ?? null,
      source: last?.source ?? null,
      turn_id: last?.id ?? null,
      outcome: last?.outcome ?? null,
      reason: last?.reason ?? null,
      active_turns: 0,
      model_calls: last?.model_calls ?? 0,
    };
  }

  return {
    open,
    setPhase,
    markActivity,
    addTokens,
    addTiming,
    setCeiling,
    addDecodeMs,
    close,
    snapshot,
    activeCount: () => active.size,
  };
}

// The daemon-wide singleton. In memory only: a restart starts honest.
export const turnState = createTurnState({ publish: (event) => bus.publish(event) });

export default turnState;

// VOICE TURN RECEIPTS - durable evidence and the latest receipt for the readout.
//
// src/voice/turn.mjs builds a per-stage receipt; this module writes it through
// the product's own evidence ledger (evidence.record) and keeps the latest one
// available to LIVE status and the terminal command. A stage that did not run
// keeps ms:null and its reason - the projection never invents a timing.

import * as evidence from '../evidence.mjs';

export const VOICE_RECEIPT_KIND = 'voice_turn';

let _latest = null;

export function voiceReceiptProjection(receipt) {
  const r = receipt && typeof receipt === 'object' ? receipt : {};
  return {
    schema: r.schema ?? null,
    ok: r.ok === true,
    error: r.error ?? null,
    detail: r.detail ?? null,
    total_ms: typeof r.total_ms === 'number' ? r.total_ms : null,
    input_source: r.input_source ?? null,
    microphone_opened: r.microphone_opened === true,
    pipeline: r.pipeline ?? null,
    stages: Array.isArray(r.stages) ? r.stages.map((s) => ({ ...s })) : [],
  };
}

function projectionFromEntry(entry) {
  return {
    schema: entry.schema ?? null,
    at: entry.ts ?? null,
    evidence_id: entry.id ?? null,
    ok: entry.ok === true,
    error: entry.error ?? null,
    detail: entry.detail ?? null,
    total_ms: typeof entry.total_ms === 'number' ? entry.total_ms : null,
    input_source: entry.input_source ?? null,
    microphone_opened: entry.microphone_opened === true,
    pipeline: entry.pipeline ?? null,
    stages: Array.isArray(entry.stages) ? entry.stages.map((s) => ({ ...s })) : [],
  };
}

// Write the receipt through the product's evidence record and remember it as
// the latest turn. A ledger write fault does not crash the spoken turn; the
// in-memory latest still carries the receipt it was given.
export function recordVoiceReceipt(receipt) {
  const projection = voiceReceiptProjection(receipt);
  let entry = null;
  try { entry = evidence.record(VOICE_RECEIPT_KIND, projection); } catch { entry = null; }
  _latest = {
    ...projection,
    at: entry?.ts ?? new Date().toISOString(),
    evidence_id: entry?.id ?? null,
  };
  return _latest;
}

// The latest voice-turn receipt: the in-memory one when a turn ran in this
// process, otherwise the newest voice_turn ledger entry. null when none exists.
export function latestVoiceReceipt() {
  if (_latest) return _latest;
  try {
    const entries = evidence.recentEvidence(400).filter((e) => e && e.kind === VOICE_RECEIPT_KIND);
    if (!entries.length) return null;
    return projectionFromEntry(entries[entries.length - 1]);
  } catch {
    return null;
  }
}

// Test seam: forget the in-memory latest so the ledger fallback can be probed.
export function resetLatestVoiceReceipt() {
  _latest = null;
}

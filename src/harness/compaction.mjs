// TWO-STAGE LOSS-AWARE COMPACTION.
//
// Stage 1 archives oversized TOOL OUTPUTS to local files and leaves a one-line
// path receipt in their place. It is loss-aware because the bytes are never
// destroyed, only moved, and the receipt says exactly where they went.
//
// Four things are never touched:
//   - the prefix, so the cache survives;
//   - the latest five tool rounds, because that is what the model is working on;
//   - every error result, because an error is evidence;
//   - control states, because they are the harness's own bookkeeping.
//
// NO MODEL CALL. This function takes no model, calls none, and performs only
// file writes. A compaction that asks a model to summarise is a different
// mechanism with a different failure mode, and it is not this one.
//
// Stage 2 is arithmetic: a quarter of the window is reserved for output, and a
// checkpoint is taken at 95% of what remains.
//
// WS-10 GUARANTEES:
//   - a durable lock (start -> summary -> end) is written to the journal and
//     released last; an unmatched lock blocks every compaction entry point;
//   - tool-call/result pairing is validated BEFORE any range replacement or
//     trim, so an operation can never split a call from its result.

import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { appendCompactionEvent, compactionLockState } from '../journal.mjs';

export const COMPACTION_SCHEMA = 'cipher-harness-compaction/1';
export const ARCHIVE_THRESHOLD_BYTES = 256 * 1024;
export const PROTECTED_TOOL_ROUNDS = 5;
export const OUTPUT_RESERVE_FRACTION = 0.25;
export const CHECKPOINT_FRACTION = 0.95;

const PROTECTED_KINDS = new Set(['prefix', 'error', 'control']);

/* ---------------- durable compaction lock ---------------- */

/** Read-only view of the durable compaction lock from the journal. */
export function compactionLockStatus() {
  return compactionLockState();
}

/** Throw COMPACTION_LOCKED when an unmatched start exists in the journal. */
export function assertCompactionUnlocked() {
  const status = compactionLockStatus();
  if (status.locked) {
    const error = new Error('COMPACTION_LOCKED: unmatched compaction lock ' + status.compaction_id + ' started at ' + status.started_at);
    error.code = 'COMPACTION_LOCKED';
    error.lock = status;
    throw error;
  }
  return status;
}

/**
 * Run one compaction transaction under the durable lock.
 *
 * start is appended before the work; summary is appended from the work; end is
 * appended LAST, after the caller's replacement/callback has completed. A
 * crash or thrown failure in the middle leaves the start/summary without an
 * end, which is a detectable orphan that blocks the next compaction.
 */
export function withCompactionLock({ id = null, now = () => new Date().toISOString(), run } = {}) {
  if (typeof run !== 'function') throw new Error('COMPACTION_RUN_REQUIRED');
  assertCompactionUnlocked();
  const compactionId = id || ('compaction-' + randomUUID());
  appendCompactionEvent({ event: 'compaction/start', compaction_id: compactionId, at: now() });
  let summaryRecorded = false;
  const recordSummary = (data = {}) => {
    summaryRecorded = true;
    return appendCompactionEvent({ event: 'compaction/summary', compaction_id: compactionId, at: now(), ...data });
  };
  const result = run({ id: compactionId, recordSummary });
  if (!summaryRecorded) recordSummary({});
  appendCompactionEvent({ event: 'compaction/end', compaction_id: compactionId, at: now(), released: true });
  return result;
}

/* ---------------- tool-call/result pairing ---------------- */

const TOOL_CALL_PATTERNS = [
  /<(?:\u200b)?tool_call\s*>/i,
  /<(?:\u200b)?function(?:\s+name=|=)/i,
  /\{\s*"tool"\s*:\s*"[A-Za-z0-9_.-]+"\s*,\s*"args"\s*:/,
];

/** True when a message/reply text carries an explicit tool call. */
export function isToolCallText(text) {
  const value = String(text ?? '');
  return TOOL_CALL_PATTERNS.some((pattern) => pattern.test(value));
}

/** The pairing role of an item: tool call, tool result, or neither. */
export function toolPairRole(item) {
  if (!item || typeof item !== 'object') return null;
  const kind = String(item.kind ?? '');
  const text = String(item.text ?? item.content ?? '');
  if (kind === 'tool_call') return 'tool_call';
  if (kind === 'tool_output' || kind === 'error' || kind === 'tool_result') return 'tool_result';
  if (kind === 'prefix' || kind === 'control') return null;
  if (/^TOOL RESULT \(/.test(text)) return 'tool_result';
  if (isToolCallText(text)) return 'tool_call';
  return null;
}

function explicitCallId(item) {
  const id = item?.tool_call_id ?? item?.call_id ?? null;
  return id == null || id === '' ? null : String(id);
}

/**
 * Report the tool calls without a result and the results without a call.
 * Legacy histories that already contain an unpaired item are reported, not
 * silently rewritten.
 */
export function validateToolPairing(items = []) {
  const list = Array.isArray(items) ? items : [];
  const orphans = [];
  const orphanCalls = [];
  const orphanResults = [];
  const openPositional = [];
  const callsById = new Map();

  for (let index = 0; index < list.length; index += 1) {
    const item = list[index];
    const role = toolPairRole(item);
    if (!role) continue;
    if (role === 'tool_call') {
      const callId = explicitCallId(item);
      const entry = { item, index, callId };
      if (callId !== null) callsById.set(callId, entry);
      else openPositional.push(entry);
      continue;
    }
    const resultCallId = explicitCallId(item);
    let matched = null;
    if (resultCallId !== null) {
      matched = callsById.get(resultCallId) || null;
      if (matched) callsById.delete(resultCallId);
    } else if (openPositional.length) {
      matched = openPositional.shift();
    }
    if (!matched) {
      const orphan = { kind: 'tool_result', id: item?.id ?? null, index };
      orphans.push(orphan);
      orphanResults.push(orphan.id !== null ? orphan.id : 'index-' + index);
    }
  }
  for (const open of openPositional) {
    const orphan = { kind: 'tool_call', id: open.item?.id ?? null, index: open.index };
    orphans.push(orphan);
    orphanCalls.push(orphan.id !== null ? orphan.id : 'index-' + open.index);
  }
  for (const open of callsById.values()) {
    const orphan = { kind: 'tool_call', id: open.item?.id ?? null, index: open.index };
    orphans.push(orphan);
    orphanCalls.push(orphan.id !== null ? orphan.id : 'index-' + open.index);
  }
  orphans.sort((a, b) => a.index - b.index);
  return { ok: orphans.length === 0, orphans, orphan_calls: orphanCalls, orphan_results: orphanResults };
}

function orphanKey(orphan) {
  return String(orphan.kind) + ':' + (orphan.id !== null && orphan.id !== undefined ? String(orphan.id) : 'index-' + orphan.index);
}

/**
 * Validate a proposed history change BEFORE it is applied: refuse any change
 * that introduces an orphan tool call or an orphan tool result. Orphans that
 * were already present in the legacy input are not newly created by this
 * operation and do not block an unrelated change.
 */
export function validateToolPairingChange(beforeItems = [], afterItems = []) {
  const before = validateToolPairing(beforeItems);
  const after = validateToolPairing(afterItems);
  const baseline = new Set(before.orphans.map(orphanKey));
  const introduced = after.orphans.filter((orphan) => !baseline.has(orphanKey(orphan)));
  if (introduced.length) {
    const error = new Error(
      'COMPACTION_TOOL_PAIRING_ORPHAN: operation would leave ' +
      introduced.map((o) => o.kind + ' ' + String(o.id ?? 'index-' + o.index)).join(', '),
    );
    error.code = 'COMPACTION_TOOL_PAIRING_ORPHAN';
    error.orphans = introduced;
    throw error;
  }
  return { ...after, introduced: [] };
}

/**
 * Replace a range of items after validating the derived history. The derived
 * list is validated BEFORE it is returned; nothing is mutated.
 */
export function replaceItemRange(items = [], { start, end, replacement = [] } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > list.length) {
    const error = new Error('COMPACTION_RANGE_INVALID');
    error.code = 'COMPACTION_RANGE_INVALID';
    throw error;
  }
  const derived = [...list.slice(0, start), ...(Array.isArray(replacement) ? replacement : []), ...list.slice(end)];
  validateToolPairingChange(list, derived);
  return derived;
}

/** Trim items by index after validating the derived history. Never mutates. */
export function trimItems(items = [], indexes = []) {
  const list = Array.isArray(items) ? items : [];
  const remove = indexes instanceof Set ? indexes : new Set(Array.isArray(indexes) ? indexes : []);
  for (const index of remove) {
    if (!Number.isInteger(index) || index < 0 || index >= list.length) {
      const error = new Error('COMPACTION_RANGE_INVALID');
      error.code = 'COMPACTION_RANGE_INVALID';
      throw error;
    }
  }
  const derived = list.filter((_, index) => !remove.has(index));
  validateToolPairingChange(list, derived);
  return derived;
}

/* ---------------- stage 1 ---------------- */

/** The one protection predicate: which kinds and rounds compaction never touches. */
export function isProtectedItem(item, protectedRoundSet = new Set()) {
  return PROTECTED_KINDS.has(item?.kind) || protectedRoundSet.has(item?.round);
}

/** Archive filenames come from ids, so an id can never escape the archive directory. */
export function sanitizeArchiveId(id) {
  const raw = String(id ?? '').trim();
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_');
  return (cleaned || 'tool-output').slice(0, 120);
}

/** The digest of the prefix alone - the thing that must not change. */
export function prefixDigest(items = []) {
  const h = createHash('sha256');
  for (const item of items) {
    if (item && item.kind === 'prefix') {
      h.update(String(item.id || ''));
      h.update('\u0000');
      h.update(String(item.text ?? ''));
      h.update('\u0000');
    }
  }
  return h.digest('hex');
}

/** The round numbers that are still in play: the latest N tool rounds. */
export function protectedRounds(items = [], count = PROTECTED_TOOL_ROUNDS) {
  const rounds = [...new Set(items.filter((i) => i && i.kind === 'tool_output' && Number.isFinite(i.round)).map((i) => i.round))];
  rounds.sort((a, b) => a - b);
  // A COUNT OF 0 PROTECTS NO ROUND. slice(-0) is slice(0), which returns every
  // round and silently inverts the caller's intent (nothing could be trimmed).
  const n = Number.isFinite(count) ? Math.floor(count) : PROTECTED_TOOL_ROUNDS;
  if (n <= 0) return new Set();
  return new Set(rounds.slice(-n));
}

function compactStage1Core({
  items = [],
  archiveDir,
  thresholdBytes = ARCHIVE_THRESHOLD_BYTES,
  protectedRoundCount = PROTECTED_TOOL_ROUNDS,
  writeFile = (file, text) => fs.writeFileSync(file, text, { encoding: 'utf8', flag: 'wx' }),
  now = () => new Date().toISOString(),
} = {}) {
  if (typeof archiveDir !== 'string' || !archiveDir) throw new Error('COMPACTION_ARCHIVE_DIR_REQUIRED');

  const before = prefixDigest(items);
  const protectedRoundSet = protectedRounds(items, protectedRoundCount);
  const out = [];
  const archived = [];

  for (const item of items) {
    const text = String(item?.text ?? '');
    const bytes = Buffer.byteLength(text, 'utf8');
    const isToolOutput = item?.kind === 'tool_output';
    const isProtected = isProtectedItem(item, protectedRoundSet);

    if (isToolOutput && !isProtected && bytes > thresholdBytes) {
      const safeId = sanitizeArchiveId(item.id || 'tool-output');
      let file = path.join(archiveDir, `${safeId}.txt`);
      let attempt = 1;
      // A writer that refuses EVERY name must not spin forever: the archive is a
      // receipt, and a receipt that can never land is a named failure.
      const ATTEMPT_CAP = 50;
      for (;;) {
        try {
          writeFile(file, text);
          break;
        } catch (error) {
          // Exclusive create: a later turn never overwrites an earlier archive.
          if (!error || error.code !== 'EEXIST') throw error;
          attempt += 1;
          if (attempt > ATTEMPT_CAP) {
            const exhausted = new Error('COMPACTION_ARCHIVE_NAME_EXHAUSTED');
            exhausted.code = 'COMPACTION_ARCHIVE_NAME_EXHAUSTED';
            throw exhausted;
          }
          file = path.join(archiveDir, `${safeId}-${attempt}.txt`);
        }
      }
      // ONE LINE. A receipt that wraps is a receipt the model cannot parse.
      const receipt = `tool output archived: ${file} (${bytes} bytes)`;
      if (receipt.includes('\n')) throw new Error('COMPACTION_RECEIPT_NOT_ONE_LINE');
      out.push({ ...item, text: receipt, archived: true, bytes_original: bytes });
      archived.push({ id: item?.id ?? null, round: item?.round ?? null, path: file, bytes, at: now() });
      continue;
    }
    out.push({ ...item, archived: false });
  }

  const after = prefixDigest(out);
  return {
    schema: COMPACTION_SCHEMA,
    items: out,
    archived,
    archived_bytes: archived.reduce((sum, a) => sum + a.bytes, 0),
    prefix_sha256_before: before,
    prefix_sha256_after: after,
    prefix_unchanged: before === after,
    model_calls: 0,
  };
}

/**
 * Stage 1. Archive oversized tool outputs behind a one-line path receipt.
 *
 * Returns the rewritten items, what was archived, and proof that the prefix
 * did not move. Runs under the durable lock and blocks on an unmatched lock.
 */
export function compactStage1(args = {}) {
  if (typeof args.archiveDir !== 'string' || !args.archiveDir) throw new Error('COMPACTION_ARCHIVE_DIR_REQUIRED');
  return withCompactionLock({
    id: args.compactionId || null,
    now: args.now,
    run: ({ recordSummary }) => {
      const result = compactStage1Core(args);
      recordSummary({
        stage: 'stage1',
        archived: result.archived.length,
        archived_bytes: result.archived_bytes,
        prefix_unchanged: result.prefix_unchanged,
        model_calls: 0,
        archive_paths: result.archived.map((a) => a.path),
      });
      return result;
    },
  });
}

/**
 * Internal stage-1 core for a caller that ALREADY holds the durable lock (the
 * resident adapter). Not a standalone entry point: it does not check or record
 * the lock.
 */
export function compactStage1WithinLock(args = {}) {
  if (typeof args.archiveDir !== 'string' || !args.archiveDir) throw new Error('COMPACTION_ARCHIVE_DIR_REQUIRED');
  return compactStage1Core(args);
}

/**
 * Stage 2. Reserve a quarter of the window for output, and checkpoint at 95%
 * of what remains.
 */
export function compactionBudget({
  windowTokens,
  outputReserveFraction = OUTPUT_RESERVE_FRACTION,
  checkpointFraction = CHECKPOINT_FRACTION,
} = {}) {
  const w = Number(windowTokens);
  if (!Number.isFinite(w) || w <= 0) throw new Error('COMPACTION_WINDOW_REQUIRED');
  const outputReserveTokens = Math.floor(w * outputReserveFraction);
  const usableTokens = w - outputReserveTokens;
  const checkpointAtTokens = Math.floor(usableTokens * checkpointFraction);
  return { windowTokens: w, outputReserveTokens, usableTokens, checkpointAtTokens };
}

export function shouldCheckpoint({ usedTokens, budget }) {
  const used = Number(usedTokens);
  if (!Number.isFinite(used) || !budget) return false;
  return used >= budget.checkpointAtTokens;
}

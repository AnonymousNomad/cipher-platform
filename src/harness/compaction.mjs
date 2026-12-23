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

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const COMPACTION_SCHEMA = 'cipher-harness-compaction/1';
export const ARCHIVE_THRESHOLD_BYTES = 256 * 1024;
export const PROTECTED_TOOL_ROUNDS = 5;
export const OUTPUT_RESERVE_FRACTION = 0.25;
export const CHECKPOINT_FRACTION = 0.95;

const PROTECTED_KINDS = new Set(['prefix', 'error', 'control']);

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

/**
 * Stage 1. Archive oversized tool outputs behind a one-line path receipt.
 *
 * Returns the rewritten items, what was archived, and proof that the prefix
 * did not move.
 */
export function compactStage1({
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
      for (;;) {
        try {
          writeFile(file, text);
          break;
        } catch (error) {
          // Exclusive create: a later turn never overwrites an earlier archive.
          if (!error || error.code !== 'EEXIST') throw error;
          attempt += 1;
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

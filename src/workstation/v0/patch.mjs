// EXACT-CONTEXT PATCHING.
//
// WHY THIS EXISTS
// ---------------
// Until now the only way to change a file was `fs_write`, which REPLACES the
// whole file. That is the single largest hazard in the platform: a model that
// has not fully understood a file can destroy it, and nothing in the system
// notices. A patch changes exactly the bytes it names, refuses to guess, and
// hands back a diff so a human (or the operator) can see what changed.
//
// THE LAWS
// --------
// 1. EXACT MATCH OR NOTHING. The search text must appear verbatim. There is
//    no fuzzy matching, no whitespace tolerance, no "close enough". If the
//    text is not there, the patch fails.
// 2. UNAMBIGUOUS OR NOTHING. If the search text appears more than once and
//    the caller did not ask for all of them, the patch fails and says how
//    many there were. Silently editing the first match is how a model
//    corrupts a file.
// 3. ALL OR NOTHING. Every edit is checked before a single byte is written.
//    One bad hunk means no write at all.
// 4. THE FILE MUST NOT HAVE MOVED. If the caller passes the sha256 it read,
//    and the file has changed since, the patch refuses. This is what stops a
//    stale plan from overwriting newer work.
// 5. ATOMIC. Written to a temp file and renamed, exactly like fs_write.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { resolveInside } from './fs.mjs';

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function mkErr(code, extra = {}) {
  const e = new Error(code);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let n = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1) { n += 1; i = haystack.indexOf(needle, i + needle.length); }
  return n;
}

/**
 * Apply a list of exact-context edits to one file.
 * edits: [{ find, replace, all?: boolean, count?: number }]
 * expected_sha256: the hash of the file as the caller last read it
 * dryRun: compute and return the diff without writing anything
 */
export function applyEdits({ roots, path: target, edits, expected_sha256 = null, dryRun = false } = {}) {
  if (!Array.isArray(edits) || !edits.length) throw mkErr('EDITS_REQUIRED');
  const file = resolveInside(roots, target);
  if (!fs.existsSync(file)) throw mkErr('FILE_NOT_FOUND', { path: file });
  const st = fs.statSync(file);
  if (!st.isFile()) throw mkErr('NOT_A_FILE', { path: file });
  if (st.size > MAX_FILE_BYTES) throw mkErr('FILE_TOO_LARGE', { path: file, bytes: st.size });

  const original = fs.readFileSync(file);
  const before_sha256 = sha256(original);

  // LAW 4: the file must not have moved since the caller read it.
  if (expected_sha256 && String(expected_sha256).toLowerCase() !== before_sha256) {
    throw mkErr('FILE_CHANGED_SINCE_READ', {
      path: file,
      expected_sha256: String(expected_sha256).toLowerCase(),
      observed_sha256: before_sha256,
      note: 'the file changed after it was read; re-read it before patching',
    });
  }

  let text = original.toString('utf8');
  const applied = [];

  for (const [i, edit] of edits.entries()) {
    const find = edit?.find;
    const replace = edit?.replace ?? '';
    if (typeof find !== 'string' || !find.length) throw mkErr('FIND_REQUIRED', { edit_index: i });
    if (typeof replace !== 'string') throw mkErr('REPLACE_MUST_BE_STRING', { edit_index: i });

    const occurrences = countOccurrences(text, find);
    if (occurrences === 0) {
      throw mkErr('FIND_NOT_FOUND', { edit_index: i, occurrences: 0, path: file });
    }
    if (typeof edit.count === 'number' && edit.count !== occurrences) {
      throw mkErr('COUNT_MISMATCH', { edit_index: i, expected: edit.count, observed: occurrences, path: file });
    }
    if (occurrences > 1 && edit.all !== true) {
      throw mkErr('FIND_AMBIGUOUS', {
        edit_index: i, occurrences, path: file,
        note: 'the search text appears more than once; pass all:true or a longer unique context',
      });
    }
    const next = edit.all === true ? text.split(find).join(replace) : text.replace(find, replace);
    applied.push({
      edit_index: i,
      occurrences,
      replaced_bytes: find.length,
      inserted_bytes: replace.length,
      before_sha256: sha256(Buffer.from(text, 'utf8')),
      after_sha256: sha256(Buffer.from(next, 'utf8')),
    });
    text = next;
  }

  const after_sha256 = sha256(Buffer.from(text, 'utf8'));
  const diff = unifiedDiff(original.toString('utf8'), text, file);

  if (!dryRun && text !== original.toString('utf8')) {
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, file);
  }

  return {
    ok: true,
    path: file,
    dry_run: Boolean(dryRun),
    changed: text !== original.toString('utf8'),
    edits: applied,
    before_sha256,
    after_sha256,
    bytes_before: original.length,
    bytes_after: Buffer.byteLength(text, 'utf8'),
    diff,
    diff_lines: diff.split('\n').length,
  };
}

/** A minimal line diff. Enough to show a human exactly what moved. */
export function diffLines(a, b) {
  const A = a.split('\n');
  const B = b.split('\n');
  // LCS by DP, bounded: beyond this we fall back to a whole-file replacement
  // rather than spend a minute computing a pretty diff.
  if (A.length * B.length > 4_000_000) {
    return [
      ...A.map((l) => ({ t: '-', l })),
      ...B.map((l) => ({ t: '+', l })),
    ];
  }
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ t: ' ', l: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: '-', l: A[i] }); i++; }
    else { out.push({ t: '+', l: B[j] }); j++; }
  }
  while (i < n) { out.push({ t: '-', l: A[i] }); i++; }
  while (j < m) { out.push({ t: '+', l: B[j] }); j++; }
  return out;
}

/** Unified diff with three lines of context, git-style. */
export function unifiedDiff(before, after, fileLabel = 'file') {
  const ops = diffLines(before, after);
  if (!ops.some((o) => o.t !== ' ')) return '';
  const out = [`--- a/${fileLabel}`, `+++ b/${fileLabel}`];
  const ctx = 3;
  let i = 0;
  while (i < ops.length) {
    if (ops[i].t === ' ') { i++; continue; }
    let start = i;
    while (start > 0 && ops[start - 1].t === ' ') start--;
    let end = i;
    let j = i;
    while (j < ops.length) {
      if (ops[j].t !== ' ') { end = j; j++; continue; }
      // count the run of context; stop if it is long enough to close the hunk
      let run = 0;
      let k = j;
      while (k < ops.length && ops[k].t === ' ') { run++; k++; }
      if (run > ctx * 2) break;
      j = k;
    }
    let tail = end;
    while (tail + 1 < ops.length && ops[tail + 1].t === ' ') tail++;
    const hunk = ops.slice(start, tail + 1);
    let a = 0, b = 0;
    for (const o of ops.slice(0, start)) { if (o.t === ' ') { a++; b++; } else if (o.t === '-') a++; else b++; }
    let al = 0, bl = 0;
    for (const o of hunk) { if (o.t === ' ') { al++; bl++; } else if (o.t === '-') al++; else bl++; }
    out.push(`@@ -${a + 1},${al} +${b + 1},${bl} @@`);
    for (const o of hunk) out.push(`${o.t}${o.l}`);
    i = tail + 1;
  }
  return out.join('\n');
}

/** Create a new file only if it does not exist. Never overwrites. */
export function createFile({ roots, path: target, text = '' } = {}) {
  const file = resolveInside(roots, target);
  if (fs.existsSync(file)) throw mkErr('FILE_EXISTS', { path: file });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, String(text), 'utf8');
  fs.renameSync(tmp, file);
  return { ok: true, path: file, created: true, bytes: Buffer.byteLength(String(text), 'utf8'), sha256: sha256(Buffer.from(String(text), 'utf8')) };
}

// CLASSIFY A FULL-SUITE TAP RUN.
//
// The ledger carries an unclassified failure count. This turns a TAP file into
// per-file and per-cause groups, so a number becomes a list with owners.
//
// It reads what the run actually printed. It does not re-run anything and it
// does not decide what a failure means - it groups them so the decision is made
// once per group instead of once per failure.
//
// ATTRIBUTION: a failure is attributed from its own location field, which names
// the file, and only falls back to the enclosing subtest. The first version
// dropped the owning subtest before reading it and called everything
// UNATTRIBUTED. (MEASURED 2026-12-08.)
//
// CAUSE: a file-level failure reports only "test failed", and the real cause is
// in the comment block node prints just above it - an ENOENT path, a module that
// could not be resolved. That block is captured and used as the cause.

import fs from 'node:fs';
import path from 'node:path';

const tapFile = process.argv[2] || 'E:/cipher-platform/evidence/full-suite.tap';
const outFile = process.argv[3] || 'E:/cipher-platform/evidence/full-suite-classification.json';

const lines = fs.readFileSync(tapFile, 'utf8').split(/\r?\n/);
const summary = { tests: null, pass: null, fail: null, skipped: null, todo: null, duration_ms: null };
const failures = [];
const stack = [];
let current = null;
let lastCommentBlock = [];

for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i];
  const indent = line.length - line.trimStart().length;
  const trimmed = line.trim();

  if (trimmed.startsWith('# ')) {
    const count = trimmed.match(/^# (tests|pass|fail|skipped|todo) (\d+)$/);
    if (count) { summary[count[1]] = Number(count[2]); continue; }
    const duration = trimmed.match(/^# duration_ms ([\d.]+)$/);
    if (duration) { summary.duration_ms = Number(duration[1]); continue; }
    // ONLY ERROR-SHAPED COMMENTS ARE KEPT. Diagnostic notes such as a measured
    // duration are not a cause, and carrying them made the cause groups noisy.
    if (/^# (Error|Error \[)/.test(trimmed)) lastCommentBlock.push(trimmed.slice(2));
    if (lastCommentBlock.length > 4) lastCommentBlock = lastCommentBlock.slice(-4);
    continue;
  }

  const subtest = trimmed.match(/^# Subtest: (.+)$/);
  if (subtest) { stack.push({ indent, name: subtest[1] }); continue; }

  const ok = trimmed.match(/^(ok|not ok) (\d+) - (.*)$/);
  if (ok) {
    while (stack.length && stack[stack.length - 1].indent > indent) stack.pop();
    const ancestors = stack.map((s) => s.name);
    const isFail = ok[1] === 'not ok';
    current = isFail
      ? { name: ok[3], ancestors, line: i + 1, error: null, code: null, location: null, comment: lastCommentBlock.slice() }
      : null;
    if (current) failures.push(current);
    if (!isFail) lastCommentBlock = [];
    continue;
  }

  if (current) {
    if (trimmed === 'error: |-') {
      const body = [];
      for (let j = i + 1; j < lines.length; j += 1) {
        const next = lines[j];
        if (next.trim() === '...') break;
        if (next.trim() === '') { if (body.length) break; continue; }
        body.push(next.trim());
        if (body.length >= 3) break;
      }
      current.error = body.join(' | ').slice(0, 300);
      continue;
    }
    const code = trimmed.match(/^code: '(.+)'$/);
    if (code && !current.code) { current.code = code[1]; continue; }
    const location = trimmed.match(/^location: '(.+)'$/);
    if (location && !current.location) { current.location = location[1]; continue; }
  }
}

function fileOf(f) {
  if (f.location) {
    // A WINDOWS PATH CONTAINS A COLON. Splitting on it yielded the drive letter
    // as the file name for every failure; the trailing line and column are
    // stripped instead. (MEASURED 2026-12-08.)
    const cleaned = String(f.location).replace(/\\/g, '/').replace(/:\d+:\d+$/, '');
    const base = path.posix.basename(cleaned);
    if (base) return base;
  }
  const ancestor = [...f.ancestors].reverse().find((n) => /\.test\.mjs$/.test(String(n).replace(/\\/g, '/')));
  return ancestor ? path.posix.basename(String(ancestor).replace(/\\/g, '/')) : 'UNATTRIBUTED';
}

function causeOf(f) {
  const errorText = String(f.error || '');
  if (errorText && errorText !== 'test failed') return errorText;
  const errorComment = f.comment.find((line) => /^Error/.test(line));
  if (errorComment) return errorComment;
  if (f.comment.length) return f.comment.join(' | ');
  return f.code || 'UNKNOWN';
}

const byFile = {};
const byCause = {};
for (const f of failures) {
  const file = fileOf(f);
  f.file = file;
  f.cause = causeOf(f).replace(/\d+/g, 'N').slice(0, 160);
  byFile[file] = (byFile[file] || 0) + 1;
  byCause[f.cause] = (byCause[f.cause] || 0) + 1;
}

const record = {
  schema: 'cipher-full-suite-classification/2',
  at: new Date().toISOString(),
  tap_file: tapFile,
  complete: summary.tests !== null,
  summary,
  failures_counted: failures.length,
  by_file: Object.entries(byFile).sort((a, b) => b[1] - a[1]).map(([file, count]) => ({ file, count })),
  by_cause: Object.entries(byCause).sort((a, b) => b[1] - a[1]).map(([cause, count]) => ({ cause, count })),
  failures: failures.slice(0, 400).map((f) => ({ file: f.file, name: f.name, cause: f.cause, location: f.location })),
};

fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ complete: record.complete, summary, failures_counted: record.failures_counted, by_file: record.by_file, by_cause: record.by_cause.slice(0, 12) }, null, 1));

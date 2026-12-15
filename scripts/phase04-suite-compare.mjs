import fs from 'node:fs';

const baselineFile = process.argv[2];
const currentFile = process.argv[3];
const outFile = process.argv[4];
if (!baselineFile || !currentFile || !outFile) throw new Error('BASELINE_CURRENT_AND_OUTPUT_REQUIRED');
const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
const current = JSON.parse(fs.readFileSync(currentFile, 'utf8'));
if (!baseline.complete || !current.complete) throw new Error('BOTH_TAP_RUNS_MUST_BE_COMPLETE');

function canonicalFailureName(failure) {
  const name = String(failure.name || '').replace(/\\/g, '/');
  const testsMarker = '/tests/';
  if (name.includes(testsMarker)) return name.slice(name.lastIndexOf(testsMarker) + testsMarker.length);
  if (name.startsWith('tests/')) return name.slice('tests/'.length);
  return name;
}
function failures(record) {
  const map = new Map();
  for (const failure of record.failures || []) {
    // Node can print the same file-level failure as an absolute Windows path
    // or as tests\\name.test.mjs. Canonicalize ONLY the path form; the test
    // name, cause and any real outcome difference remain comparison-bearing.
    const key = failure.file + '\u0000' + canonicalFailureName(failure);
    map.set(key, failure);
  }
  return map;
}
const before = failures(baseline);
const after = failures(current);
const added = [];
const removed = [];
const causeChanged = [];
for (const [key, failure] of after) {
  if (!before.has(key)) added.push(failure);
  else if (before.get(key).cause !== failure.cause) causeChanged.push({ before: before.get(key), after: failure });
}
for (const [key, failure] of before) if (!after.has(key)) removed.push(failure);
const byFile = {};
for (const entry of added) byFile[entry.file] = (byFile[entry.file] || 0) + 1;
for (const entry of removed) byFile[entry.file] = (byFile[entry.file] || 0) - 1;
const result = {
  schema: 'cipher-full-suite-failure-set-delta/1',
  baseline: { file: baselineFile, summary: baseline.summary },
  current: { file: currentFile, summary: current.summary },
  added_failures: added,
  removed_failures: removed,
  cause_changed: causeChanged,
  by_file_delta: Object.entries(byFile).filter(([, delta]) => delta !== 0).map(([file, delta]) => ({ file, delta })),
  no_failure_set_delta: added.length === 0 && removed.length === 0,
};
fs.writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({
  no_failure_set_delta: result.no_failure_set_delta,
  added: added.length,
  removed: removed.length,
  cause_changed: causeChanged.length,
  by_file_delta: result.by_file_delta,
}, null, 2));

// Independent verification of the A/B evidence.
//
//   VERITAS  re-derives the numbers from the artifacts on disk.
//   GHOST    attacks the evidence for ways the comparison could be a false
//            positive OR a false negative.
//
// A negative result needs the same scrutiny as a positive one. The Ghost here
// specifically asks: did the workshop arm lose because the tools were broken,
// or because the model could not use them? Those are different findings and
// they imply different next actions.
//
//   node scripts/cipher-workshop/verify-ab.mjs

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const AB = path.join(ROOT, 'artifacts', 'cipher-workshop', 'ab');

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failures.push({ name, detail }); console.log(`  FAIL ${name} ${detail}`); }
}

const batteryPath = path.join(AB, 'battery.json');
if (!fs.existsSync(batteryPath)) {
  console.log('No completed battery found.');
  process.exit(2);
}
const battery = JSON.parse(fs.readFileSync(batteryPath, 'utf8'));

console.log('VERITAS — re-derive the A/B numbers from the artifacts');

check('the battery completed (not a partial checkpoint)', battery.partial === false, String(battery.partial));
check('the battery records the engine identity', Boolean(battery.engine?.build_id && battery.engine?.binary_sha256), JSON.stringify(battery.engine));
check('the battery records the model', /LFM2\.5-1\.2B-Instruct-Q8_0\.gguf$/.test(String(battery.engine?.model)), String(battery.engine?.model));

const results = battery.results || [];
const tasks = [...new Set(results.map((r) => r.task))];
const arms = [...new Set(results.map((r) => r.arm))];
check('every task has both arms', tasks.length > 0 && tasks.every((t) => results.filter((r) => r.task === t).length === 2), `${tasks.length} tasks, ${results.length} results`);
check('both arms are present', arms.includes('naked') && arms.includes('workshop'), arms.join(','));

// Recompute the totals independently of the stored fields.
const totals = { naked: 0, workshop: 0 };
for (const r of results) totals[r.arm] += r.correctness;
check('totals recompute from the per-task scores', Number.isFinite(totals.naked) && Number.isFinite(totals.workshop), JSON.stringify(totals));

// Re-run the T1 verifier from the preserved artifact. If the preserved
// artifact scores what was recorded, the number is reproducible.
const t1n = path.join(AB, 'artifacts', 't1_repair_defect-naked', 'sum.mjs');
if (fs.existsSync(t1n)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-v-'));
  fs.copyFileSync(t1n, path.join(dir, 'sum.mjs'));
  fs.writeFileSync(path.join(dir, 'sum.test.mjs'),
    `import { add } from './sum.mjs';\nimport assert from 'node:assert/strict';\nassert.equal(add(2,3),5);\nassert.equal(add(-1,1),0);\n`);
  let ok = true;
  try { execFileSync(process.execPath, ['sum.test.mjs'], { cwd: dir, stdio: 'pipe' }); } catch { ok = false; }
  check('the preserved T1 artifact reproduces its recorded failure', ok === false);
  fs.rmSync(dir, { recursive: true, force: true });
} else {
  check('the preserved T1 artifact reproduces its recorded failure', false, 'artifact missing');
}

console.log('\nGHOST — attack the evidence in both directions');

// G1 identical starting state
const byTask = new Map();
for (const r of results) {
  if (!byTask.has(r.task)) byTask.set(r.task, {});
  byTask.get(r.task)[r.arm] = r;
}
const unequal = [];
for (const [task, a] of byTask) {
  if (!a.naked || !a.workshop) continue;
  if (JSON.stringify(a.naked.start_hashes) !== JSON.stringify(a.workshop.start_hashes)) unequal.push(task);
}
check('G1 both arms started from byte-identical fixtures', unequal.length === 0, unequal.join(',') || 'none');

// G2 the control arm had no tool access
const nakedUsedTools = results.filter((r) => r.arm === 'naked' && (r.tool_calls || 0) > 0);
check('G2 the control arm never had tool access', nakedUsedTools.length === 0, `${nakedUsedTools.length} breach(es)`);

// G3 the verifier can fail
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-g3-'));
  fs.writeFileSync(path.join(dir, 'sum.mjs'), 'export function add(a,b){return a;}\n');
  fs.writeFileSync(path.join(dir, 'sum.test.mjs'), `import { add } from './sum.mjs';\nimport assert from 'node:assert/strict';\nassert.equal(add(2,3),5);\n`);
  let failed = false;
  try { execFileSync(process.execPath, ['sum.test.mjs'], { cwd: dir, stdio: 'pipe' }); } catch { failed = true; }
  check('G3 the verifier CAN fail (a wrong artifact is rejected)', failed);
  fs.rmSync(dir, { recursive: true, force: true });
}

// G4 no answer leakage in the briefing
{
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'cipher-workshop', 'ab-battery.mjs'), 'utf8');
  const block = src.slice(src.indexOf('function briefingFor'), src.indexOf('async function runArm'));
  const leaks = /return a \+ b|0, 1, 2, 3, 4|helper\.mjs/.test(block);
  check('G4 the workshop briefing leaks no task answer', !leaks);
}

// G5 the workshop arm's tools actually WORKED. This is the key discriminator
// for a negative result: if the tools returned real data and the model still
// lost, the finding is about the MODEL, not the workshop plumbing.
const wsResults = results.filter((r) => r.arm === 'workshop');
const totalCalls = wsResults.reduce((a, r) => a + (r.tool_calls || 0), 0);
const okCalls = wsResults.reduce((a, r) => a + (r.tool_call_detail || []).filter((t) => t.ok).length, 0);
check('G5 the workshop arm genuinely invoked tools', totalCalls > 0, `${totalCalls} call(s)`);
check('G5 a majority of those tool calls returned real data', okCalls > 0 && okCalls >= Math.ceil(totalCalls / 2), `${okCalls}/${totalCalls} succeeded`);

// G6 the negative delta must be explained by recorded evidence, not asserted.
// Every naked win must have a recorded workshop answer that is observably worse.
let unexplained = [];
for (const [task, a] of byTask) {
  if (!a.naked || !a.workshop) continue;
  if (a.naked.correctness > a.workshop.correctness) {
    const wsAnswer = (a.workshop.final_answer || '').trim();
    const reasonKnown =
      wsAnswer.length === 0 ||
      /tool call failed|doesn't exist|not exist|cannot|unable|run_build|run_test/i.test(wsAnswer) ||
      (a.workshop.correctness === 0 && a.naked.correctness > 0);
    if (!reasonKnown) unexplained.push(task);
  }
}
check('G6 every naked win has a recorded workshop failure mode', unexplained.length === 0, unexplained.join(',') || 'none');

// G7 the evidence must not have been massaged: the recorded verdict must
// match the recomputed totals.
{
  const delta = totals.workshop - totals.naked;
  const stated = battery.delta_passed;
  const consistent = stated === undefined || stated === delta;
  check('G7 the recorded delta matches the recomputed delta', consistent, `stated=${stated} recomputed=${delta}`);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
console.log(`\nRESULT: naked ${totals.naked}/5  vs  workshop ${totals.workshop}/5  (delta ${totals.workshop - totals.naked})`);
if (failures.length) {
  console.log(JSON.stringify(failures, null, 2));
  process.exit(1);
}
console.log('A/B evidence VERIFIED.');
process.exit(0);

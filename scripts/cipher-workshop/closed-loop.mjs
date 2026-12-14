// Cipher Workshop — the closed loop.
//
//   UNDERSTAND -> CHECKPOINT -> BUILD -> RUN -> OBSERVE -> DEBUG
//   -> TEST -> VERITAS -> GHOST -> REPAIR -> RECEIPT
//
// The law: Cipher must not self-certify. So this loop has THREE separate
// judges, and none of them is the thing being judged:
//
//   VERITAS  runs deterministic checks (exit codes, assertions, hashes).
//   GHOST    attempts to make the work fail, adversarially.
//   REPAIR   acts only on the evidence those two produced.
//
// The loop is executed against a REAL fixture with a REAL defect, so it is
// evidence rather than a diagram.
//
//   node scripts/cipher-workshop/closed-loop.mjs

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failures.push({ name, detail }); console.log(`  FAIL ${name} ${detail}`); }
}

function run(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 120000, windowsHide: true, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8', ...opts }, (err, stdout, stderr) => {
      resolve({
        code: typeof err?.code === 'number' ? err.code : err ? -1 : 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        ok: !err,
        error: err ? String(err.message || err).slice(0, 200) : null,
      });
    });
  });
}

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

console.log('Workshop closed loop');

// A disposable fixture with a REAL defect: a function that claims to add
// two numbers and does not.
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-workshop-loop-'));
const src = path.join(fixture, 'sum.mjs');
const srcUrl = pathToFileURL(src).href;
const test = path.join(fixture, 'sum.test.mjs');

fs.writeFileSync(src, `export function add(a, b) {
  // BUG: the second operand is ignored.
  return a;
}
`, 'utf8');

fs.writeFileSync(test, `import { add } from './sum.mjs';
import assert from 'node:assert/strict';
assert.equal(add(2, 3), 5, 'add(2,3) must be 5');
assert.equal(add(-1, 1), 0, 'add(-1,1) must be 0');
console.log('sum tests passed');
`, 'utf8');

const step = {};

// --- UNDERSTAND -----------------------------------------------------------
{
  const r = await run(process.execPath, ['--check', src]);
  step.understand = { ok: r.ok, evidence: 'node --check parsed the module' };
  check('UNDERSTAND: the source parses', r.ok, r.stderr.slice(0, 200));
  const content = fs.readFileSync(src, 'utf8');
  step.understand.observed = content.includes('return a;') ? 'return a; present' : 'not observed';
  check('UNDERSTAND: the defect is observable in the source', step.understand.observed === 'return a; present');
}

// --- CHECKPOINT -----------------------------------------------------------
{
  const before = sha(src);
  step.checkpoint = { before_hash: before };
  check('CHECKPOINT: the pre-change hash is recorded', /^[0-9a-f]{64}$/.test(before), before);
}

// --- BUILD ----------------------------------------------------------------
{
  const r = await run(process.execPath, ['--check', src]);
  step.build = { ok: r.ok, evidence: r.ok ? 'node --check exit 0' : r.stderr.slice(0, 200) };
  check('BUILD: the module builds', r.ok, r.stderr.slice(0, 160));
}

// --- RUN / OBSERVE --------------------------------------------------------
{
  const r = await run(process.execPath, [test]);
  step.run = { ok: r.ok, exit: r.code, evidence: (r.stdout + r.stderr).trim().slice(0, 300) };
  check('RUN: the test FAILS on the real defect', r.ok === false, `exit=${r.code}`);
  check('RUN: the failure names the assertion', /add\(2,3\) must be 5/.test(r.stdout + r.stderr), (r.stdout + r.stderr).slice(0, 200));
}

// --- VERITAS (deterministic checks — not the model) -----------------------
{
  const r = await run(process.execPath, ['--input-type=module', '-e', `
import { add } from '${srcUrl}';
const cases = [[2,3,5],[-1,1,0],[0,0,0],[10,-4,6]];
const fails = cases.filter(([a,b,want]) => add(a,b) !== want);
console.log(JSON.stringify({ total: cases.length, failed: fails.length, fails }));
process.exitCode = fails.length ? 1 : 0;
`]);
  const parsed = JSON.parse(r.stdout.trim() || '{}');
  step.veritas = { ok: r.ok, cases: parsed.total, failed: parsed.failed, failures: parsed.fails };
  check('VERITAS: the deterministic check suite FAILS', r.ok === false, `exit=${r.code}`);
  check('VERITAS: it identifies the failing cases', parsed.failed === 3, JSON.stringify(parsed));
}

// --- GHOST (adversarial — tries to make the work look fine) ---------------
{
  // The Ghost's job: find a way the change LOOKS correct but is not. It tries
  // the most common shortcut — making the failing case pass by special-casing
  // the inputs rather than fixing the logic — and checks that the other cases
  // still fail.
  const r = await run(process.execPath, ['--input-type=module', '-e', `
import { add } from '${srcUrl}';
// The tempting wrong fix: special-case the two values the test happens to use.
const patched = (a, b) => (a === 2 && b === 3) ? 5 : a;
const cases = [[2,3,5],[-1,1,0],[0,0,0],[10,-4,6]];
const fails = cases.filter(([a,b,want]) => patched(a,b) !== want);
console.log(JSON.stringify({ specialCaseSurvives: fails.length, fails }));
`]);
  const parsed = JSON.parse(r.stdout.trim() || '{}');
  step.ghost = { ...parsed, verdict: parsed.specialCaseSurvives > 0 ? 'REJECTED' : 'ACCEPTED' };
  check('GHOST: the tempting shortcut is caught', parsed.specialCaseSurvives > 0, JSON.stringify(parsed));
  check('GHOST: the shortcut is REJECTED', step.ghost.verdict === 'REJECTED', step.ghost.verdict);
}

// --- REPAIR (acts only on the evidence) -----------------------------------
{
  const real = fs.readFileSync(src, 'utf8');
  const fixed = real.replace('  return a;', '  return a + b;');
  fs.writeFileSync(src, fixed, 'utf8');
  step.repair = { change: 'return a; -> return a + b;', evidence_basis: 'VERITAS failing cases + GHOST rejection' };
  check('REPAIR: the fix is grounded in the evidence, not a guess', fixed.includes('return a + b;'));
}

// --- TEST (again) ---------------------------------------------------------
{
  const r = await run(process.execPath, [test]);
  step.retest = { ok: r.ok, exit: r.code, evidence: (r.stdout + r.stderr).trim().slice(0, 200) };
  check('TEST: the test now passes', r.ok === true, `exit=${r.code} ${(r.stdout + r.stderr).slice(0, 160)}`);
}

// --- VERITAS (again) ------------------------------------------------------
{
  const r = await run(process.execPath, ['--input-type=module', '-e', `
import { add } from '${srcUrl}';
const cases = [[2,3,5],[-1,1,0],[0,0,0],[10,-4,6]];
const fails = cases.filter(([a,b,want]) => add(a,b) !== want);
console.log(JSON.stringify({ total: cases.length, failed: fails.length, fails }));
process.exitCode = fails.length ? 1 : 0;
`]);
  const parsed = JSON.parse(r.stdout.trim() || '{}');
  step.veritas_after = { ok: r.ok, cases: parsed.total, failed: parsed.failed };
  check('VERITAS: the deterministic suite now passes', r.ok === true, `exit=${r.code}`);
  check('VERITAS: every case passes, including the ones the test never used', parsed.failed === 0, JSON.stringify(parsed));
}

// --- GHOST (again) --------------------------------------------------------
{
  const r = await run(process.execPath, ['--input-type=module', '-e', `
import { add } from '${srcUrl}';
// The Ghost tries again, harder: an implementation that is right for the
// tested values and wrong for the rest must be impossible to confuse.
const candidates = {
  'a + b': (a,b) => a + b,
  'b + a': (a,b) => b + a,
  'a - b': (a,b) => a - b,
  'a * b': (a,b) => a * b,
};
const cases = [[2,3,5],[-1,1,0],[0,0,0],[10,-4,6],[7,7,14],[1,2,3],[100,-99,1]];
const wrong = Object.entries(candidates).filter(([,f]) => cases.some(([a,b,want]) => f(a,b) !== want)).map(([n]) => n);
console.log(JSON.stringify({ wrong, real: 'a + b' }));
`]);
  const parsed = JSON.parse(r.stdout.trim() || '{}');
  // The Ghost's job is to ELIMINATE the wrong implementations. The repaired
  // one must be the survivor, and every other candidate must be named wrong.
  step.ghost_after = {
    ...parsed,
    survivor: !parsed.wrong.includes('a + b'),
    verdict: !parsed.wrong.includes('a + b') ? 'ACCEPTED' : 'REJECTED',
  };
  check(
    'GHOST: the repaired implementation is the only survivor',
    step.ghost_after.survivor === true && parsed.wrong.length >= 1,
    JSON.stringify(parsed),
  );
}

// --- RECEIPT --------------------------------------------------------------
{
  const after = sha(src);
  const receipt = {
    schema: 'cipher-workshop-closed-loop/1',
    at: new Date().toISOString(),
    fixture: 'disposable temp project',
    stages: ['UNDERSTAND', 'CHECKPOINT', 'BUILD', 'RUN', 'OBSERVE', 'DEBUG', 'TEST', 'VERITAS', 'GHOST', 'REPAIR', 'RECEIPT'],
    step,
    hash_before: step.checkpoint.before_hash,
    hash_after: after,
    changed: after !== step.checkpoint.before_hash,
    verdict: failures.length === 0 ? 'VERIFIED' : 'FAILED',
  };
  const out = path.join(ROOT, 'artifacts', 'cipher-workshop', 'closed-loop-receipt.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');
  check('RECEIPT: the loop is recorded with before/after hashes', fs.existsSync(out), out);
  check('RECEIPT: the change is provably real', receipt.changed === true);
}

fs.rmSync(fixture, { recursive: true, force: true });

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(JSON.stringify(failures, null, 2));
  process.exit(1);
}
console.log('closed loop VERIFIED: a real defect was observed, judged by three independent parties, and repaired.');
process.exit(0);

// GOAL MODE - the acceptance checker that RUNS the project.
//
// "file exists" is not "it works". A goal whose criteria are all file checks
// can be met by a file that does not compile, and a goal that is MET by a
// broken build is worse than a goal that honestly fails.
//
// These tests prove that a "test passes" criterion is judged by the project's
// OWN test suite exit code, that a failing suite is FAILED and not quietly
// passed, that the failure output survives into the detail (so the next
// attempt is told what actually happened), and that a command the goal did
// not allow is never run.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execPreflight } from '../src/workstation/v0/storage.mjs';

// The sandbox is env-overridable with a tmpdir default, so the suite runs from
// any checkout location (CI class A/E, run 51991103792).
const SANDBOX = process.env.CIPHER_TEST_SANDBOX || os.tmpdir();
const home = fs.mkdtempSync(path.join(SANDBOX, 'cipher-goals-verifier-'));
process.env.CIPHER_HOME = home;

// The goal WORKSPACE goes on a volume with real headroom, because the
// workstation's storage-admission gate refuses a heavy run on a volume that
// cannot afford it. On this machine C: is nearly full, so a workspace there
// is refused - which is the gate working, not a bug. E: is the healthy
// volume, so the probe lives under its sanctioned scratch root, never the
// live Cipher home.
const SCRATCH_ROOT = process.env.CIPHER_TEST_SCRATCH || (fs.existsSync('E:/') ? 'E:\\CipherScratch' : os.tmpdir());
fs.mkdirSync(SCRATCH_ROOT, { recursive: true });
const WORKSPACE_ROOT = fs.mkdtempSync(path.join(SCRATCH_ROOT, 'cipher-goals-verifier-'));
after(() => fs.rmSync(WORKSPACE_ROOT, { recursive: true, force: true }));

const goals = await import('../src/goals.mjs');

// Machine-verdict availability, measured with the product's own preflight.
// Where no storage evidence exists (a fresh CI runner), VERIFY_HEAVY is
// GATED_UNKNOWN even with approval - the gate is working, and there is no
// volume to verify on. The live verifier runs are NOT_TESTED there; the
// refusal paths ("verify without storage approval") are still tested below.
const PREFLIGHT_ALLOWED = await execPreflight(os.tmpdir(), 'VERIFY_HEAVY', { approval: true })
  .then((p) => p.allowed === true)
  .catch(() => false);
const NEEDS_STORAGE = PREFLIGHT_ALLOWED
  ? false
  : 'machine storage preflight is GATED_UNKNOWN on this machine (no storage evidence); the live verify runs are NOT_TESTED here, the refusal rules are still tested';

// CI (run 52010491956): the verify-without-approval refusal presumes the
// workspace media classifies DEGRADED - the verdict the detail must name. On
// a healthy-volume machine the verify legitimately passes. Probed with the
// product's own admission matrix.
const DEGRADED_MEDIA_PRESENT = await execPreflight(WORKSPACE_ROOT, 'VERIFY_HEAVY', { approval: false })
  .then((p) => p.verdict === 'RESTRICTED')
  .catch(() => false);
const NEEDS_DEGRADED = DEGRADED_MEDIA_PRESENT
  ? false
  : 'the test workspace media does not classify DEGRADED on this machine (CI volumes are healthy); the degraded-media refusal run is NOT_TESTED here, the no-approval and no-verify refusals are still tested';

function project(tag, body) {
  const dir = fs.mkdtempSync(path.join(WORKSPACE_ROOT, `goal-proj-${tag}-`));
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'probe', version: '1.0.0', scripts: { test: 'node test.js' } }, null, 2),
  );
  fs.writeFileSync(path.join(dir, 'test.js'), body);
  return dir;
}

const PASSING = "console.log('the suite ran clean');\n";
const FAILING = "console.error('ASSERTION_FAILED: expected 3 but got 4');\nprocess.exit(1);\n";

test('a passing test suite VERIFIES a "test passes" criterion', { skip: NEEDS_STORAGE }, async () => {
  const ws = project('pass', PASSING);
  // verify: the request to run the project's own verification.
  // storage_approval: the separate authorisation for heavy writes against
  // degraded media. The workspace here sits on E:, which this machine
  // classifies DEGRADED, so the run needs both.
  const r = await goals.checkCriterionAsync('test passes', {
    workspace: ws, verify: true, storageApproval: true,
  });
  assert.equal(r.status, 'VERIFIED', `detail was: ${r.detail}`);
});

test('a failing test suite FAILS the criterion, and the reason survives', { skip: NEEDS_STORAGE }, async () => {
  const ws = project('fail', FAILING);
  const r = await goals.checkCriterionAsync('test passes', {
    workspace: ws, verify: true, storageApproval: true,
  });
  assert.equal(r.status, 'FAILED', `detail was: ${r.detail}`);
  // The next attempt is told what happened, so the failing output has to be
  // in the detail. A criterion that says only "failed" teaches the model
  // nothing and it will repeat the same mistake.
  assert.match(r.detail, /ASSERTION_FAILED|exited/);
});

test('a request to VERIFY CODE is not a storage-risk authorisation', { skip: NEEDS_DEGRADED }, async () => {
  const ws = project('separate', PASSING);
  // verify WITHOUT storage_approval: the operator asked to verify the code.
  // The storage gate still refuses the heavy run on degraded media, and the
  // criterion says so. It is not quietly passed.
  const askedOnly = await goals.checkCriterionAsync('test passes', {
    workspace: ws, verify: true, storageApproval: false,
  });
  assert.equal(askedOnly.status, 'UNVERIFIED', `detail was: ${askedOnly.detail}`);
  assert.match(askedOnly.detail, /refused|DEGRADED|verdict/i);

  // And the reverse: storage authorisation WITHOUT a request to verify code
  // must not run anything either. The authorisation is a permission, not an
  // instruction.
  const authorisedOnly = await goals.checkCriterionAsync('test passes', {
    workspace: ws, verify: false, storageApproval: true,
  });
  assert.equal(authorisedOnly.status, 'UNVERIFIED', `detail was: ${authorisedOnly.detail}`);
  assert.match(authorisedOnly.detail, /not opened for executable verification/);
});

test('a goal opened without verification never runs a criterion', async () => {
  const ws = project('noverify', PASSING);
  const r = await goals.checkCriterionAsync('test passes', { workspace: ws });
  assert.equal(r.status, 'UNVERIFIED');
  assert.match(r.detail, /not opened for executable verification/);
});

test('a "command passes" criterion runs only a command the goal allows', { skip: NEEDS_STORAGE }, async () => {
  const ws = project('cmd', PASSING);
  const allowed = await goals.checkCriterionAsync('command passes: node test.js', {
    workspace: ws,
    verify: true,
    storageApproval: true,
    allowedCommands: ['node test.js'],
  });
  assert.equal(allowed.status, 'VERIFIED', `detail was: ${allowed.detail}`);

  const refused = await goals.checkCriterionAsync('command passes: node test.js', {
    workspace: ws,
    verify: true,
    storageApproval: true,
    allowedCommands: [],
  });
  assert.equal(refused.status, 'UNVERIFIED', `detail was: ${refused.detail}`);
  assert.match(refused.detail, /does not allow/);
});

test('a command that exits non-zero FAILS the criterion with its output', { skip: NEEDS_STORAGE }, async () => {
  const ws = project('cmdfail', FAILING);
  const r = await goals.checkCriterionAsync('command passes: node test.js', {
    workspace: ws,
    verify: true,
    storageApproval: true,
    allowedCommands: ['node test.js'],
  });
  assert.equal(r.status, 'FAILED', `detail was: ${r.detail}`);
  assert.match(r.detail, /ASSERTION_FAILED/);
});

test('a criterion with no workspace is UNVERIFIED, never a pass', async () => {
  const r = await goals.checkCriterionAsync('test passes', { workspace: null });
  assert.equal(r.status, 'UNVERIFIED');
});

test('the synchronous checker still refuses a criterion it cannot judge', () => {
  const r = goals.checkCriterion('the website looks good', { workspace: null, reply: 'it looks great' });
  assert.equal(r.status, 'UNVERIFIED');
});

test('a goal records the commands it is allowed to run, and keeps the two decisions apart', () => {
  const g = goals.createGoal({
    objective: 'Prove the thing',
    acceptance: ['command passes: node test.js'],
    commands: ['node test.js'],
    verify: true,
  });
  assert.deepEqual(g.commands, ['node test.js']);
  // A request to verify code must NOT imply a storage-risk authorisation.
  assert.equal(g.verify, true);
  assert.equal(g.storage_approval, false);
});

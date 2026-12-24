// L3 S8 - GOAL-LEVEL BOUNDED RECOVERY.
//
// The last L3 scenario slot. A goal must be able to LOSE an attempt and
// recover from what actually failed - and it must never claim MET without
// evidence, never wait forever for a dead engine, and never run past its
// budget. Three proofs:
//
//   1. the recovery-context carry: the next attempt's message contains the
//      prior attempt's VERIFIED failures verbatim, and DEFERRED attempts
//      (engine wait states) are filtered out - they would teach the wrong
//      lesson;
//   2. a dead engine is WAITED FOR, with backoff, and the goal exhausts
//      honestly at the defers budget - never MET, honest stopped_reason;
//   3. under the LIVE certified resident, a goal whose criterion
//      deterministically fails exhausts at exactly the step budget with the
//      attempt hook fired at every boundary - never MET. The certified
//      resident serves one turn at a time, so this goal can record WAIT
//      STATES first (MEASURED 2026-12-04: a concurrent turn is refused with
//      HTTP 503 ENGINE_BUSY in ~100 ms). A wait state is held to its own
//      invariants and never counts as an attempt.
//
// Tests 2 and 3 run the REAL goal loop in child processes with their own
// CIPHER_HOME; test 3 talks to the real engine on the certified port, which
// is the platform's own normal operation.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { liveSkipReason } from './isolation.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GOALS_URL = pathToFileURL(path.join(ROOT, 'src', 'goals.mjs')).href;
const GOAL_BINDING_URL = pathToFileURL(path.join(ROOT, 'src', 'plan', 'goal-binding.mjs')).href;

function runChild(script, { env = {}, timeoutMs = 600000 } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-l3s8-'));
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    timeout: timeoutMs,
    env: {
      PATH: process.env.PATH || '',
      SystemRoot: process.env.SystemRoot || '',
      USERPROFILE: process.env.USERPROFILE || '',
      LOCALAPPDATA: process.env.LOCALAPPDATA || '',
      TEMP: process.env.TEMP || '',
      TMP: process.env.TMP || '',
      CIPHER_HOME: temp,
      CIPHER_MISSION_ROOT: path.join(temp, 'missions'),
      // The hook fixture and its log live INSIDE this run's temp dir, so
      // parallel suite runs can never collide.
      CIPHER_L3_HOOK_LOG: path.join(temp, 'hook.log'),
      ...env,
    },
  });
  return { temp, child };
}

test('L3 S8: the recovery context carries the prior VERIFIED failures verbatim, and defers are filtered', () => {
  const script = `
    const goals = await import(${JSON.stringify(GOALS_URL)});
    const goal = goals.createGoal({ objective: 'create the greeting file', acceptance: ['file exists: hello.txt'] });

    // Attempt 1: a real failure, recorded the way the loop records it.
    goal.attempts.push({
      n: 1, verdict: 'NOT_MET', summary: 'the file was not created',
      checks: [{ criterion: 'file exists: hello.txt', status: 'FAILED', detail: 'missing' }],
    });
    // An engine wait state BETWEEN the failures must never be shown.
    goal.attempts.push({ n: 2, verdict: 'DEFERRED', summary: 'the engine was not available (UNREACHABLE); the goal waited for it' });

    const message = goals.buildAttemptMessage(goal, { n: 3 }, goal.attempts);

    process.stdout.write(JSON.stringify({
      // The header names the last SHOWN attempt: the DEFERRED one is filtered,
      // so the header counts the NOT_MET failure (attempt 1).
      hasHeader: message.includes('WHAT ALREADY HAPPENED (attempt 1 and before)'),
      hasFailureVerbatim: message.includes('attempt 1: NOT_MET - the file was not created'),
      hasDeferred: message.includes('DEFERRED'),
      hasChangeApproach: message.includes('Do not repeat what already failed'),
      hasAttemptN: message.includes('This is attempt 3'),
      hasObjective: message.includes('create the greeting file'),
    }));
  `;
  const { temp, child } = runChild(script);
  try {
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    const out = JSON.parse(child.stdout);
    assert.equal(out.hasHeader, true, 'the recovery header must be present');
    assert.equal(out.hasFailureVerbatim, true, 'the prior failure must be carried VERBATIM');
    assert.equal(out.hasDeferred, false, 'a DEFERRED engine wait must NOT be shown as a lesson');
    assert.equal(out.hasChangeApproach, true, 'the carry must instruct a changed approach');
    assert.equal(out.hasAttemptN, true, 'the attempt number must be stated');
    assert.equal(out.hasObjective, true, 'the objective must be restated');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('L3 S8: a dead engine is waited for with backoff, then the goal exhausts honestly at the defers budget', () => {
  const script = `
    const goals = await import(${JSON.stringify(GOALS_URL)});
    const goal = goals.createGoal({
      objective: 'wait for an engine that is not coming',
      acceptance: ['reply contains: l3s8-unreachable-marker'],
      budget: { max_defers: 2, max_steps: 12 },
    });
    const binding = await import(${JSON.stringify(GOAL_BINDING_URL)});
    binding.createAndApprovePlan({
      goal,
      steps: [{ id: 'S1', objective: goal.objective, depends_on: [], tools: [], verify: goal.acceptance, risks: ['engine unavailable'], rollback: 'record the deferral; no mutation' }],
      capabilities: [],
    });
    const done = await goals.runGoal(goal.id);
    process.stdout.write(JSON.stringify({
      status: done.status,
      stopped_reason: done.stopped_reason,
      attempts: done.attempts.map((a) => ({ n: a.n, verdict: a.verdict, deferred: Boolean(a.deferred_at) })),
      anyMet: done.attempts.some((a) => a.verdict === 'MET'),
    }));
  `;
  // COVERT_PORT=1 - nothing listens there; the failure kind is the retryable
  // ENGINE_UNAVAILABLE, so the loop defers, backs off (5s, 8s), and exhausts.
  const { temp, child } = runChild(script, { env: { COVERT_PORT: '1' }, timeoutMs: 120000 });
  try {
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    const out = JSON.parse(child.stdout);
    assert.equal(out.status, 'exhausted', 'the goal must exhaust, not hang and not fake success');
    assert.match(out.stopped_reason, /stayed unavailable after 3 waits/, `honest reason, got: ${out.stopped_reason}`);
    assert.equal(out.anyMet, false, 'a goal that never reached the engine must never claim MET');
    assert.equal(out.attempts.length, 3, 'three deferred waits at max_defers 2 (the check is > budget)');
    for (const a of out.attempts) {
      assert.equal(a.verdict, 'DEFERRED', 'every wait is a DEFERRED attempt, not a failed step');
      assert.equal(a.deferred, true, 'each deferral carries deferred_at');
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('L3 S8: under the live resident a deterministically failing goal exhausts at the step budget, hook fired at every boundary', { skip: liveSkipReason() }, (t) => {
  const script = `
    import fs from 'node:fs';
    import { pathToFileURL } from 'node:url';

    // The attempt-boundary hook: OBSERVER only. It records each boundary and
    // returns null, so the loop's behaviour is unchanged.
    const hookPath = path.join(process.env.CIPHER_HOME, 'l3s8-hook.mjs');
    fs.writeFileSync(hookPath, \`
      import fs from 'node:fs';
      export async function onAttemptBoundary({ goal, attempt }) {
        fs.appendFileSync(process.env.CIPHER_L3_HOOK_LOG, JSON.stringify({ n: attempt.n, goal: goal.id }) + '\\\\n', 'utf8');
        return null;
      }
    \`);

    const workspace = path.join(process.env.CIPHER_HOME, 'workspace');
    fs.mkdirSync(workspace, { recursive: true });
    const goals = await import(${JSON.stringify(GOALS_URL)});
    // The hook env the LOOP reads, set before the loop runs.
    process.env.CIPHER_GOAL_ATTEMPT_HOOK = pathToFileURL(hookPath).href;
    const goal = goals.createGoal({
      // Acceptance requires a file that an answer-only step cannot create.
      // The old text-marker fixture was invalid: buildAttemptMessage shows
      // every acceptance criterion to the model, so the model could repeat
      // the supposedly secret marker and make this test end in done.
      objective: 'Write a short haiku about testing. Reply with only the haiku.',
      workspace,
      acceptance: ['file exists: l3s8-never-created-9F3B1C47AE.txt'],
      budget: { max_steps: 2 },
    });
    const binding = await import(${JSON.stringify(GOAL_BINDING_URL)});
    binding.createAndApprovePlan({
      goal,
      steps: [{ id: 'S1', objective: goal.objective, depends_on: [], tools: [], verify: goal.acceptance, risks: ['criterion cannot be met'], rollback: 'record the failed attempt; no mutation' }],
      capabilities: [],
    });
    const done = await goals.runGoal(goal.id);
    const hookLog = fs.readFileSync(process.env.CIPHER_L3_HOOK_LOG, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l));
    // A WAIT STATE is not an attempt: the engine was busy or absent, so the
    // loop recorded a deferral under the number of the attempt it precedes and
    // did not spend the step budget. Both kinds of record are reported, and the
    // real attempts are separated here so each one can be named.
    process.stdout.write(JSON.stringify({
      status: done.status,
      stopped_reason: done.stopped_reason,
      attempts: done.attempts.map((a) => ({
        n: a.n,
        verdict: a.verdict,
        engineServed: Boolean(a.engine?.run_id),
        deferred: Boolean(a.deferred_at),
        summary: String(a.summary || ''),
      })),
      anyMet: done.attempts.some((a) => a.verdict === 'MET'),
      missingFileHeld: !fs.existsSync(path.join(workspace, 'l3s8-never-created-9F3B1C47AE.txt')),
      attemptChecks: done.attempts
        .filter((a) => a.verdict !== 'DEFERRED')
        .map((a) => a.checks.map((c) => ({ criterion: c.criterion, status: c.status }))),
      hookBoundaries: hookLog.map((h) => h.n),
    }));
  `;
  const { temp, child } = runChild(script, {
    env: {
      // the LIVE certified engine on the default port - the platform's own brain
    },
    timeoutMs: 600000,
  });
  try {
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    const out = JSON.parse(child.stdout);
    assert.equal(out.status, 'exhausted', 'a deterministically failing goal exhausts at its budget');
    assert.match(out.stopped_reason, /step budget reached \(2\)/, `honest reason, got: ${out.stopped_reason}`);
    assert.equal(out.anyMet, false, 'an unverified filesystem criterion must never be claimed MET');
    assert.equal(out.missingFileHeld, true, 'the answer-only step must not create the acceptance file');
    // MEASURED 2026-12-04: the certified resident serves ONE turn at a time
    // and refuses a concurrent turn with HTTP 503 ENGINE_BUSY, so a goal
    // running beside other live work records wait states before the engine
    // serves it. A wait state is not an attempt - it carries the number of the
    // attempt it precedes and never spends the step budget - so the budget
    // claim is about the REAL attempts, and every wait is held to its own
    // invariants instead of being forbidden.
    const real = out.attempts.filter((a) => a.verdict !== 'DEFERRED');
    const waits = out.attempts.filter((a) => a.verdict === 'DEFERRED');
    t.diagnostic(`wait states before the engine served the goal: ${waits.length}` +
      (waits.length ? ` (${[...new Set(waits.map((w) => w.summary))].join(' | ')})` : ''));
    assert.equal(real.length, 2, `exactly two real attempts at max_steps 2, got ${real.length}`);
    assert.deepEqual(real.map((a) => a.n), [1, 2], 'the real attempts are numbered 1 and 2');
    for (const a of real) {
      assert.equal(a.verdict, 'NOT_MET', `each real attempt failed the criterion honestly, got ${a.verdict}`);
      assert.equal(a.engineServed, true, 'the real resident brain served each real attempt (engine accounting recorded)');
    }
    assert.deepEqual(out.attemptChecks, [
      [{ criterion: 'file exists: l3s8-never-created-9F3B1C47AE.txt', status: 'FAILED' }],
      [{ criterion: 'file exists: l3s8-never-created-9F3B1C47AE.txt', status: 'FAILED' }],
    ], 'both real attempts fail for the intended filesystem reason, not a text-generation accident');
    assert.equal(out.attempts.length, real.length + waits.length, 'every record is a real attempt or a wait state, nothing else');
    for (const w of waits) {
      assert.equal(w.deferred, true, 'every wait state carries deferred_at');
      assert.ok(w.summary.length > 0, 'every wait state says why it waited');
      assert.ok(w.n === 1 || w.n === 2, `a wait state belongs to the attempt it precedes, got ${w.n}`);
    }
    assert.deepEqual(out.hookBoundaries, out.attempts.map((a) => a.n),
      'the attempt-boundary hook fired exactly once per recorded record, in order');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

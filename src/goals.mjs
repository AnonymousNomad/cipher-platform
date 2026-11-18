// GOAL MODE - set an objective, and Cipher keeps working until it is met.
//
// THE POINT
// ---------
// A chat turn ends when the model stops talking. That is the wrong shape for
// WORK: the model should keep going until the goal is actually met, and it
// should stop only when the goal is provably met, or when a bound is hit.
// This is the difference between a chat that explains and a colleague that
// finishes.
//
// THE LAWS
// --------
// 1. THE GOAL IS VERIFIED, NOT CLAIMED. A criterion the runtime can check
//    deterministically IS checked against the filesystem or the evidence
//    ledger. A criterion it cannot check is recorded as UNVERIFIED - never as
//    passed. The model's own "done" is a claim; the check is the truth.
// 2. BOUNDED WORK. Every goal carries a step budget, a tool-call budget and
//    a wall clock. The loop cannot run forever.
// 3. EVERY ATTEMPT LEAVES A RECEIPT. What was tried, what was observed, what
//    the model said, and what was verified.
// 4. A FAILED ATTEMPT IS CONTEXT, NOT AN END. The next attempt is told what
//    actually happened, so it can change approach instead of repeating itself.
// 5. A GOAL NEVER ESCAPES ITS SCOPE. The workspace is bounded, and only the
//    goal's own criteria can satisfy it.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from './config.mjs';
import { appendJsonl, readJsonl } from './store.mjs';
import { handleMessage } from './router.mjs';
import { ExecutionTrace } from './execution-trace.mjs';
import { test as runProjectTests, build as runProjectBuild } from './workstation/v0/build.mjs';
import { exec as runProcess } from './workstation/v0/proc.mjs';
import { execPreflight } from './workstation/v0/storage.mjs';

export const GOAL_SCHEMA = 'cipher.goal/1';
const LEDGER = () => homePath('state', 'goals.jsonl');

const DEFAULT_BUDGET = { max_steps: 12, max_tool_calls: 40, max_ms: 30 * 60 * 1000, max_defers: 12 };

// A turn that failed because the ENGINE was not there is not a failed ATTEMPT.
// The model never got a chance to try. Burning the step budget on a cold
// start would make every goal fail on a freshly booted machine, so these
// are deferred: the goal waits for the engine and tries again.
const RETRYABLE_FAILURES = new Set([
  'ENGINE_UNAVAILABLE',
  'ENGINE_BUSY',
  'MODEL_UNAVAILABLE',
  // AUTHORITY_REQUIRED is the same kind of wait: the platform opened an
  // APPROVAL REQUEST and the goal cannot proceed until the operator decides.
  // That is not a failure of the goal and it must not consume its budget.
  'AUTHORITY_REQUIRED',
]);

// A human takes minutes, not seconds. The wait for an approval is longer
// than the wait for a cold engine.
const AUTHORITY_BACKOFF_MS = 30_000;

function now() { return new Date().toISOString(); }

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/**
 * The roots the model is actually authorised to write in. The resident roots
 * every file capability at BOTH of these, and the model is told the truth
 * rather than left to guess - a guess it gets wrong costs a whole attempt.
 */
export function writeRoots() {
  const roots = [];
  try { roots.push(CIPHER_HOME); } catch { /* the home is always set */ }
  try { if (CIPHER_MISSION_ROOT) roots.push(CIPHER_MISSION_ROOT); } catch { /* optional */ }
  return roots;
}

/* ---------------- the store ---------------- */

export function createGoal({ objective, acceptance = [], workspace = null, budget = {}, title = null, commands = [], verify = false, storage_approval = false } = {}) {
  if (typeof objective !== 'string' || !objective.trim()) {
    const e = new Error('OBJECTIVE_REQUIRED'); e.code = 'OBJECTIVE_REQUIRED'; throw e;
  }
  const rec = {
    schema: GOAL_SCHEMA,
    id: 'g_' + crypto.randomUUID(),
    title: title || objective.slice(0, 80),
    objective: objective.trim(),
    acceptance: acceptance.map((a) => String(a)),
    // The commands this goal is ALLOWED to run. A criterion of the form
    // "command passes: <cmd>" is only honoured when <cmd> appears here. The
    // list is authored WITH the goal, so it is an operator decision that is
    // on the ledger and can be read back in the receipt.
    commands: commands.map((c) => String(c)),
    // The operator's request to VERIFY CODE: run the project's own test suite
    // or build as an acceptance criterion.
    //
    // This is deliberately NOT the same thing as authorising a risky run.
    // Asking "verify my code" says nothing about whether heavy writes against
    // degraded media are acceptable, and the two are separate decisions with
    // separate defaults. A goal that asks to be verified on degraded media
    // without the storage authorisation is REFUSED by the gate and reported as
    // UNVERIFIED, because nothing was learned - not quietly passed.
    verify: !!verify,
    // The operator's EXPLICIT authorisation for heavy writes against degraded
    // media (the storage-admission gate's existing override). Separate from
    // `verify` on purpose: a request to verify code is not a storage-risk
    // decision, and must never be read as one.
    storage_approval: !!storage_approval,
    workspace: workspace ? path.resolve(workspace) : null,
    status: 'open',
    created_at: now(),
    updated_at: now(),
    budget: { ...DEFAULT_BUDGET, ...budget },
    attempts: [],
    stops: 0,
  };
  appendJsonl(LEDGER(), rec);
  return rec;
}

function collapse(rows) {
  const byId = new Map();
  for (const r of rows) byId.set(r.id, r);
  return [...byId.values()];
}

export function listGoals({ status = 'all', limit = 50 } = {}) {
  let rows = collapse(readJsonl(LEDGER(), 200));
  if (status !== 'all') rows = rows.filter((r) => r.status === status);
  rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return rows.slice(0, limit);
}

export function getGoal(id) {
  return collapse(readJsonl(LEDGER(), 200)).find((r) => r.id === id) || null;
}

function saveGoal(goal) {
  goal.updated_at = now();
  appendJsonl(LEDGER(), goal);
  return goal;
}

export function stopGoal(id, { reason = 'stopped by operator' } = {}) {
  const goal = getGoal(id);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  goal.status = 'stopped';
  goal.stopped_reason = reason;
  goal.stops = (goal.stops || 0) + 1;
  return saveGoal(goal);
}

/* ---------------- acceptance: verified, never claimed ---------------- */

function safeInside(root, target) {
  if (!root) return null;
  const r = path.resolve(root);
  const t = path.resolve(root, target);
  return (t === r || t.startsWith(r + path.sep)) ? t : null;
}

/**
 * Rewrite a file criterion's relative path into its absolute form, so the
 * model and the checker are looking at the SAME file. Returns null for
 * criteria that are not file-based.
 */
export function absoluteForm(criterion, workspace) {
  const c = String(criterion || '').trim();
  if (!workspace) return null;
  let m = c.match(/^file (exists|contains|matches):\s*(.+?)(?:\s*::\s*([\s\S]+))?$/i);
  if (!m) return null;
  const abs = safeInside(workspace, m[2].trim());
  if (!abs) return null;
  const kind = m[1].toLowerCase();
  if (kind === 'exists') return `file exists: ${abs}`;
  if (kind === 'contains') return `file contains: ${abs} :: ${(m[3] || '').trim()}`;
  return `file matches: ${abs} :: ${(m[3] || '').trim()}`;
}

/**
 * Evaluate ONE acceptance criterion.
 * Returns { criterion, status: 'VERIFIED'|'FAILED'|'UNVERIFIED', detail }
 */
export function checkCriterion(criterion, ctx) {
  const c = String(criterion || '').trim();
  if (!c) return { criterion: c, status: 'UNVERIFIED', detail: 'empty criterion' };

  let m = c.match(/^file exists:\s*(.+)$/i);
  if (m) {
    const p = safeInside(ctx.workspace, m[1].trim());
    if (!p) return { criterion: c, status: 'FAILED', detail: 'path is outside the goal workspace' };
    const ok = fs.existsSync(p);
    return { criterion: c, status: ok ? 'VERIFIED' : 'FAILED', detail: ok ? p : `not found: ${p}` };
  }

  m = c.match(/^file contains:\s*(.+?)\s*::\s*([\s\S]+)$/i);
  if (m) {
    const p = safeInside(ctx.workspace, m[1].trim());
    if (!p) return { criterion: c, status: 'FAILED', detail: 'path is outside the goal workspace' };
    if (!fs.existsSync(p)) return { criterion: c, status: 'FAILED', detail: `not found: ${p}` };
    const text = fs.readFileSync(p, 'utf8');
    const needle = m[2].trim();
    const ok = text.includes(needle);
    return { criterion: c, status: ok ? 'VERIFIED' : 'FAILED', detail: ok ? `contains "${needle}"` : `does not contain "${needle}"` };
  }

  m = c.match(/^file matches:\s*(.+?)\s*::\s*([\s\S]+)$/i);
  if (m) {
    const p = safeInside(ctx.workspace, m[1].trim());
    if (!p) return { criterion: c, status: 'FAILED', detail: 'path is outside the goal workspace' };
    if (!fs.existsSync(p)) return { criterion: c, status: 'FAILED', detail: `not found: ${p}` };
    const text = fs.readFileSync(p, 'utf8');
    let re = null;
    try { re = new RegExp(m[2].trim(), 'm'); } catch { return { criterion: c, status: 'UNVERIFIED', detail: 'the pattern is not a valid expression' }; }
    const ok = re.test(text);
    return { criterion: c, status: ok ? 'VERIFIED' : 'FAILED', detail: ok ? 'pattern matched' : 'pattern did not match' };
  }

  m = c.match(/^capability ran:\s*([a-z][a-z0-9_]*)$/i);
  if (m) {
    const tool = m[1];
    const ran = (ctx.toolCalls || []).includes(tool);
    return { criterion: c, status: ran ? 'VERIFIED' : 'FAILED', detail: ran ? `${tool} was invoked` : `${tool} was not invoked` };
  }

  m = c.match(/^reply contains:\s*([\s\S]+)$/i);
  if (m) {
    const needle = m[1].trim().toLowerCase();
    const reply = String(ctx.reply || '').toLowerCase();
    const ok = reply.includes(needle);
    return { criterion: c, status: ok ? 'VERIFIED' : 'FAILED', detail: ok ? 'the reply contains it' : 'the reply does not contain it' };
  }

  // Nothing deterministic can judge this. It is recorded as UNVERIFIED - the
  // model's claim about it is evidence, not proof.
  return {
    criterion: c,
    status: 'UNVERIFIED',
    detail: 'no deterministic check exists for this criterion; the model\'s claim is recorded, not trusted',
  };
}

export function evaluateAcceptance(goal, ctx) {
  return (goal.acceptance || []).map((c) => checkCriterion(c, ctx));
}

/* ---------------- acceptance: a criterion that RUNS the project ---------------- */

/**
 * THE GAP THIS CLOSES.
 *
 * "file exists" is not "it works". A goal whose criteria are all file checks
 * can be met by a file that does not compile, and a goal that is MET by a
 * broken build is worse than a goal that honestly fails. These criteria
 * execute the project's OWN test suite, its OWN build, or an explicitly
 * allowed command, and judge the EXIT CODE.
 *
 * The truth rules are the same everywhere:
 *   exit 0                  -> VERIFIED
 *   exit != 0               -> FAILED, with the output that says why
 *   the machine refused     -> UNVERIFIED (nothing was learned; not a pass)
 *   it timed out            -> UNVERIFIED (a timeout is not proof of failure)
 *   it could not start      -> UNVERIFIED (no test system, missing binary)
 *
 * A criterion that cannot be judged is UNVERIFIED, never a pass. The model's
 * own "done" is a claim; the exit code is the evidence.
 */
const TEST_CRITERION = /^(?:the\s+)?(?:test|tests)\s+pass(?:es)?(?:\s*::\s*([\s\S]+))?$/i;
const BUILD_CRITERION = /^(?:the\s+)?build\s+succeed(?:s)?(?:\s*::\s*([\s\S]+))?$/i;
const COMMAND_CRITERION = /^command passes:\s*(.+)$/i;

function tailText(text, maxChars = 900) {
  const t = String(text || '');
  return t.length > maxChars ? t.slice(-maxChars) : t;
}

function outputOf(r) {
  const parts = [];
  if (r.stdout) parts.push(String(r.stdout));
  if (r.stderr) parts.push(String(r.stderr));
  if (!parts.length && r.tail) parts.push(String(r.tail));
  return parts.join('\n').trim();
}

/**
 * Evaluate ONE acceptance criterion, including the ones that must be RUN.
 * The file/reply/capability criteria stay synchronous and are delegated to
 * checkCriterion; only the running ones need the event loop.
 */
export async function checkCriterionAsync(criterion, ctx) {
  const c = String(criterion || '').trim();
  const testMatch = c.match(TEST_CRITERION);
  const buildMatch = c.match(BUILD_CRITERION);
  const cmdMatch = c.match(COMMAND_CRITERION);

  if (!testMatch && !buildMatch && !cmdMatch) return checkCriterion(criterion, ctx);

  const repo = ctx.workspace;
  if (!repo) {
    return {
      criterion: c,
      status: 'UNVERIFIED',
      detail: 'the goal has no workspace, so there was nothing to run',
    };
  }

  // A REQUEST TO VERIFY CODE is separate from the STORAGE-RISK AUTHORISATION.
  //
  // If the operator did not open the goal for executable verification, the
  // criterion is UNVERIFIED and says exactly that. The criterion is not
  // quietly dropped (it would look like it passed) and it is not quietly
  // FAILED (nothing was run, so nothing failed).
  if (!ctx.verify) {
    return {
      criterion: c,
      status: 'UNVERIFIED',
      detail: 'this goal was not opened for executable verification, so the criterion was not run',
    };
  }

  // --- an explicitly allowed command -------------------------------------
  if (cmdMatch) {
    const wanted = cmdMatch[1].trim();
    const allowed = Array.isArray(ctx.allowedCommands) ? ctx.allowedCommands : [];
    if (!allowed.includes(wanted)) {
      return {
        criterion: c,
        status: 'UNVERIFIED',
        detail: `the goal does not allow the command "${wanted}". Allowed: ${allowed.length ? allowed.join(' | ') : '(none)'}`,
      };
    }
    // The command runs IN the workspace, so it hits the same volume and the
    // same storage gate as any other heavy run. One gate, one rule.
    const pre = await execPreflight(repo, 'VERIFY_HEAVY', { approval: !!ctx.storageApproval });
    if (!pre.allowed) {
      return {
        criterion: c,
        status: 'UNVERIFIED',
        detail: `the machine refused to run "${wanted}": ${pre.reason || 'storage preflight refused the run'}. Nothing was learned, so this is neither a pass nor a failure.`,
      };
    }
    const r = await runProcess('cmd.exe', ['/c', wanted], {
      cwd: repo,
      timeoutMs: ctx.timeoutMs || 300000,
    });
    const out = outputOf(r);
    const onDegraded = pre.classification === 'DEGRADED' ? ' (operator-authorised: this volume is classified DEGRADED)' : '';
    if (r.timedOut) {
      return { criterion: c, status: 'UNVERIFIED', detail: `"${wanted}" timed out; a timeout is not proof of failure.` };
    }
    if (r.error === 'ENOENT') {
      return { criterion: c, status: 'UNVERIFIED', detail: `"${wanted}" could not start (the binary is missing). Nothing was learned.` };
    }
    const ok = r.code === 0;
    return {
      criterion: c,
      status: ok ? 'VERIFIED' : 'FAILED',
      detail: ok
        ? `"${wanted}" exited 0${onDegraded}`
        : `"${wanted}" exited ${r.code}${onDegraded} :: ${tailText(out)}`,
    };
  }

  // --- the project's own test suite or build ------------------------------
  const isTest = !!testMatch;
  const pattern = (testMatch || buildMatch)[1] ? String((testMatch || buildMatch)[1]).trim() : null;
  const label = isTest ? 'the project test suite' : 'the project build';

  let r;
  try {
    // The storage-risk authorisation is passed separately from the request to
    // verify code. It is the gate's EXISTING override, not a new entitlement.
    r = isTest
      ? await runProjectTests({ repo, timeoutMs: ctx.timeoutMs || 300000, approval: ctx.storageApproval ? {} : null })
      : await runProjectBuild({ repo, timeoutMs: ctx.timeoutMs || 600000, approval: ctx.storageApproval ? {} : null });
  } catch (e) {
    return {
      criterion: c,
      status: 'UNVERIFIED',
      detail: `${label} could not start: ${String(e?.message || e).slice(0, 200)}`,
    };
  }

  const command = r.command || label;
  if (r.spawned === false || r.error === 'STORAGE_RESTRICTED' || r.error === 'GATED_UNKNOWN') {
    const why = r.storage_preflight?.reason || r.reason || r.error || 'the storage preflight refused the run';
    return {
      criterion: c,
      status: 'UNVERIFIED',
      detail: `the machine refused to run ${command}: ${why}. Nothing was learned, so this is neither a pass nor a failure.`,
    };
  }
  // The run happened on media the machine considers degraded, with the
  // operator's explicit approval. That is recorded, never hidden.
  const degraded = r.storage_preflight?.classification === 'DEGRADED';
  const onDegraded = degraded ? ' (operator-approved: this volume is classified DEGRADED)' : '';
  if (r.error === 'NO_TEST_SYSTEM' || r.error === 'NO_BUILD_SYSTEM') {
    return {
      criterion: c,
      status: 'UNVERIFIED',
      detail: `no ${isTest ? 'test' : 'build'} system was detected in the workspace, so ${label} could not be run. Nothing was learned.`,
    };
  }
  if (r.timed_out) {
    return { criterion: c, status: 'UNVERIFIED', detail: `${command} timed out; a timeout is not proof of failure.` };
  }
  if (r.error && (r.exit_code === null || r.exit_code === undefined)) {
    return { criterion: c, status: 'UNVERIFIED', detail: `${command} could not start (${r.error}). Nothing was learned.` };
  }

  const out = outputOf(r);
  if (pattern) {
    let re = null;
    try { re = new RegExp(pattern, 'm'); } catch {
      return { criterion: c, status: 'UNVERIFIED', detail: 'the output pattern is not a valid expression' };
    }
    const ok = re.test(out);
    return {
      criterion: c,
      status: ok ? 'VERIFIED' : 'FAILED',
      detail: ok
        ? `${command} exited 0 and its output matches /${pattern}/`
        : `${command} exited ${r.exit_code} and its output does not match /${pattern}/ :: ${tailText(out)}`,
    };
  }

  const ok = r.exit_code === 0;
  const summary = r.summary?.raw ? ` (${r.summary.raw})` : '';
  return {
    criterion: c,
    status: ok ? 'VERIFIED' : 'FAILED',
    detail: ok
      ? `${command} exited 0${summary}${onDegraded}`
      : `${command} exited ${r.exit_code}${summary}${onDegraded} :: ${tailText(out)}`,
  };
}

/**
 * Evaluate every acceptance criterion of a goal, running the ones that must
 * be run. Kept separate from evaluateAcceptance so the synchronous checker
 * (and its tests) stay exactly as they were.
 */
export async function evaluateAcceptanceAsync(goal, ctx) {
  const out = [];
  for (const c of goal.acceptance || []) {
    out.push(await checkCriterionAsync(c, ctx));
  }
  return out;
}

/* ---------------- the loop ---------------- */

function buildAttemptMessage(goal, attempt, prior) {
  const lines = [];
  lines.push(`GOAL MODE - work the goal until it is met.`);
  lines.push('');
  lines.push(`OBJECTIVE:`);
  lines.push(goal.objective);
  if (goal.workspace) {
    // The model WILL write to a bare relative path otherwise, and that lands
    // in CIPHER_HOME instead of the goal's own scope. Give it the absolute
    // path, every time, so the work happens where the checks will look.
    lines.push('');
    lines.push(`WORKSPACE (write here, using ABSOLUTE paths):`);
    lines.push(`  ${goal.workspace}`);
    lines.push('Every file you create for this goal must be written under that exact');
    lines.push('directory. Do not use a bare file name - write the full path.');
    // The model otherwise GUESSES at its write roots and refuses the work it
    // is actually authorised to do. It is told the truth instead.
    lines.push('');
    lines.push(`YOUR AUTHORISED WRITE ROOTS (you may write in these and nowhere else):`);
    for (const root of writeRoots()) lines.push(`  ${root}`);
  }
  if (goal.acceptance?.length) {
    lines.push('');
    lines.push(`THE GOAL IS MET WHEN ALL OF THESE HOLD:`);
    for (const c of goal.acceptance) lines.push(`  - ${c}`);
    // The criteria are written relative to the workspace so they can be
    // checked deterministically. The model needs the ABSOLUTE form, or it
    // will satisfy "out.html" somewhere else entirely.
    const absolutes = goal.acceptance
      .map((c) => absoluteForm(c, goal.workspace))
      .filter(Boolean);
    if (absolutes.length) {
      lines.push('');
      lines.push(`THE SAME CRITERIA AS ABSOLUTE PATHS (use these):`);
      for (const a of absolutes) lines.push(`  - ${a}`);
    }
    lines.push('');
    lines.push('These are checked against the filesystem and the evidence ledger. Do not claim');
    lines.push('they are done - MAKE them true, and then say GOAL MET.');
    const runnable = (goal.acceptance || []).filter(
      (c) => TEST_CRITERION.test(String(c).trim()) || BUILD_CRITERION.test(String(c).trim()) || COMMAND_CRITERION.test(String(c).trim()),
    );
    if (runnable.length) {
      lines.push('');
      lines.push('A criterion of "test passes", "build succeeds" or "command passes: <cmd>" is');
      lines.push('judged by RUNNING it. "test passes" runs this project\'s own test suite,');
      lines.push('"build succeeds" runs its own build, and "command passes: <cmd>" runs a');
      lines.push('command the goal explicitly allows. These pass ONLY when the command');
      lines.push('exits 0. If they fail, the reason is in the attempt log and you will be');
      lines.push('shown it - read it and fix the actual cause. Editing a test to make it');
      lines.push('pass is not a fix.');
    }
  }
  if (prior?.length) {
    // Deferred attempts are engine wait states, not approaches that failed.
    // Showing them would teach the model the wrong lesson.
    const meaningful = prior.filter((p) => p.verdict !== 'DEFERRED');
    if (meaningful.length) {
      lines.push('');
      lines.push(`WHAT ALREADY HAPPENED (attempt ${meaningful[meaningful.length - 1].n} and before):`);
      for (const p of meaningful.slice(-3)) {
        lines.push(`  attempt ${p.n}: ${p.verdict} - ${p.summary}`);
      }
      lines.push('');
      lines.push('Do not repeat what already failed. Change approach.');
    }
  }
  lines.push('');
  lines.push(`This is attempt ${attempt.n}. Work the goal now with the tools.`);
  return lines.join('\n');
}

export async function runGoal(goalId, { onProgress = null } = {}) {
  const goal = getGoal(goalId);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  if (goal.status === 'running') return goal;

  goal.status = 'running';
  goal.started_at = now();
  saveGoal(goal);

  const budget = { ...DEFAULT_BUDGET, ...(goal.budget || {}) };
  const started = Date.now();
  let toolCalls = 0;
  let defers = 0;
  let steps = 0;

  while (true) {
    // the operator can stop it at any attempt boundary
    const current = getGoal(goalId);
    if (!current || current.status === 'stopped' || current.stops !== goal.stops) {
      goal.status = 'stopped';
      goal.stopped_reason = current?.stopped_reason || 'stopped by operator';
      break;
    }
    if (steps >= budget.max_steps) { goal.status = 'exhausted'; goal.stopped_reason = `step budget reached (${budget.max_steps})`; break; }
    if (Date.now() - started > budget.max_ms) { goal.status = 'exhausted'; goal.stopped_reason = 'time budget reached'; break; }
    if (toolCalls >= budget.max_tool_calls) { goal.status = 'exhausted'; goal.stopped_reason = `tool-call budget reached (${budget.max_tool_calls})`; break; }

    const attempt = { n: steps + 1, at: now(), tool_calls: [], reply: '', checks: [], verdict: 'UNVERIFIED', summary: '' };
    const message = buildAttemptMessage(goal, attempt, goal.attempts);

    let out = null;
    try {
      const trace = new ExecutionTrace({ publish: () => {} });
      out = await handleMessage(message, { executionTrace: trace });
    } catch (e) {
      attempt.verdict = 'ERROR';
      attempt.summary = `the turn failed: ${String(e?.message || e).slice(0, 200)}`;
      goal.attempts.push(attempt);
      steps += 1;
      saveGoal(goal);
      continue;
    }

    // THE ENGINE WAS NOT THERE. The model never got to try, so this is a
    // deferral, not a failed step. Wait for the engine and try again.
    const failureKind = out?.failure?.kind || null;
    if (failureKind && RETRYABLE_FAILURES.has(failureKind)) {
      defers += 1;
      const waitingOnOperator = failureKind === 'AUTHORITY_REQUIRED';
      attempt.verdict = 'DEFERRED';
      attempt.summary = waitingOnOperator
        ? 'the platform needs the operator to approve one step; the goal is waiting'
        : `the engine was not available (${failureKind}); the goal waited for it`;
      attempt.deferred_at = now();
      attempt.pending_id = out?.failure?.pending_id ?? out?.pending_id ?? null;
      goal.attempts.push(attempt);
      saveGoal(goal);
      if (onProgress) { try { onProgress(goal); } catch { /* progress must never break the loop */ } }
      if (defers > (budget.max_defers ?? 12)) {
        goal.status = 'exhausted';
        goal.stopped_reason = waitingOnOperator
          ? 'the operator did not approve the step this goal was waiting on'
          : `the engine stayed unavailable after ${defers} waits`;
        break;
      }
      // A human takes minutes, not seconds.
      const backoffMs = waitingOnOperator
        ? AUTHORITY_BACKOFF_MS
        : Math.min(30000, 5000 * Math.pow(1.6, defers - 1));
      await sleep(backoffMs);
      continue;
    }

    attempt.reply = String(out?.reply ?? '').slice(0, 4000);
    const evs = out?.execution_trace?.events || [];
    attempt.tool_calls = evs.filter((e) => e.kind === 'tool.execution.started').map((e) => e.data?.tool).filter(Boolean);
    toolCalls += attempt.tool_calls.length;

    const checks = await evaluateAcceptanceAsync(goal, {
      workspace: goal.workspace,
      reply: attempt.reply,
      toolCalls: attempt.tool_calls,
      allowedCommands: goal.commands || [],
      verify: goal.verify === true,
      storageApproval: goal.storage_approval === true,
    });
    attempt.checks = checks;
    const allVerified = checks.length > 0 && checks.every((c) => c.status === 'VERIFIED');
    const anyFailed = checks.some((c) => c.status === 'FAILED');
    attempt.verdict = allVerified ? 'MET' : anyFailed ? 'NOT_MET' : 'UNVERIFIED';
    attempt.summary = allVerified
      ? 'every criterion verified'
      : checks.filter((c) => c.status !== 'VERIFIED').map((c) => `${c.criterion} -> ${c.status}: ${c.detail}`).join('; ').slice(0, 400);
    goal.attempts.push(attempt);
    steps += 1;
    saveGoal(goal);
    if (onProgress) { try { onProgress(goal); } catch { /* progress must never break the loop */ } }

    if (allVerified) { goal.status = 'done'; goal.completed_at = now(); break; }
  }

  goal.finished_at = now();
  goal.duration_ms = Date.now() - started;
  goal.tool_calls = toolCalls;
  return saveGoal(goal);
}

/** Start a goal WITHOUT blocking the caller. The loop runs in the background
 *  and every attempt is persisted, so the operator can watch it and stop it. */
export function startGoal(goalId) {
  const goal = getGoal(goalId);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  if (goal.status === 'running') return goal;
  // fire and forget: the loop is bounded and every attempt is on the ledger
  setTimeout(() => { runGoal(goalId).catch(() => { /* the goal's own state records the failure */ }); }, 10);
  return goal;
}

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
import { execFileSync } from 'node:child_process';
import { homePath } from './home.mjs';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from './config.mjs';
import { appendJsonl, readJsonl } from './store.mjs';
import { handleMessage } from './router.mjs';
import { ExecutionTrace } from './execution-trace.mjs';
import { test as runProjectTests, build as runProjectBuild } from './workstation/v0/build.mjs';
import { exec as runProcess } from './workstation/v0/proc.mjs';
import { execPreflight } from './workstation/v0/storage.mjs';
import { dispatchDevelopmentMission } from './delegation/mission-dispatch.mjs';
import { buildResidentProjection } from './resident-projection.mjs';
// goals.mjs already exports its own projectIdentity(workspace), so the chain's
// projection is imported under a name that cannot collide with it.
import { createIdentityChain, projectIdentity as projectIdentityInForce } from './harness/identity-chain.mjs';
import { CERTIFIED_BUILD_ID } from './engine/certified-identity.mjs';
import { assertApprovedForGoal as assertApprovedPlanRevision, getPlan as getPlanRevision, recordPlanStatus } from './plan/store.mjs';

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

export function createGoal({ objective, acceptance = [], workspace = null, budget = {}, title = null, commands = [], verify = false, storage_approval = false, operator_requested = false } = {}) {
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
    // Proof that this goal came from an AUTHENTICATED OPERATOR request. The
    // development-mission dispatcher requires it: a mission is never
    // dispatched on the strength of a model's own wish to act.
    operator_requested: !!operator_requested,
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

// Trusted plan-binding write used only after the plan store has approved the
// exact revision. The public createGoal route cannot set these fields.
export function bindPlanToGoal(goalId, plan) {
  const goal = getGoal(goalId);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  if (!plan || plan.goal_id !== goal.id || plan.approval?.state !== 'approved'
    || plan.approval.approved_version !== plan.version
    || plan.approval.content_sha256 !== plan.content_sha256) {
    const e = new Error('PLAN_APPROVAL_REQUIRED'); e.code = 'PLAN_APPROVAL_REQUIRED'; throw e;
  }
  goal.plan_binding = {
    plan_id: plan.id,
    plan_version: plan.version,
    content_sha256: plan.content_sha256,
    objective_sha256: plan.objective_sha256,
    approved_by: 'operator',
    approved_at: plan.approval.decided_at,
  };
  goal.plan_state = { current_step_index: 0, completed_step_ids: [], step_attempts: {}, trace_ids: [] };
  return saveGoal(goal);
}

export function assertPlanApproved(goalId) {
  const goal = getGoal(goalId);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  return assertApprovedPlanRevision(goal);
}

export function stopGoal(id, { reason = 'stopped by operator' } = {}) {
  const goal = getGoal(id);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  goal.status = 'stopped';
  goal.stopped_reason = reason;
  goal.stops = (goal.stops || 0) + 1;
  return saveGoal(goal);
}

// PAUSE is not a second stop. The loop ends at the NEXT attempt boundary with
// status `paused` (a model call already in flight finishes first), the approved
// plan stays executable, and the existing run entry point resumes the goal.
// Only a goal that is actually running can be paused.
export function pauseGoal(id, { reason = 'paused by operator' } = {}) {
  const goal = getGoal(id);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  if (goal.status !== 'running') { const e = new Error('GOAL_NOT_RUNNING'); e.code = 'GOAL_NOT_RUNNING'; throw e; }
  goal.status = 'paused';
  goal.stopped_reason = reason;
  goal.stops = (goal.stops || 0) + 1;
  goal.paused_at = now();
  return saveGoal(goal);
}

// An operator stop or pause can land while an attempt is in flight. The loop
// holds its own copy of the goal, so before it persists progress it carries the
// newer operator request forward instead of writing the stale status over it.
function carryOperatorAction(goal, goalId) {
  const current = getGoal(goalId);
  if (goal.status !== 'done' && current && (current.status === 'stopped' || current.status === 'paused')
    && (current.stops || 0) !== (goal.stops || 0)) {
    goal.status = current.status;
    goal.stopped_reason = current.stopped_reason || goal.stopped_reason;
    goal.stops = current.stops;
  }
  return goal;
}

function saveProgress(goal, goalId) {
  carryOperatorAction(goal, goalId);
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
 * Is this goal a DEVELOPMENT MISSION?
 *
 * Derived from the operator's OWN acceptance criteria, not from prose: a goal
 * that asks for a workspace AND for a criterion that can only be judged by
 * RUNNING something is a development mission. That is the objective the
 * delegation lane exists for, and it is deterministic.
 *
 * MEASURED (2026-11-18): the Resident narrated four attempts of exactly such
 * a goal and emitted no tool call at all. The Resident prompt says in binding
 * terms that a multi-file project build is not its own work - it is a
 * `delegate_create` mission. So the ORCHESTRATION LAYER dispatches it.
 */
const RUNNABLE_CRITERION = /^(?:the\s+)?(?:test|tests)\s+pass(?:es)?(?:\s*::|$)|^build\s+succeed(?:s)?(?:\s*::|$)|^command\s+passes:/i;

export function isDevelopmentMission(goal) {
  if (!goal || !goal.workspace) return false;
  return (goal.acceptance || []).some((c) => RUNNABLE_CRITERION.test(String(c).trim()));
}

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

/**
 * The project identity and checkpoint for a goal's workspace.
 *
 * A goal is resumed across attempts and across sessions. The next attempt must
 * know WHICH project it is in and what the last verified state was, and it must
 * know it without the whole resident projection being carried to say it.
 * Everything here is read from the workspace itself; nothing is remembered.
 */
export function projectIdentity(workspace) {
  if (!workspace) return null;
  const out = [];
  const run = (args) => {
    try {
      return execFileSync('git', args, {
        cwd: workspace, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeoutMs: 8000,
      }).trim();
    } catch { return null; }
  };
  const root = run(['rev-parse', '--show-toplevel']);
  if (root) {
    out.push(`project root : ${root}`);
    const branch = run(['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch) out.push(`branch       : ${branch}`);
    const head = run(['rev-parse', 'HEAD']);
    if (head) out.push(`checkpoint   : ${head.slice(0, 12)}`);
    const status = run(['status', '--porcelain']);
    if (status !== null) {
      const changed = status ? status.split(/\r?\n/).filter(Boolean).length : 0;
      out.push(`uncommitted  : ${changed} path(s) changed since the checkpoint`);
    }
  } else {
    out.push(`project root : ${workspace} (not a git repository)`);
  }
  return out;
}

/**
 * The attempt-boundary hook. INERT unless CIPHER_GOAL_ATTEMPT_HOOK names a
 * module exporting `onAttemptBoundary({ goal, attempt })`.
 */
async function runAttemptHook(goal, attempt) {
  const spec = process.env.CIPHER_GOAL_ATTEMPT_HOOK;
  if (!spec) return null;
  try {
    const mod = await import(spec);
    if (typeof mod?.onAttemptBoundary === 'function') {
      return await mod.onAttemptBoundary({ goal, attempt });
    }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
  return null;
}

// Exported for the L3 goal-recovery tests: the recovery-context carry is the
// exact defect class S8 guards (a fresh attempt must see what already failed,
// verbatim). The function is pure - exporting it proves the ASSEMBLY, and the
// loop tests prove it is actually used.
export function buildAttemptMessage(goal, attempt, prior) {
  const lines = [];
  lines.push(`GOAL MODE - work the goal until it is met.`);
  lines.push('');
  lines.push(`OBJECTIVE:`);
  lines.push(goal.objective);
  if (goal.plan_step) {
    lines.push('');
    lines.push(`ACTIVE PLAN STEP ${goal.plan_step.id} (approved plan ${goal.plan_binding?.plan_id || 'unknown'} v${goal.plan_binding?.plan_version || 'unknown'}):`);
    lines.push(`APPROVED STEP TOOLS: ${(goal.plan_step.tools || []).map((tool) => tool.name).join(', ') || '(none - answer only)'}`);
    lines.push('Only the tools named for this step may be called. Any other tool is refused before execution.');
  }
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
    // PROJECT IDENTITY AND CHECKPOINT. The goal is resumed across attempts and
    // across sessions, so the next attempt must know which project it is in
    // and what the last verified state was - without carrying the whole
    // resident projection to say it.
    const identity = projectIdentity(goal.workspace);
    if (identity) {
      lines.push('');
      lines.push(`PROJECT IDENTITY AND CHECKPOINT:`);
      for (const line of identity) lines.push(`  ${line}`);
    }
    // AUTHORITY BOUNDARIES for this mission, stated as facts about this goal.
    lines.push('');
    lines.push(`AUTHORITY BOUNDARIES FOR THIS MISSION:`);
    lines.push(`  workspace scope : ${goal.workspace_scope || 'CIPHER_HOME_ISOLATED'}`);
    lines.push(`  filesystem      : WORKSPACE_ONLY`);
    lines.push(`  network         : NONE`);
    lines.push(`  paid providers  : not permitted without an approved budget`);
    lines.push(`  commands        : ${(goal.commands || []).length ? (goal.commands || []).join(' ; ') : '(none authorised)'}`);
    lines.push('  A development mission is dispatched to an authorised specialist.');
    lines.push('  You do not implement it with fs_write or terminal_execute yourself.');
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

function ensurePlanState(goal) {
  if (!goal.plan_state) goal.plan_state = { current_step_index: 0, completed_step_ids: [], step_attempts: {}, trace_ids: [] };
  if (!Array.isArray(goal.plan_state.completed_step_ids)) goal.plan_state.completed_step_ids = [];
  if (!goal.plan_state.step_attempts) goal.plan_state.step_attempts = {};
  if (!Array.isArray(goal.plan_state.trace_ids)) goal.plan_state.trace_ids = [];
  return goal.plan_state;
}

function appendAttempt(goal, attempt) {
  goal.attempts.push(attempt);
  if (attempt.step_id) {
    const state = ensurePlanState(goal);
    state.step_attempts[attempt.step_id] = (state.step_attempts[attempt.step_id] || 0) + 1;
    if (attempt.trace_id && !state.trace_ids.includes(attempt.trace_id)) state.trace_ids.push(attempt.trace_id);
  }
}

function markStepVerified(goal, stepIndex, stepId) {
  const state = ensurePlanState(goal);
  if (stepId && !state.completed_step_ids.includes(stepId)) state.completed_step_ids.push(stepId);
  state.current_step_index = stepIndex + 1;
}

function markPlanBlocked(planBinding) {
  if (!planBinding) return;
  try {
    const plan = getPlanRevision(planBinding.plan_id, planBinding.plan_version);
    if (plan?.status === 'running') recordPlanStatus({ id: plan.id, version: plan.version, status: 'blocked' });
  } catch { /* the goal ledger retains the authoritative blocked state */ }
}

export async function runGoal(goalId, { onProgress = null, chat = undefined, invoke = undefined, dispatch = undefined } = {}) {
  const goal = getGoal(goalId);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  let approvedPlan;
  try {
    approvedPlan = assertApprovedPlanRevision(goal);
  } catch (error) {
    // A legacy goal remains readable, but no plan-less execution can start.
    goal.status = 'blocked_plan';
    goal.stopped_reason = error.code || 'PLAN_APPROVAL_REQUIRED';
    saveGoal(goal);
    return goal;
  }
  if (goal.status === 'running') return goal;

  if (approvedPlan.status === 'approved') {
    approvedPlan = recordPlanStatus({ id: approvedPlan.id, version: approvedPlan.version, status: 'running' });
  }
  ensurePlanState(goal);
  goal.status = 'running';
  goal.started_at = now();
  saveGoal(goal);

  const budget = { ...DEFAULT_BUDGET, ...(goal.budget || {}) };
  const started = Date.now();
  let toolCalls = 0;
  let defers = 0;
  let steps = 0;

  while (true) {
    // the operator can stop or pause it at any attempt boundary
    const current = getGoal(goalId);
    if (!current || current.status === 'stopped' || current.status === 'paused' || current.stops !== goal.stops) {
      const paused = current?.status === 'paused';
      goal.status = paused ? 'paused' : 'stopped';
      goal.stopped_reason = current?.stopped_reason || (paused ? 'paused by operator' : 'stopped by operator');
      if (current && current.stops !== undefined) goal.stops = current.stops;
      break;
    }
    try {
      approvedPlan = assertApprovedPlanRevision(current);
    } catch (error) {
      goal.status = 'blocked_plan';
      goal.stopped_reason = error.code || 'PLAN_APPROVAL_REQUIRED';
      break;
    }
    const planState = ensurePlanState(goal);
    const activeStepIndex = approvedPlan.steps.findIndex((step) => !planState.completed_step_ids.includes(step.id));
    if (activeStepIndex < 0) {
      const finalChecks = await evaluateAcceptanceAsync(goal, {
        workspace: goal.workspace,
        reply: goal.attempts.at(-1)?.reply || '',
        toolCalls: goal.attempts.flatMap((entry) => entry.tool_calls || []),
        allowedCommands: goal.commands || [],
        verify: goal.verify === true,
        storageApproval: goal.storage_approval === true,
      });
      goal.acceptance_checks = finalChecks;
      if (finalChecks.length > 0 && finalChecks.every((check) => check.status === 'VERIFIED')) {
        goal.status = 'done';
        goal.completed_at = now();
        if (approvedPlan.status === 'running') {
          recordPlanStatus({ id: approvedPlan.id, version: approvedPlan.version, status: 'done' });
        }
      } else {
        goal.status = 'exhausted';
        goal.stopped_reason = 'goal acceptance was not verified after all plan steps completed';
      }
      break;
    }
    const activeStep = approvedPlan.steps[activeStepIndex];
    if (!activeStep.depends_on.every((dependency) => planState.completed_step_ids.includes(dependency))) {
      goal.status = 'blocked';
      goal.stopped_reason = `PLAN_DEPENDENCY_NOT_VERIFIED: ${activeStep.id}`;
      break;
    }
    const stepGoal = {
      ...goal,
      objective: activeStep.objective,
      acceptance: [...activeStep.verify],
      plan_step: activeStep,
    };
    if (steps >= budget.max_steps) { goal.status = 'exhausted'; goal.stopped_reason = `step budget reached (${budget.max_steps})`; break; }
    if (Date.now() - started > budget.max_ms) { goal.status = 'exhausted'; goal.stopped_reason = 'time budget reached'; break; }
    if (toolCalls >= budget.max_tool_calls) { goal.status = 'exhausted'; goal.stopped_reason = `tool-call budget reached (${budget.max_tool_calls})`; break; }

    const attempt = {
      n: steps + 1,
      at: now(),
      plan_id: approvedPlan.id,
      plan_version: approvedPlan.version,
      step_id: activeStep.id,
      step_index: activeStepIndex,
      tool_calls: [], reply: '', checks: [], verdict: 'UNVERIFIED', summary: '',
    };
    const trace = new ExecutionTrace({
      publish: () => {},
      planStep: { plan_id: approvedPlan.id, plan_version: approvedPlan.version, step_id: activeStep.id },
    });
    attempt.trace_id = trace.id;

    // A TEST-ONLY attempt boundary hook.
    //
    // It exists so an acceptance fault can be injected at an attempt BOUNDARY -
    // deterministically, without racing the loop and without giving the model
    // any corrective instruction. It is INERT unless the environment names a
    // hook module, so production behaviour is unchanged.
    const hookResult = await runAttemptHook(goal, attempt);
    if (hookResult !== null) attempt.hook = hookResult;

    // A DEVELOPMENT MISSION is executed by a delegated implementation
    // specialist, dispatched DETERMINISTICALLY at this orchestration layer.
    //
    // The Resident is the router and the conversation. Its own prompt says a
    // multi-file project build is not its work. Measured over four attempts, it
    // narrated the plan and emitted no tool call at all - so the mission never
    // entered the delegation lane. Here it does, through the EXISTING broker.
    //
    // The dispatch is recorded on the attempt with the delegate identity, the
    // process/session id, the model/provider route and the artifacts.
    let dispatched = null;
    if (isDevelopmentMission(stepGoal)) {
      if (!activeStep.tools.some((tool) => tool.name === 'delegate_create')) {
        attempt.verdict = 'BLOCKED';
        attempt.summary = `PLAN_TOOL_NOT_IN_STEP: delegate_create is required for development step ${activeStep.id}`;
        trace.add('delegation.completed', { ok: false, error: 'PLAN_TOOL_NOT_IN_STEP' });
        attempt.execution_trace = trace.complete({ status: 'blocked' });
        appendAttempt(goal, attempt);
        steps += 1;
        goal.status = 'blocked';
        goal.stopped_reason = attempt.summary;
        saveGoal(goal);
        break;
      }
      trace.add('delegation.started', { step_objective: activeStep.objective });
      // THE RECOVERY CONTEXT. The previous attempt's VERIFIED failures are the
      // only thing that lets a specialist recover rather than repeat: a fresh
      // specialist with the same objective and no knowledge of what failed will
      // fail the same way. The recorded failures are carried UNCHANGED.
      const priorFailures = (goal.attempts || [])
        .filter((a) => a.verdict === 'NOT_MET' && a.step_id === activeStep.id)
        .map((a) => ({
          attempt: a.n,
          failed: (a.checks || []).filter((c) => c.status !== 'VERIFIED')
            .map((c) => ({ criterion: c.criterion, status: c.status, detail: c.detail })),
          summary: a.summary,
        }))
        .slice(-3);
      dispatched = await (dispatch || dispatchDevelopmentMission)({
        objective: stepGoal.objective,
        recovery: priorFailures,
        projectRoot: stepGoal.workspace,
        acceptance: stepGoal.acceptance,
        commands: stepGoal.commands || [],
        operatorAuthenticated: stepGoal.operator_requested === true,
        timeoutMs: Math.max(60000, Math.min(600000, budget.max_ms - (Date.now() - started))),
      });
      trace.add('delegation.completed', {
        ok: dispatched?.ok === true,
        error: dispatched?.error ?? null,
        specialist: dispatched?.delegate?.specialist ?? null,
        task_id: dispatched?.delegate?.task_id ?? null,
      });
      attempt.dispatch = dispatched?.ok
        ? {
          ok: true,
          delegate: dispatched.delegate,
          status: dispatched.status,
          dispatch_status: dispatched.dispatch_status,
          cost: dispatched.cost ?? null,
        }
        : { ok: false, error: dispatched?.error || 'DISPATCH_FAILED', detail: dispatched?.detail || null };

      if (!dispatched?.ok) {
        // FAIL CLOSED. Without an authorised implementation specialist the
        // mission cannot be performed, and pretending otherwise would be a
        // claim about work nobody did.
        attempt.verdict = 'NOT_MET';
        attempt.summary = `the mission could not be dispatched: ${dispatched?.error || 'DISPATCH_FAILED'} ${dispatched?.detail || ''}`.trim();
        attempt.execution_trace = trace.complete({ status: 'failed' });
        appendAttempt(goal, attempt);
        steps += 1;
        goal.status = 'exhausted';
        goal.stopped_reason = attempt.summary;
        saveGoal(goal);
        if (onProgress) { try { onProgress(goal); } catch { /* progress must never break the loop */ } }
        break;
      }

      // The criteria are judged IMMEDIATELY after the dispatch, before a
      // Resident turn is spent. A Resident turn costs 14-126 s on this box and
      // is only worth paying when the mission did not land.
      const earlyChecks = await evaluateAcceptanceAsync(stepGoal, {
        workspace: stepGoal.workspace,
        reply: String(dispatched.result_text || ''),
        toolCalls: [`delegate:${dispatched.delegate?.specialist || 'unknown'}`],
        allowedCommands: stepGoal.commands || [],
        verify: stepGoal.verify === true,
        storageApproval: stepGoal.storage_approval === true,
      });
      attempt.checks = earlyChecks;
      attempt.dispatch_checks = earlyChecks;
      const earlyAllVerified = earlyChecks.length > 0 && earlyChecks.every((c) => c.status === 'VERIFIED');
      if (earlyAllVerified) {
        attempt.verdict = 'MET';
        attempt.summary = 'the delegated specialist produced a verified step result';
        attempt.reply = String(dispatched.result_text || '').slice(0, 4000);
        attempt.execution_trace = trace.complete({ status: 'completed' });
        appendAttempt(goal, attempt);
        steps += 1;
        markStepVerified(goal, activeStepIndex, activeStep.id);
        saveProgress(goal, goalId);
        if (onProgress) { try { onProgress(goal); } catch { /* progress must never break the loop */ } }
        continue;
      }
      // Not verified. The failure becomes the next attempt's context, and the
      // Resident is asked to explain or correct it.
      attempt.verdict = 'NOT_MET';
      attempt.summary = earlyChecks
        .filter((c) => c.status !== 'VERIFIED')
        .map((c) => `${c.criterion} -> ${c.status}: ${c.detail}`)
        .join('; ').slice(0, 600);
    }

    const message = buildAttemptMessage(stepGoal, attempt, goal.attempts);

    let out = null;
    try {
      // THE GOAL TURN IS LEAN. The legal capability universe with every
      // description, the device state, the mesh state and the memory prose
      // are irrelevant to a mission: the mission is dispatched to a specialist
      // and judged by the exit code of a real test run. Carrying them cost
      // 2,096-2,176 prompt tokens for a one-sentence goal and bought nothing.
      // What the goal turn DOES keep is in the message above: the objective,
      // the workspace, the write roots, the project identity and checkpoint,
      // the authority boundaries, the acceptance criteria and the previous
      // verified failures.
      out = await handleMessage(message, {
        executionTrace: trace,
        chat,
        invoke,
        legalTools: activeStep.tools.map((tool) => ({ name: tool.name, class: tool.authority_class })),
        planStep: {
          plan_id: approvedPlan.id,
          plan_version: approvedPlan.version,
          step_id: activeStep.id,
          tools: activeStep.tools.map((tool) => tool.name),
        },
        // THE GOAL-SCOPED PROJECTION.
        //
        // A goal turn needs five things: the objective and its constraints,
        // the project identity and checkpoint, the delegation contract, the
        // authority boundaries, and the acceptance criteria plus the previous
        // verified failures. Four of the five are in the MESSAGE above.
        //
        // What it does NOT need is the whole resident projection: the machine
        // state, the mesh state, the mission state, the capability census, the
        // authority dump and the durable memory prose. Those are for a turn
        // that is asking about the machine.
        //
        // MEASURED (2026-11-18): the full projection body was 15,925 chars
        // and the legal tool universe 5,382 - 21,356 chars of prompt for a
        // one-sentence goal. The `lean` flag alone saved only 1,140 chars,
        // because the bulk is the projection BODY and the tool universe, not
        // the tool descriptions.
        //
        // The legal universe is deliberately NOT narrowed: `opts.legalTools`
        // falls back to the full list, so the resident's AUTHORITY is
        // unchanged. Only what is SHOWN is smaller. A tool the operator names
        // exactly is still legal (the truth-precedence rule says so).
        projection: buildResidentProjection({
          minimal: true,
          identityState: projectIdentityInForce(createIdentityChain({ file: homePath('state', 'identity', 'chain.jsonl') })),
          runtimeIdentity: {
            name: 'Cipher',
            actor: 'cipher-resident',
            model: 'the certified resident',
            engine_build: CERTIFIED_BUILD_ID,
          },
        }),
      });
    } catch (e) {
      attempt.verdict = 'ERROR';
      attempt.summary = `the turn failed: ${String(e?.message || e).slice(0, 200)}`;
      attempt.execution_trace = trace.complete({ status: 'failed' });
      appendAttempt(goal, attempt);
      steps += 1;
      saveProgress(goal, goalId);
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
        : failureKind === 'ENGINE_BUSY'
          ? 'the engine was busy answering another turn (ENGINE_BUSY); the goal waited for it'
          : `the engine was not available (${failureKind}); the goal waited for it`;
      attempt.deferred_at = now();
      attempt.pending_id = out?.failure?.pending_id ?? out?.pending_id ?? null;
      attempt.execution_trace = out?.execution_trace || trace.complete({ status: 'completed-with-failure' });
      appendAttempt(goal, attempt);
      saveProgress(goal, goalId);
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
    // The engine's own accounting for this turn, so the receipt can state what
    // the context COST in prompt tokens and not only what it said.
    attempt.engine = out?.engine
      ? {
        run_id: out.engine.run_id ?? null,
        build_id: out.engine.build_id ?? null,
        model: out.engine.model ?? null,
        usage: out.engine.usage ?? null,
        timings: out.engine.timings ?? null,
      }
      : null;
    const evs = out?.execution_trace?.events || [];
    attempt.execution_trace = out?.execution_trace || trace.complete({ status: 'completed' });
    attempt.tool_calls = evs.filter((e) => e.kind === 'tool.execution.started').map((e) => e.data?.tool).filter(Boolean);
    toolCalls += attempt.tool_calls.length;

    const checks = await evaluateAcceptanceAsync(stepGoal, {
      workspace: stepGoal.workspace,
      reply: attempt.reply,
      toolCalls: attempt.tool_calls,
      allowedCommands: stepGoal.commands || [],
      verify: stepGoal.verify === true,
      storageApproval: stepGoal.storage_approval === true,
    });
    attempt.checks = checks;
    const allVerified = checks.length > 0 && checks.every((c) => c.status === 'VERIFIED');
    const anyFailed = checks.some((c) => c.status === 'FAILED');
    attempt.verdict = allVerified ? 'MET' : anyFailed ? 'NOT_MET' : 'UNVERIFIED';
    attempt.summary = allVerified
      ? 'every criterion verified'
      : checks.filter((c) => c.status !== 'VERIFIED').map((c) => `${c.criterion} -> ${c.status}: ${c.detail}`).join('; ').slice(0, 400);
    appendAttempt(goal, attempt);
    steps += 1;
    if (allVerified) markStepVerified(goal, activeStepIndex, activeStep.id);
    saveProgress(goal, goalId);
    if (onProgress) { try { onProgress(goal); } catch { /* progress must never break the loop */ } }
  }

  carryOperatorAction(goal, goalId);
  // A PAUSED goal is not finished: the approved plan stays executable so the
  // run route can resume it. Only a stop, exhaustion or block ends the plan.
  if (goal.status !== 'done' && goal.status !== 'paused') markPlanBlocked(goal.plan_binding);
  if (goal.status !== 'paused') {
    goal.finished_at = now();
    goal.duration_ms = Date.now() - started;
  }
  goal.tool_calls = toolCalls;
  return saveGoal(goal);
}

/** Start a goal WITHOUT blocking the caller. The loop runs in the background
 *  and every attempt is persisted, so the operator can watch it and stop it. */
export function startGoal(goalId) {
  const goal = getGoal(goalId);
  if (!goal) { const e = new Error('GOAL_NOT_FOUND'); e.code = 'GOAL_NOT_FOUND'; throw e; }
  assertApprovedPlanRevision(goal);
  if (goal.status === 'running') return goal;
  // fire and forget: the loop is bounded and every attempt is on the ledger
  setTimeout(() => { runGoal(goalId).catch(() => { /* the goal's own state records the failure */ }); }, 10);
  return goal;
}

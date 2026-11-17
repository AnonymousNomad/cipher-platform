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

export function createGoal({ objective, acceptance = [], workspace = null, budget = {}, title = null } = {}) {
  if (typeof objective !== 'string' || !objective.trim()) {
    const e = new Error('OBJECTIVE_REQUIRED'); e.code = 'OBJECTIVE_REQUIRED'; throw e;
  }
  const rec = {
    schema: GOAL_SCHEMA,
    id: 'g_' + crypto.randomUUID(),
    title: title || objective.slice(0, 80),
    objective: objective.trim(),
    acceptance: acceptance.map((a) => String(a)),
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

    const checks = evaluateAcceptance(goal, { workspace: goal.workspace, reply: attempt.reply, toolCalls: attempt.tool_calls });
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

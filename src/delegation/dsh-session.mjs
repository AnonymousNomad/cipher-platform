// dsh-session.mjs -- READ-ONLY projection of the DeepSeek Harness session state.
//
// WHY THIS EXISTS
// ---------------
// The DSH app persists its own session state in a durable store, and that store
// already carries PLAN, GOAL, TODOS and AGENT TEAMWORK as first-class,
// machine-readable cells (verified 2026-11-26 against the live store).
//
// That means the Cipher DSH tab can show what DeepSeek is ACTUALLY doing -
// instead of a chat box that pretends. A tab with a bare composer and no
// state is a fake surface: it looks like a product and carries no truth.
//
// WHAT IT NEVER DOES
//   * never WRITES into the DSH store - this file opens for reading only
//   * never claims a plan is active unless the store says `active: true`
//   * never invents a goal, a todo or a teammate that is not on disk
//   * never reads a credential or a private conversation body
//
// The cells are versioned (`{ver, seq, val}`). Only `val` is projected, and a
// cell whose `val` is absent is reported as ABSENT - never as an empty
// success. A missing cell is a fact, not a zero.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// The DSH durable layer lives in the user's profile. It is the same store the
// DSH app itself reads, and it survives app updates.
function dshProfileHome() {
  return process.env.CIPHER_DSH_PROFILE_HOME
    || path.join(os.homedir(), '.dsh');
}

function sessionStoreDir() {
  return path.join(dshProfileHome(), 'storages', 'session_projcache', 'sessions');
}

export function sessionFile(sessionId) {
  const id = String(sessionId || '').trim();
  if (!id) return null;
  // The id is a session id, never a path. A separator or a traversal in it is
  // refused rather than sanitised into something that points somewhere else.
  if (!/^[A-Za-z0-9._-]+$/.test(id)) return null;
  return path.join(sessionStoreDir(), `${id}.json`);
}

// A versioned cell -> its value, or a stated ABSENCE.
function cell(row, key) {
  const c = row && row[key];
  if (!c || typeof c !== 'object') return { present: false, value: null, ver: null, seq: null };
  return {
    present: Object.prototype.hasOwnProperty.call(c, 'val'),
    value: c.val === undefined ? null : c.val,
    ver: c.ver ?? null,
    seq: c.seq ?? null,
  };
}

/**
 * Read one DSH session and project its plan / goal / todos / agent team.
 *
 * Returns a report that is honest about absence: `found: false` when the
 * session file is not on disk, which is a different statement from "the
 * session has no plan".
 */
export function readSession(sessionId) {
  const file = sessionFile(sessionId);
  const report = {
    session_id: sessionId || null,
    store: sessionStoreDir(),
    found: false,
    readable: false,
    reason: null,
    identity: null,
    title: null,
    plan: null,
    goal: null,
    todos: null,
    agent_team: null,
    agent_preset: null,
    approval: null,
    sandbox_mode: null,
    turn_boundary: null,
    working_directory: null,
    rows: 0,
  };
  if (!file) {
    report.reason = 'SESSION_ID_INVALID';
    return report;
  }
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    report.reason = err && err.code === 'ENOENT' ? 'SESSION_NOT_ON_DISK' : 'SESSION_UNREADABLE';
    return report;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    report.reason = 'SESSION_UNPARSEABLE';
    return report;
  }
  const record = parsed && typeof parsed === 'object' ? parsed.record : null;
  // `record.rows` is a MAP of cell-name -> {ver, seq, val}, NOT an array.
  // (MEASURED 2026-11-26: reading it as an array silently produced ZERO
  // state and reported "SESSION_HAS_NO_STATE_ROWS" for a session that
  // carries a plan, a goal and an approval policy.)
  const rows = record && record.rows && typeof record.rows === 'object' && !Array.isArray(record.rows)
    ? record.rows
    : null;
  report.found = true;
  report.readable = true;
  report.rows = rows ? Object.keys(rows).length : 0;
  report.identity = (record && record.identity) || null;
  if (!rows) {
    report.reason = 'SESSION_HAS_NO_STATE_ROWS';
    return report;
  }

  const row = rows;
  const title = cell(row, 'title');
  report.title = title.present ? (typeof title.value === 'string' ? title.value : null) : null;
  const preset = cell(row, 'agentPreset');
  report.agent_preset = {
    present: preset.present,
    // A session that records a preset cannot be machine-adopted by DSH.
    adoptable: preset.present && preset.value === null,
    value: preset.value,
  };

  // The approval policy and the sandbox mode are DSH's own gates. They are
  // the reason the DSH lane is worth having: the harness asks before it
  // acts, and it says which mode it is acting in.
  const approval = cell(row, 'approvalState');
  const av = approval.value && typeof approval.value === 'object' ? approval.value : null;
  report.approval = {
    present: approval.present,
    policy: av ? av.policy ?? null : (approval.present ? approval.value : null),
    turn_open: av ? av.turnOpen === true : null,
  };
  const sandbox = cell(row, 'sandboxMode');
  report.sandbox_mode = { present: sandbox.present, value: sandbox.value };
  const boundary = cell(row, 'turnBoundary');
  const bv = boundary.value && typeof boundary.value === 'object' ? boundary.value : null;
  report.turn_boundary = {
    present: boundary.present,
    last_turn: bv ? bv.lastTurn ?? null : null,
    turn_open: bv ? (bv.openTurnStartSeq !== null && bv.openTurnStartSeq !== undefined) : null,
  };
  const wd = cell(row, 'workingDirectory');
  report.working_directory = { present: wd.present, value: wd.value ?? null };

  const plan = cell(row, 'plan');
  report.plan = {
    present: plan.present,
    active: plan.value && plan.value.active === true,
    wanted: plan.value ? plan.value.wanted ?? null : null,
    running: plan.value ? plan.value.running ?? null : null,
    entered: plan.value ? plan.value.entered ?? null : null,
  };

  const goal = cell(row, 'goal');
  const current = goal.value && goal.value.current ? goal.value.current.goal : null;
  report.goal = {
    present: goal.present,
    has_goal: Boolean(current),
    id: current ? current.id ?? null : null,
    revision: current ? current.revision ?? null : null,
    objective: current ? current.objective ?? null : null,
    failure: goal.value ? goal.value.failure ?? null : null,
    seen_goal_ids: goal.value && Array.isArray(goal.value.seenGoalIds) ? goal.value.seenGoalIds.length : 0,
  };

  const todos = cell(row, 'todos');
  report.todos = {
    present: todos.present,
    items: Array.isArray(todos.value) ? todos.value : (todos.value && Array.isArray(todos.value.items) ? todos.value.items : null),
  };

  const team = cell(row, 'agentTeam');
  const tv = team.value && typeof team.value === 'object' ? team.value : null;
  report.agent_team = {
    present: team.present,
    id: tv ? tv.id ?? null : null,
    task_count: tv && Array.isArray(tv.tasks) ? tv.tasks.length : 0,
    next_task_number: tv ? tv.nextTaskNumber ?? null : null,
    tasks: tv && Array.isArray(tv.tasks) ? tv.tasks : [],
  };

  return report;
}

/**
 * Every session in the store, newest first, with its goal and plan summary.
 *
 * The MACHINE lane session is the one Cipher dispatches to, and it is
 * usually empty - it is a worker waiting for a directive. The operator's own
 * desktop sessions are where the REAL work lives, so the tab must be able to
 * show them too. Reading them is observation, never adoption: a session
 * that records a preset cannot be machine-adopted by DSH, and this list does
 * not change that.
 */
export function listSessions(limit = 12) {
  const dir = sessionStoreDir();
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.startsWith('session-') && e.name.endsWith('.json'));
  } catch {
    return { store: dir, reason: 'STORE_UNREADABLE', sessions: [] };
  }
  const out = [];
  for (const e of entries) {
    const id = e.name.slice('session-'.length, -'.json'.length);
    let stat = null;
    try { stat = fs.statSync(path.join(dir, e.name)); } catch { /* ignore */ }
    const read = readSession(id);
    out.push({
      session_id: id,
      modified: stat ? stat.mtime.toISOString() : null,
      title: read.title ?? null,
      goal: read.goal && read.goal.objective ? String(read.goal.objective).slice(0, 220) : null,
      goal_id: read.goal ? read.goal.id : null,
      plan_active: read.plan ? read.plan.active : null,
      agent_preset: read.agent_preset ? read.agent_preset.value : null,
      adoptable: read.agent_preset ? read.agent_preset.adoptable : null,
      team_tasks: read.agent_team ? read.agent_team.task_count : null,
      cwd: read.identity && read.identity.cwd ? read.identity.cwd : null,
    });
  }
  out.sort((a, b) => String(b.modified || '').localeCompare(String(a.modified || '')));
  return { store: dir, sessions: out.slice(0, Math.max(1, Math.min(50, limit))) };
}

/**
 * The full DSH projection the Cipher tab renders: the ROUTE (is DeepSeek
 * even reachable from here?) and the SESSION (what is it actually doing?).
 *
 * `route` comes from the specialist adapter, which already fails closed - an
 * executable on disk is not availability.
 */
export function projectState({ routeStatus = null, sessionId = null } = {}) {
  const session = readSession(sessionId);
  const recent = listSessions(12);
  return {
    route: routeStatus
      ? {
        available: routeStatus.available === true,
        published_routes: routeStatus.published_routes ?? 0,
        models: routeStatus.models ?? {},
        specialists: routeStatus.specialists ?? {},
        reason: routeStatus.reason ?? null,
        executable: routeStatus.executable ?? null,
        interface: routeStatus.interface ?? null,
        egress: 'the model request leaves this machine - HTTPS to the declared provider',
      }
      : { available: false, published_routes: 0, models: {}, specialists: {}, reason: 'ROUTE_STATUS_UNAVAILABLE' },
    session,
    recent_sessions: recent.sessions,
  };
}

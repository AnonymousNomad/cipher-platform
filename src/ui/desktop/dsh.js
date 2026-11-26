// CIPHER / FIELD UNIT - the DSH surface.
//
// The DSH tab is NOT a chat box. It is the human-facing side of the
// DeepSeek Harness specialist route, and it renders what the harness is
// ACTUALLY doing: the route's real availability, and the plan, goal, todos
// and agent-team cells that are on disk in the DSH session store.
//
// The rule this file obeys: a value is shown because it was READ, never
// because it would look good. A cell that is absent on disk says ABSENT.

'use strict';

const $ = (id) => document.getElementById(id);
const el = {
  routeChip: $('route-chip'), routeText: $('route-text'), note: $('dsh-note'),
  sbRoute: $('sb-route'), sbSession: $('sb-session'), sbPlan: $('sb-plan'),
  sbGoal: $('sb-goal'), sbTeam: $('sb-team'),
  rSpec: $('r-spec'), rModel: $('r-model'), rProvider: $('r-provider'),
  rState: $('r-state'), rReason: $('r-reason'), rEgress: $('r-egress'),
  rSession: $('r-session'), rCwd: $('r-cwd'),
  goalState: $('goal-state'), goalObjective: $('goal-objective'), goalId: $('goal-id'),
  goalRev: $('goal-rev'), goalFail: $('goal-fail'),
  planState: $('plan-state'), planActive: $('plan-active'), planWanted: $('plan-wanted'),
  planRunning: $('plan-running'), planEntered: $('plan-entered'),
  todosState: $('todos-state'), todosList: $('todos-list'),
  teamState: $('team-state'), teamCount: $('team-count'), teamNext: $('team-next'),
  teamList: $('team-list'),
  consult: $('consult'),
  consultState: $('consult-state'), consultHint: $('consult-hint'), consultResult: $('consult-result'),
  identState: $('ident-state'), iPreset: $('i-preset'), iAdopt: $('i-adopt'), iRows: $('i-rows'),
  gatesState: $('gates-state'), gApproval: $('g-approval'), gSandbox: $('g-sandbox'),
  gTurn: $('g-turn'), gWorkdir: $('g-workdir'),
  recentState: $('recent-state'), recentList: $('recent-list'),
  objective: $('objective'), acceptance: $('acceptance'),
};

const S = { csrf: null, busy: false, timer: null };

const dash = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

function setChip(node, on, label) {
  if (!node) return;
  node.classList.toggle('lx-on', Boolean(on));
  if (label) node.lastChild.textContent = label;
}

function note(text) { if (el.note) el.note.textContent = String(text); }

// A short readable form of a boolean that came from a state cell.
function boolText(v) {
  if (v === true) return 'YES';
  if (v === false) return 'NO';
  return '-';
}

function kv(node, value) { if (node) node.textContent = dash(value); }

function renderList(node, items, render) {
  if (!node) return;
  node.replaceChildren();
  if (!Array.isArray(items) || !items.length) {
    const empty = document.createElement('p');
    empty.className = 'dsh-empty';
    empty.textContent = 'nothing on disk';
    node.appendChild(empty);
    return;
  }
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'dsh-row';
    row.appendChild(render(item));
    node.appendChild(row);
  }
}

function renderState(state) {
  const route = state && state.route ? state.route : null;
  const session = state && state.session ? state.session : null;

  // ---- the route ---------------------------------------------------------
  const specs = route && route.specialists ? Object.entries(route.specialists) : [];
  const spec = specs.length ? specs[0] : null;
  el.rSpec.textContent = spec ? spec[0].toUpperCase() : 'DS-41';
  el.rModel.textContent = spec && spec[1].model ? spec[1].model : dash(route && route.models && route.models['ds-41']);
  el.rProvider.textContent = spec && spec[1].state === 'PUBLISHED' ? 'amd-token-plan2' : '-';
  el.rState.textContent = spec ? spec[1].state : 'UNKNOWN';
  el.rReason.textContent = spec && spec[1].reason ? spec[1].reason : (route && route.reason) || '-';
  el.rEgress.textContent = route && route.egress ? route.egress : 'not published';
  el.routeChip.className = route && route.available ? 'eng' : 'eng err';
  el.routeText.textContent = route && route.available ? 'ROUTE LIVE' : 'ROUTE DOWN';
  setChip(el.sbRoute, Boolean(route && route.available));

  // ---- the session -------------------------------------------------------
  const found = Boolean(session && session.found);
  const readable = Boolean(session && session.readable);
  el.rSession.textContent = session && session.session_id ? String(session.session_id).slice(0, 18) : '-';
  el.rCwd.textContent = session && session.identity && session.identity.cwd ? String(session.identity.cwd) : '-';
  setChip(el.sbSession, readable, readable ? 'SESSION' : 'NO SESSION');
  el.identState.textContent = readable ? 'READ' : 'ABSENT';
  el.iPreset.textContent = session && session.agent_preset
    ? (session.agent_preset.present ? dash(session.agent_preset.value) : 'ABSENT')
    : '-';
  el.iAdopt.textContent = session && session.agent_preset ? boolText(session.agent_preset.adoptable) : '-';
  el.iRows.textContent = session ? String(session.rows ?? 0) : '-';

  // ---- the goal ----------------------------------------------------------
  const goal = session && session.goal ? session.goal : null;
  el.goalState.textContent = goal && goal.has_goal ? 'ACTIVE' : (goal && goal.present ? 'NONE ON DISK' : 'ABSENT');
  el.goalObjective.textContent = goal && goal.objective
    ? String(goal.objective)
    : 'No goal is recorded in the harness session store.';
  kv(el.goalId, goal && goal.id);
  kv(el.goalRev, goal && goal.revision);
  kv(el.goalFail, goal && goal.failure ? JSON.stringify(goal.failure) : 'none');
  setChip(el.sbGoal, Boolean(goal && goal.has_goal));

  // ---- the plan ----------------------------------------------------------
  const plan = session && session.plan ? session.plan : null;
  el.planState.textContent = plan && plan.active ? 'ACTIVE' : (plan && plan.present ? 'IDLE' : 'ABSENT');
  kv(el.planActive, plan ? boolText(plan.active) : null);
  kv(el.planWanted, plan ? dash(plan.wanted) : null);
  kv(el.planRunning, plan ? dash(plan.running) : null);
  kv(el.planEntered, plan ? boolText(plan.entered) : null);
  setChip(el.sbPlan, Boolean(plan && plan.active));

  // ---- the todos ---------------------------------------------------------
  const todos = session && session.todos ? session.todos : null;
  const items = todos && Array.isArray(todos.items) ? todos.items : null;
  el.todosState.textContent = todos && !todos.present ? 'ABSENT' : (items && items.length ? items.length + ' ON DISK' : 'NONE');
  renderList(el.todosList, items, (item) => {
    const b = document.createElement('b');
    if (item && typeof item === 'object') {
      b.textContent = String(item.text ?? item.title ?? item.label ?? JSON.stringify(item)).slice(0, 220);
    } else {
      b.textContent = String(item).slice(0, 220);
    }
    return b;
  });

  // ---- the agent team ----------------------------------------------------
  const team = session && session.agent_team ? session.agent_team : null;
  el.teamState.textContent = team && !team.present ? 'ABSENT' : (team && team.task_count ? team.task_count + ' TASK(S)' : 'IDLE');
  kv(el.teamCount, team ? team.task_count : null);
  kv(el.teamNext, team ? team.next_task_number : null);
  setChip(el.sbTeam, Boolean(team && team.task_count));
  renderList(el.teamList, team ? team.tasks : null, (task) => {
    const b = document.createElement('b');
    if (task && typeof task === 'object') {
      const label = task.title ?? task.objective ?? task.name ?? task.id ?? JSON.stringify(task);
      b.textContent = String(label).slice(0, 220);
    } else {
      b.textContent = String(task).slice(0, 220);
    }
    return b;
  });

  // ---- the harness's own gates -------------------------------------------
  // These are the harness's settings, read from its own session record. They
  // are the reason the DSH lane is worth having: it asks before it acts, and
  // it states which mode it acts in.
  const approval = session && session.approval ? session.approval : null;
  const sandbox = session && session.sandbox_mode ? session.sandbox_mode : null;
  const boundary = session && session.turn_boundary ? session.turn_boundary : null;
  el.gatesState.textContent = approval && approval.present ? 'READ' : 'ABSENT';
  el.gApproval.textContent = approval && approval.present
    ? (approval.policy ? String(approval.policy).toUpperCase() : 'UNSTATED') + (approval.turn_open ? ' - TURN OPEN' : '')
    : '-';
  el.gSandbox.textContent = sandbox && sandbox.present ? dash(sandbox.value) : '-';
  el.gTurn.textContent = boundary && boundary.present
    ? (boundary.last_turn !== null && boundary.last_turn !== undefined ? 'LAST ' + boundary.last_turn : 'NO TURN') + (boundary.turn_open ? ' - OPEN' : '')
    : '-';
  el.gWorkdir.textContent = session && session.working_directory && session.working_directory.present
    ? dash(session.working_directory.value)
    : dash(session && session.identity ? session.identity.cwd : null);

  // ---- the other sessions in the store -----------------------------------
  // The machine lane session is usually empty - it is a worker waiting for a
  // directive. The operator's own sessions are where the real work is, so the
  // tab shows them too. Reading is observation, never adoption.
  const recent = Array.isArray(state && state.recent_sessions) ? state.recent_sessions : [];
  el.recentState.textContent = recent.length ? recent.length + ' IN THE STORE' : 'NONE';
  renderList(el.recentList, recent, (s) => {
    const b = document.createElement('b');
    const head = s.title || s.goal || s.session_id;
    b.textContent = String(head).slice(0, 220);
    const meta = document.createElement('span');
    meta.className = 'dsh-row-meta';
    const bits = [];
    bits.push(s.session_id ? s.session_id.slice(0, 8) : '-');
    if (s.plan_active === true) bits.push('PLAN ACTIVE');
    if (s.team_tasks) bits.push(s.team_tasks + ' TEAM TASK(S)');
    bits.push(s.adoptable === true ? 'MACHINE-ADOPTABLE' : 'PRESET-BOUND');
    meta.textContent = bits.join('  |  ');
    const wrap = document.createElement('span');
    wrap.append(b, meta);
    return wrap;
  });

  const why = session && session.reason ? session.reason : null;
  note(why ? 'session store: ' + why : 'session store read - ' + (session && session.session_id ? session.session_id : 'no session bound'));
}

// ---- daemon calls ---------------------------------------------------------

async function call(path, opts) {
  const init = Object.assign({ method: 'GET', credentials: 'same-origin', headers: {} }, opts || {});
  const res = await fetch(path, init);
  const text = await res.text();
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch { body = { raw: text }; } }
  if (!res.ok) {
    const code = body && body.error ? String(body.error) : 'HTTP_' + res.status;
    const e = new Error(code);
    e.code = code;
    e.status = res.status;
    throw e;
  }
  return body;
}

async function refresh() {
  try {
    const state = await call('/api/dsh/state');
    renderState(state);
  } catch (e) {
    note('the DSH projection failed: ' + (e.code || 'unknown'));
    el.routeText.textContent = 'UNREACHABLE';
    el.routeChip.className = 'eng err';
  }
}

// ---- the consult ----------------------------------------------------------

function showResult(node, title, body, cls) {
  if (!node) return;
  node.hidden = false;
  node.className = 'dsh-result ' + (cls || '');
  node.replaceChildren();
  const h = document.createElement('b');
  h.textContent = title;
  const p = document.createElement('span');
  p.textContent = body;
  node.append(h, p);
}

async function consult() {
  if (S.busy) return;
  const objective = el.objective.value.trim();
  if (!objective) { note('a consult needs an objective'); el.objective.focus(); return; }
  S.busy = true;
  el.consult.setAttribute('disabled', 'disabled');
  el.consultState.lastChild.textContent = 'RUNNING';
  el.consultHint.textContent = 'THE SPECIALIST IS WORKING - THIS CAN TAKE A MOMENT';
  el.consultResult.hidden = true;
  const acceptance = el.acceptance.value.trim();
  const body = {
    specialist: 'ds-41',
    objective,
    acceptance_criteria: acceptance ? [acceptance] : [],
  };
  try {
    const r = await call('/api/delegation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': S.csrf || '' },
      body: JSON.stringify(body),
    });
    const task = r && r.task ? r.task : null;
    const status = task && task.status ? task.status : (r && r.ok ? 'DISPATCHED' : 'UNKNOWN');
    const reply = task && task.result ? String(task.result).slice(0, 1200)
      : (r && r.reply ? String(r.reply).slice(0, 1200) : 'no reply field in the response');
    showResult(el.consultResult, 'CONSULT ' + String(status).toUpperCase(), reply, status === 'COMPLETE' ? 'ok' : 'warn');
    el.consultState.lastChild.textContent = 'DONE';
    note('the consult finished with status ' + status);
  } catch (e) {
    showResult(el.consultResult, 'CONSULT REFUSED', (e.code || 'UNKNOWN') + (e.status ? ' (' + e.status + ')' : '') + ' - the specialist did not answer.', 'bad');
    el.consultState.lastChild.textContent = 'REFUSED';
    note('the consult failed: ' + (e.code || 'unknown'));
  } finally {
    S.busy = false;
    el.consult.removeAttribute('disabled');
    el.consultHint.textContent = 'THE OPERATOR\'S WORD IS THE APPROVAL';
  }
}

// ---- boot -----------------------------------------------------------------

async function boot() {
  try {
    const s = await call('/api/session');
    S.csrf = s && s.csrf ? s.csrf : null;
  } catch {
    S.csrf = null;
  }
  if (!S.csrf) {
    note('no operator session - this surface cannot read the harness state');
    el.routeText.textContent = 'NO SESSION';
    el.routeChip.className = 'eng err';
    return;
  }
  await refresh();
  // The harness moves on its own. A surface that only reads once is a
  // screenshot, not a cockpit.
  S.timer = setInterval(refresh, 5000);
}

el.consult.addEventListener('click', consult);
boot();

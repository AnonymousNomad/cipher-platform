// CIPHER / FIELD UNIT - SURFACE 03 / CLOUD.
//
// The cloud tab is NOT a chat box. It is the human-facing side of the cloud
// tier, and it renders what OUR harness is actually doing: the one registry
// with its two tiers, the model roles as they are really scored (not yet),
// the approval matrix that decides every tool call, the delegation routes in
// both directions, and the receipts the runs produced.
//
// The rule this file obeys: a value is shown because it was READ, never
// because it would look good. A route that is not published says so, and a
// model that has never run says NOT RUN.

'use strict';

const $ = (id) => document.getElementById(id);

const el = {
  routeChip: $('route-chip'), routeText: $('route-text'), note: $('cloud-note'),
  sbTier: $('sb-tier'), sbMission: $('sb-mission'), sbRoutes: $('sb-routes'),
  sbReceipts: $('sb-receipts'), sbGates: $('sb-gates'),
  tierList: $('tier-list'), tTier: $('t-tier'),
  rEgress: $('r-egress'), rProvider: $('r-provider'), rGate: $('r-gate'), rCredits: $('r-credits'),
  missionState: $('mission-state'), missionObjective: $('mission-objective'),
  missionProvider: $('mission-provider'), missionModel: $('mission-model'), missionRequested: $('mission-requested'),
  missionRoute: $('mission-route'), missionResult: $('mission-result'),
  modelsState: $('models-state'), modelsList: $('models-list'),
  rolesState: $('roles-state'), rolesList: $('roles-list'),
  gatesState: $('gates-state'), gatesList: $('gates-list'),
  delegationState: $('delegation-state'), delegationList: $('delegation-list'),
  receiptsState: $('receipts-state'), receiptsList: $('receipts-list'),
  runState: $('run-state'), runHint: $('run-hint'), runResult: $('run-result'),
  objective: $('objective'), acceptance: $('acceptance'),
  modelSelect: $('model-select'), run: $('run'),
  identState: $('ident-state'), iHosted: $('i-hosted'), iTier: $('i-tier'), iExecuting: $('i-executing'), iRegistry: $('i-registry'),
};

const S = { csrf: null, busy: false, timer: null, selected: null, state: null };

const dash = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

function note(text) { if (el.note) el.note.textContent = String(text); }
function kv(node, value) { if (node) node.textContent = dash(value); }

function setChip(node, on) {
  if (!node) return;
  node.classList.toggle('lx-on', Boolean(on));
}

function row(title, meta) {
  const wrap = document.createElement('span');
  const titleNode = document.createElement('b');
  titleNode.textContent = title;
  wrap.append(titleNode);
  if (meta) {
    const metaNode = document.createElement('span');
    metaNode.className = 'cloud-row-meta';
    metaNode.textContent = meta;
    wrap.append(metaNode);
  }
  return wrap;
}

function renderList(node, items, render) {
  if (!node) return;
  node.replaceChildren();
  if (!Array.isArray(items) || !items.length) {
    const empty = document.createElement('p');
    empty.className = 'cloud-empty';
    empty.textContent = 'nothing recorded';
    node.append(empty);
    return;
  }
  for (const item of items) {
    const line = document.createElement('div');
    line.className = 'cloud-row';
    line.append(render(item));
    node.append(line);
  }
}

// ---- the tier ----------------------------------------------------------
// The model is chosen by clicking its own row, so the choice is always made
// on a card that also says what is known about that model.
function renderTier(state) {
  const cloudModels = state.models.filter((m) => m.tier === 'cloud');
  if (el.tierList) {
    el.tierList.replaceChildren();
    if (!cloudModels.length) {
      const empty = document.createElement('p');
      empty.className = 'cloud-empty';
      empty.textContent = 'no cloud-tier model registered';
      el.tierList.append(empty);
    }
    for (const model of cloudModels) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cloud-model';
      button.setAttribute('aria-pressed', String(S.selected === model.id));
      button.addEventListener('click', () => {
        S.selected = model.id;
        renderTier(state);
        renderIdentity(state);
      });
      const name = document.createElement('b');
      name.textContent = model.id;
      const tier = document.createElement('span');
      tier.textContent = String(model.tier).toUpperCase() + ' TIER   ' + String(model.execution).toUpperCase();
      const gate = document.createElement('em');
      gate.textContent = 'HOSTED ID ' + dash(model.hosted_api_id) + '   ' + dash(model.qualification_scope);
      button.append(name, tier, gate);
      el.tierList.append(button);
    }
  }
  kv(el.tTier, cloudModels.length ? cloudModels.length + ' CLOUD MODEL(S)' : 'NONE');
  if (el.modelSelect) {
    const wanted = S.selected && cloudModels.some((m) => m.id === S.selected)
      ? S.selected
      : (cloudModels[0] ? cloudModels[0].id : null);
    S.selected = wanted;
    el.modelSelect.replaceChildren();
    for (const model of cloudModels) {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.id;
      el.modelSelect.append(option);
    }
    if (wanted) el.modelSelect.value = wanted;
  }
}

function renderIdentity(state) {
  const model = state.models.find((m) => m.id === S.selected) || null;
  if (el.identState) el.identState.textContent = model ? 'READ' : 'NONE';
  kv(el.iHosted, model ? model.hosted_api_id : null);
  kv(el.iTier, model ? model.tier : null);
  // THE EXECUTING IDENTITY IS NOT A LITERAL IN THIS SURFACE. It comes from
  // the route layer (the cloud route's own identity) or from the last
  // mission's record, so the surface cannot claim an identity the product
  // does not own.
  const cloudRoute = (state.delegation.routes || []).find((route) => route.kind === 'cipher-cloud');
  const executing = (state.mission && state.mission.model) || (cloudRoute ? cloudRoute.model : null);
  kv(el.iExecuting, executing);
  kv(el.iRegistry, state.cloud_tier.registered + ' CLOUD / ' + state.local_tier.registered + ' LOCAL');
}

// ---- the projection ----------------------------------------------------
function renderState(state) {
  S.state = state;
  const honesty = state.honesty || {};
  if (el.routeChip) el.routeChip.className = 'eng';
  if (el.routeText) el.routeText.textContent = 'CLOUD READY';
  setChip(el.sbTier, (state.cloud_tier.registered || 0) > 0);
  setChip(el.sbMission, Boolean(state.mission && state.mission.state && state.mission.state !== 'NONE'));
  setChip(el.sbRoutes, (state.delegation.route_count || 0) > 0);
  setChip(el.sbReceipts, (state.receipts || []).length > 0);
  setChip(el.sbGates, true);

  kv(el.rProvider, honesty.provider);
  kv(el.rGate, honesty.real_model_gate);
  kv(el.rCredits, honesty.credits_spent);
  if (el.rEgress) {
    el.rEgress.textContent = 'network egress: ' + dash(honesty.network_egress)
      + '   provider: ' + dash(honesty.provider)
      + '   hosted ids: ' + dash(honesty.hosted_api_ids);
  }

  renderTier(state);
  renderIdentity(state);

  const mission = state.mission || { state: 'NONE' };
  if (el.missionState) el.missionState.textContent = dash(mission.state);
  if (el.missionObjective) {
    el.missionObjective.textContent = mission.objective
      ? String(mission.objective)
      : 'No mission is recorded on this surface.';
  }
  kv(el.missionProvider, honesty.provider);
  kv(el.missionModel, mission.model || 'NONE');
  kv(el.missionRequested, mission.requested_model || S.selected);
  kv(el.missionRoute, state.mission_route ? state.mission_route.state : 'UNKNOWN');
  kv(el.missionResult, mission.result ? String(mission.result) : 'NONE');

  if (el.modelsState) el.modelsState.textContent = state.models.length + ' REGISTERED';
  renderList(el.modelsList, state.models, (m) => row(m.id,
    String(m.tier).toUpperCase() + ' / ' + String(m.execution).toUpperCase()
    + '   hosted id ' + dash(m.hosted_api_id)
    + '   ' + dash(m.qualification_scope)));

  if (el.rolesState) el.rolesState.textContent = state.roles.length + ' HYPOTHESES';
  renderList(el.rolesList, state.roles, (r) => row(r.role,
    'primary ' + r.primary + '   ' + r.status));

  if (el.gatesState) el.gatesState.textContent = 'ONE MATRIX';
  const policy = state.policy || {};
  const gates = Object.keys(policy).map((key) => ({ cls: key, decision: policy[key] }));
  renderList(el.gatesList, gates, (g) => row(g.cls.toUpperCase(), g.decision));

  if (el.delegationState) el.delegationState.textContent = state.delegation.route_count + ' ROUTE(S)';
  renderList(el.delegationList, state.delegation.routes, (r) => row(dash(r.specialist),
    r.kind + '   ' + dash(r.model)
    + '   ' + dash(r.state)
    + (r.available ? '   AVAILABLE' : '   NOT AVAILABLE')
    + '   ' + dash(r.inference)
    // A SUBSTITUTED ID SAYS SO ON THE SURFACE. The reader must be able to
    // see that this lane stands in for another one, not guess why a ladder
    // tier is not in the table.
    + (r.substitutes ? '   SUBSTITUTES ' + r.substitutes : '')));

  if (el.receiptsState) el.receiptsState.textContent = state.receipt_state;
  renderList(el.receiptsList, state.receipts, (x) => row(dash(x.id || x.run_id),
    dash(x.kind) + '   ' + dash(x.model_id)
    + (x.requested_model_id ? '   (requested ' + dash(x.requested_model_id) + ')' : '')
    + (x.counterpart ? '   -> ' + dash(x.counterpart) : '')
    + '   ' + dash(x.status || (x.ok === true ? 'COMPLETE' : 'FAILED'))));

  // The mission control follows the ROUTE TABLE, never a hand-written flag.
  const ready = Boolean(state.mission_route && state.mission_route.state === 'READY');
  if (el.run) {
    el.run.disabled = !ready || S.busy;
    if (el.runHint) {
      el.runHint.textContent = ready
        ? 'THE PROVIDER IS A DETERMINISTIC FIXTURE - NO CREDITS'
        : 'THE MISSION ROUTE IS NOT REGISTERED';
    }
  }
  // THE COUNT IS COUNTED, NOT GUESSED, AND IT IS GRAMMATICAL.
  const receiptCount = (state.receipts || []).length;
  const receiptPhrase = receiptCount === 0 ? 'no receipts'
    : receiptCount === 1 ? '1 receipt'
    : receiptCount + ' receipts';
  note('harness projection read - ' + state.models.length + ' models, '
    + state.delegation.route_count + ' owned routes, '
    + receiptPhrase);
}

// ---- daemon calls ------------------------------------------------------
async function call(path, opts) {
  const init = Object.assign({ method: 'GET', credentials: 'same-origin', headers: {} }, opts || {});
  const res = await fetch(path, init);
  const text = await res.text();
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch { body = { raw: text }; } }
  if (!res.ok) {
    const code = body && body.error ? String(body.error) : 'HTTP_' + res.status;
    const error = new Error(code);
    error.code = code;
    error.status = res.status;
    throw error;
  }
  return body;
}

async function refresh() {
  try {
    const state = await call('/api/cloud/state');
    renderState(state);
  } catch (e) {
    // THE PAGE MUST NAME THE ROUTE IT COULD NOT READ: an unreadable
    // projection is not an empty one.
    note('the cloud projection failed - /api/cloud/state could not be read: ' + (e.code || 'unknown'));
    if (el.routeText) el.routeText.textContent = 'UNREACHABLE - /api/cloud/state';
    if (el.routeChip) el.routeChip.className = 'eng err';
  }
}

function showResult(title, body, cls) {
  if (!el.runResult) return;
  el.runResult.hidden = false;
  el.runResult.className = 'cloud-result ' + (cls || '');
  el.runResult.replaceChildren();
  const titleNode = document.createElement('b');
  titleNode.textContent = title;
  const bodyNode = document.createElement('span');
  bodyNode.textContent = body;
  el.runResult.append(titleNode, bodyNode);
}

// ---- the mission -------------------------------------------------------
async function runMission() {
  if (S.busy) return;
  const objective = el.objective.value.trim();
  if (!objective) { note('a mission needs an objective'); el.objective.focus(); return; }
  S.busy = true;
  if (el.run) el.run.setAttribute('disabled', 'disabled');
  if (el.runState) el.runState.lastChild.textContent = 'RUNNING';
  if (el.runResult) el.runResult.hidden = true;
  const acceptance = el.acceptance.value.trim();
  const body = {
    objective: objective,
    acceptance_criteria: acceptance ? [acceptance] : [],
    model: S.selected,
  };
  try {
    const created = await call('/api/cloud/mission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': S.csrf || '' },
      body: JSON.stringify(body),
    });
    const run = created && created.run ? created.run : null;
    const summary = run && run.summary ? run.summary : null;
    const calls = summary ? summary.calls : 0;
    const failed = summary ? summary.failed : 0;
    showResult('MISSION ' + (created && created.ok ? 'COMPLETE' : 'FAILED'),
      (run ? 'run ' + dash(run.run_id) + '  model ' + dash(run.model_id)
        + '  requested ' + dash(run.requested_model_id)
        + '  provider ' + dash(run.provider) + '  calls ' + calls + '  failed ' + failed
        + '  model_result ' + dash(run.model_result)
        : 'the mission produced no run record'),
      failed > 0 ? 'warn' : 'ok');
    if (el.runState) el.runState.lastChild.textContent = 'DONE';
    note('the mission finished with ' + calls + ' recorded call(s)');
    await refresh();
  } catch (e) {
    showResult('MISSION REFUSED',
      (e.code || 'UNKNOWN') + (e.status ? ' (' + e.status + ')' : '') + ' - the mission did not run.',
      'bad');
    if (el.runState) el.runState.lastChild.textContent = 'REFUSED';
    note('the mission failed: ' + (e.code || 'unknown'));
  } finally {
    S.busy = false;
    if (el.run) el.run.removeAttribute('disabled');
    if (S.state) renderState(S.state);
  }
}

// ---- boot --------------------------------------------------------------
async function boot() {
  try {
    const session = await call('/api/session');
    S.csrf = session && session.csrf ? session.csrf : null;
  } catch {
    S.csrf = null;
  }
  if (!S.csrf) {
    note('no operator session - /api/session granted none, so this surface cannot read the harness projection');
    if (el.routeText) el.routeText.textContent = 'NO SESSION - /api/session';
    if (el.routeChip) el.routeChip.className = 'eng err';
    return;
  }
  await refresh();
  // The harness moves on its own. A surface that only reads once is a
  // screenshot, not a cockpit.
  S.timer = setInterval(refresh, 5000);
}

if (el.run) el.run.addEventListener('click', runMission);
if (el.modelSelect) {
  el.modelSelect.addEventListener('change', () => {
    S.selected = el.modelSelect.value;
    if (S.state) { renderTier(S.state); renderIdentity(S.state); }
  });
}
boot();

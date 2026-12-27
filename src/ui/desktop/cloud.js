// 02 CLOUD - the cloud tier surface.
//
// It reads OUR projection (/api/cloud/state) and nothing else, renders
// credential PRESENCE and never a value, and every operator act goes through
// the operator route with the CSRF header.

const $ = (id) => document.getElementById(id);
const S = { state: null, provider: '', csrf: null };
const el = {};

async function readJson(path) {
  try {
    const res = await fetch(path);
    const text = await res.text();
    if (!res.ok) return { ok: false, status: res.status, body: null };
    try { return { ok: true, status: res.status, body: JSON.parse(text) }; } catch { return { ok: false, status: res.status, body: null }; }
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

function row(list, text, cls) {
  const li = document.createElement('li');
  if (cls) li.className = cls;
  li.textContent = text;
  list.appendChild(li);
  return li;
}

function renderProviders() {
  const list = $('providers-list');
  if (!list) return;
  list.replaceChildren();
  const state = S.state;
  if (!state || !Array.isArray(state.providers)) {
    row(list, 'this projection carries no provider block', 'empty');
    const note = $('providers-note');
    if (note) note.textContent = 'An older daemon answered without a provider block, so no slot can be named here.';
    return;
  }
  const discovery = Array.isArray(state.discovery) ? state.discovery : [];
  const select = $('provider-select');
  if (select) {
    const previous = S.provider;
    select.replaceChildren();
    const blank = document.createElement('option'); blank.value = ''; blank.textContent = 'choose a slot'; select.appendChild(blank);
    for (const slot of state.providers) {
      const option = document.createElement('option');
      option.value = slot.id;
      option.textContent = slot.display_name || slot.id;
      select.appendChild(option);
    }
    select.value = previous;
  }
  for (const slot of state.providers) {
    const found = discovery.find((entry) => entry && entry.provider === slot.id);
    const li = document.createElement('li');
    const name = document.createElement('b'); name.textContent = slot.display_name || slot.id; li.appendChild(name);
    const detail = document.createElement('span');
    detail.textContent = [
      slot.enabled === true ? 'ON' : 'OFF',
      'CREDENTIAL ' + (slot.credential && slot.credential.present === true ? 'PRESENT' : 'ABSENT'),
      'CEILING ' + (slot.ceiling && slot.ceiling.tokens !== null && slot.ceiling.tokens !== undefined ? slot.ceiling.tokens + ' tokens' : 'NOT SET'),
      'EGRESS ' + (slot.egress && slot.egress.state ? slot.egress.state : 'UNKNOWN'),
      found ? 'CATALOGUE ' + found.count : 'NOT DISCOVERED',
    ].join(' - ');
    li.appendChild(detail);
    list.appendChild(li);
  }
  const note = $('providers-note');
  if (note) note.textContent = 'Every row is read from the projection. A slot with no catalogue says NOT DISCOVERED.';
}

function renderHonesty() {
  const kv = $('honesty-kv');
  const note = $('honesty-note');
  const honesty = S.state && S.state.honesty ? S.state.honesty : null;
  if (!kv) return;
  kv.replaceChildren();
  if (!honesty) { if (note) note.textContent = 'The projection carried no honesty block.'; return; }
  for (const key of ['provider', 'model_result', 'real_model_gate', 'network_egress', 'credits_spent', 'cost_state', 'cached_tokens', 'cached_state', 'hosted_api_ids']) {
    const dt = document.createElement('dt'); dt.textContent = key.replace(/_/g, ' ').toUpperCase(); kv.appendChild(dt);
    // A cache reading the provider never reported stays NOT MEASURED here —
    // a null is never rendered as 0 (D005 R3).
    const shown = key === 'cached_tokens' && (honesty[key] === null || honesty[key] === undefined) ? 'NOT MEASURED' : String(honesty[key]);
    const dd = document.createElement('dd'); dd.textContent = shown; kv.appendChild(dd);
  }
  if (note) note.textContent = String(honesty.note || '');
}

function renderReceipts() {
  const list = $('receipts-list');
  if (!list) return;
  list.replaceChildren();
  const receipts = S.state && Array.isArray(S.state.receipts) ? S.state.receipts : null;
  if (!receipts) { row(list, 'this projection carries no receipt list', 'empty'); return; }
  if (!receipts.length) { row(list, 'NONE RECORDED', 'empty'); return; }
  for (const receipt of receipts.slice(-12).reverse()) {
    const li = document.createElement('li');
    const name = document.createElement('b'); name.textContent = String(receipt.model_id || receipt.kind || 'receipt'); li.appendChild(name);
    const detail = document.createElement('span');
    detail.textContent = [receipt.tier, receipt.status, receipt.requested_model_id ? 'REQUESTED ' + receipt.requested_model_id : null, receipt.evidence_sha256 ? receipt.evidence_sha256.slice(0, 12) : null, receipt.cached_state ? 'CACHE ' + (typeof receipt.cached_tokens === 'number' ? receipt.cached_tokens + ' tok ' : '') + receipt.cached_state : null].filter(Boolean).join(' - ');
    li.appendChild(detail);
    list.appendChild(li);
  }
}

function renderDiscovery() {
  const list = $('discovery-list');
  if (!list) return;
  list.replaceChildren();
  const discovery = S.state && Array.isArray(S.state.discovery) ? S.state.discovery : null;
  if (!discovery) { row(list, 'this projection carries no discovery list', 'empty'); return; }
  if (!discovery.length) { row(list, 'NOT DISCOVERED', 'empty'); return; }
  for (const entry of discovery) {
    const li = document.createElement('li');
    const name = document.createElement('b'); name.textContent = String(entry.provider); li.appendChild(name);
    const detail = document.createElement('span'); detail.textContent = entry.count + ' model(s) - ' + String(entry.at || 'time not reported'); li.appendChild(detail);
    list.appendChild(li);
  }
}

function renderLimits() {
  const list = $('limits-list');
  if (!list) return;
  list.replaceChildren();
  const limits = S.state && Array.isArray(S.state.rate_limit) ? S.state.rate_limit : null;
  if (!limits) { row(list, 'this projection carries no typed limit list', 'empty'); return; }
  if (!limits.length) { row(list, 'no typed limit recorded', 'empty'); return; }
  for (const limit of limits) {
    const li = document.createElement('li');
    const name = document.createElement('b'); name.textContent = String(limit.provider) + ' - ' + String(limit.state); li.appendChild(name);
    const detail = document.createElement('span');
    detail.textContent = [limit.retryable === true ? 'RETRYABLE' : 'NOT RETRYABLE BY WAITING', limit.retry_after_s !== null && limit.retry_after_s !== undefined ? 'RETRY AFTER ' + limit.retry_after_s + ' S' : 'NO RETRY-AFTER', limit.provider_code !== null && limit.provider_code !== undefined ? 'CODE ' + limit.provider_code : null, limit.at].filter(Boolean).join(' - ');
    li.appendChild(detail);
    list.appendChild(li);
  }
}

// THE HINT AND THE GATE AGREE. The mission route refuses an empty objective
// first (OBJECTIVE_REQUIRED), so the hint names the objective before the slot;
// it says exactly why a run would be refused, in the gate's own order.
export function missionHint({ objective = '', slot = null } = {}) {
  if (!String(objective || '').trim()) return 'Describe the mission objective before a mission can run (the gate refuses with OBJECTIVE_REQUIRED).';
  if (!slot) return 'Choose a slot before a mission can run.';
  if (slot.enabled !== true) return 'This slot is OFF, so the gate refuses a mission on it.';
  if (!(slot.credential && slot.credential.present === true)) return 'No credential is present for this slot, so the gate refuses the call.';
  return 'This slot is enabled and a credential is present; the call is metered against its ceiling.';
}

function runWarn() {
  const node = $('run-warn');
  if (!node) return;
  const providers = S.state && Array.isArray(S.state.providers) ? S.state.providers : null;
  const slot = providers ? providers.find((entry) => entry && entry.id === S.provider) : null;
  node.textContent = missionHint({ objective: ($('mission-objective') || {}).value || '', slot });
}

function render() {
  renderProviders();
  renderHonesty();
  renderReceipts();
  renderDiscovery();
  renderLimits();
  runWarn();
}

async function act(path, body) {
  const headers = { 'content-type': 'application/json', 'X-Cipher-CSRF': S.csrf || '' };
  try {
    const res = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await res.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { parsed = null; }
    return { ok: res.ok, status: res.status, body: parsed };
  } catch (error) {
    return { ok: false, status: 0, body: { error: String(error && error.message ? error.message : error) } };
  }
}

function showAct(answer) {
  el.actResult = $('act-result');
  if (!el.actResult) return;
  el.actResult.textContent = answer.ok
    ? 'Recorded: ' + JSON.stringify(answer.body).slice(0, 240)
    : 'Refused: ' + (answer.body && answer.body.error ? answer.body.error : 'HTTP ' + answer.status);
  el.actResult.scrollIntoView({ block: 'nearest' });
}

async function setSlot(enabled) {
  const slot = ($('provider-slot') || {}).value || '';
  const ceiling = ($('provider-ceiling') || {}).value || '';
  const body = { slot: String(slot).trim(), enabled };
  if (String(ceiling).trim() !== '') body.ceiling = { tokens: Number(ceiling), cost: null };
  const answer = await act('/api/cloud/provider', body);
  showAct(answer);
  await refresh();
}

async function discover() {
  const slot = ($('provider-slot') || {}).value || '';
  const answer = await act('/api/cloud/discover', { slot: String(slot).trim() });
  showAct(answer);
  await refresh();
}

async function run() {
  const objective = ($('mission-objective') || {}).value || '';
  const acceptance = ($('mission-acceptance') || {}).value || '';
  const model = ($('mission-model') || {}).value || '';
  const answer = await act('/api/cloud/mission', {
    objective: String(objective).trim(),
    acceptance_criteria: String(acceptance).split(',').map((part) => part.trim()).filter(Boolean),
    model: String(model).trim(),
    provider: S.provider,
  });
  const out = $('mission-result');
  if (out) out.textContent = JSON.stringify(answer.body || answer, null, 1);
  await refresh();
}

async function refresh() {
  const answer = await readJson('/api/cloud/state');
  S.state = answer.ok ? answer.body : null;
  render();
}

function bind() {
  const select = $('provider-select');
  if (select) select.addEventListener('change', () => { S.provider = String(select.value || ''); runWarn(); });
  const objective = $('mission-objective'); if (objective) objective.addEventListener('input', runWarn);
  const enable = $('act-enable'); if (enable) enable.addEventListener('click', () => setSlot(true));
  const disable = $('act-disable'); if (disable) disable.addEventListener('click', () => setSlot(false));
  const disc = $('act-discover'); if (disc) disc.addEventListener('click', discover);
  const go = $('mission-run'); if (go) go.addEventListener('click', run);
}

async function boot() {
  bind();
  const session = await readJson('/api/session');
  S.csrf = session.ok && session.body && session.body.csrf ? String(session.body.csrf) : null;
  await refresh();
  setInterval(refresh, 10000);
}

if (typeof document !== 'undefined') boot();

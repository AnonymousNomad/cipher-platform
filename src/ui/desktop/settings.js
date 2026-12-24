// SETTINGS - the secondary surface: models (store + installed), Advisor, cloud endpoints.
// Every panel reads a route the daemon serves; a refusal is shown as a refusal.
import { createHfPanel } from './hf-panel.js';

const $ = (id) => document.getElementById(id);
const state = { csrf: null };

function put(el, value) { if (el) el.textContent = value; }

function item(list, text, empty) {
  const li = document.createElement('li');
  if (empty) li.className = 'empty';
  li.textContent = text;
  list.appendChild(li);
}

async function readJson(path) {
  try {
    const res = await fetch(path);
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, status: 0, body: null, error: String(err && err.message ? err.message : err) };
  }
}

async function postJson(path, payload) {
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch(path, { method: 'POST', headers, body: JSON.stringify(payload) });
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, status: 0, body: null, error: String(err && err.message ? err.message : err) };
  }
}

function showTab(which) {
  const store = $('set-store');
  const installed = $('set-installed');
  if (!store || !installed) return;
  store.hidden = which !== 'store';
  installed.hidden = which !== 'installed';
  $('set-tab-store')?.setAttribute('aria-pressed', String(which === 'store'));
  $('set-tab-installed')?.setAttribute('aria-pressed', String(which === 'installed'));
  if (which === 'installed') loadInstalled();
}

async function loadInstalled() {
  const tiers = $('set-tiers');
  const ondisk = $('set-ondisk');
  const note = $('set-installed-note');
  if (!tiers || !ondisk) return;
  // The route is slow enough that a stale placeholder would read as a failure.
  tiers.textContent = '';
  ondisk.textContent = '';
  item(tiers, 'reading the lineup...', true);
  item(ondisk, 'reading the disk...', true);
  const r = await readJson('/api/models');
  if (!r.ok || !r.body) { put(note, 'the model list could not be read: HTTP ' + r.status); return; }
  const m = r.body;
  const list = Array.isArray(m.tiers) ? m.tiers : [];
  for (const t of list) {
    const status = t.active ? 'ACTIVE' : (t.ready ? 'READY' : 'NOT READY');
    item(tiers, (t.label || t.id) + ' · ' + (t.arch || 'arch not read') + ' · ' + status + ' · battery ' + (t.battery || 'NOT MEASURED'));
  }
  if (!list.length) item(tiers, 'no tiers read', true);
  // ONLY WHAT IS ACTUALLY ON DISK. A registry entry whose file was deleted is
  // not an installed model, and this list must never imply that it is.
  const cons = (Array.isArray(m.considered) ? m.considered : []).filter((c) => c && c.present === true);
  for (const c of cons) {
    const why = c.excluded_because ? String(c.excluded_because).slice(0, 140) : 'on disk, not in the roster';
    item(ondisk, (c.label || c.id) + ' · ' + (c.arch || 'arch not read') + ' · ' + why);
  }
  if (!cons.length) item(ondisk, 'nothing else on disk', true);
  put(note, 'active ' + (m.active_tier || '—') + ' · live ' + (m.live_model || 'not read'));
}

async function loadAdvisor() {
  const r = await readJson('/api/delegation/settings');
  const note = $('set-adv-note');
  if (!r.ok || !r.body) { put(note, 'the advisor settings could not be read: HTTP ' + r.status); return; }
  const d = r.body;
  put($('set-adv-on'), d.enabled ? 'ON' : 'OFF');
  put($('set-adv-mode'), d.review_mode || 'NOT READ');
  put($('set-adv-timeout'), d.timeout_ms ? Math.round(d.timeout_ms / 1000) + ' s' : 'NOT READ');
  put($('set-adv-model'), (d.default_slot || 'none named') + (d.default_model ? ' · ' + d.default_model : ''));
  put($('set-adv-effort'), d.effort || 'NOT_SET');
  put($('set-adv-context'), d.context || 'NOT_SET');
  put(note, d.enabled
    ? String(d.notice || '')
    : 'The advisor is off. Turning it on sends the whole conversation to the advisor model at its checkpoints.');
}

async function setAdvisor(patch, label) {
  const r = await postJson('/api/delegation/settings', patch);
  if (!r.ok) {
    put($('set-adv-note'), label + ' was refused: HTTP ' + r.status + (r.body && r.body.error ? ' ' + r.body.error : ''));
    return;
  }
  await loadAdvisor();
  put($('set-adv-note'), label + ' applied.');
}

async function loadCloud() {
  const list = $('set-cloud');
  if (!list) return;
  list.textContent = '';
  item(list, 'reading the projection...', true);
  const r = await readJson('/api/cloud/state');
  if (!r.ok || !r.body) { item(list, 'the cloud projection could not be read: HTTP ' + r.status, true); return; }
  const slots = Array.isArray(r.body.slots) ? r.body.slots : (Array.isArray(r.body.providers) ? r.body.providers : []);
  for (const s of slots) {
    const key = s.credential && s.credential.env_name ? s.credential.env_name : (s.key_env || 'key name not read');
    const present = s.credential && typeof s.credential.present === 'boolean'
      ? (s.credential.present ? 'key present' : 'key absent')
      : 'key state not read';
    item(list, (s.display_name || s.id || 'slot') + ' · ' + (s.enabled ? 'ENABLED' : 'off') + ' · ' + key + ' (' + present + ')');
  }
  if (!slots.length) item(list, 'no slots read', true);
}

// SUBAGENTS - the operator's control surface over background agents. Every
// value is read from the route; a refusal is shown as a refusal.
async function loadSubagents() {
  const note = $('set-sub-note');
  const r = await readJson('/api/subagents/settings');
  if (!r.ok || !r.body) { put(note, 'the subagent settings could not be read: HTTP ' + r.status); return null; }
  const s = r.body;
  state.subagents = s;
  put($('set-sub-on'), s.enabled ? 'ON' : 'OFF');
  put($('set-sub-conc'), Number.isFinite(Number(s.concurrency)) ? String(s.concurrency) + ' at once' : 'NOT READ');
  put($('set-sub-allowed'), Array.isArray(s.allowed_roles) && s.allowed_roles.length ? s.allowed_roles.join(', ') : 'none - nothing may be spawned');
  put($('set-sub-runtime'), Number(s.max_runtime_ms) > 0 ? Math.round(Number(s.max_runtime_ms) / 60000) + ' min' : 'no limit');
  put($('set-sub-source'), s.source || 'NOT READ');
  const list = $('set-sub-roles');
  if (list) {
    list.textContent = '';
    const roles = s.roles && typeof s.roles === 'object' ? s.roles : {};
    const names = Object.keys(roles);
    for (const name of names) {
      const role = roles[name] || {};
      item(list, name + ' · class ' + (Array.isArray(role.classes) ? role.classes.join('+') : '?') + ' · ' + (role.note || 'no note'));
    }
    if (!names.length) item(list, 'no roles read', true);
  }
  for (const role of ['explore', 'worker', 'verifier']) {
    const btn = $('set-sub-allow-' + role);
    if (btn) btn.setAttribute('aria-pressed', String(Array.isArray(s.allowed_roles) && s.allowed_roles.includes(role)));
  }
  put(note, String(s.notice || ''));
  return s;
}

async function setSubagents(patch, label) {
  const r = await postJson('/api/subagents/settings', patch);
  if (!r.ok) {
    put($('set-sub-note'), label + ' was refused: HTTP ' + r.status + (r.body && r.body.error ? ' ' + r.body.error : ''));
    return;
  }
  await loadSubagents();
  put($('set-sub-note'), label + ' applied.');
}

async function toggleAllowedRole(role) {
  const s = state.subagents || await loadSubagents();
  if (!s) return;
  const current = Array.isArray(s.allowed_roles) ? s.allowed_roles : [];
  const next = current.includes(role) ? current.filter((r) => r !== role) : [...current, role];
  await setSubagents({ allowed_roles: next }, (next.includes(role) ? 'Role allowed: ' : 'Role refused: ') + role);
}

async function bumpConcurrency(delta) {
  const s = state.subagents || await loadSubagents();
  if (!s) return;
  const next = Math.max(1, Math.min(16, (Number(s.concurrency) || 2) + delta));
  await setSubagents({ concurrency: next }, 'Concurrency ' + next);
}

// MCP SERVERS - the operator's own servers, their tools and their state. A
// refusal is shown as a refusal; nothing is added without the operator.
function mcpRow(list, text, name, empty) {
  const li = document.createElement('li');
  if (empty) li.className = 'empty';
  li.textContent = text;
  if (name) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = 'REMOVE';
    btn.addEventListener('click', () => mcpAction('/api/mcp/remove', { name }, 'Remove ' + name));
    li.appendChild(btn);
  }
  list.appendChild(li);
}

async function loadMcp() {
  const list = $('set-mcp');
  const note = $('set-mcp-note');
  if (!list) return;
  list.textContent = '';
  mcpRow(list, 'reading the servers...', null, true);
  const r = await readJson('/api/mcp');
  list.textContent = '';
  if (!r.ok || !r.body) { mcpRow(list, 'the MCP state could not be read: HTTP ' + r.status, null, true); return; }
  const servers = Array.isArray(r.body.servers) ? r.body.servers : [];
  for (const s of servers) {
    const tools = Array.isArray(s.tools) ? s.tools : [];
    mcpRow(list, s.name + ' · ' + s.type + ' · ' + String(s.state).toUpperCase() + (s.error ? ' · ' + s.error : '') + ' · ' + tools.length + ' tool' + (tools.length === 1 ? '' : 's'), s.name, false);
    for (const t of tools) mcpRow(list, '    ' + t.capability + ' ' + t.signature + ' · class ' + (t.readOnly ? '0' : '1'), null, false);
  }
  if (!servers.length) mcpRow(list, 'no server configured - add one below', null, true);
  put(note, String(r.body.note || ''));
}

async function mcpAction(path, body, label) {
  const r = await postJson(path, body || {});
  if (!r.ok) {
    put($('set-mcp-note'), label + ' was refused: HTTP ' + r.status + (r.body && r.body.error ? ' ' + r.body.error : '') + (r.body && r.body.detail ? ' - ' + r.body.detail : ''));
    return;
  }
  await loadMcp();
  put($('set-mcp-note'), label + ' applied.');
}

function bindMcp() {
  $('set-mcp-form')?.addEventListener('submit', (event) => {
    if (event && event.preventDefault) event.preventDefault();
    const name = ($('set-mcp-name')?.value || '').trim();
    const command = ($('set-mcp-command')?.value || '').trim();
    const args = ($('set-mcp-args')?.value || '').trim();
    if (!name || !command) { put($('set-mcp-note'), 'a server needs a name and a command.'); return; }
    return mcpAction('/api/mcp/server', { name, server: { command, args: args ? args.split(/\s+/) : [] } }, 'Server ' + name);
  });
  $('set-mcp-reload')?.addEventListener('click', () => mcpAction('/api/mcp/reload', {}, 'Reload'));
}

// STANDARD OPERATING PROCEDURES - read-only: the operator authors them as
// Markdown files in the sops folder of the Cipher home.
async function loadSops() {
  const list = $('set-sops');
  const note = $('set-sops-note');
  if (!list) return;
  list.textContent = '';
  item(list, 'reading the procedures...', true);
  const r = await readJson('/api/sops');
  list.textContent = '';
  if (!r.ok || !r.body) { item(list, 'the procedures could not be read: HTTP ' + r.status, true); return; }
  const sops = Array.isArray(r.body.sops) ? r.body.sops : [];
  for (const s of sops) {
    const when = s.when || {};
    const parts = [];
    if (Array.isArray(when.task_class) && when.task_class.length) parts.push('task ' + when.task_class.join('/'));
    if (Array.isArray(when.tools) && when.tools.length) parts.push('tools ' + when.tools.join(', '));
    if (Array.isArray(when.keywords) && when.keywords.length) parts.push('keywords ' + when.keywords.join(', '));
    item(list, (s.title || s.id) + ' · ' + (parts.length ? parts.join(' · ') : 'never loads') + ' · ' + (s.chars || 0) + ' ch');
  }
  if (!sops.length) item(list, 'no procedure in the sops folder', true);
  for (const skipped of (Array.isArray(r.body.skipped) ? r.body.skipped : [])) item(list, 'skipped ' + skipped.file + ' · ' + skipped.reason, true);
  put(note, String(r.body.note || '') + ' Folder: ' + String(r.body.dir || 'not read'));
}

// LIFECYCLE HOOKS - read-only: the operator authors them in hooks.json.
async function loadHooks() {
  const list = $('set-hooks');
  const note = $('set-hooks-note');
  if (!list) return;
  list.textContent = '';
  item(list, 'reading the hooks...', true);
  const r = await readJson('/api/hooks');
  list.textContent = '';
  if (!r.ok || !r.body) { item(list, 'the hooks could not be read: HTTP ' + r.status, true); return; }
  const handlers = Array.isArray(r.body.handlers) ? r.body.handlers : [];
  for (const h of handlers) {
    item(list, h.event + ' · ' + (Array.isArray(h.match) ? h.match.join(', ') : '*') + ' · ' + h.command + ' · ' + h.timeout_s + ' s');
  }
  if (!handlers.length) item(list, 'no hook in hooks.json', true);
  for (const skipped of (Array.isArray(r.body.skipped) ? r.body.skipped : [])) item(list, 'skipped ' + (skipped.event || '?') + ' · ' + skipped.reason, true);
  put(note, String(r.body.notice || '') + ' File: ' + String(r.body.path || 'not read'));
}

function showSource(which) {
  const ms = $('set-src-modelscope');
  const hf = $('set-src-huggingface');
  if (!ms || !hf) return;
  ms.hidden = which !== 'modelscope';
  hf.hidden = which !== 'hf';
  $('set-src-ms')?.setAttribute('aria-pressed', String(which === 'modelscope'));
  $('set-src-hf')?.setAttribute('aria-pressed', String(which === 'hf'));
}

function bind() {
  $('set-src-ms')?.addEventListener('click', () => showSource('modelscope'));
  $('set-src-hf')?.addEventListener('click', () => showSource('hf'));
  $('set-tab-store')?.addEventListener('click', () => showTab('store'));
  $('set-tab-installed')?.addEventListener('click', () => showTab('installed'));
  $('set-adv-enable')?.addEventListener('click', () => setAdvisor({ enabled: true }, 'Advisor on'));
  $('set-adv-disable')?.addEventListener('click', () => setAdvisor({ enabled: false }, 'Advisor off'));
  $('set-adv-regular')?.addEventListener('click', () => setAdvisor({ review_mode: 'regular' }, 'Regular reviews'));
  $('set-adv-asked')?.addEventListener('click', () => setAdvisor({ review_mode: 'when_asked' }, 'When the main model asks'));
  $('set-sub-enable')?.addEventListener('click', () => setSubagents({ enabled: true }, 'Subagents on'));
  $('set-sub-disable')?.addEventListener('click', () => setSubagents({ enabled: false }, 'Subagents off'));
  $('set-sub-conc-up')?.addEventListener('click', () => bumpConcurrency(1));
  $('set-sub-conc-down')?.addEventListener('click', () => bumpConcurrency(-1));
  for (const role of ['explore', 'worker', 'verifier']) {
    $('set-sub-allow-' + role)?.addEventListener('click', () => toggleAllowedRole(role));
  }
  for (const [id, ms, label] of [['set-sub-rt-15', 900000, '15 minute limit'], ['set-sub-rt-30', 1800000, '30 minute limit'], ['set-sub-rt-60', 3600000, '1 hour limit'], ['set-sub-rt-0', 0, 'No runtime limit']]) {
    $(id)?.addEventListener('click', () => setSubagents({ max_runtime_ms: ms }, label));
  }
  bindMcp();
}

async function boot() {
  bind();
  const session = await readJson('/api/session');
  state.csrf = session.ok && session.body && session.body.csrf ? String(session.body.csrf) : null;
  try {
    createHfPanel({ document, fetch });
  } catch (err) {
    put($('hf-status'), 'the Hugging Face panel could not start: ' + String(err && err.message ? err.message : err));
  }
  await Promise.all([loadAdvisor(), loadCloud(), loadSubagents(), loadMcp(), loadSops(), loadHooks()]);
}

boot();

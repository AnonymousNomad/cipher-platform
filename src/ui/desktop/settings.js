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
  await Promise.all([loadAdvisor(), loadCloud()]);
}

boot();

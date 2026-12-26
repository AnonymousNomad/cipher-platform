// SLOTS — the SCHEDULED slot page. Reads /api/schedules; every action is a
// POST carrying the cookie session's CSRF header; a refusal is shown as a
// refusal. CSP: DOM nodes only, no inline script.
const $ = (id) => document.getElementById(id);
const state = { csrf: null, tasks: [] };

async function getCsrf() {
  try {
    const res = await fetch('/api/session');
    const body = await res.json().catch(() => null);
    state.csrf = body && body.csrf ? String(body.csrf) : null;
  } catch { state.csrf = null; }
}

async function readJson(path) {
  try { const res = await fetch(path); const body = await res.json().catch(() => null); return { ok: res.ok, status: res.status, body }; }
  catch { return { ok: false, status: 0, body: null }; }
}

async function post(path, payload) {
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch(path, { method: 'POST', headers, body: JSON.stringify(payload || {}) });
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body };
  } catch { return { ok: false, status: 0, body: null }; }
}

export function cadenceText(minutes) {
  const m = Number(minutes);
  if (!Number.isFinite(m) || m <= 0) return '-';
  if (m % 1440 === 0) return (m / 1440) + ' d';
  if (m % 60 === 0) return (m / 60) + ' h';
  return m + ' min';
}

export function dayText(value) {
  if (!value) return '-';
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return '-';
  return new Date(t).toISOString().slice(0, 16).replace('T', ' ') + 'Z';
}

function status(text) { const n = $('sch-status'); if (n) n.textContent = String(text || ''); }

function taskRow(task) {
  const li = document.createElement('li');
  const b = document.createElement('b');
  b.textContent = String(task.title || task.id || 'schedule');
  li.appendChild(b);
  const meta = document.createElement('span');
  const last = task.last_status ? ' · last ' + task.last_status + (task.last_detail ? ' (' + task.last_detail + ')' : '') : ' · never run';
  meta.textContent = String(task.id) + ' · every ' + cadenceText(task.every_minutes) + ' · ' + String(task.mode || 'plan') + ' · ' + (task.enabled ? 'next ' + dayText(task.next_run_at) : 'PAUSED') + last + ' · ' + ((task.runs || []).length) + ' run(s)';
  li.appendChild(meta);
  const lastRun = task.runs && task.runs[0];
  if (lastRun && lastRun.summary) {
    const s = document.createElement('span');
    s.className = 'sch-receipt';
    s.textContent = 'receipt: ' + String(lastRun.summary).slice(0, 160);
    li.appendChild(s);
  }
  const actions = document.createElement('div');
  actions.className = 'actions';
  const group = document.createElement('span');
  group.className = 'btn-group';
  const add = (label, action, id) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = label;
    btn.dataset.action = action;
    btn.dataset.id = id;
    group.appendChild(btn);
  };
  add('RUN NOW', 'run', task.id);
  add(task.enabled ? 'PAUSE' : 'RESUME', task.enabled ? 'pause' : 'resume', task.id);
  add('DELETE', 'delete', task.id);
  actions.appendChild(group);
  li.appendChild(actions);
  return li;
}

function render() {
  const list = $('sch-list');
  if (!list) return;
  list.textContent = '';
  if (!state.tasks.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'no schedule yet - add one above';
    list.appendChild(li);
    return;
  }
  for (const task of state.tasks) list.appendChild(taskRow(task));
}

async function load() {
  const r = await readJson('/api/schedules');
  if (!r.ok || !r.body) { status('schedules could not be read: HTTP ' + r.status); return; }
  state.tasks = Array.isArray(r.body.tasks) ? r.body.tasks : [];
  const runner = r.body.runner || {};
  const note = $('sch-note');
  if (note) note.textContent = 'Runner ' + (runner.started ? 'started (every ' + Math.round((Number(runner.interval_ms) || 30000) / 1000) + ' s)' : 'not started') + ' · last tick ' + dayText(runner.last_tick_at) + ' · PLAN mode is read-only; BUILD runs still ask approval.';
  render();
}

async function addSchedule(event) {
  if (event && event.preventDefault) event.preventDefault();
  const prompt = String(($('sch-prompt') || {}).value || '').trim();
  if (!prompt) { status('The prompt is required.'); return; }
  const sel = $('sch-every');
  const everyRaw = sel && sel.value === 'custom' ? String(($('sch-custom') || {}).value || '') : String(sel ? sel.value : '1440');
  const every = Number(everyRaw);
  const r = await post('/api/schedules', { title: String(($('sch-title') || {}).value || ''), prompt, every_minutes: every, mode: String(($('sch-mode') || {}).value || 'plan') });
  if (!r.ok || !r.body || r.body.ok !== true) {
    status('The schedule was refused: ' + String(r.body && r.body.error ? r.body.error : 'HTTP ' + r.status));
    return;
  }
  status('Schedule added: ' + String(r.body.task.title) + ' · every ' + cadenceText(r.body.task.every_minutes));
  if ($('sch-title')) $('sch-title').value = '';
  if ($('sch-prompt')) $('sch-prompt').value = '';
  await load();
}

async function act(id, action) {
  const r = await post('/api/schedules/' + encodeURIComponent(id) + '/' + action, {});
  if (!r.ok || !r.body || r.body.ok !== true) {
    status(action + ' refused: ' + String(r.body && r.body.error ? r.body.error : 'HTTP ' + r.status));
    return;
  }
  if (action === 'run') {
    const rec = r.body.receipt || {};
    status('Run finished: ' + String(rec.ok ? 'OK' : 'FAILED') + (rec.summary ? ' - ' + String(rec.summary).slice(0, 120) : ''));
  } else if (action === 'delete') {
    status('Deleted ' + String(r.body.deleted || id));
  } else {
    status(action + ' applied to ' + String(id));
  }
  await load();
}

function boot() {
  const form = $('sch-form');
  if (!form) return;
  getCsrf().then(load);
  form.addEventListener('submit', addSchedule);
  $('sch-every')?.addEventListener('change', () => {
    const custom = $('sch-every').value === 'custom';
    const input = $('sch-custom');
    if (input) input.hidden = !custom;
  });
  $('sch-list')?.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-action]') : null;
    if (!btn) return;
    act(btn.dataset.id, btn.dataset.action);
  });
}

if (typeof document !== 'undefined' && document.getElementById) boot();

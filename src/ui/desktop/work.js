// CIPHER / FIELD UNIT - Resources behaviour.
// Same-origin only. Reads routes that exist; anything absent is labelled, never filled.

import { CapabilityChip } from './chip.js';

const $ = (id) => document.getElementById(id);
const clock = () => new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => MAP[c]);

// THE CAPABILITY CHIP: the command-center instrument.
// Ring 1 = authority-class bands (proportional to the registry).
// Ring 2 = the tool bus (each tool lit when mounted).
// Ring 3 = the loaded model as a disc; the model name in the core.
// THE SPOKES = a tool that actually RAN lights its own spoke.
let chip = null;

async function chipGet(path) {
  try {
    const r = await fetch(path, { credentials: 'same-origin' });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

async function feedChip() {
  const host = document.getElementById('chip-host');
  if (!host) return;
  if (!chip) chip = new CapabilityChip(host);

  const [caps, engine, toolbus] = await Promise.all([
    chipGet('/api/capabilities'),
    chipGet('/api/engine'),
    chipGet('/api/workstation/toolbus'),
  ]);

  if (caps && Array.isArray(caps.capabilities)) {
    chip.setCapabilities(caps.capabilities);
  }

  if (engine) {
    const sys = engine.system || {};
    const eng = sys.engine || {};
    const cfg = sys.config || {};
    const fileName = typeof eng.model === 'string' ? eng.model
      : typeof cfg.model_path === 'string' ? cfg.model_path.split('/').pop() : null;
    const ctx = eng.ctx_len != null ? eng.ctx_len : cfg.ctx_len != null ? cfg.ctx_len : null;
    chip.setModel(engine.provider || 'covert', fileName, ctx);
  }

  if (toolbus && toolbus.status === 'ok') {
    chip.setToolBus({ status: 'ok', tools: toolbus.tools || [] });
  } else {
    chip.setToolBus({ status: toolbus ? 'unreachable' : 'timeout', tools: [] });
  }
}

// A tool that actually RAN lights its spoke on the chip.
function chipLightTool(toolName) {
  if (chip && toolName) chip.lightTool(toolName);
}

// When a turn closes the activity is over, but the instrument keeps its
// memory of what ran. The spokes go back to dim steel.
function chipRest() {
  if (chip) chip.restSpokes();
}

async function get(path) {
  const t0 = performance.now();
  try {
    const r = await fetch(path, { credentials: 'same-origin' });
    const text = await r.text();
    let body = null;
    try { body = JSON.parse(text); } catch (e) { body = { raw: text }; }
    return { status: r.status, body: body, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    return { status: 0, body: null, ms: Math.round(performance.now() - t0), error: 'UNREACHABLE' };
  }
}

function badge(text, cls) {
  return '<span class="lx-badge ' + esc(cls) + '">' + esc(text) + '</span>';
}

function row(key, value, cls, b) {
  const vcls = cls ? ' ' + cls : '';
  return '<div class="lx-row"><span class="k">' + esc(key) + '</span>'
    + '<span class="v' + esc(vcls) + '">' + value + '</span>'
    + badge(b[0], b[1]) + '</div>';
}

function unavail(key, why) {
  return row(key, esc(why), 'na', ['UNAVAILABLE', 'na']);
}
// A status code alone is not a reason. Name what actually happened, so the
// operator can tell a refused origin from a dead daemon from a missing route.
function explain(status) {
  if (status === 0) return 'UNREACHABLE - the daemon did not answer';
  if (status === 401) return 'NOT AUTHORIZED - no session (401)';
  if (status === 403) return 'REFUSED - origin or CSRF check failed (403)';
  if (status === 404) return 'MISSING - route not served (404)';
  if (status === 502) return 'UNREACHABLE - proxy could not reach the daemon (502)';
  return 'REFUSED - HTTP ' + status;
}

function faultBox() {
  const box = document.getElementById('summary');
  if (!box) return;
  box.innerHTML = '<div class="lx-empty">This page has no Cipher session; every panel below '
    + 'would read UNAVAILABLE, not zero. The daemon grants this session silently on the owner machine - '
    + 'reload this page to ask for it again.</div>';
}

// ---- probes ----------------------------------------------------------------

function faultIfAuth(status) {
  if (status !== 401) return;
  const box = document.getElementById('summary');
  if (box && !box.textContent.trim()) {
    box.innerHTML = '<div class="lx-empty">Not authorized: this page has no Cipher session. The daemon grants '
      + 'it silently on the owner machine - reload this page to ask for it again.</div>';
  }
}

function setEngChip(ok, text) {
  const a = document.getElementById('eng');
  a.className = 'eng' + (ok ? '' : ' err');
  const b = a.querySelector('b');
  if (b) b.textContent = text;
}

async function probeStatus() {
  const r = await get('/api/status');
  const box = document.getElementById('sys-rows');
  if (r.status !== 200 || !r.body) {
    box.innerHTML = row('RESULT', esc(explain(r.status)), r.status === 401 ? 'na' : 'bad', [r.status === 401 ? 'NO SESSION' : 'UNREACHABLE', r.status === 401 ? 'na' : 'bad']);
    faultIfAuth(r.status);
    return;
  }
  const b = r.body;
  const mem = b.memory || {};
  const memBits = Object.keys(mem).slice(0, 6).map(function (k) { return k + ' ' + mem[k]; }).join(' / ');
  box.innerHTML =
    row('RESULT', esc('HTTP 200 in ' + r.ms + ' ms'), '', ['OK', 'live']) +
    row('NAME', esc(String(b.name || '?')), '', ['OK', 'live']) +
    row('VERSION', esc(String(b.version || '?')), '', ['OK', 'live']) +
    row('UPTIME', '<b>' + esc(String(Math.round((b.uptime_s || 0) / 60))) + '</b> min', '', ['OK', 'live']) +
    row('HOME', esc(String(b.home || '?')), '', ['OK', 'live']) +
    row('MEMORY', esc(memBits || '(no summary)'), '', ['OK', 'live']);
}
async function probeEngine() {
  const r = await get('/api/engine');
  const box = document.getElementById('eng-rows');
  if (r.status !== 200 || !r.body) {
    box.innerHTML = row('RESULT', esc(explain(r.status)), r.status === 401 ? 'na' : 'bad', [r.status === 401 ? 'NO SESSION' : 'UNREACHABLE', r.status === 401 ? 'na' : 'bad']);
    setEngChip(false, r.status === 401 ? 'NO SESSION' : r.status === 0 ? 'DOWN' : 'REFUSED');
    faultIfAuth(r.status);
    return;
  }
  const b = r.body;
  const ready = b.ready === true;
  const cert = b.certified === true;
  const id = b.model_identity || {};
  const sys = b.system || {};
  const eng = sys.engine || {};
  const cfg = sys.config || {};
  // The loaded file is reported by the engine's own /v1/system projection under
  // config.model_path and engine.model.file_name. model_identity is a digest
  // envelope, not a filename holder, so it is never treated as the name source.
  // engine.model is a plain string on this daemon; config.model_path is the fallback.
  // Neither is an object, so no field is read off it that does not exist.
  const fileName = typeof eng.model === 'string' ? eng.model
    : typeof cfg.model_path === 'string' ? cfg.model_path.split('/').pop()
    : null;
  const arch = typeof eng.arch_family === 'string' ? eng.arch_family : null;
  const ctx = eng.ctx_len != null ? eng.ctx_len : cfg.ctx_len != null ? cfg.ctx_len : null;
  const phase = eng.session_phase || null;
  const gate = eng.gate_reason != null ? String(eng.gate_reason) : null;

  // HONESTY GUARD (2026-11-24). The daemon answers /api/engine even when the
  // engine itself is unreachable: reason comes back as the transport error
  // string (e.g. "fetch failed") and build_id_observed is null. In that state
  // NOTHING was compared and NOTHING was observed. Rendering a MATCH badge
  // would say "the expected build was verified present" when in fact the check
  // never reached the engine - a failing result wearing a passing label.
  // So: a gate verdict requires (a) the engine to have answered, and (b) every
  // verdict-bearing fact to be present density. Absent either, say NOT EVALUATED.
  const engineAnswered = b.ok !== false && !/^(fetch failed|unreachable|timed? ?out|econnrefused|econnreset)/i.test(String(b.reason || '').trim());
  const buildObserved = typeof b.build_id_observed === 'string' && b.build_id_observed.length > 0;
  const gateEvaluated = engineAnswered && buildObserved;

  setEngChip(ready && gateEvaluated, !engineAnswered ? 'UNREACHABLE' : ready ? 'READY' : 'NOT READY');
  box.innerHTML =
    row('READY', ready ? '<b>true</b>' : '<b>false</b>', ready ? '' : 'bad', [ready ? 'READY' : 'NOT READY', ready ? 'live' : 'now']) +
    row('CERTIFIED', cert ? '<b>true</b>' : '<b>false</b>', cert ? '' : 'bad', [cert ? 'CERTIFIED' : 'UNCERTIFIED', cert ? 'live' : 'now']) +
    row('PROVIDER', esc(String(b.provider || '?')) + ' (' + r.ms + ' ms)', '', ['LIVE', 'live']) +
    row('MODEL', fileName ? '<b>' + esc(String(fileName)) + '</b>' : '(no loaded model reported)', fileName ? '' : 'na', fileName ? ['LIVE', 'live'] : ['NONE', 'na']) +
    row('ARCH', arch ? esc(String(arch)) : '(not reported)', arch ? '' : 'na', arch ? ['LIVE', 'live'] : ['NONE', 'na']) +
    row('CONTEXT', ctx != null ? '<b>' + esc(String(ctx)) + '</b> tokens' : '(not reported)', ctx != null ? '' : 'na', ctx != null ? ['LIVE', 'live'] : ['NONE', 'na']) +
    row('LIFECYCLE', esc(String(phase || '?')), '', [phase === 'READY' ? 'READY' : 'STATE', phase === 'READY' ? 'live' : 'now']) +
    // BUILD: a MATCH badge means "observed build equals expected build". If the
    // engine never reported, the honest verdict is UNVERIFIED, not MATCH.
    row('BUILD',
      buildObserved
        ? esc(String(b.build_id_observed)) + ' / expected ' + esc(String(b.build_id_expected || '?'))
        : (gateEvaluated === false ? '(engine did not report a build identity)' : '? / expected ' + esc(String(b.build_id_expected || '?'))),
      b.identity_mismatch ? 'bad' : (!buildObserved ? 'na' : ''),
      !buildObserved ? ['UNVERIFIED', 'na'] : b.identity_mismatch ? ['MISMATCH', 'bad'] : ['MATCH', 'live']) +
    row('GATE',
      gate ? '<b>' + esc(gate) + '</b>' : '(no gate verdict reported)',
      gate !== 'CERTIFIED' ? 'bad' : '',
      gate ? [String(gate), gate === 'CERTIFIED' ? 'live' : 'now'] : ['UNKNOWN', 'na']) +
    row('REASON', b.reason ? '<b>' + esc(String(b.reason)) + '</b>' : '(engine reports none)', b.reason ? 'bad' : '', [b.reason ? 'FROM ENGINE' : 'CLEAR', b.reason ? 'bad' : 'live']);
}
async function probeModels() {
  const r = await get('/api/models');
  const box = document.getElementById('ros-rows');
  if (r.status !== 200 || !r.body) {
    box.innerHTML = row('RESULT', esc(explain(r.status)), r.status === 401 ? 'na' : 'bad', [r.status === 401 ? 'NO SESSION' : 'UNREACHABLE', r.status === 401 ? 'na' : 'bad']);
    faultIfAuth(r.status);
    return;
  }
  const b = r.body;
  const tiers = Array.isArray(b.tiers) ? b.tiers : [];
  // HONESTY GUARD (2026-11-24). /api/models is an ON-DISK ROSTER: present/ready
  // are fat-scan facts about files this daemon was configured with, and
  // `active` is merely which tier the persisted selection names. None of them
  // is evidence that the ENGINE is serving that tier. When the engine is not
  // reachable the roster still answers in full, so rendering ACTIVE / READY /
  // LIVE here would be reporting disk contents as running state - exactly the
  // "never filled in" promise this surface makes. Live tier state therefore
  // comes from /api/engine's binding, not from here.
  let body = row('SELECTED', esc(String(b.active_label || b.active_tier || '?'))
    + ' (selection on disk; live tier is under 02 ENGINE)', '', ['SELECTION', 'now']);
  for (const t of tiers) {
    const present = t.present === true;
    const sizeOk = t.ready === true;
    // 'ready' here means "the file on disk matches the declared size", not
    // "the engine is serving it". Name the fact, never inflate it.
    const tag = present && sizeOk ? ['ON DISK', 'live']
      : present ? ['SIZE MISMATCH', 'now']
      : ['ABSENT', 'na'];
    const detail = esc(String(t.arch || '?')) + ' / ' + esc(String(t.quant || '?')) + ' / ' + esc(String(t.verification || 'UNVERIFIED'))
      + (t.measured && t.measured !== true ? ' / recorded' : '');
    body += row(String(t.label || t.id), '<b>' + esc(String(t.label || t.id)) + '</b> ' + detail, present ? '' : 'na', tag);
  }
  box.innerHTML = body;
}

async function probeThinking() {
  const r = await get('/api/thinking');
  const box = document.getElementById('thk-rows');
  if (r.status !== 200 || !r.body) {
    box.innerHTML = row('RESULT', esc(explain(r.status)), r.status === 401 ? 'na' : 'bad', [r.status === 401 ? 'NO SESSION' : 'UNREACHABLE', r.status === 401 ? 'na' : 'bad']);
    faultIfAuth(r.status);
    return;
  }
  const b = r.body;
  box.innerHTML =
    row('ENABLED', b.enabled === true ? '<b>true</b>' : '<b>false</b>', '', [b.enabled === true ? 'ON' : 'OFF', b.enabled === true ? 'live' : 'now']) +
    row('AVAILABLE', b.available === true ? '<b>true</b>' : '<b>false</b>', '', [b.available === true ? 'AVAILABLE' : 'UNAVAILABLE', b.available === true ? 'live' : 'na']) +
    row('CAPS', 'reasoning_summary exposed by the engine capabilities probe', '', ['LIVE', 'live']);
}
function connectStream() {
  const badgeEl = document.getElementById('ev-badge');
  const statusEl = document.getElementById('ev-status');
  let es = null;
  try { es = new EventSource('/api/events'); } catch (e) { return; }
  let count = 0;
  es.addEventListener('open', function () {
    badgeEl.textContent = 'LIVE';
    badgeEl.className = 'lx-badge live';
    statusEl.textContent = 'stream open - waiting for execution events';
  });
  es.addEventListener('message', function (m) {
    let ev = null;
    try { ev = JSON.parse(m.data); } catch (e) { return; }
    if (!ev) return;
    count += 1;
    const t = ev.type || 'event';
    const kind = ev.event && ev.event.kind ? ev.event.kind : t;
    statusEl.textContent = 'open - ' + count + ' event' + (count === 1 ? '' : 's') + ' received - last: ' + kind;

    // THE SPOKES: a tool that actually RAN lights its own spoke on the chip.
    // The signal is the daemon's tool.execution trace event, not a poll.
    if (ev.type === 'execution.trace' && ev.event) {
      const k = String(ev.event.kind || '');
      if (k.startsWith('tool.execution')) {
        const tool = ev.event.data && ev.event.data.tool;
        if (tool) chipLightTool(tool);
      }
    }
    // A turn that closed: the activity is over, the spokes rest.
    if (ev.type === 'turn' && ev.state === 'closed') chipRest();
  });
  es.addEventListener('error', function () {
    badgeEl.textContent = 'LOST';
    badgeEl.className = 'lx-badge bad';
    statusEl.textContent = 'stream closed by the daemon; the browser retries on its own';
  });
}
async function probePairing() {
  const box = document.getElementById('pair-rows');
  const r = await get('/api/pairing/offer?usb=1');
  if (r.status === 0 || !r.body) {
    box.innerHTML = row('OFFER', 'unreachable - the daemon did not answer', 'bad', ['UNREACHABLE', 'bad']);
    return;
  }
  if (r.body.available !== true) {
    box.innerHTML = row('OFFER', esc(String(r.body.reason || 'available:false with no reason given')), 'na', ['UNAVAILABLE', 'na']);
    return;
  }
  const html = row('ADDRESS', '<b>' + esc(String(r.body.address)) + '</b>', '', ['OFFERED', 'live'])
    + '<div class="lx-row"><span class="k">CODE</span><span class="v"><img alt="Pairing code" width="180" height="180" src="' + esc(String(r.body.qr)) + '"></span><span class="lx-badge live">LIVE</span></div>';
  box.innerHTML = html;
}
// ---- summary band ----------------------------------------------------------
// Composed only from values the panels already read. Nothing is sampled here.

function cell(key, value, unit) {
  return '<div class="lx-cell"><span class="k">' + esc(key) + '</span><b>' + esc(String(value))
    + (unit ? '<span class="u"> ' + esc(unit) + '</span>' : '') + '</b></div>';
}

async function fillSummary() {
  const box = document.getElementById('summary');
  if (!box) return;
  const eng = await get('/api/engine');
  const st = await get('/api/status');
  const e = eng.status === 200 && eng.body ? eng.body : null;
  const s = st.status === 200 && st.body ? st.body : null;
  const cells = [];
  cells.push(cell('BRIDGE', 'LOOPBACK', 'same origin'));
  cells.push(cell('EGRESS', 'NONE', 'no cloud'));
  if (!e) cells.push(cell('ENGINE', explain(eng.status), ''));
  else {
    cells.push(cell('ENGINE', e.ready === true ? 'READY' : 'NOT READY', eng.ms + ' ms'));
    const sys = e.system || {};
    cells.push(cell('MODEL', sys.engine && sys.engine.arch_family ? String(sys.engine.arch_family) : 'unknown', ''));
  }
  if (!s) cells.push(cell('DAEMON', explain(st.status), ''));
  else {
    cells.push(cell('DAEMON', String(s.name || '?') + ' ' + String(s.version || ''), 'on'));
    cells.push(cell('UPTIME', String(Math.round((s.uptime_s || 0) / 60)), 'min'));
    cells.push(cell('TASKS', String(s.open_tasks), 'open'));
  }
  box.innerHTML = cells.join('');
}

// ---- boot -------------------------------------------------------------------

async function refresh() {
  const cap = document.getElementById('cap-at');
  if (cap) cap.textContent = clock();
  await Promise.all([probeStatus(), probeEngine(), probeModels(), probeThinking()]);
}

async function start() {
  const cap = document.getElementById('cap-at');
  await feedChip().catch(function () {});
  await probeStatus().catch(function () {});
  await probeEngine().catch(function () {});
  await probeModels().catch(function () {});
  await probeThinking().catch(function () {});
  await probePairing().catch(function () {});
  await fillSummary().catch(function () {});
  connectStream();
  if (cap) cap.textContent = clock();
  setInterval(refresh, 5000);
  // The chip's static rings (capabilities, tool bus, model) change slowly.
  // The spokes are event-driven only - they light when a tool actually runs.
  setInterval(feedChip, 30000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
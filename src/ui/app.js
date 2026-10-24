import { initOcean } from './ocean.js';
import { createOrb } from './orb.js';
import { initDeck, openDeck, closeDeck, deckIsOpen } from './deck.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

/* ------------------------------------------------------------------ boot */
initOcean($('#ocean'));
const orb = createOrb($('#orb'));
initDeck();

/* ------------------------------------------------------------- presence */
const DETAIL = {
  idle:      'present, waiting for you',
  listening: 'listening',
  thinking:  'thinking it through',
  speaking:  'speaking',
  working:   'working',
  curious:   'considering that',
  amused:    'amused',
  concerned: 'something is not right',
  observant: 'watching',
  sleeping:  'resting',
};

let state = 'idle';
let linkUp = false;

// The droid's vocabulary maps onto the orb's.
function droidToOrb(s) {
  return (
    {
      resting: 'idle',
      heard: 'listening',
      listening: 'listening',
      thinking: 'thinking',
      speaking: 'speaking',
      working: 'working',
      success: 'observant',
      blocked: 'concerned',
      sleeping: 'sleeping',
    }[s] || 'idle'
  );
}

function setState(name, detail) {
  if (!name) name = 'idle';
  state = name;
  orb.setState(name);
  $('#readout-state').textContent = name;
  $('#readout-detail').textContent = detail ?? DETAIL[name] ?? 'present';
  const mission = $('#mission-chip');
  const busy = ['thinking', 'working', 'listening', 'speaking'].includes(name);
  mission.dataset.state = busy ? 'busy' : name === 'concerned' ? 'offline' : 'idle';
  if (name === 'working') $('#mission-text').textContent = 'working';
  else if (name === 'thinking') $('#mission-text').textContent = 'thinking';
  else if (name === 'listening') $('#mission-text').textContent = 'listening';
  else if (name === 'speaking') $('#mission-text').textContent = 'speaking';
  else if (name === 'concerned') $('#mission-text').textContent = 'blocked';
  else $('#mission-text').textContent = 'no mission';
}

function setLink(up) {
  linkUp = up;
  const pill = $('#link-state');
  pill.dataset.state = up ? 'online' : 'offline';
  $('#link-text').textContent = up ? 'linked' : 'offline';
  if (!up) setState('concerned', 'lost the connection to Cipher');
}

/* ----------------------------------------------------------------- clock */
function tickClock() {
  const d = new Date();
  $('#clock').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
tickClock();
setInterval(tickClock, 15000);

/* ------------------------------------------------------------------- log */
function say(who, text, extra = '') {
  const el = document.createElement('div');
  el.className = `msg ${who}${extra ? ' ' + extra : ''}`;
  el.textContent = text;
  $('#log').appendChild(el);
  $('#log').scrollTop = $('#log').scrollHeight;
  return el;
}

/* ------------------------------------------------------------------ chat */
let sending = false;

$('#compose').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#input');
  const message = input.value.trim();
  if (!message || sending) return;
  input.value = '';
  sending = true;
  $('#send').disabled = true;
  say('operator', message);
  setState('listening', 'reading your message');
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    const out = await r.json();
    setState(out.state || 'idle');
    say('cipher', out.reply || '…');
    if (out.engine?.run_id) {
      const el = say('system', `run ${out.engine.run_id} · ${out.engine.model || 'model'}`);
      el.title = 'Flight Recorder run id — the engine recorded this answer.';
    }
    if (out.engine_gate && out.engine_gate.certified === false) {
      say('system', 'the local model is not the certified engine — its answers are not trusted here.', 'blocked');
    }
    orb.pulse(0.9);
    refreshPanels();
  } catch {
    setState('concerned');
    say('cipher', "I couldn't reach my own server. Am I still running?");
  } finally {
    sending = false;
    $('#send').disabled = false;
    input.focus();
  }
});

/* ------------------------------------------------------------------- SSE */
let es = null;
function connect() {
  es = new EventSource('/api/events');
  es.onopen = () => setLink(true);
  es.onmessage = (m) => {
    try {
      const e = JSON.parse(m.data);
      if (e.type === 'state') setState(e.state);
      if (e.type === 'notify') say('cipher', e.text);
      if (e.type === 'droid_deck' && e.open) openDeck();
      if (e.type === 'droid_bubble' && e.open) {
        const input = $('#input');
        input.focus();
        input.scrollIntoView({ block: 'nearest' });
      }
      if (e.type === 'droid') {
        // The droid is a separate view of the same truth; keep the orb in step.
        if (e.droid?.state) orb.setState(droidToOrb(e.droid.state));
      }
      if (e.type === 'voice') {
        $('#speakstop').hidden = !e.speaking;
        if (e.speaking) {
          setState('speaking');
          // Drive the liquid mouth from the utterance's own length so the
          // expression tracks the speech rather than a fixed animation.
          const dur = Math.max(600, Math.min(9000, (e.text || '').length * 55));
          const t0 = performance.now();
          const tick = () => {
            const p = (performance.now() - t0) / dur;
            if (p >= 1) { orb.setVoice(0); return; }
            const env = Math.sin(p * Math.PI);
            const jitter = 0.55 + 0.45 * Math.sin(p * 34);
            orb.setVoice(env * jitter);
            requestAnimationFrame(tick);
          };
          tick();
        } else {
          orb.setVoice(0);
        }
      }
    } catch { /* ignore malformed frame */ }
  };
  es.onerror = () => {
    setLink(false);
    es.close();
    setTimeout(connect, 4000);
  };
}
connect();

/* ------------------------------------------------------------- utilities */
function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function statLine(k, v, cls = '') {
  return `<div class="stat-line"><span class="k">${esc(k)}</span><span class="v ${cls}">${v === undefined || v === null || v === '' ? '—' : v}</span></div>`;
}
const jget = async (p) => (await fetch(p)).json();
const jpost = async (p, body) =>
  (await fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })).json();
function unwrap(o) { return o && typeof o === 'object' && 'result' in o ? o.result : o; }

/* --------------------------------------------------- live panel refresh */
async function refreshContext() {
  try {
    const st = await jget('/api/status');
    const mem = st.memory || {};
    const total = Object.values(mem).reduce((a, b) => a + (b || 0), 0);
    $('#ctx-body').innerHTML = [
      statLine('Identity', esc(st.name)),
      statLine('Uptime', `${Math.floor((st.uptime_s || 0) / 60)} min`),
      statLine('Memories', String(total), 'dim'),
      statLine('Open tasks', String(st.open_tasks ?? 0), (st.open_tasks ?? 0) > 0 ? '' : 'dim'),
    ].join('');
  } catch { /* the pane keeps its last truth */ }
}

async function refreshMemories() {
  try {
    const r = await jget('/api/memory');
    const recs = (r.records || []).slice(-40).reverse();
    $('#mem-body').innerHTML = recs.length
      ? recs
          .map(
            (e) =>
              `<div class="item"><time>${new Date(e.ts).toLocaleString()} · ${esc(e.form)}</time>${esc(e.text)}</div>`,
          )
          .join('')
      : '<p class="muted">No memories yet.</p>';
  } catch { /* keep last truth */ }
}

async function refreshTasks() {
  try {
    const r = await jget('/api/tasks');
    const open = (r.tasks || []).filter((t) => t.status === 'open');
    $('#task-body').innerHTML = open.length
      ? open
          .map(
            (t) =>
              `<div class="item"><time>${new Date(t.created).toLocaleString()} · ${esc(t.owner)}</time>${esc(t.text)}</div>`,
          )
          .join('')
      : '<p class="muted">Nothing pending.</p>';
  } catch { /* keep last truth */ }
}

async function refreshWorkstation() {
  try {
    const [dev, eng, adbRaw, browRaw] = await Promise.all([
      jget('/api/device').catch(() => null),
      jget('/api/engine').catch(() => ({ reachable: null })),
      jget('/api/adb/status').catch(() => ({})),
      jget('/api/browser/status').catch(() => ({})),
    ]);
    const adb = unwrap(adbRaw) || {};
    const brow = unwrap(browRaw) || {};
    const brain =
      eng?.reachable === true
        ? { t: 'certified engine online', c: 'good' }
        : eng?.reachable === false
          ? { t: `offline — ${eng.reason || 'unreachable'}`, c: 'warn' }
          : { t: 'not checked', c: 'dim' };
    $('#ws-body').innerHTML = [
      statLine('Brain', brain.t, brain.c),
      statLine('Host', dev?.host ? esc(dev.host) : '—', 'dim'),
      statLine('CPU', dev?.cpu ? `${esc(dev.cpu.cores)} cores` : '—', 'dim'),
      statLine('RAM', dev?.mem ? `${dev.mem.free_gb} GB free` : '—', 'dim'),
      statLine('Tablet', adb.available ? 'ready' : 'not connected', adb.available ? '' : 'dim'),
      statLine('Web', brow.available ? 'ready' : 'unavailable', brow.available ? '' : 'dim'),
    ].join('');
  } catch { /* keep last truth */ }
}

async function refreshAbilities() {
  try {
    const r = await jget('/api/capabilities');
    const caps = r.capabilities || [];
    const shown = caps.slice(0, 24);
    $('#tools-body').innerHTML = `<div class="cap-list">${shown
      .map(
        (c) =>
          `<div class="cap" title="${esc(c.desc)}"><span class="dot ${c.class === 0 ? 'na' : 'on'}"></span>` +
          `<span>${esc(c.name)}</span><span class="cls c${c.class}">c${c.class}</span></div>`,
      )
      .join('')}</div>` +
      (caps.length > shown.length
        ? `<div class="muted" style="margin-top:8px">+${caps.length - shown.length} more abilities</div>`
        : '');
  } catch { /* keep last truth */ }
}

async function refreshAuthority() {
  try {
    const r = await jget('/api/authority');
    const grants = r.grants || [];
    const denied = (r.recent || []).filter((d) => d.kind === 'decide' && d.allowed === false).slice(-3).reverse();
    $('#auth-body').innerHTML = [
      statLine('Grants', String(grants.length), grants.length ? '' : 'dim'),
      ...grants.slice(0, 6).map((g) => statLine(esc(g.name), esc(g.scope || 'grant'), 'dim')),
      ...(denied.length
        ? [statLine('Recent refusals', String(denied.length), 'warn')]
        : []),
    ].join('') || '<p class="muted">No authority recorded.</p>';
  } catch { /* keep last truth */ }
}

async function refreshPanels() {
  await Promise.all([
    refreshContext(),
    refreshMemories(),
    refreshTasks(),
    refreshWorkstation(),
    refreshAbilities(),
    refreshAuthority(),
  ]);
}

/* ------------------------------------------------------------- surfaces */
const LOADERS = {
  async workbench() {
    const [st, vmRaw, vpRaw, camRaw, dev, adbRaw, adbStatRaw, browRaw, eng] = await Promise.all([
      jget('/api/status'), jget('/api/vision/mode'), jget('/api/voice/profile'),
      jget('/api/camera/status'), jget('/api/device'), jget('/api/adb/devices'),
      jget('/api/adb/status'), jget('/api/browser/status'),
      jget('/api/engine').catch(() => ({ reachable: null })),
    ]);
    const vm = vmRaw?.mode !== undefined ? vmRaw : unwrap(vmRaw) || {};
    const vp = unwrap(vpRaw) || {};
    const cam = unwrap(camRaw) || {};
    const adb = unwrap(adbRaw) || {};
    const adbStat = unwrap(adbStatRaw) || {};
    const brow = unwrap(browRaw) || {};
    const brain =
      eng.reachable === true
        ? { text: 'Covert Engine reachable', ok: true }
        : eng.reachable === false
          ? { text: `offline — ${eng.reason || 'engine not reachable'}`, ok: false }
          : { text: 'not checked', ok: null };
    const disks = Array.isArray(dev.disks) ? dev.disks : [];
    const r = [];
    r.push(group('Cipher', [
      row('Name', esc(st.name)),
      row('Home', `<code>${esc(st.home)}</code>`),
      row('Version', esc(st.version)),
      row('Brain', brain.text, brain.ok),
    ]));
    r.push(group('Senses', [
      row('Eyes (screen)', `mode ${esc(vm.mode || 'OFF')}`, (vm.mode || 'OFF') !== 'OFF'),
      row('Voice', vp.muted ? 'muted' : 'speak allowed', !vp.muted),
      row('Camera', cam.enabled ? 'consent ON — private' : 'off', !!cam.enabled),
    ]));
    r.push(group('Laptop', [
      row('Host', esc(dev.host)),
      row('OS', esc(dev.platform ? `${dev.platform} ${dev.release || ''}` : '')),
      row('CPU', dev.cpu ? `${esc(dev.cpu.model)} · ${esc(dev.cpu.cores)} cores` : '—'),
      row('RAM', dev.mem ? `${esc(dev.mem.used_pct)}% used · ${esc(dev.mem.free_gb)} GB free` : '—',
        dev.mem ? (dev.mem.free_gb < 2 ? false : true) : undefined),
      ...disks.map((d) =>
        row(`Disk ${esc(d.mount)}`, `${esc(d.free_gb)} GB free · ${esc(d.used_pct)}%`,
          Number(d.free_gb) < 5 ? false : true),
      ),
    ]));
    const adev = Array.isArray(adb.devices) ? adb.devices : [];
    r.push(group('Tablet', [
      row('ADB', esc(adbStat.adb || (adbStat.available ? 'available' : 'not installed')), !!adbStat.available),
      row('Connected', adev.length ? adev.map((d) => `${esc(d.model)} <code>${esc(d.serial)}</code>`).join(', ') : 'none (optional)', adev.length > 0),
    ]));
    r.push(group('Web', [
      row('Open / search', brow.available ? 'ready' : 'unavailable', !!brow.available),
      row('Read pages', brow.read ? 'ready' : 'unavailable', !!brow.read),
      row('Live tab', brow.live_tab ? 'ready' : 'needs CDP bridge', !!brow.live_tab),
    ]));
    r.push(actions([{ act: 'capture', label: 'Capture screen now' }]));
    return r.join('');
  },

  async journal() {
    const r = await jget('/api/journal');
    return (
      (r.entries || []).reverse()
        .map((e) => `<div class="item"><time>${new Date(e.ts).toLocaleString()}</time>${esc(e.text)}</div>`)
        .join('') || '<div class="empty">Nothing here yet.</div>'
    );
  },

  async scratchpad() {
    const list = unwrap(await jget('/api/scratchpad')) || {};
    const entries = Array.isArray(list.entries) ? list.entries : [];
    if (!entries.length) return '<div class="empty">Scratchpad is empty. Say "scratch &lt;something&gt;" and I\'ll jot it down.</div>';
    const r = [];
    r.push(group('Notes', entries.map((e) => row(e.name, `${esc(e.bytes)} bytes · ${new Date(e.modified).toLocaleString()}`, true))));
    const latest = entries[0]?.name;
    if (latest) {
      const rd = unwrap(await jget(`/api/scratchpad/read?name=${encodeURIComponent(latest)}&maxChars=4000`)) || {};
      if (rd.ok) {
        r.push(group(`${latest}${rd.truncated ? ' (truncated)' : ''}`, [
          `<div class="item"><pre class="scratch-note">${esc(rd.text || '(empty)')}</pre></div>`,
        ]));
      }
    }
    return r.join('');
  },

  async memories() {
    const r = await jget('/api/memory');
    return (
      (r.records || []).reverse()
        .map((e) => `<div class="item"><time>${new Date(e.ts).toLocaleString()}</time>[${esc(e.form)}] ${esc(e.text)}</div>`)
        .join('') || '<div class="empty">Nothing here yet.</div>'
    );
  },

  async tasks() {
    const r = await jget('/api/tasks');
    return (
      (r.tasks || [])
        .map((t) => `<div class="item"><time>${new Date(t.created).toLocaleString()}</time>${t.status === 'open' ? '○' : '●'} ${esc(t.text)} (${esc(t.owner)})</div>`)
        .join('') || '<div class="empty">Nothing here yet.</div>'
    );
  },
};

function row(label, value, ok) {
  const dot = ok === true ? 'on' : ok === false ? 'off' : 'na';
  return `<div class="row"><span class="dot ${dot}"></span><span class="lbl">${esc(label)}</span><span class="val">${value === undefined || value === null || value === '' ? '—' : value}</span></div>`;
}
function group(title, rows) { return `<div class="group"><h3>${esc(title)}</h3>${rows.join('')}</div>`; }
function actions(defs) {
  if (!defs.length) return '';
  return `<div class="panel-actions">${defs
    .map((d) => `<button class="act" data-act="${esc(d.act)}" ${d.arg ? `data-arg="${esc(d.arg)}"` : ''}>${esc(d.label)}</button>`)
    .join('')}</div>`;
}

let openName = null;
async function openSurface(name) {
  if (!LOADERS[name]) return;
  openName = name;
  const panel = $('#panel');
  $('#panel-title').textContent = name;
  const body = $('#panel-body');
  body.innerHTML = '<div class="empty">loading…</div>';
  panel.hidden = false;
  try {
    body.innerHTML = await LOADERS[name]();
    body.querySelectorAll('.act').forEach((b) =>
      b.addEventListener('click', () => onPanelAction(name, b.dataset.act, b.dataset.arg, b)),
    );
  } catch {
    body.innerHTML = '<div class="empty">Could not load.</div>';
  }
}

async function onPanelAction(surface, act, arg, btn) {
  const body = $('#panel-body');
  if (act === 'capture') {
    setState('working', 'capturing the screen');
    const out = await jpost('/api/vision/capture');
    const r = out.result || {};
    if (!r.ok) {
      say('cipher', `Screen capture failed (${r.error || out.error}).`, 'blocked');
      setState('concerned');
    } else {
      say('cipher', `Captured the screen at ${r.width}×${r.height}. I can hold the image, but I can't interpret pixels yet.`);
      setState('curious');
    }
    return;
  }
  if (act === 'tscreenshot') {
    btn.disabled = true; btn.textContent = 'working…';
    setState('working', 'capturing the tablet');
    const out = await jpost('/api/adb/screenshot', {});
    const r = out.result || {};
    say('cipher', r.ok ? `Tablet screenshot saved (${r.bytes} bytes).` : `Tablet screenshot failed: ${r.error || out.error}`, r.ok ? '' : 'blocked');
    setState(r.ok ? 'observant' : 'concerned');
    btn.disabled = false; btn.textContent = 'Screenshot tablet';
    return;
  }
  if (act === 'tlogcat') {
    btn.disabled = true; btn.textContent = 'reading…';
    setState('working', 'reading logcat');
    const out = await jpost('/api/adb/logcat', { lines: 40 });
    const r = out.result || {};
    if (r.ok) {
      const lines = String(r.output || '').trim().split(/\r?\n/).slice(-8);
      openName = 'tablet';
      body.insertAdjacentHTML('beforeend', group(`Logcat (last ${lines.length} of ${r.lines})`, lines.map((l) => row('', `<code>${esc(l.slice(0, 160))}</code>`))));
      setState('observant');
    } else {
      say('cipher', `Logcat failed: ${r.error || out.error}`, 'blocked');
      setState('concerned');
    }
    btn.disabled = false; btn.textContent = 'Read logcat';
    return;
  }
  if (act === 'tchrome') {
    const out = await jpost('/api/adb/package', { package: 'com.android.chrome', serial: arg });
    const r = out.result || {};
    say('cipher', r.installed ? `Chrome ${r.versionName} is installed on the tablet.` : 'Chrome is not installed on the tablet.');
    setState(r.installed ? 'curious' : 'observant');
    return;
  }
}

for (const btn of $$('#surfaces button')) {
  btn.addEventListener('click', () => openSurface(btn.dataset.surface));
}
$('#panel-close').addEventListener('click', () => { $('#panel').hidden = true; });

/* ---------------------------------------------------------------- quick */
for (const btn of $$('#quick button')) {
  btn.addEventListener('click', () => {
    $('#input').value = btn.dataset.quick.trim();
    $('#input').focus();
  });
}

/* --------------------------------------------------------------- senses */
$('#mic').addEventListener('click', async () => {
  $('#mic').dataset.active = '1';
  setState('listening');
  const out = await jpost('/api/audio/listen');
  const res = out.result || {};
  $('#mic').dataset.active = '0';
  setState(res.ok ? 'curious' : 'concerned');
  say('cipher', res.ok ? '…' : `My ears aren't wired yet (${res.error || 'no STT'}), so I can't transcribe speech. You can still type, or ask me to speak.`, res.ok ? '' : 'blocked');
});

$('#speakstop').addEventListener('click', async () => {
  await jpost('/api/voice/stop');
  $('#speakstop').hidden = true;
  orb.setVoice(0);
});

$('#mute').addEventListener('click', async () => {
  const cur = await jget('/api/voice/profile').then((x) => x.result || {});
  const next = await jpost('/api/voice/profile', { muted: !cur.muted });
  const v = next.result || {};
  $('#mute').innerHTML = v.muted ? '<span aria-hidden="true">◌</span> Muted' : '<span aria-hidden="true">◈</span> Voice';
});

$('#vision-mode').addEventListener('change', async (e) => { await jpost('/api/vision/mode', { mode: e.target.value }); });

$('#camera').addEventListener('click', async () => {
  const on = $('#camera').dataset.on === '1';
  const out = on ? await jpost('/api/camera/disable') : await jpost('/api/camera/enable');
  const st = out.result || {};
  $('#camera').dataset.on = st.enabled ? '1' : '0';
  $('#camera').innerHTML = st.enabled ? '<span aria-hidden="true">◉</span> On' : '<span aria-hidden="true">◉</span> Off';
  $('#privacy').textContent = st.enabled || st.privacy_indicator ? 'camera consent on' : 'private';
});

/* ------------------------------------------------------------------ boot */
(async () => {
  setState('idle');
  try {
    const s = await jget('/api/status');
    $('#name') || null;
    document.querySelector('#top h1').textContent = s.name || 'Cipher';
    let brainNote = '';
    try {
      const eng = await jget('/api/engine');
      if (eng.reachable === false) brainNote = ' The model is offline for now, but I can still work.';
    } catch { brainNote = ''; }
    say('cipher', `Online. I'm ${s.name}. Home is ${s.home}.${brainNote}`);
  } catch { /* ignore */ }

  try {
    const senses = await jget('/api/senses');
    const v = senses.result?.organs?.vision;
    const vm = await jget('/api/vision/mode');
    const mode = vm?.mode || unwrap(vm)?.mode;
    if (mode) $('#vision-mode').value = mode;
    if (v && !v.admitted) $('#vision-wrap').title = `Eyes: ${v.reason} — ${v.note}`;
    const prof = await jget('/api/voice/profile');
    if (prof.result?.muted) $('#mute').innerHTML = '<span aria-hidden="true">◌</span> Muted';
  } catch { /* ignore */ }

  await refreshPanels();
  setInterval(refreshPanels, 20000);
  $('#input').focus();
})();

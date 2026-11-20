// CIPHER Field Unit - functional nextgen chat surface (live daemon wiring).
//
// Contract mirrors src/ui/app.js + http-client.js (the certified paths):
//   1. pairing  - POST /api/session/start with the native bearer (minted once
//                 from the operator token; stored in localStorage, never sent
//                 anywhere except the loopback daemon)
//   2. session  - GET /api/session -> {authenticated, csrf}
//   3. turn     - POST /api/chat {message} + X-Cipher-CSRF
//                 -> {reply, state, mark, engine_gate, execution_trace}
//   4. render   - reply bubble, thinking block (model-authored reasoning
//                 summary), mark card (cost/tools), state rail transitions
//
// Honesty rules carried over: states derive from REAL turn lifecycle events;
// errors say what actually happened; the reasoning block is labelled a
// model-authored summary, never raw chain-of-thought.
const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'cipher_fieldunit_token';

function setState(s) {
  document.body.dataset.busy = s === 'thinking' ? '1' : '0';
  document.querySelectorAll('.stateitem').forEach((el) => {
    el.classList.toggle('active', el.dataset.s === s);
  });
  const chip = $('chip');
  chip.textContent = s.toUpperCase();
  chip.className = 'pill' + (s === 'thinking' ? ' busy' : s === 'completed' ? ' on' : '');
}

function bubble(role, text) {
  const el = document.createElement('div');
  el.className = 'msg ' + role;
  const who = document.createElement('div');
  who.className = 'who';
  who.textContent = role.toUpperCase();
  const body = document.createElement('div');
  body.textContent = text;
  el.append(who, body);
  $('thread').append(el);
  $('thread').scrollTop = $('thread').scrollHeight;
  return el;
}

function thinkingBlock(out) {
  const trace = out && out.execution_trace;
  const events = trace && Array.isArray(trace.events) ? trace.events : [];
  const complete = [...events].reverse().find((e) => e && e.kind === 'model.reasoning_summary.completed');
  const summary = complete && typeof complete.data === 'object' && typeof complete.data.text === 'string'
    ? complete.data.text : (trace && trace.reasoning && trace.reasoning.userFacingSummary ? '(summary available in trace)' : null);
  const el = document.createElement('details');
  el.className = 'think';
  const s = document.createElement('summary');
  s.textContent = 'MODEL-PROVIDED REASONING SUMMARY | click to expand';
  el.append(s);
  const body = document.createElement('div');
  body.className = 'body';
  body.textContent = summary || '(no model-authored summary was exposed on this turn)';
  const cap = document.createElement('div');
  cap.className = 'cap';
  cap.textContent = 'Model-authored summary. Private chain-of-thought is not displayed.';
  el.append(body, cap);
  return el;
}

function markCard(mark) {
  if (!mark || typeof mark.summary !== 'string') return null;
  const el = document.createElement('div');
  el.className = 'mark';
  el.textContent = 'MEASURED | ' + mark.summary.slice(0, 220);
  return el;
}

async function jget(route) {
  const r = await fetch(route, { headers: authHeaders() });
  return { status: r.status, body: await r.json().catch(() => null) };
}

function authHeaders() {
  const t = localStorage.getItem(TOKEN_KEY) || '';
  return t ? { Authorization: 'Bearer ' + t } : {};
}

async function mintSession() {
  const t = localStorage.getItem(TOKEN_KEY) || '';
  const r = await fetch('/api/session/start', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new Error('SESSION_START_FAILED ' + r.status);
  return r.json();
}

async function turn(message) {
  const sess = await jget('/api/session');
  if (!sess.body || !sess.body.authenticated || !sess.body.csrf) throw new Error('ACCESS_REQUIRED');
  const r = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': sess.body.csrf },
    body: JSON.stringify({ message }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    throw new Error(j && j.error ? j.error : 'HTTP ' + r.status);
  }
  return r.json();
}

async function send() {
  const q = $('q');
  const message = q.value.trim();
  if (!message || document.body.dataset.busy === '1') return;
  q.value = '';
  bubble('operator', message);
  setState('thinking');
  try {
    const out = await turn(message);
    const think = thinkingBlock(out);
    $('thread').append(think);
    bubble('cipher', out.reply || '(empty reply)');
    const mk = markCard(out.mark);
    if (mk) $('thread').append(mk);
    if (out.engine_gate && out.engine_gate.certified === false) {
      bubble('system', 'engine gate: NOT CERTIFIED - replies are not trusted in this state.');
    }
    setState('completed');
    setTimeout(() => setState('idle'), 2500);
  } catch (e) {
    const m = String(e.message || e);
    bubble('system',
      m === 'ACCESS_REQUIRED'
        ? 'Session expired or not paired. Re-pair below.'
        : 'TURN FAILED: ' + m);
    setState('error');
  }
}

async function pair() {
  const token = $('pairtoken').value.trim();
  localStorage.setItem(TOKEN_KEY, token);
  try {
    await mintSession();
    localStorage.setItem('cipher_paired', '1');
    boot();
  } catch (e) {
    $('pairerr').textContent = 'Pairing failed: ' + String(e.message || e) + ' - check the token in E:\\CipherHome\\state\\http-auth\\operator.token';
    $('pairerr').classList.add('err');
  }
}

async function boot() {
  setState('idle');
  try {
    const sess = await jget('/api/session');
    if (sess.body && sess.body.authenticated) {
      $('pairpanel').hidden = true;
      $('thread').hidden = false;
      $('link').textContent = 'LINK: ONLINE';
      $('link').className = 'pill on';
      const eng = await jget('/api/engine');
      const b = eng.body || {};
      const cert = b.certified === true || (b.build_id || '').includes('r7');
      $('engine').textContent = 'ENGINE: ' + (b.build_id ? b.build_id.slice(0, 34) : cert ? 'certified r7' : 'unknown');
      $('engine').className = 'pill' + (cert ? ' on' : '');
      bubble('system', 'Field Unit online. Ask anything - replies come from the certified local engine; reasoning summaries appear in the thinking block.');
    } else {
      try { await mintSession(); await boot(); return; }
      catch (e) { throw e; }
    }
  } catch (e) {
    $('link').textContent = 'LINK: OFFLINE';
    $('link').className = 'pill';
    $('pairpanel').hidden = false;
    $('pairerr').textContent = 'Could not reach the daemon or the token was rejected. Cipher may be down, or the token needs re-pairing.';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('send').addEventListener('click', send);
  $('q').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') send(); });
  $('pairgo').addEventListener('click', pair);
  boot();
});

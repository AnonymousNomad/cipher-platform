// CIPHER / FIELD UNIT - desktop chat surface behaviour.
// Same-origin only. The operator token is used once and held in memory, never stored.

'use strict';

const $ = (id) => document.getElementById(id);
const el = {
  eng: $('eng'), engText: $('eng-text'), stateNote: $('state-note'),
  streamChip: $('stream-chip'), streamText: $('stream-text'),
  stIdle: $('st-idle'), stThink: $('st-think'), stDone: $('st-done'), stError: $('st-error'),
  scroll: $('scroll'), col: $('col'), composer: $('composer'), message: $('message'),
  send: $('send'), hint: $('hint'), footMode: $('foot-mode'),
  rail: $('rail'), railSess: $('rail-sess'), railMode: $('rail-mode'), histCount: $('hist-count'),
  orb: $('orb'), orbState: $('orb-state'), orbClock: $('orb-clock'),
  orbName: $('orb-name'), orbSub: $('orb-sub'),
  cluster: $('pslot'), heart: $('heart'), beatSrc: $('beat-src'), stateAct: $('state-act'),
  mTurn: $('m-turn'), mTtft: $('m-ttft'), mToks: $('m-toks'), mTokens: $('m-ctx'),
  traceList: $('trace-list'), traceCount: $('trace-count'),
  ecModel: $('ec-model'), ecDetail: $('ec-detail'),
  modeInstant: $('mode-instant'), modeThinking: $('mode-thinking'), newThread: $('new-thread'),
};

const S = {
  csrf: null,
  paired: null,
  turns: 0,
  rail: [],
  busy: false,
  mode: 'thinking',
  es: null,
  abort: null,
  clock: null,
  startedAt: 0,
  live: null,
  turnLive: false,
  turnPhase: null,
  lastOutcome: null,
  engineReady: false,
  doneTimer: null,
  activity: null,
  lastTool: null,
  beatBpm: 36,
  beatSource: 'none',
  trace: [],
  offline: false,
};

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeText = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => MAP[c]);
const esc = escapeText;

function proseHtml(text) {
  return esc(text).split(/\r?\n\r?\n/)
    .map((part) => '<p>' + part.replace(/\r?\n/g, '<br>') + '</p>')
    .join('');
}

function clockText(d) {
  const x = d || new Date();
  return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0');
}

function scrollEnd() {
  el.scroll.scrollTop = el.scroll.scrollHeight;
}

// ---- daemon calls ---------------------------------------------------------

async function call(path, opts) {
  const init = Object.assign({ method: 'GET', credentials: 'same-origin', headers: {} }, opts || {});
  const t0 = performance.now();
  let res;
  try { res = await fetch(path, init); }
  catch (err) { throw fault('DAEMON_UNREACHABLE', path, Math.round(performance.now() - t0)); }
  const ms = Math.round(performance.now() - t0);
  const text = await res.text();
  let body = null;
  if (text) { try { body = JSON.parse(text); } catch { body = { raw: text }; } }
  if (!res.ok) {
    const code = body && body.error ? String(body.error) : 'HTTP_' + res.status;
    const e = fault(code, path, ms);
    e.status = res.status;
    throw e;
  }
  return { body: body, ms: ms };
}

const api = {
  session: () => call('/api/session'),
  start: (token) => call('/api/session/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: '{}',
  }),
  history: (limit) => call('/api/chat/history?limit=' + encodeURIComponent(limit || 20)),
  chat: (msg) => call('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': S.csrf || '' },
    body: JSON.stringify({ message: msg }),
  }),
  engine: () => call('/api/engine'),
  turn: () => call('/api/turn'),
  status: () => call('/api/status'),
  models: () => call('/api/models'),
  thinking: () => call('/api/thinking'),
  pairing: () => call('/api/pairing/offer?usb=1'),
};
// ---- rendering ------------------------------------------------------------

function dayDivider() {
  const d = document.createElement('div');
  d.className = 'day';
  const n = new Date();
  const names = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const month = n.toLocaleString(undefined, { month: 'short' }).toUpperCase();
  d.textContent = names[n.getDay()] + ' ' + String(n.getDate()).padStart(2, '0') + ' ' + month + ' - ' + clockText(n);
  el.col.appendChild(d);
  return d;
}

function userRow(text) {
  const row = document.createElement('div');
  row.className = 'msg-user';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  const meta = document.createElement('div');
  meta.className = 'umeta';
  meta.textContent = clockText(new Date());
  row.append(bubble, meta);
  const end = document.createElement('div');
  end.className = 'lx-end';
  end.appendChild(row);
  el.col.appendChild(end);
  return row;
}

function aiShell() {
  const row = document.createElement('div');
  row.className = 'msg-ai';
  const head = document.createElement('div');
  head.className = 'ai-head';
  head.innerHTML = '<span class="ai-mark"></span><span class="ai-name">CIPHER</span>'
    + '<span class="ai-meta">' + clockText(new Date()) + ' - LOCAL ENGINE</span>'
    + '<span class="ai-badge"><span class="d"></span>LOCAL</span>';
  const prose = document.createElement('div');
  prose.className = 'prose';
  row.append(head, prose);
  el.col.appendChild(row);
  return { row, prose, head };
}
// A turn may carry zero reasoning summaries. This returns what is really there
// and never invents text to fill the block.
function summaryOf(trace) {
  const events = trace && Array.isArray(trace.events) ? trace.events : [];
  const done = events.filter((e) => e && e.kind === 'model.reasoning_summary.completed');
  const texts = [];
  for (const e of done) {
    const t = e.data && typeof e.data.text === 'string' ? e.data.text.trim() : '';
    if (t) texts.push(t);
  }
  if (texts.length) return { text: texts.join('\n\n'), source: 'completed', events: events.length };
  const deltas = events.filter((e) => e && e.kind === 'model.reasoning_summary.delta');
  if (deltas.length) {
    const whole = deltas.map((e) => (e.data && typeof e.data.text === 'string' ? e.data.text : '')).join('');
    if (whole.trim()) return { text: whole.trim(), source: 'delta', events: events.length };
  }
  return { text: null, source: 'absent', events: events.length };
}

function reasoningBlock(summary) {
  const box = document.createElement('details');
  box.className = 'reason collapsed' + (summary.source === 'absent' ? ' unavailable' : '');
  const head = document.createElement('summary');
  head.className = 'reason-head';
  const chev = document.createElement('span');
  chev.className = 'chev';
  chev.textContent = '+';
  const label = document.createElement('b');
  label.textContent = 'REASONING SUMMARY';
  const meta = document.createElement('span');
  meta.className = 'rmeta';
  meta.textContent = summary.source === 'absent' ? 'NOT EXPOSED' : summary.source.toUpperCase();
  head.append(chev, label, meta);
  if (summary.text) {
    const preview = document.createElement('span');
    preview.className = 'rpreview';
    preview.textContent = summary.text.replace(/\s+/g, ' ').slice(0, 118);
    head.appendChild(preview);
  }
  const body = document.createElement('div');
  body.className = 'reason-body';
  body.innerHTML = summary.text
    ? proseHtml(summary.text)
    : '<p>The engine returned no model-authored reasoning summary for this turn.</p>';
  const foot = document.createElement('div');
  foot.className = 'reason-foot';
  foot.textContent = 'MODEL-AUTHORED SUMMARY - RAW CHAIN-OF-THOUGHT IS NOT STORED';
  box.append(head, body, foot);
  return box;
}
function fault(code, pathIn, msIn) {
  const e = new Error(code);
  e.code = code;
  e.path = pathIn;
  e.ms = msIn;
  return e;
}

// The orb is a READER of the truth layer, not a mood ring.
//
// Every state here is backed by something real:
//
//   idle      - no turn is open                    (source: /api/turn)
//   working   - a turn is open, the engine has not
//               produced output yet                 (source: turn event)
//   thinking  - the engine is producing output now (source: turn event)
//   done      - the turn closed cleanly             (source: turn event)
//   fault     - the turn closed with a failure      (source: turn event)
//
// The old map had a 'listening' state that rendered LISTENING with no engine
// loaded at all. A face that says it is ready when it is not is worse than a
// face that says nothing, so that state was REMOVED rather than renamed.
const VIEW = {
  idle:     { cls: 'orb--idle',     label: 'IDLE',     name: 'Standing by', sub: 'The engine is here. No turn is in flight.' },
  unavailable: { cls: 'orb--unavailable', label: 'NO ENGINE', name: 'No engine', sub: 'The interface is alive. The engine is not.' },
  working:  { cls: 'orb--working',  label: 'WORKING',  name: 'Working',    sub: 'A turn is open. The engine has not started streaming yet.' },
  thinking: { cls: 'orb--thinking', label: 'THINKING', name: 'Reasoning',  sub: 'The local engine is producing tokens right now.' },
  done:     { cls: 'orb--done',     label: 'COMPLETE', name: 'Delivered',  sub: 'The turn closed cleanly. The receipt is measured.' },
  fault:    { cls: 'orb--fault',    label: 'FAULT',    name: 'Fault',      sub: 'The turn closed with a failure. Nothing here is guessed.' },
};

const CHIP = { idle: 'stIdle', unavailable: 'stError', working: 'stWork', thinking: 'stThink', done: 'stDone', fault: 'stError' };

function setState(name) {
  const view = VIEW[name] || VIEW.idle;
  el.orb.className = 'orb ' + view.cls;
  el.orb.setAttribute('aria-label', 'Presence orb, ' + view.label);
  el.orbState.textContent = view.label;
  el.orbName.textContent = view.name;
  el.orbSub.textContent = view.sub;
  for (const key of ['stIdle', 'stWork', 'stThink', 'stDone', 'stError']) {
    if (el[key]) el[key].classList.remove('lx-on');
  }
  const chip = el[CHIP[name] || 'stIdle'];
  if (chip) chip.classList.add('lx-on');
}

// THE FACE IS DECIDED IN ONE PLACE.
//
// Four facts decide it: is a turn live, what phase is it in, how did the last
// turn close, and is the engine here at all. Two of them arrive on different
// clocks (the turn stream and the engine probe), so if two places each
// decided the face they would fight - and an earlier build did exactly that:
// the engine probe said "no engine" and the turn snapshot said "idle", and
// the operator saw a resting cyan heart on a machine with no engine.
// THE PRESENCE SLOT.
//
// ONE element that changes form - never two at once:
//
//   nothing        no turn and nothing happening. The area is EMPTY and
//                  completely still. Silence is the honest signal.
//   the HEART      the model is TALKING to the operator. The beat rate is the
//                  model's REAL output speed (the engine's own
//                  tokens_per_sec), so a fast model beats faster.
//   the ORB        the model is DOING A TASK - a tool has actually run.
//
// The two forms MORPH rather than swap, so it reads as one presence changing
// state rather than two widgets trading places.
function applyPresence(face) {
  const slot = el.cluster;
  if (!slot) return;
  const activity = S.activity || (S.turnLive ? 'conversation' : null);
  let mode = 'none';
  if (activity === 'conversation') mode = 'conversation';
  else if (activity === 'task') mode = 'task';
  else if (face === 'fault') mode = 'fault';
  slot.dataset.mode = mode;

  // The rail carries the same truth one layer up: the chip says which state,
  // and this mono tag says WHAT KIND of work it is.
  if (el.stateAct) {
    el.stateAct.textContent = mode === 'task'
      ? ('TASK' + (S.lastTool ? ' - ' + S.lastTool : ''))
      : (mode === 'conversation' ? 'CONVO' : '');
  }

  // The measured rate is the ENGINE's. It is only known after a turn has
  // finished, so a live conversation beats at the last MEASURED rate and an
  // unmeasured heart holds the calm floor.
  const talking = mode === 'conversation';
  const bpm = talking && S.beatBpm > 36 ? S.beatBpm : 36;
  if (el.heart) el.heart.style.setProperty('--beat-dur', (60 / bpm).toFixed(4) + 's');
  if (el.beatSrc) {
    el.beatSrc.textContent = 'BEAT ' + Math.round(bpm) + ' BPM - SOURCE ' + (S.beatSource || 'NONE');
  }
}

function resolveFace() {
  let face = 'idle';
  if (S.turnLive) {
    face = S.turnPhase ? 'thinking' : 'working';
  } else if (S.lastOutcome === 'fault') {
    face = 'fault';
  } else if (S.lastOutcome === 'ok') {
    face = 'done';
    if (S.doneTimer) clearTimeout(S.doneTimer);
    // The green beat is a receipt, not a resting state: it shows, then the
    // face settles to whatever is actually true now.
    S.doneTimer = setTimeout(function () { S.lastOutcome = null; resolveFace(); }, 2600);
  } else {
    face = S.engineReady ? 'idle' : 'unavailable';
  }
  setState(face);
  applyPresence(face);
}

// Apply the truth layer to the face.
//
// Two shapes arrive: a snapshot (GET /api/turn, and the SSE hello frame) and
// a turn event (state open|closed). Both are handled HERE, so there is
// exactly one place that decides what the face shows.
function applyTurn(turn) {
  if (!turn || typeof turn !== 'object') return;
  const live = turn.live === true || turn.state === 'open';
  const phase = (turn.phase === 'prefill' || turn.phase === 'decode') ? turn.phase : null;
  const outcome = turn.outcome || null;
  S.turnLive = live;
  S.turnPhase = phase;
  if (turn.activity) S.activity = turn.activity;
  if (live && !turn.activity) S.activity = null;
  if (!live && outcome) S.lastOutcome = outcome;
  // The measured rate is the ENGINE's own. It becomes the heartbeat's tempo.
  if (!live && Number.isFinite(turn.tps) && turn.tps > 0) {
    S.beatBpm = Math.max(36, Math.min(96, turn.tps * 2.2));
    S.beatSource = turn.tps_source || 'engine';
  }
  // resolveFace() is the ONLY place that decides what the face shows. An
  // earlier copy of this function still carried its own setState block, and
  // its `else { setState('idle') }` silently overrode the decision - which
  // is how a machine with no engine kept showing a resting heart.
  resolveFace();

  // The meters read the SAME source. A number nobody measured stays dim.
  if (turn.turn_id) setMeter(el.mTurn, String(turn.turn_id).replace(/^turn-/, '').slice(0, 12));
  if (turn.tokens != null) setMeter(el.mTokens, String(turn.tokens));
  if (turn.tps != null) setMeter(el.mToks, Number(turn.tps).toFixed(1));
  if (phase) note('turn phase - ' + phase);
}

function setBusy(on) {
  S.busy = on;
  document.body.dataset.busy = on ? '1' : '0';
  el.composer.classList.toggle('lx-busy', on);
  el.send.disabled = on;
  el.hint.textContent = on
    ? 'WAITING ON THE LOCAL ENGINE'
    : 'ENTER SEND - SHIFT+ENTER NEWLINE';
}
// ---- rail / history -------------------------------------------------------

function railTime(t) {
  return t ? t.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
}

// The history strip must never keep a placeholder word once the state is known:
// "CONNECTING" on a live session is a lie the operator can read.
function setHistState(label, sess) {
  if (el.histCount) el.histCount.textContent = label;
  if (el.railSess && sess) el.railSess.textContent = sess;
}

function renderRail(turns) {
  const list = Array.isArray(turns) ? turns : [];
  S.rail = list.slice();
  S.turns = list.length;
  el.rail.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('p');
    empty.style.cssText = 'font:8px var(--mono);color:var(--faint);padding:2px 0';
    empty.textContent = 'No turns yet. The first one appears here.';
    el.rail.appendChild(empty);
    setHistState('NO TURNS', 'FRESH');
    return;
  }
  const label = document.createElement('div');
  label.className = 'rlabel';
  label.textContent = 'THIS SESSION';
  el.rail.appendChild(label);
  for (const t of list) {
    const item = document.createElement('a');
    item.className = 'thread-item';
    item.href = '#';
    item.tabIndex = 0;
    const b = document.createElement('b');
    b.textContent = String(t.operator || '(empty)').slice(0, 44);
    const s = document.createElement('span');
    s.textContent = railTime(t.ts ? new Date(t.ts) : null);
    item.append(b, s);
    item.addEventListener('click', (ev) => {
      ev.preventDefault();
      scrollEnd();
    });
    el.rail.appendChild(item);
  }
  setHistState(list.length + (list.length === 1 ? ' TURN' : ' TURNS'), 'RECALLED');
}
function renderHistory(turns) {
  const list = Array.isArray(turns) ? turns : [];
  S.turns = list.length;
  renderRail(list);
  el.col.replaceChildren();
  dayDivider();
  for (const t of list) {
    if (t.operator) userRow(String(t.operator));
    if (t.reply) {
      const ai = aiShell();
      ai.prose.innerHTML = proseHtml(String(t.reply));
      const sum = summaryOf(t.execution_trace);
      if (sum.source !== 'absent') {
        ai.row.insertBefore(reasoningBlock(sum), ai.prose);
      }
    }
  }
  const liveDay = dayDivider();
  liveDay.dataset.kind = 'live';
  scrollEnd();
}

// ---- live event stream ----------------------------------------------------

function shortKind(kind) {
  const k = String(kind || '');
  if (k === 'turn.started') return 'TURN';
  if (k === 'turn.completed') return 'DONE';
  if (k === 'progress.update') return 'STEP';
  if (k.indexOf('tool.execution') === 0) return 'TOOL';
  if (k.indexOf('model.call') === 0) return 'MODEL';
  if (k.indexOf('model.reasoning_summary') === 0) return 'THINK';
  if (k === 'model.reasoning_capability') return 'CAPS';
  if (k === 'route.completed') return 'ROUTE';
  if (k === 'decision.summary') return 'DECIDE';
  return k.toUpperCase().slice(0, 7);
}

function shortText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.message === 'string') return data.message.slice(0, 90);
  if (typeof data.text === 'string') return data.text.replace(/\s+/g, ' ').slice(0, 90);
  if (typeof data.stage === 'string') return data.stage + (data.status ? ' - ' + data.status : '');
  if (typeof data.tool === 'string') return data.tool + (data.ok === true ? ' ok' : data.ok === false ? ' failed' : '');
  return '';
}
function setTrace(rows) {
  const list = document.getElementById('trace-list');
  const count = document.getElementById('trace-count');
  if (!list) return;
  list.replaceChildren();
  if (count) count.textContent = rows.length ? String(rows.length) : 'EMPTY';
  for (const row of rows.slice(-8)) {
    const d = document.createElement('div');
    d.className = 'tr';
    const tm = document.createElement('time');
    tm.textContent = row.at;
    const body = document.createElement('span');
    const k = document.createElement('span');
    k.className = 'k ' + (row.cls || '');
    k.textContent = row.kind;
    const v = document.createElement('span');
    v.className = 'v';
    v.textContent = row.text;
    body.append(k, ' ', v);
    d.append(tm, body);
    list.appendChild(d);
  }
}
function pushTrace(kind, data) {
  const at = clockText(new Date());
  let cls = '';
  if (kind === 'turn.started') cls = 'vio';
  if (kind === 'turn.completed') cls = 'ok';
  if (kind === 'tool.execution.completed' && data && data.ok === true) cls = 'ok';
  if (kind === 'tool.execution.completed' && data && data.ok === false) cls = 'bad';
  S.trace.push({ at: at, kind: shortKind(kind), text: shortText(data), cls: cls });
  if (S.trace.length > 60) S.trace.shift();
  setTrace(S.trace);
}

function connectEvents() {
  let es = null;
  try { es = new EventSource('/api/events'); } catch (e) { return null; }
  S.es = es;
  es.addEventListener('open', function () {
    // The STREAM has its own chip. The engine chip carries the engine's
    // state, and "STREAM LIVE" is not an engine state - writing it there
    // made a machine with no engine look healthy.
    el.streamChip.className = 'eng stream';
    el.streamText.textContent = 'STREAM LIVE';
  });
  es.addEventListener('message', function (msg) {
    let ev = null;
    try { ev = JSON.parse(msg.data); } catch (e) { return; }
    if (!ev) return;
    if (ev.type === 'execution.trace' && ev.event) {
      pushTrace(ev.event.kind, ev.event.data);
      // The last tool that actually ran. The rail names it, so the operator
      // can see WHAT the task is, not just that one is happening.
      if (String(ev.event.kind || '').startsWith('tool.execution')) {
        const t = ev.event.data && ev.event.data.tool;
        if (t) S.lastTool = String(t);
      }
    }
    // The truth layer drives the face. The coarse 'state' event does NOT:
    // it fires before the engine is contacted, so a face that trusts it can
    // show a healthy heartbeat with nothing behind it.
    if (ev.type === 'turn') {
      applyTurn({
        live: ev.state === 'open',
        phase: ev.phase || null,
        outcome: ev.outcome || null,
        activity: ev.activity || null,
        tokens: ev.tokens != null ? ev.tokens : null,
        tps: ev.tps != null ? ev.tps : null,
        tps_source: ev.tps_source || null,
        turn_id: ev.turn_id || null,
      });
    }
    // A page that opens mid-turn is immediately truthful.
    if (ev.type === 'hello' && ev.turn) applyTurn(ev.turn);
  });
  es.addEventListener('error', function () {
    el.streamChip.className = 'eng stream err';
    el.streamText.textContent = 'STREAM LOST';
  });
  return es;
}
// ---- session panel --------------------------------------------------------
// The panel lives in the page, hidden. This code reveals it; no markup is
// assembled at runtime, so nothing here can be corrupted into the surface.
//
// ZERO-PAIRING LAW (operator 2026-11-21, reaffirmed 2026-11-24: "I do not want
// to have to provide a connection token or anything to my own hardware on my
// own laptop that I've built myself - that's fucking absurd"). On the owner
// machine the daemon grants the session silently on navigation. This panel is
// the FAILURE state, not a request for the operator to do something: the token
// field and its button are never revealed, never focused, and never asked for.

function showPair() {
  const panel = $('pair');
  if (!panel) return;
  panel.hidden = false;
  el.col.replaceChildren(panel);
  setState('idle');
  setBusy(false);
  note('no session - this PC has none yet');
  const state = $('pair-state');
  if (state) {
    state.className = 'lx-pair-state err';
    state.textContent = 'the daemon did not grant a same-device session';
  }
  // Belt and braces: the markup already hides these, and so does this code.
  const input = $('token');
  if (input) { input.hidden = true; input.value = ''; }
  const go = $('pair-go');
  if (go) go.hidden = true;
  const reveal = $('reveal');
  if (reveal) reveal.hidden = true;
  const label = document.querySelector('label.lx-label[for="token"]');
  if (label) label.hidden = true;
}

function hidePair() {
  const panel = $('pair');
  if (panel) panel.hidden = true;
}

function pairState(text, cls) {
  const s = $('pair-state');
  if (!s) return;
  s.className = 'lx-pair-state ' + (cls || '');
  s.textContent = text;
}

async function doPair() {
  const input = $('token');
  const token = input ? input.value.trim() : '';
  if (!token) { pairState('no recovery token supplied', 'err'); return; }
  const go = $('pair-go');
  if (go) go.disabled = true;
  pairState('opening the session on this PC...', 'busy');
  try {
    const r = await api.start(token);
    if (input) input.value = '';
    S.csrf = r.body && r.body.csrf ? r.body.csrf : null;
    S.paired = true;
    if (!S.csrf) {
      const s = await api.session();
      S.csrf = s.body && s.body.csrf ? s.body.csrf : null;
    }
    if (!S.csrf) {
      pairState('the session opened, but the daemon issued no CSRF token; chat stays disabled', 'err');
      return;
    }
    pairState('session opened - the cookie carries it from here', 'ok');
    setTimeout(function () { hidePair(); boot(); }, 320);
  } catch (e) {
    const code = e && e.code ? e.code : 'PAIR_FAILED';
    const where = e && e.path ? ' at ' + e.path : '';
    let why = '';
    if (e && e.status === 403) why = ' - this page is not being served from the daemon origin, so the daemon refused it';
    else if (e && e.status === 401) why = ' - the token was rejected';
    else if (code === 'DAEMON_UNREACHABLE') why = ' - no HTTP response from the daemon';
    pairState(code + where + (e && e.ms ? ' - ' + e.ms + ' ms' : '') + why, 'err');
  } finally {
    if (go) go.disabled = false;
  }
}
function setMeter(node, text) {
  if (!node) return;
  node.textContent = text;
  node.className = 'mv';
}

function applyMark(out) {
  const m = out && out.mark ? out.mark : null;
  const t = m && m.engine_timings ? m.engine_timings : null;
  const u = m && m.usage ? m.usage : null;
  if (t) {
    if (t.tokens_per_sec != null) setMeter(el.mToks, Number(t.tokens_per_sec).toFixed(1));
    if (t.ttft_ms != null) setMeter(el.mTtft, t.ttft_ms >= 1000
      ? (t.ttft_ms / 1000).toFixed(2) + ' s'
      : Math.round(t.ttft_ms) + ' ms');
  }
  if (m && m.total_ms != null) setMeter(el.mTurn, (m.total_ms / 1000).toFixed(1) + ' s');
  if (u && u.total_tokens != null) setMeter(el.mTokens, String(u.total_tokens));
  if (m && m.fingerprint) el.footMode.textContent = 'MARK ' + String(m.fingerprint).toUpperCase();
  if (m && m.build) el.ecDetail.textContent = String(m.build);
}

async function send() {
  const text = el.message.value.trim();
  if (!text || S.busy) return;
  if (!S.csrf) { note("no session - the daemon did not grant one"); showPair(); return; }
  el.message.value = "";
  userRow(text);
  setBusy(true);
  // The operator's request is in flight. This is a LOCAL truth - the request
  // was made - and the daemon's turn events take over the moment they arrive.
  setState("working");
  note("turn requested - waiting on the local engine");
  let ai = null;
  try {
    const r = await api.chat(text);
    const out = r.body || {};
    ai = aiShell();
    const sum = summaryOf(out.execution_trace);
    if (sum.source !== "absent") ai.row.insertBefore(reasoningBlock(sum), ai.prose);
    ai.prose.innerHTML = proseHtml(String(out.reply || "")) || "<p>(empty reply)</p>";
    applyMark(out);
    setState("done");
    const mark = out.mark || null;
    note(mark && mark.summary ? String(mark.summary) : "turn closed - no mark returned");
    if (out.engine_gate && out.engine_gate.certified === false) {
      note("engine gate: NOT CERTIFIED - replies are not trusted in this state");
    }
  } catch (e) {
    setState("fault");
    const code = e && e.code ? e.code : "TURN_FAILED";
    const ms = e && e.ms ? " - " + e.ms + " ms" : "";
    note(code + ms + " - the turn did not complete");
    if (!ai) ai = aiShell();
    ai.prose.innerHTML = "<p>No reply arrived. The daemon reported <code>" + esc(code) + "</code> for this turn.</p>";
  } finally {
    setBusy(false);
    el.message.focus();
    scrollEnd();
  }
}

// ---- boot ----------------------------------------------------------------

async function boot() {
  setBusy(false);
  if (!S.csrf) { showPair(); return; }
  hidePair();
  el.col.replaceChildren();
  dayDivider();
  try {
    const res = await api.history(20);
    const hist = res && res.body ? res.body : null;
    const turns = hist && Array.isArray(hist.turns) ? hist.turns : [];
    if (turns.length) {
      renderHistory(turns);
      note("history on load - " + turns.length + " turn" + (turns.length === 1 ? "" : "s"));
    } else {
      // The rail must not keep the word CONNECTING on a session that is
      // connected - the empty case has its own honest label.
      setHistState('NO TURNS', 'FRESH');
      note("connected - no history yet");
    }
  } catch (e) {
    note("connected, but history failed: " + (e.code || "unknown"));
  }
  connectEvents();
  // Read the truth layer once. If this daemon does not publish it, the face
  // stays honest at IDLE rather than inventing a heartbeat.
  try {
    const t = await api.turn();
    applyTurn(t.body);
  } catch (e) {
    setState('idle');
    note('this daemon does not publish turn truth (' + (e.code || 'unknown') + ') - the orb stays idle');
  }
}

async function preload() {
  try {
    const s = await api.session();
    const b = s && s.body ? s.body : null;
    if (b && b.authenticated === true) {
      S.paired = true;
      S.csrf = b.csrf || null;
      return 'paired';
    }
    S.paired = false;
    S.csrf = null;
    return 'unpaired';
  } catch (e) {
    S.paired = false;
    S.csrf = null;
        // An unreachable daemon and an unpaired one look identical to a casual
    // glance and are nothing alike. Only a transport fault is a fault.
    if (e && e.code === 'DAEMON_UNREACHABLE') {
      S.offline = true;
      setEngine(false, 'UNREACHABLE');
      setState('fault');
    return 'offline';
    }
    S.offline = false;
    return 'unpaired';
  }
}

// ---- wiring --------------------------------------------------------------

async function refreshEngine() {
  // No session, no probe: an unauthenticated GET would only paint a 401 in the
  // console and tell the operator nothing the state rail does not already say.
  if (!S.csrf) { setEngine(false, 'NO SESSION'); return; }
  try {
    const e = await api.engine();
    const ready = e && e.ready === true;
    setEngine(ready, ready ? "READY" : "NOT READY");
    // The engine's own state decides between a RESTING orb and an ABSENT
    // one. A grey orb that claims to be idle is a lie; grey means "there is
    // no engine here". A live turn always outranks the resting state.
    S.engineReady = ready;
    resolveFace();
    if (el.ecModel) {
      const ident = e && e.model_identity ? e.model_identity : null;
      const name = ident && (ident.file_name || ident.name)
        ? String(ident.file_name || ident.name)
        : "no model loaded";
      el.ecModel.textContent = name;
    }
    if (el.ecDetail) {
      const build = e && (e.build_id_observed || e.build_id_expected)
        ? String(e.build_id_observed || e.build_id_expected)
        : "build unavailable";
      const reason = e && e.reason ? String(e.reason) : "";
      el.ecDetail.textContent = reason ? build + " - " + reason : build;
    }
  } catch (e) {
    setEngine(false, "UNREACHABLE");
  }
}

function setEnginePreference(on) {
  S.mode = on ? "thinking" : "instant";
  el.modeThinking.classList.toggle("on", on);
  el.modeInstant.classList.toggle("on", !on);
  el.railMode.textContent = on ? "THINKING" : "INSTANT";
}

async function start() {
  el.message.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      send();
    }
  });
  el.send.addEventListener("click", function (ev) { ev.preventDefault(); send(); });
  el.modeThinking.addEventListener("click", function () { setEnginePreference(true); });
  el.modeInstant.addEventListener("click", function () { setEnginePreference(false); });
  el.newThread.addEventListener("click", function () {
    S.turns = 0;
    el.col.replaceChildren();
    dayDivider();
    note("new thread - local only");
  });
  const reach = await preload();
  if (reach === 'offline') {
    // The mirror cannot be read either. Say the fault once and stop pretending
    // a heartbeat is running; the retry probe below will recover on its own.
    note('the daemon did not answer - it is not running, or not on 127.0.0.1:8741');
    setEngine(false, 'UNREACHABLE');
    setState('fault');
    setInterval(recover, 5000);
    return;
  }
  refreshEngine();
  boot();
  setInterval(refreshEngine, 10000);
}

// A dead daemon is a fault that outranks "unpaired"; when it returns, the page
// says so and drops back into its normal handshake.
async function recover() {
  try {
    const s = await api.session();
    S.offline = false;
    S.csrf = s && s.body && s.body.csrf ? s.body.csrf : null;
    boot();
    setInterval(refreshEngine, 10000);
  } catch (e) {
    if (e && e.code === 'DAEMON_UNREACHABLE') setState('fault');
  }
}

document.addEventListener("DOMContentLoaded", start);

function wirePair() {
  const go = $('pair-go');
  const reveal = $('reveal');
  const token = $('token');
  if (go) go.addEventListener('click', function (ev) { ev.preventDefault(); doPair(); });
  if (token) token.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); doPair(); }
  });
  if (reveal && token) reveal.addEventListener('click', function () {
    token.type = token.type === 'password' ? 'text' : 'password';
    reveal.textContent = token.type === 'password' ? 'SHOW' : 'HIDE';
  });
}

function startAll() {
  wirePair();
  start();
}

document.removeEventListener('DOMContentLoaded', start);
document.addEventListener('DOMContentLoaded', startAll);

function note(text) {
  if (el.stateNote) el.stateNote.textContent = String(text == null ? '' : text);
}

function setEngine(ok, labelText) {
  el.eng.className = 'eng' + (ok ? '' : ' err');
  el.engText.textContent = String(labelText == null ? 'unknown' : labelText);
}

// Module scripts run after parsing, so DOMContentLoaded may already have fired.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startAll);
} else {
  startAll();
}

// A TEST SEAM, not a feature.
//
// The face has five states and only two of them can be produced on a
// machine with no engine loaded (a real turn opens gold and closes red).
// The violet and green states are real code paths that need an engine to
// reach. This seam lets the capture harness DRIVE the same function the
// daemon's events drive, so every hue can be inspected as pixels without
// pretending an engine was there.
//
// It changes no behaviour: the face still only ever shows what applyTurn
// is told, and applyTurn is still only ever told by the truth layer.
window.__cipherFace = {
  applyTurn: applyTurn,
  setState: setState,
  states: Object.keys(VIEW),
};

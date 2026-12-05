// CIPHER / FIELD UNIT - THE COMMAND CENTRE.
//
// THE LAW: NO PANEL INVENTS A READING. Every value on this surface is read
// from the route named in that panel's own header. A route that cannot be
// read, a signal that has no sample, and a field the route does not report
// are all LABELLED - never filled with a plausible number.
//
// THE MOTION: this surface is still. The command-centre stylesheet
// neutralises every inherited animation and this module adds none.
//
// THE READS ARE SAME-ORIGIN AND READ-ONLY. Nothing here mutates the
// machine, starts a mission, or approves anything. The approval panel
// points at the RECORD state, where the product's own decision controls
// already live, because this slice does not widen any write contract.

const $ = (id) => document.getElementById(id);

const QUOTE = String.fromCharCode(39);
const ENT_AMP = String.fromCharCode(38) + '#amp;';
const ENT_LT = String.fromCharCode(38) + '#lt;';
const ENT_GT = String.fromCharCode(38) + '#gt;';
const ENT_APOS = String.fromCharCode(38) + '#39;';

// The HTML this module builds is assembled with a small element helper so
// that no value is ever concatenated into markup by hand.
function esc(value) {
  return String(value == null ? '' : value)
    .split('&').join(ENT_AMP)
    .split('<').join(ENT_LT)
    .split('>').join(ENT_GT)
    .split(QUOTE).join(ENT_APOS);
}

function attr(name, value) {
  return name + '=' + QUOTE + esc(value) + QUOTE;
}

function el(tag, attrs, inner) {
  const keys = Object.keys(attrs || {});
  const rendered = keys.map((key) => attr(key, attrs[key])).join(' ');
  return '<' + tag + (rendered ? ' ' + rendered : '') + '>' + (inner == null ? '' : inner) + '</' + tag + '>';
}

// The approved command centre's gate ladder. A gate is only ever shown as
// evaluated when a RECORDED step names it - a position in a list is not
// evidence that the gate ran.
const GATE_LADDER = ['PROFILE', 'MEASURE', 'PATCH', 'TEST', 'VERIFY', 'REPORT'];

const state = {
  goals: [],
  selectedGoalId: null,
  goal: null,
  plan: null,
  planSource: '/api/plan/current',
  engine: null,
  models: null,
  telemetry: null,
  pending: null,
  memory: null,
  delegation: null,
  continuity: null,
  projectStatus: null,
  processes: null,
  processSampleAt: null,
  recordedEvents: [],
  liveEvents: [],
  sessionFault: false,
  // THE STREAM IS A SOURCE TOO. A lost event stream is not an empty one, so
  // the panels that read it are told when it is lost and told again when a
  // frame proves it is alive.
  streamLost: false,
  capturedAt: '-',
  // THE TURN TRUTH LAYER. /api/turn and the turn frames on the live stream are
  // the platform's own record of whether the model is working.
  turn: null,
  turnRead: false,
  lastTool: null,
  lastRate: null,
};

// THE HEARTBEAT IS EVIDENCE, NOT DECORATION. It moves only while this page
// has actually seen a thinking or token event on the live stream inside the
// window below. A ready engine on its own is NOT enough to move the line.
const BEAT_WINDOW_MS = 8000;
// A tool event names what ran. It stands for the current act only while the
// turn is still live and outside the engine; the window is how long a tool
// name may stand for the act before the lamp falls back to what the truth
// layer itself reports.
const TOOL_WINDOW_MS = 15000;
let lastTokenAt = 0;

function isDecoding() {
  return lastTokenAt > 0 && (Date.now() - lastTokenAt) < BEAT_WINDOW_MS;
}

// THE BEAT ANSWERS THE TRUTH LAYER FIRST. A live turn in decode is the
// platform's own record that output is arriving; the token event is the
// evidence this surface already held. Either is real, so either may move the
// line, and nothing else on this surface may move at all.
//
// THE TEMPO IS THE ENGINE'S OWN MEASURED RATE. The chat face already maps a
// rate to a beat, so this surface uses the same mapping and one number means
// the same thing on both. A rate is a receipt of a FINISHED model call: while
// no rate has been measured the line keeps its resting tempo and the strip
// says so. Nothing here invents a rate.
function updateBeat() {
  const panel = $('cc-engine-pulse');
  if (!panel) return;
  const turn = state.turn;
  const liveDecode = Boolean(turn && turn.live && turn.phase === 'decode');
  panel.setAttribute('data-beat', (liveDecode || isDecoding()) ? 'true' : 'false');
  const rate = state.lastRate;
  if (rate && Number.isFinite(rate.tps) && rate.tps > 0) {
    const bpm = Math.max(36, Math.min(96, rate.tps * 2.2));
    panel.style.setProperty('--cc-beat-ms', String(Math.round(60000 / bpm)) + 'ms');
    panel.style.setProperty('--cc-beat-amp', String(Math.max(0.7, Math.min(1.6, bpm / 60)).toFixed(2)));
  } else {
    panel.style.removeProperty('--cc-beat-ms');
    panel.style.removeProperty('--cc-beat-amp');
  }
}

// A SNAPSHOT AND AN EVENT ARRIVE IN TWO SHAPES. Both are folded into ONE
// state here, so exactly one place decides what the lamp shows.
function applyTurn(turn) {
  if (!turn || typeof turn !== 'object') return;
  const live = turn.live === true || turn.state === 'open';
  state.turn = {
    live: live,
    phase: (turn.phase === 'prefill' || turn.phase === 'decode') ? turn.phase : null,
    activity: turn.activity || null,
    tokens: turn.tokens != null ? turn.tokens : null,
    tps: turn.tps != null ? turn.tps : null,
    tps_source: turn.tps_source || null,
    ttft_ms: turn.ttft_ms != null ? turn.ttft_ms : null,
    outcome: turn.outcome || null,
    reason: turn.reason || null,
    turn_id: turn.turn_id || null,
    source: turn.source || null,
  };
  if (!live && Number.isFinite(state.turn.tps) && state.turn.tps > 0) {
    state.lastRate = { tps: state.turn.tps, source: state.turn.tps_source || 'not reported', at: Date.now() };
  }
  updateBeat();
  renderStatus();
}

// THE CLASS OF A TOOL IS READ FROM ITS REAL NAME. A class the name does not
// support is never shown: an uninstall is not an install, and a file read is
// not a web search.
function toolClass(name) {
  const value = String(name || '').toLowerCase();
  if (!value) return null;
  if (/(^|_)install(_|$)/.test(value)) return 'INSTALL';
  if (/^browser_/.test(value) || /(^|_)(search|fetch)(_|$)/.test(value)) return 'WEB';
  return 'TOOL';
}

// THE LAMP WORD. Every branch below reads a real payload field: the turn
// phase, a real tool name, the pending list, the engine answer, or the turn
// route itself. There is no clock here and no default that looks like a
// reading.
function activityNow() {
  if (!state.turnRead) {
    return { act: 'unknown', cls: 'none', word: 'UNKNOWN', sentence: 'The turn state could not be read.' };
  }
  const turn = state.turn;
  const live = Boolean(turn && turn.live);
  if (live) {
    if (turn.phase === 'decode') {
      return { act: 'replying', cls: 'mind', word: 'REPLYING', sentence: 'It is writing to you right now.' };
    }
    if (turn.phase === 'prefill') {
      return { act: 'thinking', cls: 'mind', word: 'THINKING', sentence: 'It is reading your request and has not written anything yet.' };
    }
    const tool = state.lastTool;
    if (tool && (Date.now() - tool.at) < TOOL_WINDOW_MS) {
      const kind = toolClass(tool.name);
      if (kind === 'WEB') return { act: 'web', cls: 'machine', word: 'WEB', sentence: 'It is reaching the web with ' + tool.name + '.' };
      if (kind === 'INSTALL') return { act: 'install', cls: 'machine', word: 'INSTALL', sentence: 'It is installing something with ' + tool.name + '.' };
      return { act: 'tool', cls: 'machine', word: 'TOOL', sentence: 'It is running ' + tool.name + ' on your machine.' };
    }
    return { act: 'running', cls: 'machine', word: 'RUNNING', sentence: 'A turn is open and the model is not writing right now.' };
  }
  const payload = state.pending;
  const items = payload && Array.isArray(payload.pending) ? payload.pending : [];
  const count = payload && typeof payload.count === 'number' ? payload.count : items.length;
  if (payload && count > 0) {
    return { act: 'needs-you', cls: 'you', word: 'NEEDS YOU', sentence: 'It has stopped and is waiting on your decision.' };
  }
  if (turn && turn.outcome && turn.outcome !== 'ok') {
    return { act: 'fault', cls: 'fault', word: 'FAULT', sentence: 'The last turn did not finish cleanly.' };
  }
  if (state.sessionFault) {
    return { act: 'fault', cls: 'fault', word: 'FAULT', sentence: 'This page has no session, so nothing on it can be trusted.' };
  }
  if (engineBusy(state.engine)) {
    return { act: 'running', cls: 'machine', word: 'BUSY', sentence: 'The engine is busy answering a turn.' };
  }
  if (!engineAnswered(state.engine)) {
    return { act: 'fault', cls: 'fault', word: 'FAULT', sentence: 'The engine is not answering.' };
  }
  // A PENDING QUEUE THAT COULD NOT BE READ CANNOT SHOW THAT NOTHING IS
  // WAITING. Idle and needs-you differ only by that queue, so the lamp stays
  // unresolved instead of claiming the machine is idle.
  if (!payload && routeFault('/api/pending')) {
    return { act: 'unknown', cls: 'none', word: 'UNKNOWN', sentence: 'The pending queue could not be read, so this lamp cannot be resolved.' };
  }
  return { act: 'idle', cls: 'none', word: 'IDLE', sentence: 'Nothing is running.' };
}

// THE STATUS STRIP. The lamp carries the KIND of act, the word carries the
// exact act, the sentence says it in plain words, and the right-hand reading
// names the model and the last rate the engine actually measured.
function renderStatus() {
  const node = $('cc-status');
  if (!node) return;
  const act = activityNow();
  const lamp = $('cc-lamp');
  if (lamp) {
    lamp.setAttribute('data-act', act.act);
    lamp.setAttribute('data-cls', act.cls);
  }
  setText('cc-act-word', act.word);
  setText('cc-status-line', act.sentence);
  const engine = state.engine;
  const file = engineFile(engine);
  const model = file ? String(file) : (engineAnswered(engine) ? 'NO MODEL LOADED' : 'ENGINE NOT ANSWERED');
  const rate = state.lastRate;
  // THE STRIP NAMES WHAT IT COULD NOT READ. The sentence stays one plain
  // sentence about the act; the right-hand reading carries the routes that
  // did not answer, so the strip never shows a calm reading over a dead one.
  const unreadable = ['/api/turn', '/api/engine', '/api/pending'].map(unreadableShort).filter(Boolean).join(' - ');
  setText('cc-rate', (rate
    ? model + ' - LAST TURN ' + rate.tps.toFixed(1) + ' TOK/S (' + String(rate.source).toUpperCase() + ')'
    : model + ' - NO RATE MEASURED') + (unreadable ? ' - ' + unreadable : ''));
  node.setAttribute('data-answered', state.turnRead ? 'true' : 'false');
}

async function get(path, base) {
  askedPath[base || baseRoute(path)] = path;
  const started = performance.now();
  try {
    const response = await fetch(path, { credentials: 'same-origin' });
    const raw = await response.text();
    let body = null;
    try { body = JSON.parse(raw); } catch (error) { body = null; }
    return { status: response.status, ok: response.ok, body: body, ms: Math.round(performance.now() - started), at: Date.now() };
  } catch (error) {
    return { status: 0, ok: false, body: null, ms: Math.round(performance.now() - started), at: Date.now(), error: 'UNREACHABLE' };
  }
}

function explain(status) {
  if (status === 0) return 'UNREACHABLE - the daemon did not answer';
  if (status === 200) return 'THE ROUTE ANSWERED HTTP 200 - THE PAYLOAD CARRIES THE REAL STATE';
  if (status === 401) return 'NOT AUTHORIZED - this page has no Cipher session (401)';
  if (status === 403) return 'REFUSED - origin or CSRF check failed (403)';
  if (status === 404) return 'MISSING - route not served (404)';
  return 'REFUSED - HTTP ' + status;
}

// THE ROUTE ANSWERED; THE ENGINE DID NOT. /api/engine returns HTTP 200 with
// reachable:false and a reason when the engine process cannot be reached.
// HTTP 200 is the Cipher route own status - calling it a refusal would
// report something that did not happen.
function engineUnavailableReason(engine, status) {
  if (status === 0) return 'UNREACHABLE - the daemon did not answer';
  if (status === 200) {
    const reach = engine && engine.reachable === false ? 'reachable:false' : 'reachability not reported';
    const reason = engine && engine.reason ? String(engine.reason) : '';
    return 'THE ENGINE DID NOT ANSWER - THE CIPHER ROUTE RETURNED HTTP 200 (' + reach + (reason ? ', reason:' + reason : '') + ')';
  }
  return explain(status);
}

function setText(id, value) {
  const node = $(id);
  if (node) node.textContent = value == null ? '-' : String(value);
}

function setHtml(id, value) {
  const node = $(id);
  if (node) node.innerHTML = value;
}

function clockTime(value) {
  if (!value) return '-';
  const stamp = Date.parse(value);
  if (!Number.isFinite(stamp)) return '-';
  return new Date(stamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function elapsedSince(value) {
  const start = Date.parse(value);
  if (!Number.isFinite(start)) return 'UNKNOWN';
  const seconds = Math.max(0, Math.round((Date.now() - start) / 1000));
  return Math.floor(seconds / 60) + 'm ' + String(seconds % 60).padStart(2, '0') + 's';
}

function shortId(value) {
  const raw = String(value == null ? '' : value);
  return raw.length > 20 ? raw.slice(0, 20) : raw;
}

// A TELEMETRY SIGNAL. The workshop telemetry route answers with a state
// envelope per signal. A signal with no sample is NOT zero, and it is not
// a rounded guess: it is the state the probe reported.
function signal(signals, key) {
  const entry = signals ? signals[key] : null;
  if (!entry || typeof entry !== 'object') {
    return { state: 'NOT REPORTED', value: null, unit: '', source: '', reason: 'the sample carries no ' + key + ' signal' };
  }
  const name = String(entry.state || 'UNKNOWN');
  if (name === 'VALUE') {
    return { state: 'VALUE', value: entry.value, unit: String(entry.unit || ''), source: String(entry.source || ''), reason: '' };
  }
  return { state: name, value: null, unit: String(entry.unit || ''), source: String(entry.source || ''), reason: String(entry.reason || 'no reason reported') };
}

function signalText(entry) {
  if (entry.state === 'VALUE') {
    if (entry.value && typeof entry.value === 'object') return 'OBJECT';
    return String(entry.value) + (entry.unit ? ' ' + entry.unit : '');
  }
  return entry.state;
}

function kv(pairs) {
  return pairs.map((pair) => el('dt', {}, pair[0]) + el('dd', pair[2] ? { class: pair[2] } : {}, pair[1])).join('');
}

// THE PLAIN SENTENCE. Every panel says one line a person would say out loud,
// derived from the payload that panel actually read. It is never a second
// copy of the jargon above it.
function say(id, text, alive) {
  const node = $(id);
  if (!node) return;
  node.textContent = text;
  node.className = 'pan-say' + (alive ? ' alive' : '');
}

// HONESTY IS SHAPE. A panel whose route produced a reading wears a solid
// left edge. A panel whose route produced nothing wears none, so the shape
// alone tells the operator whether the numbers on it are real.
function shape(id, answered) {
  const node = $(id);
  if (node) node.setAttribute('data-answered', answered ? 'true' : 'false');
}

// The HTTP status of every route this module reads, so a panel can say WHY
// it is empty instead of only saying that it is empty.
const httpStatus = {};

// AN UNREADABLE ROUTE IS NOT AN EMPTY ONE. "No goal recorded" is a claim
// about the ledger, and a ledger that could not be read is not an empty
// ledger; a plan route that did not answer is not a plan that does not
// exist. httpStatus already holds the status of every route this module
// reads, so a panel whose route produced nothing names the failure instead
// of inventing an empty state - and a panel still holding a reading from
// before the route died says so rather than presenting it as current.
function routeFault(route) {
  const status = httpStatus[route];
  if (status === undefined || status === 200) return '';
  return explain(status);
}

// THE EXACT PATH THAT WAS ASKED FOR. httpStatus is keyed by the route a panel
// reads, but the route that failed is the path this module actually requested,
// so a panel names that path and never a template.
const askedPath = {};

function baseRoute(path) {
  return String(path == null ? '' : path).split('?')[0];
}

function routeName(base) {
  const asked = askedPath[base];
  return asked ? String(asked) : String(base);
}

// A PANEL NAMES THE ROUTE IT COULD NOT READ, AND WHY. The route and the
// reason travel together, so a reader - and the measurement - can bind the
// failure to its source instead of guessing which panel meant it.
function unreadableRoute(base) {
  const fault = routeFault(base);
  return fault ? routeName(base) + ' - ' + fault : '';
}

// THE SAME FAULT FOR A NARROW CELL. A cell that clips cannot carry the
// reason, so it carries the route and the failure word; the full reason is
// written in the sentence or note of the panel that owns the reading.
function unreadableShort(base) {
  const fault = routeFault(base);
  return fault ? routeName(base) + ' ' + fault.split(' - ')[0] : '';
}

// THE EVENT STREAM IS NOT A FETCH. A lost stream has no HTTP status to
// explain, so the panels that read it name the stream itself.
function streamLostFault() {
  return state.streamLost ? '/api/events - EVENT STREAM LOST - the browser retries on its own' : '';
}

// The route that supplies the selected goal. With no selection the list
// route is the source; with a selection the single-goal route is.
function goalRoute() {
  return state.selectedGoalId ? '/api/goals/:id' : '/api/goals';
}

// ---- the RUN state -------------------------------------------------------

function statusDot(status) {
  const value = String(status || '').toLowerCase();
  if (value === 'open' || value === 'running' || value === 'active') return 'live';
  if (value === 'done' || value === 'verified' || value === 'approved' || value === 'complete') return 'ok';
  if (value === 'failed' || value === 'error' || value === 'stopped') return 'bad';
  return 'idle';
}

function renderMissionRail() {
  const list = $('cc-mission-list');
  if (!list) return;
  const goals = state.goals;
  const fault = routeFault('/api/goals');
  if (!goals.length) {
    list.innerHTML = el('div', { class: 'cc-empty' }, fault ? 'THE GOAL LEDGER COULD NOT BE READ' : 'NO GOAL RECORDED');
    setText('cc-rail-foot', 'SOURCE /api/goals - ' + (fault ? fault : 'THE GOAL LEDGER IS EMPTY'));
    return;
  }
  list.innerHTML = goals.slice(0, 12).map((goal) => {
    const id = String(goal.id || '');
    const title = String(goal.title || goal.objective || 'NO OBJECTIVE RECORDED');
    const workspace = goal.workspace ? String(goal.workspace) : 'NO WORKSPACE RECORDED';
    const status = String(goal.status || 'unknown');
    const updated = String(goal.updated_at || goal.created_at || '-');
    return el('button', {
      type: 'button',
      class: 'mission',
      'data-goal-id': id,
      'aria-current': id === state.selectedGoalId ? 'true' : 'false',
    },
      el('span', { class: 'mt' },
        el('span', { class: 'dot ' + statusDot(status) }) +
        el('span', { class: 'id' }, shortId(id)) +
        el('span', { class: 'st' }, status)) +
      el('b', {}, title) +
      el('span', { class: 'mm' }, workspace) +
      el('span', { class: 'mm' }, updated));
  }).join('');
  // A list read before the route died is still shown, and the foot says the
  // route did not answer just now - a last-known reading is never a fresh one.
  setText('cc-rail-foot', 'SOURCE /api/goals - ' + goals.length + ' RECORDED' + (fault ? ' - ' + fault : ''));
}

function renderObjective() {
  const plan = state.plan;
  const goal = state.goal;
  const fault = routeFault('/api/plan/current');
  const goalFault = routeFault(goalRoute());
  const dead = [unreadableRoute('/api/plan/current'), unreadableRoute(goalRoute())].filter(Boolean).join(' ');
  const objective = plan && plan.objective ? plan.objective : (goal && goal.objective ? goal.objective : null);
  // A HEADLINE IS A CLAIM. With no objective read, the panel may say "none
  // recorded" only when the routes that would have carried one ANSWERED; a
  // route that did not answer is named as the reason instead.
  setText('cc-objective-text', objective || (fault || goalFault
    ? (fault ? 'THE PLAN OF RECORD COULD NOT BE READ' : 'THE GOAL COULD NOT BE READ')
    : 'NO OBJECTIVE RECORDED'));
  const status = plan ? String(plan.status || 'unknown')
    : (goal ? String(goal.status || 'unknown') : (fault ? 'UNREADABLE' : 'NO PLAN'));
  const tag = $('cc-plan-state');
  if (tag) {
    tag.textContent = status;
    tag.className = 'tag ' + (status === 'awaiting_approval' ? 'wait' : status === 'approved' ? 'ok' : 'dim');
  }
  setText('cc-elapsed', elapsedSince((goal && goal.created_at) || (plan && plan.created_at)));
  setText('cc-goal-id', goal && goal.id ? goal.id : (goalFault ? 'UNREADABLE' : 'NO GOAL RECORDED'));
  setText('cc-workspace', goal && goal.workspace ? goal.workspace : (goalFault ? 'UNREADABLE' : 'NO WORKSPACE RECORDED'));
  setText('cc-plan-id', plan && plan.id ? plan.id + ' v' + plan.version : (fault ? 'UNREADABLE' : 'NO PLAN OF RECORD'));
  setText('cc-plan-source', state.planSource);
  setText('cc-objective-note', plan
    ? 'PLAN OF RECORD - ' + (Array.isArray(plan.acceptance) && plan.acceptance.length ? plan.acceptance.length + ' ACCEPTANCE CRITERIA' : 'NO ACCEPTANCE CRITERIA RECORDED') + (fault ? ' - ' + fault : '')
    : (fault ? 'THE PLAN ROUTE DID NOT ANSWER - ' + fault : 'NO PLAN OF RECORD - THE GOAL LEDGER IS THE ONLY SOURCE'));
  const pendingItems = state.pending && Array.isArray(state.pending.pending) ? state.pending.pending : [];
  const pendingCount = state.pending && typeof state.pending.count === 'number' ? state.pending.count : pendingItems.length;
  const waiting = Boolean(state.pending) && pendingCount > 0;
  shape('cc-objective', (Boolean(plan) || Boolean(goal)) && !dead);
  say('cc-say-objective',
    dead ? ((plan || goal)
      ? 'A source for this objective did not answer just now, so this is what it was last seen with. ' + dead
      : 'A source for this objective did not answer, so there is nothing to work through. ' + dead)
      : !plan && !goal ? 'There is no plan of record, so there is nothing to work through.'
        : waiting ? 'It is waiting on a decision before it carries on.'
          : 'It is working through the plan of record.',
    (Boolean(plan) || Boolean(goal)) && !dead);
}

// A gate is bound to a RECORDED step that names it. Nothing is inferred
// from the position of a step in a list.
function findGateStep(gate) {
  const plan = state.plan;
  if (!plan || !Array.isArray(plan.steps)) return null;
  const wanted = gate.toLowerCase();
  for (const step of plan.steps) {
    if (!step) continue;
    const id = String(step.id || '').toLowerCase();
    const objective = String(step.objective || '').toLowerCase();
    if (id === wanted || objective.indexOf(wanted) >= 0) return step;
  }
  return null;
}

function gateVerdict(step) {
  const goal = state.goal;
  const attempts = goal && Array.isArray(goal.attempts) ? goal.attempts : [];
  // A VERDICT IS READ FROM THE GOAL'S OWN ATTEMPTS. If the goal route did
  // not answer, "no attempt recorded" would be a claim the panel cannot
  // support, so the rung says the attempts could not be read.
  const goalDead = unreadableRoute(goalRoute());
  if (goalDead) return { cls: '', dot: 'idle', text: 'ATTEMPTS COULD NOT BE READ - ' + goalDead };
  const matching = attempts.filter((attempt) => attempt && String(attempt.step_id || '') === String(step.id || ''));
  if (!matching.length) return { cls: '', dot: 'idle', text: 'NOT EVALUATED - NO ATTEMPT RECORDED' };
  const last = matching[matching.length - 1];
  const verdict = String(last.verdict || 'UNVERIFIED').toUpperCase();
  const stepId = String(last.step_id || step.id || '');
  if (verdict === 'VERIFIED' || verdict === 'PASS' || verdict === 'PASSED' || verdict === 'DONE') {
    return { cls: 'done', dot: '', text: 'VERIFIED - ' + stepId };
  }
  if (verdict === 'FAILED' || verdict === 'ERROR') {
    return { cls: '', dot: 'bad', text: 'FAILED - ' + stepId };
  }
  return { cls: 'active', dot: '', text: verdict + ' - ' + stepId };
}

function renderGates() {
  const host = $('cc-gates');
  if (!host) return;
  // THE LADDER IS BUILT FROM THE PLAN OF RECORD. A plan that could not be
  // read cannot show that no step names a gate, so every rung says the plan
  // could not be read instead of claiming the ladder is unevaluated.
  const planDead = unreadableRoute('/api/plan/current');
  host.innerHTML = GATE_LADDER.map((gate, index) => {
    const step = findGateStep(gate);
    const verdict = planDead
      ? { cls: '', dot: 'idle', text: 'PLAN COULD NOT BE READ - ' + planDead }
      : step ? gateVerdict(step) : { cls: '', dot: 'idle', text: 'NO STEP NAMED ' + gate };
    return el('div', { class: 'step ' + verdict.cls },
      el('span', { class: 'sn' }, String(index + 1).padStart(2, '0')) +
      el('span', { class: 'sl' }, el('span', { class: 'dot ' + verdict.dot }) + gate) +
      el('span', { class: 'sb' }, verdict.text));
  }).join('');
}

function renderCurrent() {
  const goal = state.goal;
  const plan = state.plan;
  const fault = routeFault(goalRoute());
  const goalDead = unreadableRoute(goalRoute());
  const planDead = unreadableRoute('/api/plan/current');
  const dead = [goalDead, planDead].filter(Boolean).join(' ');
  const steps = plan && Array.isArray(plan.steps) ? plan.steps : [];
  const attempts = goal && Array.isArray(goal.attempts) ? goal.attempts : [];
  const verified = attempts.filter((attempt) => attempt && String(attempt.verdict || '').toUpperCase() === 'VERIFIED').length;
  setText('cc-current-step', goal && goal.id ? shortId(goal.id) : (fault ? 'UNREADABLE' : 'NO GOAL'));
  // THE VERIFIED COUNT COMES FROM THE GOAL'S OWN ATTEMPTS. A goal route that
  // did not answer cannot support a count of zero verified steps, and a plan
  // route that did not answer cannot support a step count at all.
  setText('cc-current-count', steps.length
    ? (goalDead ? 'UNREADABLE' : verified + ' / ' + steps.length)
    : (planDead ? 'UNREADABLE' : '-'));
  setText('cc-current-elapsed', elapsedSince(goal && goal.created_at));
  setText('cc-current-stops', goal && goal.stops != null ? String(goal.stops) : 'UNKNOWN');
  shape('cc-current-sect', Boolean(goal && goal.id) && !dead);
  say('cc-say-current',
    dead ? (goal && goal.id
      ? 'A source for this run did not answer just now, so this is the run it was last seen on. ' + dead
      : 'A source for this run did not answer, so no run can be named here. ' + dead)
      : goal && goal.id ? 'This is the run it is on.' : 'There is no run to show.',
    Boolean(goal && goal.id) && !dead);
}

function eventKindOf(event) {
  if (!event || typeof event !== 'object') return 'UNKNOWN';
  if (event.kind) return String(event.kind);
  if (event.event && event.event.kind) return String(event.event.kind);
  if (event.type) return String(event.type);
  return 'UNKNOWN';
}

function eventLabel(kind) {
  const value = String(kind).toLowerCase();
  if (value.indexOf('tool') >= 0) return 'TOOL';
  if (value.indexOf('think') >= 0 || value.indexOf('reason') >= 0) return 'THINKING';
  if (value.indexOf('plan') >= 0) return 'PLAN';
  if (value.indexOf('goal') >= 0 || value.indexOf('mission') >= 0) return 'MISSION';
  if (value.indexOf('step') >= 0) return 'STEP';
  if (value.indexOf('gate') >= 0) return 'GATE';
  return 'EVENT';
}

function eventClass(label) {
  if (label === 'TOOL') return 'k-tool';
  if (label === 'THINKING') return 'k-think';
  if (label === 'PLAN' || label === 'GATE' || label === 'MISSION') return 'k-gate';
  return 'k-now';
}

function eventData(event) {
  if (!event || typeof event !== 'object') return null;
  if (event.data && typeof event.data === 'object') return event.data;
  if (event.event && event.event.data && typeof event.event.data === 'object') return event.event.data;
  return null;
}

function eventSummary(event) {
  const data = eventData(event);
  if (!data) return '';
  const parts = [];
  if (data.tool) parts.push('TOOL ' + String(data.tool));
  if (data.name) parts.push(String(data.name));
  if (data.stage) parts.push('STAGE ' + String(data.stage));
  if (data.status) parts.push('STATUS ' + String(data.status));
  if (data.summary) parts.push(String(data.summary));
  if (data.text) parts.push(String(data.text));
  if (data.message) parts.push(String(data.message));
  if (data.objective) parts.push(String(data.objective));
  if (!parts.length) return '';
  return parts.join(' - ').slice(0, 320);
}

function eventStamp(event) {
  if (!event || typeof event !== 'object') return '';
  return event.at || event.ts || event.timestamp || (event.event && (event.event.at || event.event.ts)) || '';
}

function renderTimeline() {
  const host = $('cc-trace-list');
  if (!host) return;
  const all = state.recordedEvents.concat(state.liveEvents);
  const lost = streamLostFault();
  setText('cc-timeline-count', all.length + (all.length === 1 ? ' EVENT' : ' EVENTS'));
  shape('cc-timeline', all.length > 0 && !lost);
  // A LOST STREAM IS NOT AN EMPTY ONE. "Nothing has happened yet" is a claim
  // about the run, and a stream that cannot be read cannot support it.
  say('cc-say-timeline',
    lost ? 'The event stream is lost, so this trace cannot be trusted to be current. ' + lost
      : all.length ? 'This is what it did, oldest at the top.' : 'Nothing has happened yet.',
    all.length > 0 && !lost);
  if (!all.length) {
    host.innerHTML = el('div', { class: 'cc-empty' }, lost ? lost : 'NO EVENTS OBSERVED');
    return;
  }
  host.innerHTML = all.slice(-40).map((event) => {
    const kind = eventKindOf(event);
    const label = eventLabel(kind);
    const summary = eventSummary(event);
    const stamp = eventStamp(event);
    return el('div', { class: 'ev ' + eventClass(label) },
      el('time', {}, clockTime(stamp)) +
      el('span', { class: 'node' }) +
      el('div', { class: 'ev-card' + (label === 'THINKING' ? ' think' : '') },
        el('div', { class: 'ev-h' },
          el('span', { class: 't' }, label + ' - ' + kind) +
          el('span', { class: 'r' }, clockTime(stamp))) +
        (summary ? el('div', { class: 'ev-sub' }, summary) : '')));
  }).join('');
}

function renderActivity() {
  const host = $('cc-activity');
  if (!host) return;
  const all = state.liveEvents.concat(state.recordedEvents);
  const lost = streamLostFault();
  setText('cc-activity-count', all.length ? String(all.length) : (lost ? 'LOST' : '-'));
  shape('cc-activity-sect', all.length > 0 && !lost);
  say('cc-say-activity',
    lost ? 'The event stream is lost, so this panel cannot say what happened. ' + lost
      : all.length ? 'These are the most recent things that happened.' : 'Nothing has happened yet, so this panel has no edge.',
    all.length > 0 && !lost);
  if (!all.length) {
    host.innerHTML = el('div', { class: 'cc-empty' }, lost ? lost : 'NO EVENTS OBSERVED');
    return;
  }
  host.innerHTML = all.slice(-6).reverse().map((event) => {
    const kind = eventKindOf(event);
    return el('div', { class: 'cc-act' },
      el('span', { class: 'dot idle' }) +
      el('span', {}, eventLabel(kind) + ' - ' + kind) +
      el('time', {}, clockTime(eventStamp(event))));
  }).join('');
}
// ---- the instrument seat -------------------------------------------------

// The daemon answers /api/engine even when the engine itself is unreachable.
// A readiness verdict needs the engine to have answered AND a build identity
// to have been observed - otherwise the honest verdict is NOT EVALUATED.
function engineAnswered(engine) {
  if (!engine || typeof engine !== 'object') return false;
  if (engine.ok === false) return false;
  // The route reports reachability directly, and an aborted probe carries a
  // reason the transport regex below does not match - PROBE_TIMEOUT. Without
  // this a probe that never reached the engine read as an engine that answered
  // and was merely not ready.
  if (engine.reachable === false) return false;
  const reason = String(engine.reason || '').trim();
  if (/^(fetch failed|unreachable|timed? ?out|econnrefused|econnreset)/i.test(reason)) return false;
  return true;
}

// A probe that aborts while a turn is live is a BUSY engine, not an absent
// one. The route says so, and it says nothing was evaluated - so no verdict
// may be painted from it.
function engineBusy(engine) {
  return Boolean(engine && engine.busy === true);
}

function engineFile(engine) {
  const sys = (engine && engine.system) || {};
  const eng = sys.engine || {};
  const cfg = sys.config || {};
  if (typeof eng.model === 'string') return eng.model;
  if (typeof cfg.model_path === 'string') return cfg.model_path.split('/').pop();
  return null;
}

function engineContext(engine) {
  const sys = (engine && engine.system) || {};
  const eng = sys.engine || {};
  const cfg = sys.config || {};
  if (eng.ctx_len != null) return eng.ctx_len;
  if (cfg.ctx_len != null) return cfg.ctx_len;
  return null;
}

// THE TOPBAR CHIP IS THE SAME READING AS THE ENGINE PULSE CARD. The retained
// topbar chip carried its markup placeholder (CHECKING) with an unconditional
// green glow while the command centre reported the engine unreachable from
// the same /api/engine route. Two visible regions of one composition must
// never contradict each other about the same route, so the chip is bound to
// the response the card already reads.
function renderEngineChip() {
  const engine = state.engine;
  const answered = engineAnswered(engine);
  const busy = engineBusy(engine);
  const ready = answered && engine.ready === true;
  const label = busy ? 'BUSY' : !answered ? 'UNREACHABLE' : ready ? 'READY' : 'NOT READY';
  const chip = document.getElementById('eng');
  const text = document.getElementById('eng-text');
  // A working brain is never painted as a fault: busy is not an error state.
  if (chip) chip.className = 'eng' + (ready || busy ? '' : ' err');
  if (text) text.textContent = label;
}

function renderEnginePulse() {
  const engine = state.engine;
  const answered = engineAnswered(engine);
  const busy = engineBusy(engine);
  const engineDead = unreadableRoute('/api/engine');
  const ready = answered && engine.ready === true;
  const certified = answered && engine.certified === true;
  const buildObserved = answered && typeof engine.build_id_observed === 'string' && engine.build_id_observed.length > 0;
  const mismatch = answered && engine.identity_mismatch === true;
  setText('cc-pulse-big', busy ? 'BUSY' : !answered ? 'UNREACHABLE' : ready ? 'READY' : 'NOT READY');
  setText('cc-pulse-label', busy ? 'ENGINE BUSY' : answered ? 'ENGINE STATE' : 'ENGINE NOT ANSWERED');
  setText('cc-pulse-alt', busy ? 'NOT EVALUATED' : !answered ? 'UNKNOWN' : buildObserved ? (mismatch ? 'MISMATCH' : 'MATCH') : 'UNVERIFIED');
  setText('cc-pulse-alt-label', 'BUILD GATE');
  setText('cc-pulse-state', busy ? 'BUSY' : answered ? (ready ? 'READY' : 'NOT READY') : 'UNREACHABLE');
  const sys = (engine && engine.system) || {};
  const eng = sys.engine || {};
  const file = engineFile(engine);
  const context = engineContext(engine);
  // A BOUNDED READOUT STATES WHAT IT LEFT OUT.
  const pulsePairs = [
    ['PROVIDER', answered ? String(engine.provider || 'not reported') : 'not reported'],
    ['CERTIFIED', answered ? (certified ? 'true' : 'false') : 'not evaluated', certified ? 'ok' : 'bad'],
    ['SESSION', answered ? String(eng.session_phase || 'not reported') : 'not reported'],
    ['ARCH', answered && eng.arch_family ? String(eng.arch_family) : 'not reported'],
    ['CONTEXT', answered && context != null ? String(context) + ' tokens' : 'not reported'],
    ['MODEL FILE', file ? String(file) : 'not reported'],
  ];
  const pulseShown = pulsePairs.slice(0, 4);
  if (pulsePairs.length > 4) pulseShown.push(['MORE FIELDS', String(pulsePairs.length - 4), '']);
  setHtml('cc-pulse-rows', kv(pulseShown));
  const decoding = isDecoding();
  updateBeat();
  shape('cc-engine-pulse', answered);
  say('cc-say-pulse',
    busy ? 'It is busy answering a turn, so this probe read nothing.'
      : !answered ? 'The engine did not answer, so there is nothing to read here. ' + engineDead
        : !ready ? 'The engine answered and says it is not ready.'
          : decoding ? 'It is alive and writing right now.'
            : 'It is alive and ready. Nothing is being written right now, so the line is flat.',
    ready);
  renderEngineChip();
}

function renderModelIdentity() {
  const engine = state.engine;
  const models = state.models;
  const answered = engineAnswered(engine);
  const file = engineFile(engine);
  const modelsDead = unreadableRoute('/api/models');
  const engineDead = unreadableRoute('/api/engine');
  const tiers = models && Array.isArray(models.tiers) ? models.tiers : [];
  let tier = null;
  for (const candidate of tiers) {
    if (!candidate) continue;
    const label = String(candidate.label || candidate.id || '');
    if (file && (label === file || file.indexOf(label) >= 0 || label.indexOf(file) >= 0)) { tier = candidate; break; }
  }
  const name = file ? file : (answered ? 'NO MODEL LOADED' : 'ENGINE NOT ANSWERED');
  setText('cc-chip-name', file ? shortId(file).toUpperCase().slice(0, 10) : '--');
  setText('cc-model-name', name);
  setText('cc-model-state', answered ? (file ? 'LOADED' : 'NO MODEL') : 'UNREACHABLE');
  setText('cc-model-sub', 'ROSTER /api/models - BINDING /api/engine');
  const context = engineContext(engine);
  const eng = (engine && engine.system && engine.system.engine) || {};
  const modelPairs = [
    ['PROVIDER', answered ? String(engine.provider || 'not reported') : 'not reported'],
    ['QUANT', tier && tier.quant ? String(tier.quant) : 'not reported'],
    ['ARCH', tier && tier.arch ? String(tier.arch) : (answered && eng.arch_family ? String(eng.arch_family) : 'not reported')],
    ['CONTEXT', answered && context != null ? String(context) + ' tok' : 'not reported'],
    ['VERIFICATION', tier && tier.verification ? String(tier.verification) : 'not reported'],
    ['TIERS ON DISK', tiers.length ? String(tiers.length) : (modelsDead ? 'UNREADABLE' : 'none reported')],
  ];
  const modelShown = modelPairs.slice(0, 4);
  if (modelPairs.length > 4) modelShown.push(['MORE FIELDS', String(modelPairs.length - 4), '']);
  setHtml('cc-model-rows', kv(modelShown));
  setText('cc-model-file', file ? String(file) : 'NO LOADED MODEL FILE REPORTED');
  shape('cc-model-identity', Boolean(models) && answered);
  say('cc-say-model',
    modelsDead ? 'The roster route did not answer, so the tiers on disk cannot be counted. ' + modelsDead
      : !answered ? 'The engine did not answer, so no model can be named. ' + engineDead
        : !file ? 'No model is loaded, so nothing can answer.'
          : 'This is the model that will answer.',
    answered && Boolean(file) && !modelsDead);
}

function gpuText(entry) {
  if (entry.state !== 'VALUE') return entry.state;
  const value = entry.value;
  if (!value || typeof value !== 'object') return signalText(entry);
  const util = value.utilization_pct != null ? value.utilization_pct + ' %' : 'util not reported';
  const temp = value.temperature_c != null ? value.temperature_c + ' C' : 'temp not reported';
  return util + ' / ' + temp;
}

function compactSignal(entry) {
  if (entry.state !== 'VALUE') return entry.state;
  if (entry.value && typeof entry.value === 'object') return 'OBJECT';
  const value = String(entry.value);
  return entry.unit ? value + ' ' + entry.unit : value;
}

function renderLiveMetrics() {
  const telemetry = state.telemetry;
  const signals = telemetry && telemetry.signals ? telemetry.signals : null;
  const telemetryDead = unreadableRoute('/api/workshop/telemetry');
  setText('cc-metrics-state', signals ? 'SAMPLED' : 'UNAVAILABLE');
  setText('cc-m-cpu', signalText(signal(signals, 'cpu_load_pct')));
  setText('cc-m-ram', signalText(signal(signals, 'ram_used_pct')));
  setText('cc-m-disk', signalText(signal(signals, 'disk_used_pct')));
  setText('cc-m-net', signalText(signal(signals, 'network_bytes_per_sec')));
  setText('cc-m-gpu', gpuText(signal(signals, 'gpu')));
  // THE SENTENCE MUST NOT CLAIM MORE THAN THE PANEL DELIVERS. A signal the
  // probe could not read is LABELLED, never zeroed, so a panel that carries
  // one unavailable line must not say every reading is real.
  const entries = ['cpu_load_pct', 'ram_used_pct', 'disk_used_pct', 'network_bytes_per_sec', 'gpu']
    .map((key) => signal(signals, key));
  const allRead = Boolean(signals) && entries.every((entry) => entry.state === 'VALUE');
  const anyRead = Boolean(signals) && entries.some((entry) => entry.state === 'VALUE');
  shape('cc-live-metrics', Boolean(signals));
  say('cc-say-metrics',
    !signals ? 'The machine readings did not come back, so there are no numbers here. ' + telemetryDead
      : allRead ? 'These are real readings from this machine.'
        : anyRead ? 'Most readings came back. The ones that could not be taken are labelled instead of guessed.'
          : 'None of the machine readings could be taken, so every line is labelled.',
    anyRead);
}

function renderApproval() {
  const payload = state.pending;
  const panel = $('cc-approval');
  const routeAnswered = Boolean(payload);
  const pendingDead = unreadableRoute('/api/pending');
  const items = payload && Array.isArray(payload.pending) ? payload.pending : [];
  const count = payload && typeof payload.count === 'number' ? payload.count : items.length;
  const open = routeAnswered && count > 0;
  // ONLY THE STAMP ASKS. When the route answered and nothing is waiting on
  // the operator, the panel is not drawn at all. When the route did NOT
  // answer the panel stays and says so - a failure is never hidden.
  if (panel) panel.hidden = routeAnswered && !open;
  shape('cc-approval', routeAnswered);
  setText('cc-approval-state', !routeAnswered ? 'UNREACHABLE' : count ? count + ' OPEN' : 'NONE OPEN');
  if (!routeAnswered) {
    setText('cc-approval-obj', 'THE APPROVAL LIST DID NOT ANSWER');
    setText('cc-approval-path', '-');
    setText('cc-approval-why', 'The route did not answer, so nothing is known about pending decisions.');
    say('cc-say-approval', 'The approval list did not come back, so I cannot tell you whether anything is waiting. ' + pendingDead, false);
    return;
  }
  if (!items.length) {
    setText('cc-approval-obj', 'NO PENDING APPROVAL');
    setText('cc-approval-path', '-');
    setText('cc-approval-why', 'Nothing is waiting on the operator.');
    say('cc-say-approval', 'Nothing is waiting on you.', false);
    return;
  }
  const item = items[0] && typeof items[0] === 'object' ? items[0] : {};
  const keys = Object.keys(item).join(', ');
  const objective = item.objective || item.title || item.description || item.summary || item.message || null;
  const target = item.path || item.target || item.file || item.tool || item.capability || item.kind || null;
  const why = item.reason || item.detail || item.why || null;
  setText('cc-approval-obj', objective || 'PENDING ITEM RECORDED - NO SUMMARY FIELD IS EXPOSED');
  setText('cc-approval-path', target || 'FIELDS: ' + (keys || 'none'));
  setText('cc-approval-why', why || 'The route reports the item but no reason text.');
  say('cc-say-approval', 'This run cannot carry on until you decide.', true);
}

// THE AUTHORITY RAIL. It reads the same /api/pending the stamp reads, so the
// rail and the stamp can never disagree about whether anything is waiting.
function renderAuthority() {
  const payload = state.pending;
  const answered = Boolean(payload);
  const pendingDead = unreadableRoute('/api/pending');
  const items = payload && Array.isArray(payload.pending) ? payload.pending : [];
  const count = payload && typeof payload.count === 'number' ? payload.count : items.length;
  shape('cc-authority', answered);
  setText('cc-authority-count', answered ? (count ? count + ' WAITING' : 'CLEAR') : 'UNREACHABLE');
  setText('cc-authority-waiting', answered ? String(count) : '-');
  const first = items[0] && typeof items[0] === 'object' ? items[0] : null;
  const askedAt = first ? (first.at || first.created_at || first.requested_at || first.updated_at || null) : null;
  setText('cc-authority-asked', askedAt ? elapsedSince(askedAt) + ' ago' : (answered ? (count ? 'not reported' : 'nothing asked') : '-'));
  say('cc-say-authority',
    !answered ? 'The approval list did not come back. ' + pendingDead
      : count ? 'It is waiting on you.'
        : 'Nothing is waiting on you.',
    answered && count > 0);
}

function hashOf(value) {
  let hash = 0;
  const raw = String(value == null ? '' : value);
  for (let index = 0; index < raw.length; index += 1) {
    hash = (hash * 31 + raw.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function renderConstel(records) {
  const svg = $('cc-constel');
  if (!svg) return;
  const points = records.slice(0, 60).map((record, index) => {
    const seed = hashOf((record && (record.memory_id || record.id)) || index);
    const x = 8 + (seed % 262);
    const y = 4 + ((seed >>> 8) % 38);
    const variant = (seed % 7) === 0;
    return el('circle', { cx: x, cy: y, r: variant ? 1.6 : 1.1, class: variant ? 'v' : '' });
  });
  svg.innerHTML = points.join('');
}

function renderMemory() {
  const payload = state.memory;
  const memoryDead = unreadableRoute('/api/memory');
  const records = payload && Array.isArray(payload.records) ? payload.records : [];
  const count = payload && typeof payload.count === 'number' ? payload.count : records.length;
  // AN UNREADABLE MEMORY ROUTE IS NOT AN EMPTY ONE. EMPTY and a count of zero
  // are claims about what is remembered, and a route that did not answer
  // cannot support either.
  setText('cc-memory-state', memoryDead ? 'UNREADABLE' : (count ? count + ' RECORDS' : 'EMPTY'));
  setText('cc-memory-count', memoryDead ? 'UNREADABLE' : count);
  const forms = {};
  for (const record of records) {
    const key = String((record && (record.namespace || record.form || record.type)) || 'UNKNOWN');
    forms[key] = (forms[key] || 0) + 1;
  }
  const keys = Object.keys(forms);
  setHtml('cc-memory-grid', keys.length
    ? keys.slice(0, 6).map((key) => el('span', {}, key) + el('b', {}, String(forms[key]))).join('')
    : el('span', {}, memoryDead ? 'ROUTE UNREADABLE' : 'NO RECORDS'));
  renderConstel(records);
  shape('cc-memory', Boolean(payload));
  say('cc-say-memory',
    memoryDead ? 'The memory list did not come back, so nothing here can be counted. ' + memoryDead
      : !payload ? 'The memory list did not come back.'
      : count ? 'It remembers things from earlier sessions. The dots are placed by record id, not by any measurement.'
        : 'It has nothing remembered yet.',
    Boolean(payload) && count > 0);
}
// ---- the RESOURCES state -------------------------------------------------

function renderMetricStrip() {
  const signals = state.telemetry && state.telemetry.signals ? state.telemetry.signals : null;
  const cpu = signal(signals, 'cpu_load_pct');
  const ram = signal(signals, 'ram_used_pct');
  const disk = signal(signals, 'disk_used_pct');
  const gpu = signal(signals, 'gpu');
  const net = signal(signals, 'network_bytes_per_sec');
  const delegation = state.delegation;
  const telemetryDead = unreadableShort('/api/workshop/telemetry');
  const delegationDead = unreadableShort('/api/delegation');
  const cells = [
    ['cc-s-cpu', 'cc-s-cpu-s', compactSignal(cpu), cpu.source],
    ['cc-s-ram', 'cc-s-ram-s', compactSignal(ram), ram.source],
    ['cc-s-disk', 'cc-s-disk-s', compactSignal(disk), disk.source],
    ['cc-s-gpu', 'cc-s-gpu-s', gpu.state === 'VALUE' ? gpuText(gpu) : gpu.state, gpu.source],
    ['cc-s-net', 'cc-s-net-s', compactSignal(net), net.source],
  ];
  for (const cell of cells) {
    setText(cell[0], cell[2]);
    setText(cell[1], cell[2] === 'NOT REPORTED' ? (telemetryDead ? 'UNREADABLE' : 'NO SIGNAL') : String(cell[3] || cell[2]).slice(0, 34));
  }
  // THE FIRST CELL NAMES THE ROUTE THE OTHER FOUR DEPEND ON. A narrow cell
  // cannot carry the reason, so it carries the route and the failure word.
  if (telemetryDead) setText('cc-s-cpu-s', telemetryDead);
  setText('cc-s-delegation', delegation && delegation.count != null ? String(delegation.count) : 'UNAVAILABLE');
  setText('cc-s-delegation-s', delegation ? String(delegation.availability || 'READ') : (delegationDead ? delegationDead : 'ROUTE NOT READ'));
}

function renderResourceEngine() {
  const engine = state.engine;
  const answered = engineAnswered(engine);
  const box = $('rc-engine-unavail');
  if (!answered) {
    setText('rc-engine-lead', 'UNAVAILABLE');
    setText('rc-engine-sub', 'ENGINE STATE');
    setText('rc-engine-tag', 'UNREACHABLE');
    setText('rc-engine-state', 'UNREACHABLE');
    setHtml('rc-engine-kv', '');
    if (box) {
      box.hidden = false;
      box.innerHTML = el('div', { class: 'u1' }, el('span', {}, 'UNAVAILABLE') + el('b', {}, 'ENGINE'))
        + el('p', {}, routeName('/api/engine') + ' - ' + engineUnavailableReason(engine, httpStatus['/api/engine'] || 0));
    }
    return;
  }
  if (box) box.hidden = true;
  const file = engineFile(engine);
  const context = engineContext(engine);
  const buildObserved = typeof engine.build_id_observed === 'string' && engine.build_id_observed.length > 0;
  setText('rc-engine-lead', file ? shortId(file) : 'NO MODEL');
  setText('rc-engine-sub', 'LOADED MODEL FILE');
  setText('rc-engine-tag', engine.ready === true ? 'READY' : 'NOT READY');
  setText('rc-engine-state', String(engine.provider || 'READ'));
  setHtml('rc-engine-kv', kv([
    ['READY', engine.ready === true ? 'true' : 'false', engine.ready === true ? 'ok' : 'bad'],
    ['CERTIFIED', engine.certified === true ? 'true' : 'false', engine.certified === true ? 'ok' : 'bad'],
    ['CONTEXT', context != null ? String(context) + ' tok' : 'not reported'],
    ['BUILD', buildObserved ? String(engine.build_id_observed) : 'NOT OBSERVED', buildObserved ? 'ok' : 'bad'],
    ['GATE', engine.gate_reason ? String(engine.gate_reason) : 'not reported'],
    ['REASON', engine.reason ? String(engine.reason) : 'none reported'],
  ]));
}

function renderResourceRoster() {
  const models = state.models;
  const modelsDead = unreadableRoute('/api/models');
  const tiers = models && Array.isArray(models.tiers) ? models.tiers : [];
  setText('rc-roster-lead', tiers.length ? String(tiers.length) : (modelsDead ? 'UNREADABLE' : '0'));
  setText('rc-roster-tag', tiers.length ? 'ON DISK FACTS' : (modelsDead ? 'UNREADABLE' : 'EMPTY'));
  setText('rc-roster-state', models ? 'READ' : 'UNAVAILABLE');
  const host = $('rc-roster-list');
  if (!host) return;
  if (!tiers.length) {
    host.innerHTML = el('div', { class: 'unavail' },
      el('div', { class: 'u1' }, el('span', {}, 'UNAVAILABLE') + el('b', {}, 'ROSTER'))
      + el('p', {}, models ? 'The roster route answered with no tiers.' : 'The roster route could not be read. ' + modelsDead));
    return;
  }
  // A BOUNDED LIST STATES WHAT IT LEFT OUT. The approved reference shows
  // two models and a MORE MODELS line; the count is named, so nothing is
  // hidden and nothing is invented.
  const shown = tiers.slice(0, 2);
  const remainder = tiers.length - shown.length;
  host.innerHTML = shown.map((tier) => {
    const present = tier && tier.present === true;
    const sizeOk = tier && tier.ready === true;
    const tagText = present && sizeOk ? 'ON DISK' : present ? 'SIZE MISMATCH' : 'ABSENT';
    const tagClass = present && sizeOk ? 'ok' : present ? 'wait' : 'dim';
    const detail = String((tier && tier.arch) || '?') + ' / ' + String((tier && tier.quant) || '?') + ' / ' + String((tier && tier.verification) || 'UNVERIFIED');
    return el('div', { class: 'modellet' + (present ? '' : ' off') },
      el('div', { class: 'mh' }, String(tier.label || tier.id || '?') + el('span', { class: 'tag ' + tagClass }, tagText))
      + el('div', { class: 'mm' }, detail)
      + el('div', { class: 'mr' }, el('span', {}, 'TIER ' + String(tier.id || '-')) + el('span', {}, tier.measured && tier.measured !== true ? 'RECORDED' : '')));
  }).join('')
    + (remainder > 0 ? el('div', { class: 'cc-more' }, 'MORE MODELS (' + remainder + ') PRESENT - /api/models') : '');
}

function renderResourceClaw() {
  const delegation = state.delegation;
  const delegationDead = unreadableRoute('/api/delegation');
  const answered = Boolean(delegation && typeof delegation === 'object');
  const availability = answered ? String(delegation.availability || 'UNKNOWN') : 'UNREADABLE';
  setText('rc-claw-lead', availability);
  setText('rc-claw-sub', 'BROKER AVAILABILITY');
  setText('rc-claw-tag', availability === 'AVAILABLE' ? 'ok' : 'dim');
  setText('rc-claw-state', answered ? 'READ' : 'UNAVAILABLE');
  if (!answered) {
    setHtml('rc-claw-kv', kv([['ROUTE', delegationDead || 'unavailable', 'bad']]));
    return;
  }
  const counts = delegation.counts && typeof delegation.counts === 'object' ? delegation.counts : {};
  const routes = delegation.adapter && Array.isArray(delegation.adapter.routes) ? delegation.adapter.routes : [];
  const rows = [
    ['TASKS', delegation.count != null ? String(delegation.count) : 'not reported'],
    ['ACTIVE SESSIONS', delegation.active_sessions != null ? String(delegation.active_sessions) : 'not reported'],
    ['ROUTES', routes.length ? String(routes.length) : 'not reported'],
    ['LOCAL HELPERS', Array.isArray(delegation.local_helpers) ? String(delegation.local_helpers.length) : 'not reported'],
  ];
  const countKeys = Object.keys(counts);
  for (const key of countKeys.slice(0, 2)) rows.push([key, String(counts[key])]);
  if (countKeys.length > 2) rows.push(['MORE ROUTES', String(countKeys.length - 2)]);
  setHtml('rc-claw-kv', kv(rows));
}

function renderResourceHost() {
  const telemetry = state.telemetry;
  const signals = telemetry && telemetry.signals ? telemetry.signals : null;
  const cpu = signal(signals, 'cpu_load_pct');
  const ram = signal(signals, 'ram_used_pct');
  const disk = signal(signals, 'disk_used_pct');
  const gpu = signal(signals, 'gpu');
  setText('rc-host-lead', signals ? 'SAMPLED' : 'UNAVAILABLE');
  setText('rc-host-sub', 'TELEMETRY SAMPLE');
  setText('rc-host-tag', signals ? 'live' : 'dim');
  setText('rc-host-state', telemetry ? String(telemetry.sampled_at || 'READ').slice(0, 24) : 'UNAVAILABLE');
  const gauges = $('rc-host-gauges');
  const hostDead = unreadableRoute('/api/workshop/telemetry');
  // A SAMPLE THAT WAS NEVER TAKEN HAS NO SIGNALS TO LEAVE OUT. The bounded
  // line names the route it could not read instead of counting what it did
  // not see.
  const hostMore = el('div', { class: 'cc-more' },
    hostDead ? hostDead
      : signals ? '4 MORE SIGNALS IN THE SAMPLE - /api/workshop/telemetry'
        : 'NO SIGNALS IN THE SAMPLE - /api/workshop/telemetry');
  if (gauges) {
    const rows = [['CPU', cpu], ['RAM', ram], ['DISK', disk]];
    gauges.innerHTML = rows.map((row) => {
      const entry = row[1];
      const value = entry.state === 'VALUE' && typeof entry.value === 'number' ? Math.max(0, Math.min(100, entry.value)) : null;
      return el('div', { class: 'gauge-row' },
        el('span', { class: 'gl' }, row[0]) +
        el('span', { class: 'bar' }, value == null ? '' : el('i', { style: 'width:' + value + '%' })) +
        el('b', {}, compactSignal(entry)));
    }).join('') + hostMore;
  }
  setHtml('rc-host-kv', kv([
    ['RAM TOTAL', signalText(signal(signals, 'ram_total_gb'))],
    ['RAM FREE', signalText(signal(signals, 'ram_free_gb'))],
    ['DISK FREE', signalText(signal(signals, 'disk_free_gb'))],
    ['GPU', gpuText(gpu)],
  ]));
}

function renderResourceStorage() {
  const snapshot = state.projectStatus;
  const answered = Boolean(snapshot && typeof snapshot === 'object' && snapshot.ok !== false);
  setText('rc-storage-lead', answered && snapshot.projectCount != null ? String(snapshot.projectCount) : 'UNAVAILABLE');
  setText('rc-storage-sub', 'COMMISSIONED PROJECTS');
  setText('rc-storage-tag', answered ? 'ok' : 'dim');
  setText('rc-storage-state', answered ? String(snapshot.source || 'READ').slice(0, 28) : 'UNAVAILABLE');
  setHtml('rc-storage-kv', kv([
    ['DISPLAYED', answered && snapshot.displayedCount != null ? String(snapshot.displayedCount) : 'not reported'],
    ['TRUNCATED', answered && snapshot.truncated != null ? String(snapshot.truncated) : 'not reported'],
    ['MISSING', answered && snapshot.missingCount != null ? String(snapshot.missingCount) : 'not reported'],
  ]));
  const host = $('rc-storage-list');
  if (!host) return;
  const projects = answered && Array.isArray(snapshot.projects) ? snapshot.projects : [];
  if (!projects.length) {
    host.innerHTML = el('div', { class: 'unavail' },
      el('div', { class: 'u1' }, el('span', {}, 'UNAVAILABLE') + el('b', {}, 'PROJECTS'))
      + el('p', {}, answered ? 'No commissioned project is recorded.' : 'The project status route could not be read. ' + unreadableRoute('/api/workshop/project-status')));
    return;
  }
  const shownProjects = projects.slice(0, 2);
  const projectRemainder = projects.length - shownProjects.length;
  host.innerHTML = shownProjects.map((project) => el('div', { class: 'proc' },
    el('span', {}, String(project.name || 'unnamed')) +
    el('b', {}, String(project.branch || 'branch not reported')) +
    el('em', {}, 'DIRTY ' + String(project.dirtyCount != null ? project.dirtyCount : 'not reported')))).join('')
    + (projectRemainder > 0 ? el('div', { class: 'cc-more' }, 'MORE PROJECTS (' + projectRemainder + ') - /api/workshop/project-status') : '');
}

function renderResourceMemory() {
  const payload = state.memory;
  const memoryDead = unreadableRoute('/api/memory');
  const records = payload && Array.isArray(payload.records) ? payload.records : [];
  const count = payload && typeof payload.count === 'number' ? payload.count : records.length;
  setText('rc-memory-lead', count ? String(count) : (memoryDead ? 'UNREADABLE' : '0'));
  setText('rc-memory-tag', count ? 'ok' : 'dim');
  setText('rc-memory-state', payload ? 'READ' : 'UNAVAILABLE');
  const forms = {};
  for (const record of records) {
    const key = String((record && (record.namespace || record.form)) || 'UNKNOWN');
    forms[key] = (forms[key] || 0) + 1;
  }
  const rows = Object.keys(forms).slice(0, 6).map((key) => [key, String(forms[key])]);
  rows.push(['TOTAL', memoryDead ? 'UNREADABLE' : String(count)]);
  if (memoryDead) rows.unshift(['SOURCE', memoryDead]);
  setHtml('rc-memory-kv', kv(rows));
}

function renderResourceProcesses() {
  const payload = state.processes;
  const ok = Boolean(payload && payload.state === 'VALUE' && Array.isArray(payload.value));
  const list = ok ? payload.value : [];
  setText('rc-processes-lead', ok ? String(list.length) : 'UNAVAILABLE');
  setText('rc-processes-tag', ok ? 'ok' : 'dim');
  const sampleStamp = state.processSampleAt ? String(state.processSampleAt).slice(11, 23) : '';
  setText('rc-processes-state', payload ? String(payload.state || 'UNKNOWN') + (sampleStamp ? ' ' + sampleStamp : '') : 'UNAVAILABLE');
  const host = $('rc-processes-list');
  if (!host) return;
  if (!list.length) {
    host.innerHTML = el('div', { class: 'unavail' },
      el('div', { class: 'u1' }, el('span', {}, 'UNAVAILABLE') + el('b', {}, 'PROCESSES'))
      + el('p', {}, payload && payload.reason ? String(payload.reason)
        : (unreadableRoute('/api/workshop/processes') ? 'The process route could not be read. ' + unreadableRoute('/api/workshop/processes') : 'The process route answered with no process rows.')));
    return;
  }
  const shownProcesses = list.slice(0, 4);
  const processRemainder = list.length - shownProcesses.length;
  // THE ROUTE CONTRACT IS THE ONLY SOURCE. /api/workshop/processes emits
  // {pid, name, cpu_pct, cpu_pct_raw, working_set_mb}. Reading the raw WMI
  // field names instead renders readings that EXIST as 'not reported'.
  host.innerHTML = shownProcesses.map((entry) => {
    const row = entry && typeof entry === 'object' ? entry : {};
    const pid = row.pid != null ? row.pid : null;
    const name = String(row.name || 'unknown');
    const memory = typeof row.working_set_mb === 'number' ? String(row.working_set_mb) + ' MB' : 'MEM not reported';
    const cpu = typeof row.cpu_pct === 'number' ? 'CPU ' + String(row.cpu_pct) + ' %' : 'CPU not reported';
    return el('div', { class: 'proc' },
      el('span', {}, name) +
      el('b', {}, pid == null ? 'PID not reported' : 'PID ' + pid) +
      el('em', {}, memory + ' / ' + cpu));
  }).join('')
    + (processRemainder > 0 ? el('div', { class: 'cc-more' }, 'MORE PROCESS OWNERS (' + processRemainder + ') - /api/workshop/processes?limit=6') : '');
}

function renderResourceEgress() {
  const snapshot = state.continuity;
  const answered = Boolean(snapshot && typeof snapshot === 'object');
  const tasks = answered && Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
  const routes = state.delegation && state.delegation.adapter && Array.isArray(state.delegation.adapter.routes) ? state.delegation.adapter.routes : [];
  setText('rc-egress-lead', answered ? String(tasks.length) : 'UNAVAILABLE');
  setText('rc-egress-state', answered ? String(snapshot.status || 'READ') : 'UNAVAILABLE');
  const egressDead = unreadableRoute('/api/delegation/continuity');
  const egressRows = [
    ['STORE', answered ? String(snapshot.ok === true ? 'READABLE' : (snapshot.reason || 'not readable')) : 'not reported'],
    ['TASKS', answered ? String(tasks.length) : 'not reported'],
    ['INVALID', answered && snapshot.invalidCount != null ? String(snapshot.invalidCount) : 'not reported'],
    ['ROUTES', routes.length ? String(routes.length) : 'not reported'],
  ];
  if (egressDead) egressRows.unshift(['SOURCE', egressDead]);
  setHtml('rc-egress-kv', kv(egressRows));
}

function renderResourceEventLog() {
  const all = state.liveEvents.concat(state.recordedEvents);
  const lost = streamLostFault();
  setText('rc-eventlog-state', lost ? 'STREAM LOST' : (all.length ? all.length + ' SEEN' : 'IDLE'));
  const host = $('rc-eventlog-list');
  if (!host) return;
  if (lost) {
    // THE ROWS IT DID SEE STAY, AND THE LOSS IS NAMED UNDER THEM. A lost
    // stream is not an empty log.
    host.innerHTML = (all.length
      ? all.slice(-5).reverse().map((event) => {
        const kind = eventKindOf(event);
        return el('div', { class: 'logline' },
          el('time', {}, clockTime(eventStamp(event))) +
          el('span', {}, el('b', {}, eventLabel(kind)) + ' ' + kind));
      }).join('')
      : '') + el('div', { class: 'cc-more' }, lost);
    return;
  }
  if (!all.length) {
    host.innerHTML = el('div', { class: 'cc-empty' }, 'NO EVENTS OBSERVED');
    return;
  }
  const recent = all.slice(-5).reverse();
  const eventRemainder = all.length - recent.length;
  host.innerHTML = recent.map((event) => {
    const kind = eventKindOf(event);
    return el('div', { class: 'logline' },
      el('time', {}, clockTime(eventStamp(event))) +
      el('span', {}, el('b', {}, eventLabel(kind)) + ' ' + kind));
  }).join('')
    + (eventRemainder > 0 ? el('div', { class: 'cc-more' }, 'MORE EVENTS (' + eventRemainder + ') SEEN - /api/events') : '');
}
// ---- the ticker, the refresh loop and the boot ---------------------------

function renderTicker() {
  const engine = state.engine;
  const answered = engineAnswered(engine);
  const engineDead = unreadableShort('/api/engine');
  const goalDead = unreadableShort(goalRoute());
  const lost = streamLostFault();
  setText('cc-tick-engine', answered ? (engine.ready === true ? 'READY' : 'NOT READY') : 'UNREACHABLE');
  const file = engineFile(engine);
  // THE TICKER IS RE-DRAWN BY EVERY REFRESH, SO IT MUST READ THE SAME FAULTS
  // THE PANELS READ. A cell that cannot be read names the route it asked for
  // instead of the state it could not establish.
  setText('cc-tick-model', file ? file : (engineDead ? engineDead : 'NO MODEL'));
  setText('cc-tick-goal', state.goal && state.goal.id ? shortId(state.goal.id) : (goalDead ? goalDead : 'NO GOAL'));
  const all = state.liveEvents.concat(state.recordedEvents);
  const last = all.length ? all[all.length - 1] : null;
  setText('cc-tick-stream', lost ? lost
    : last
      ? eventLabel(eventKindOf(last)) + ' - ' + eventKindOf(last) + ' - ' + clockTime(eventStamp(last))
      : 'NO EVENTS OBSERVED');
  setText('cc-tick-hex', 'CAPTURED ' + state.capturedAt);
}

// The recorded execution trace of the selected goal. Every entry is a field
// the goal ledger already holds.
function collectRecordedEvents(goal) {
  const out = [];
  if (!goal || !Array.isArray(goal.attempts)) return out;
  for (const attempt of goal.attempts) {
    if (!attempt) continue;
    const trace = attempt.execution_trace;
    const events = trace && Array.isArray(trace.events) ? trace.events : [];
    for (const event of events) out.push(event);
    out.push({
      kind: 'goal.step',
      at: attempt.at || attempt.started_at || attempt.updated_at || '',
      data: {
        stage: attempt.step_id || 'UNPLANNED',
        status: attempt.verdict || 'UNVERIFIED',
        summary: attempt.summary || '',
      },
    });
  }
  return out;
}

async function readGoalAndPlan() {
  const goalId = state.selectedGoalId;
  if (!goalId) {
    const planResponse = await get('/api/plan/current');
    httpStatus['/api/plan/current'] = planResponse.status;
    if (planResponse.status === 200 && planResponse.body) {
      state.plan = planResponse.body.plan || null;
      state.planSource = planResponse.body.source_route || '/api/plan/current';
    }
    state.goal = null;
    state.recordedEvents = [];
    return;
  }
  const goalResponse = await get('/api/goals/' + encodeURIComponent(goalId), '/api/goals/:id');
  httpStatus['/api/goals/:id'] = goalResponse.status;
  state.goal = goalResponse.status === 200 && goalResponse.body && goalResponse.body.goal ? goalResponse.body.goal : null;
  const planResponse = await get('/api/plan/current?goal_id=' + encodeURIComponent(goalId));
  httpStatus['/api/plan/current'] = planResponse.status;
  if (planResponse.status === 200 && planResponse.body) {
    state.plan = planResponse.body.plan || null;
    state.planSource = planResponse.body.source_route || '/api/plan/current?goal_id=';
  }
  state.recordedEvents = collectRecordedEvents(state.goal);
}

let refreshCount = 0;

// THE FIELD UNIT HOME IS A READING, NOT A LABEL. The markup used to carry
// the production home as a static literal, which is FALSE in an isolated
// acceptance home and reads as if the capture ran against production
// state. It is now bound to the route that reports the home the process
// actually runs on, and an unreadable route is labelled instead of
// falling back to a plausible path.
function renderFieldUnit(status) {
  const node = $('home-out');
  if (!node) return;
  const home = status && typeof status.home === 'string' ? status.home.trim() : '';
  node.textContent = home ? home : 'HOME NOT REPORTED - /api/status';
}

async function refresh() {
  refreshCount += 1;
  // The telemetry, process and project-status probes are expensive. They are
  // read on the first pass and then every sixth pass, and the sample time
  // they report is shown so a stale reading is visible as stale.
  const heavy = refreshCount === 1 || refreshCount % 6 === 0;
  const cap = $('cap-at');
  if (cap) cap.textContent = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const goalsResponse = await get('/api/goals?status=all&limit=20');
  httpStatus['/api/goals'] = goalsResponse.status;
  if (goalsResponse.status === 200 && goalsResponse.body) {
    state.goals = Array.isArray(goalsResponse.body.goals) ? goalsResponse.body.goals : [];
    if (!state.selectedGoalId && state.goals.length) state.selectedGoalId = String(state.goals[0].id);
  }
  await readGoalAndPlan();

  const responses = await Promise.all([
    get('/api/engine'),
    get('/api/models'),
    get('/api/pending'),
    get('/api/memory'),
    get('/api/delegation'),
    get('/api/delegation/continuity'),
    heavy ? get('/api/workshop/telemetry') : Promise.resolve(null),
    heavy ? get('/api/workshop/processes?limit=6') : Promise.resolve(null),
    heavy ? get('/api/workshop/project-status') : Promise.resolve(null),
    get('/api/status'),
    get('/api/turn'),
  ]);
  const routes = ['/api/engine', '/api/models', '/api/pending', '/api/memory', '/api/delegation', '/api/delegation/continuity', '/api/workshop/telemetry', '/api/workshop/processes', '/api/workshop/project-status', '/api/status', '/api/turn'];
  responses.forEach((response, index) => {
    if (!response) return;
    httpStatus[routes[index]] = response.status;
  });
  renderFieldUnit(responses[9] && responses[9].status === 200 ? responses[9].body : null);
  state.engine = responses[0] && responses[0].status === 200 ? responses[0].body : null;
  state.models = responses[1] && responses[1].status === 200 ? responses[1].body : null;
  state.pending = responses[2] && responses[2].status === 200 ? responses[2].body : null;
  state.memory = responses[3] && responses[3].status === 200 ? responses[3].body : null;
  state.delegation = responses[4] && responses[4].status === 200 ? responses[4].body : null;
  state.continuity = responses[5] && responses[5].status === 200 ? responses[5].body : null;
  if (responses[6]) state.telemetry = responses[6].status === 200 ? responses[6].body : null;
  if (responses[7]) {
    // THE SAMPLE STAMP NAMES THE RESPONSE THE CARD RENDERS. It is taken when
    // that response arrives, so a reader - and the verifier - can bind the
    // rendered rows to the exact payload they came from.
    const arrivedAt = responses[7].at ? new Date(responses[7].at).toISOString() : new Date().toISOString();
    state.processSampleAt = arrivedAt;
    state.processes = responses[7].status === 200 ? responses[7].body : null;
  }
  if (responses[8]) state.projectStatus = responses[8].status === 200 ? responses[8].body : null;
  // THE TURN ROUTE IS THE LAMP'S ONLY SOURCE OF A LIVE ACT. A route that
  // cannot be read leaves the lamp on UNKNOWN; it never falls back to a
  // plausible act.
  const turnResponse = responses[10];
  if (turnResponse) {
    if (turnResponse.status === 200 && turnResponse.body) {
      state.turnRead = true;
      applyTurn(turnResponse.body);
    } else {
      state.turnRead = false;
      state.turn = null;
    }
  }

  state.sessionFault = responses.some((response) => response && response.status === 401);
  state.capturedAt = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  setText('cc-snapshot-at', 'SNAPSHOT ' + (state.telemetry && state.telemetry.sampled_at ? String(state.telemetry.sampled_at).slice(0, 24) : state.capturedAt));
  renderAll();
}

function renderAll() {
  renderMissionRail();
  renderObjective();
  renderGates();
  renderCurrent();
  renderTimeline();
  renderActivity();
  renderStatus();
  renderEnginePulse();
  renderModelIdentity();
  renderLiveMetrics();
  renderApproval();
  renderAuthority();
  renderMemory();
  renderMetricStrip();
  renderResourceEngine();
  renderResourceRoster();
  renderResourceClaw();
  renderResourceHost();
  renderResourceStorage();
  renderResourceMemory();
  renderResourceProcesses();
  renderResourceEgress();
  renderResourceEventLog();
  renderTicker();
}

// The live stream. The daemon supports more than one subscriber, so the
// command centre opens its own reader and the retained record stack keeps
// the one it already had.
function connectStream() {
  if (typeof EventSource === 'undefined') return;
  let source = null;
  try { source = new EventSource('/api/events'); } catch (error) { return; }
  source.addEventListener('message', (message) => {
    let frame = null;
    try { frame = JSON.parse(message.data); } catch (error) { return; }
    if (!frame) return;
    // A FRAME IS PROOF THE STREAM IS ALIVE.
    state.streamLost = false;
    // THE HELLO FRAME CARRIES THE TURN SNAPSHOT, so a page that opens in the
    // middle of a turn is immediately truthful instead of waiting for the
    // next turn event.
    if (frame.type === 'hello') {
      if (frame.turn) applyTurn(frame.turn);
      return;
    }
    // THE TRUTH LAYER. A turn frame is the platform's own record of whether
    // the model is working; it is folded into the one state the lamp reads.
    if (frame.type === 'turn') {
      applyTurn({
        live: frame.state === 'open',
        phase: frame.phase || null,
        activity: frame.activity || null,
        tokens: frame.tokens != null ? frame.tokens : null,
        tps: frame.tps != null ? frame.tps : null,
        tps_source: frame.tps_source || null,
        ttft_ms: frame.ttft_ms != null ? frame.ttft_ms : null,
        outcome: frame.outcome || null,
        reason: frame.reason || null,
        turn_id: frame.turn_id || null,
        source: frame.source || null,
      });
    }
    // THE TOOL THAT ACTUALLY RAN. The lamp names the act from the real tool
    // name; a class that name does not support is never shown.
    if (frame.type === 'execution.trace' && frame.event && String(frame.event.kind || '').indexOf('tool.execution') === 0) {
      const tool = frame.event.data && frame.event.data.tool;
      if (tool) state.lastTool = { name: String(tool), at: Date.now() };
    }
    state.liveEvents.push(frame);
    if (state.liveEvents.length > 60) state.liveEvents.shift();
    if (/think|token|delta|stream/i.test(eventKindOf(frame))) {
      lastTokenAt = Date.now();
      updateBeat();
    }
    renderTimeline();
    renderActivity();
    renderResourceEventLog();
    renderTicker();
    renderStatus();
  });
  source.addEventListener('open', () => {
    if (!state.streamLost) return;
    state.streamLost = false;
    renderTimeline();
    renderActivity();
    renderResourceEventLog();
    renderTicker();
  });
  source.addEventListener('error', () => {
    // THE STREAM IS LOST, NOT EMPTY. Every panel that reads it is redrawn so
    // none of them keeps claiming that nothing has happened.
    state.streamLost = true;
    renderTimeline();
    renderActivity();
    renderResourceEventLog();
    renderTicker();
  });
}

async function start() {
  await refresh().catch(() => {});
  connectStream();
  setInterval(() => { refresh().catch(() => {}); }, 5000);
  setInterval(() => { updateBeat(); renderStatus(); }, 1000);
  const probe = $('cc-probe-now');
  if (probe) probe.addEventListener('click', () => { refresh().catch(() => {}); });
  const rail = $('cc-mission-list');
  if (rail) {
    rail.addEventListener('click', (event) => {
      const button = event.target && event.target.closest ? event.target.closest('[data-goal-id]') : null;
      if (!button) return;
      const id = button.getAttribute('data-goal-id');
      if (!id) return;
      state.selectedGoalId = id;
      refresh().catch(() => {});
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}

// 01 LOCAL - the instrument panels. Every panel is bound to a reading; a route
// that could not be read is NAMED, never shown as empty and never as a zero.

import { createPulse, flatPoints, staticBeatPoints, orbSpinMs, PULSE } from './pulse.js';
import { lineupModel } from './lineup.js';
import { contextMeterLine } from './reasoning.js';

const $ = (id) => document.getElementById(id);
const seam = (globalThis.window.__cipherFace = globalThis.window.__cipherFace || {});
const state = { engine: null, turn: null, pending: null, pendingList: [], csrf: null, outcome: null, cloudPick: null, cloudAnswer: null, localAnswer: null, swap: null };
// THE PULSE IS THE OUTPUT. The heartbeat is driven by the truth layer: flat at
// idle, beating only while output chunks are arriving, paced by their measured
// rate, coloured by what the model is doing. See pulse.js for the contract.
const pulse = createPulse();
let pulseReduced = false;
try { pulseReduced = typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches === true; } catch { pulseReduced = false; }
let lastPulsePaint = '';

// SSE frames from app.js feed the pulse as they arrive.
seam.onTurn = pulse.onTurn;
seam.onDelta = pulse.noteDelta;
seam.onTrace = pulse.onTrace;

let lastSwapPaint = '';
function paintSwap() {
  const wrap = $('cc-swap');
  if (!wrap) return;
  const sw = state.swap;
  if (!sw) { if (!wrap.hidden) wrap.hidden = true; lastSwapPaint = ''; return; }
  wrap.hidden = false;
  const secs = Math.max(0, (Date.now() - sw.startedAt) / 1000).toFixed(0);
  const label = 'SWAPPING → ' + sw.label + '  ·  engine ' + String(sw.phase || 'reloading');
  const meta = secs + ' s  ·  the daemon, memory and this UI stay up';
  const sig = label + '|' + meta;
  if (sig === lastSwapPaint) return;
  lastSwapPaint = sig;
  text('cc-swap-label', label);
  text('cc-swap-meta', meta);
}

function paintPulse() {
  paintSwap();
  const line = $('cc-ecg');
  if (!line || typeof line.setAttribute !== 'function') return;
  let view;
  if (pulseReduced) {
    const a = pulse.activity();
    const moving = typeof pulse.beating === 'function' ? pulse.beating() : false;
    view = { activity: a, points: (a === PULSE.IDLE || !moving) ? flatPoints() : staticBeatPoints() };
  } else {
    view = pulse.step();
  }
  // THE BUILD ORB's shell: the chip carries mode-build so the orb (not the EKG
  // strip) is shown; toggled every tick so a mode switch shows at once.
  const hbChip = $('cc-hb-chip');
  if (hbChip && hbChip.classList && typeof hbChip.classList.toggle === 'function') hbChip.classList.toggle('mode-build', seam.mode === 'build');
  const sig = view.activity + '|' + view.points;
  if (sig === lastPulsePaint) return;
  lastPulsePaint = sig;
  const svg = $('cc-ecg-svg');
  if (svg && typeof svg.setAttribute === 'function') svg.setAttribute('data-activity', view.activity);
  line.setAttribute('points', view.points);
  // THE HEADER HEARTBEAT: the same truth-layer strip, always in view top-right.
  const svgTop = $('cc-hb-svg');
  if (svgTop && typeof svgTop.setAttribute === 'function') svgTop.setAttribute('data-activity', view.activity);
  const lineTop = $('cc-hb');
  if (lineTop && typeof lineTop.setAttribute === 'function') lineTop.setAttribute('points', view.points);
  text('cc-hb-word', String(view.activity || 'idle').toUpperCase());
  // THE BUILD ORB: translucent glowing sphere in BUILD mode — colour = what the
  // model is doing (same activity colours), spin = measured output chunk rate
  // (clamped 500..4000 ms), still at idle; TALK and PLAN keep the EKG strip.
  const orb = $('cc-orb');
  if (orb) {
    orb.setAttribute('data-activity', view.activity);
    const moving = view.activity !== PULSE.IDLE;
    const upm = typeof pulse.rate === 'function' ? orbSpinMs(pulse.rate()) : null;
    const spin = moving ? (upm || 3400) : null;
    if (spin !== null) {
      orb.setAttribute('data-spin', 'on');
      if (orb.style && typeof orb.style.setProperty === 'function') orb.style.setProperty('--spin', spin + 'ms');
    } else {
      orb.setAttribute('data-spin', 'off');
      if (orb.style && typeof orb.style.removeProperty === 'function') orb.style.removeProperty('--spin');
    }
  }
}

// THE TURN STRIP (composer footer): what the live or last turn measured - the
// engine's own TTFT and tok/s (with its source), tokens and state. Nothing
// unmeasured is shown as a zero.
function paintTurnStrip(turn) {
  const strip = $('cc-turn-strip');
  if (!strip) return;
  const t = turn || {};
  const live = t.live === true;
  const parts = [];
  if (live) {
    parts.push('LIVE');
    if (t.phase) parts.push(String(t.phase));
    parts.push(typeof t.tokens === 'number' && Number.isFinite(t.tokens) ? t.tokens + ' tokens' : 'TOKENS NOT MEASURED');
  } else {
    const ttft = typeof t.ttft_ms === 'number' && Number.isFinite(t.ttft_ms) ? Math.round(t.ttft_ms) + ' ms' : null;
    const tps = typeof t.tps === 'number' && Number.isFinite(t.tps) ? t.tps.toFixed(1) + ' tok/s' + (t.tps_source ? ' (' + t.tps_source + ')' : '') : null;
    const tokens = typeof t.tokens === 'number' && Number.isFinite(t.tokens) ? t.tokens + ' tokens' : null;
    parts.push('TTFT ' + (ttft || 'NOT MEASURED'));
    parts.push(tps || 'TOK/S NOT MEASURED');
    parts.push(tokens || 'TOKENS NOT MEASURED');
    // H3 CONTEXT METER: where the prompt sat against the usable window (only
    // when a receipt carried one; a live or unmeasured turn shows no meter).
    const meter = t.ceiling && t.ceiling.context_meter ? t.ceiling.context_meter : null;
    if (meter && meter.available === true) parts.push(contextMeterLine(meter));
  }
  strip.textContent = parts.join('  \u00B7  ');
  if (strip.classList && typeof strip.classList.toggle === 'function') strip.classList.toggle('live', live);
  // THE TURN STRIP IS TELEMETRY: hidden unless a live turn or a real measured
  // value fills it. The static NOT-MEASURED line never shows in the primary
  // view; a context meter is a receipt, so it still shows.
  strip.hidden = !live && !parts.some((p) => String(p).indexOf('NOT MEASURED') === -1);
  // THE INLINE COMPOSER CTX READOUT (research: ZCode ChatContextUsage / MiniMax
  // composer token count): the context part sits in the composer toolbar; the
  // strip keeps the full receipt line.
  const inline = $('cc-ctx-inline');
  if (inline) {
    if (live) inline.textContent = 'CTX LIVE';
    else {
      const meter = t.ceiling && t.ceiling.context_meter ? t.ceiling.context_meter : null;
      inline.textContent = meter && meter.available === true ? contextMeterLine(meter) : 'CTX NOT MEASURED';
    }
    // The inline meter is the composer's one context readout: shown only when
    // a receipt carried a usable meter.
    inline.hidden = !(live || (t.ceiling && t.ceiling.context_meter && t.ceiling.context_meter.available === true));
  }
}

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

function text(id, value) { const node = $(id); if (node) node.textContent = String(value); }
function cls(id, value) { const node = $(id); if (node) node.className = String(value); }

export function engineVerdict(b, turn) {
  const live = Boolean(turn && turn.live);
  if (b && b.busy === true) {
    return {
      chip: 'BUSY', pulse: 'BUSY', lamp: live ? 'REPLYING' : 'BUSY', tone: 'warn',
      line: live ? 'The engine is answering a turn.' : 'The engine is busy answering a turn.',
    };
  }
  if (!b || b.reachable !== true) {
    return { chip: 'UNREACHABLE', pulse: 'UNREACHABLE', lamp: 'FAULT', tone: 'bad', line: 'The engine is not answering.' };
  }
  if (b.ready === true) {
    return { chip: 'READY', pulse: 'READY', lamp: live ? 'REPLYING' : 'IDLE', tone: 'ok', line: live ? 'The engine is answering a turn.' : 'The engine is ready.' };
  }
  return {
    chip: 'NOT READY', pulse: 'NOT READY', lamp: live ? 'REPLYING' : 'WAITING', tone: 'warn',
    line: 'The engine answered and is not ready: ' + (b.reason || 'reason not reported') + '.',
  };
}

function paintEngine() {
  const v = engineVerdict(state.engine, state.turn);
  const engine = state.engine && state.engine.system && state.engine.system.engine ? state.engine.system.engine : null;
  const localModel = engine && engine.model ? String(engine.model) : 'engine not answered';
  // A CLOUD MODEL PICKED IN THE MODEL MENU IS THE ACTIVE MODEL: every readout
  // that names the running model names it, and says the local engine is idle.
  const pick = state.cloudPick && state.cloudPick.model ? state.cloudPick : null;
  const cloudModel = pick ? ('cloud:' + pick.provider + '/' + pick.model) : null;
  const shownModel = cloudModel || localModel;
  cls('eng', 'chip ' + (v.tone === 'ok' ? 'ok' : (v.tone === 'warn' ? 'warn' : 'err')));
  text('eng-text', v.chip);
  text('cc-act-word', v.lamp);
  if (cloudModel) {
    text('cc-pulse-big', 'CLOUD');
    text('cc-pulse-label', 'SELECTED MODEL');
    text('cc-status-line', 'Cloud model ' + cloudModel + ' selected - plain messages go to the cloud. Local engine: ' + v.chip + '.');
  } else {
    text('cc-pulse-big', v.pulse);
    text('cc-pulse-label', 'ENGINE VERDICT');
    text('cc-status-line', v.line);
  }
  text('cc-model-name', shownModel);
  seam.model = shownModel;
  const turn = state.turn || {};
  // /api/turn publishes tps/tps_source; engine_tps is internal turn-state only.
  const tps = typeof turn.tps === 'number' && Number.isFinite(turn.tps) ? turn.tps.toFixed(1) : null;
  const ttft = typeof turn.ttft_ms === 'number' && Number.isFinite(turn.ttft_ms) ? Math.round(turn.ttft_ms) + ' ms' : null;
  text('cc-tps', tps === null ? 'NOT MEASURED' : tps);
  text('cc-ttft', ttft === null ? 'NOT MEASURED' : ttft);
  paintTurnStrip(turn);
  pulse.syncTurn(state.turn);
  paintPulse();
  text('cc-foot-engine', 'ENGINE ' + v.chip);
  text('cc-foot-model', 'MODEL ' + shownModel);
  // D004: the rail summaries are painted BY THE PAINTER that owns the data,
  // so a collapsed row can never go stale against its card.
  railSum('pulse-card', 'ENGINE PULSE · ' + v.pulse);
  railSum('engine-card', 'MODEL IDENTITY · ' + shownModel);
  seam.engineBody = state.engine;
}

function paintGoals(answer) {
  const list = $('cc-goals');
  if (!list) return;
  list.replaceChildren();
  if (!answer.ok) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'route not served'; list.appendChild(li);
    text('cc-goals-note', 'The goals route could not be read, so this panel shows nothing it cannot prove.');
    text('cc-objective-kicker', 'OBJECTIVE - ROUTE NOT READ');
    state.goal = null;
    railSum('mission-card', 'MISSION · ROUTE NOT READ');
    railState('mission-card', null);
    paintGoalCta(false);
    paintGoalControls(null);
    return;
  }
  const goals = answer.body && Array.isArray(answer.body.goals) ? answer.body.goals : [];
  if (!goals.length) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'NONE RECORDED'; list.appendChild(li);
    text('cc-goals-note', 'No goal is on record on this machine.');
    text('cc-objective-kicker', 'OBJECTIVE - NO ACTIVE GOAL');
    state.goal = null;
    railSum('mission-card', 'MISSION · NO ACTIVE GOAL');
    railState('mission-card', null);
    paintGoalCta(true);
    paintGoalControls(null);
    return;
  }
  // ACTIVE GOALS ONLY IN THE MISSION LIST. The ledger accumulates finished and
  // stale fixture goals; they used to crowd out the live work. A goal is active
  // when it is running, paused or open; finished/stopped goals stay hidden (the
  // note keeps their count) unless nothing is active.
  // A GOAL NOT UPDATED IN 24 HOURS IS OLD, NOT CURRENT. Fixtures stuck in
  // running/open since a month ago are not the operator's live work, so they
  // are hidden with the finished ones; the note keeps every count.
  const ACTIVE = new Set(['running', 'paused', 'open']);
  const FRESH_MS = 24 * 60 * 60 * 1000;
  const statusOf = (goal) => String((goal && (goal.status || goal.state)) || '').toLowerCase();
  const stampOf = (goal) => { const t = Date.parse(String((goal && (goal.updated_at || goal.created_at)) || '')); return Number.isFinite(t) ? t : null; };
  const nowMs = Date.now();
  const fresh = [];
  const old = [];
  for (const g of goals) { const t = stampOf(g); if (t === null || nowMs - t <= FRESH_MS) fresh.push(g); else old.push(g); }
  const active = fresh.filter((g) => ACTIVE.has(statusOf(g)));
  const finished = fresh.filter((g) => !ACTIVE.has(statusOf(g)));
  const shown = active.length ? active.slice(0, 4) : finished.slice(0, 2);
  if (!shown.length) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'NO ACTIVE GOAL'; list.appendChild(li);
    text('cc-goals-note', goals.length + ' goal(s) on record - no active goal; ' + old.length + ' old record(s) hidden (not updated in 24h).');
    text('cc-objective-kicker', 'OBJECTIVE - NO ACTIVE GOAL');
    text('cc-objective-title', 'No active goal on record. ' + old.length + ' old goal record(s) are hidden (not updated in 24h).');
    text('cc-objective-meta', 'PROJECT not reported - EGRESS NOT MEASURED');
    text('cc-foot-goal', 'GOAL NOT ACTIVE');
    state.goal = null;
    railSum('mission-card', 'MISSION · NO ACTIVE GOAL');
    railState('mission-card', null);
    paintGoalCta(true);
    const metaEmpty = $('cc-objective-meta'); if (metaEmpty) metaEmpty.hidden = true;
    paintGoalControls(null);
    text('cc-objective-note', 'Set a goal and Cipher keeps working until it is met. PAUSE and STOP appear when a goal is active.');
    return;
  }
  for (const goal of shown) {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = String(goal.objective || goal.title || goal.id || 'goal'); li.appendChild(b);
    const s = document.createElement('span');
    // A stopped goal says WHY it stopped: the goal record's own stopped_reason
    // (stopped by operator, step budget reached, ...) is shown, never hidden.
    const statusText = String(goal.status || goal.state || 'state not reported');
    const why = goal.stopped_reason ? String(goal.stopped_reason) : '';
    s.textContent = [goal.id, statusText + (why ? ' (' + why + ')' : '')].filter(Boolean).join(' - '); li.appendChild(s);
    list.appendChild(li);
  }
  let first = null;
  for (const want of ['running', 'paused', 'open']) {
    const match = active.find((g) => statusOf(g) === want);
    if (match) { first = match; break; }
  }
  if (!first) first = shown[0];
  if (active.length) {
    text('cc-goals-note', goals.length + ' goal(s) on record - ' + active.length + ' active' + (active.length > shown.length ? ' (showing ' + shown.length + ')' : '') + ', ' + finished.length + ' finished hidden' + (old.length ? ', ' + old.length + ' old hidden' : '') + '.');
  } else {
    text('cc-goals-note', goals.length + ' goal(s) on record - no active goal; showing ' + shown.length + ' newest, ' + (finished.length - shown.length) + ' finished hidden' + (old.length ? ', ' + old.length + ' old hidden' : '') + '.');
  }
  text('cc-objective-kicker', 'OBJECTIVE - ' + String(first.id || 'id not reported') + ' - ' + String(first.status || first.state || 'state not reported').toUpperCase());
  text('cc-objective-title', String(first.objective || first.title || 'objective not reported'));
  // D004: the meta line names the project only - the standing EGRESS state
  // token lives on the footer strip, so no raw NOT MEASURED line sits in the
  // primary view while a goal is active.
  text('cc-objective-meta', 'PROJECT ' + String(first.workspace || 'not reported'));
  text('cc-foot-goal', 'GOAL ' + String(first.id || 'NOT READ'));
  state.goal = first;
  railSum('mission-card', 'MISSION · ' + active.length + ' ACTIVE');
  railState('mission-card', null);
  paintGoalCta(false);
  const metaActive = $('cc-objective-meta'); if (metaActive) metaActive.hidden = false;
  paintGoalControls(first);
}

// THE OBJECTIVE CARD'S CONTROLS ACT ON THE GOAL THE CARD SHOWS.
// STOP posts /api/goals/<id>/stop while the goal is running. PAUSE posts
// /api/goals/<id>/pause and becomes RESUME (the existing run route) while the
// goal is paused. A pause takes effect at the NEXT attempt boundary - a model
// call already in flight finishes first - and the card says so. Both controls
// are disabled whenever their action would do nothing.
function paintGoalControls(goal) {
  const pause = $('cc-pause');
  const stop = $('cc-stop');
  const status = goal ? String(goal.status || goal.state || 'unknown') : '';
  const running = status === 'running';
  const paused = status === 'paused';
  // D004 §6: PAUSE and STOP APPEAR only when a goal is on the card. With no
  // goal they are hidden, not merely disabled. Their disabled state keeps its
  // own law on top (never enabled when the action would do nothing).
  if (pause) {
    pause.textContent = paused ? 'RESUME' : 'PAUSE';
    pause.disabled = !(running || paused);
    pause.hidden = !goal;
  }
  if (stop) {
    stop.disabled = !running;
    stop.hidden = !goal;
  }
  let note;
  if (!goal) note = 'No goal is on record, so PAUSE and STOP have nothing to act on.';
  else if (running) note = 'RUNNING - PAUSE takes effect at the next attempt boundary; a model call already in flight finishes first. STOP stops this goal and it is not resumable as a pause.';
  else if (paused) note = 'PAUSED - the loop ended at an attempt boundary. RESUME continues this goal through the existing run route; a pause never kills a model call mid-flight.';
  else note = 'Status ' + status.toUpperCase() + (goal.stopped_reason ? ' — ' + String(goal.stopped_reason) : '') + ' - PAUSE and STOP are disabled because this goal is not running.';
  text('cc-objective-note', note);
}

async function goalControl(action) {
  const goal = state.goal;
  if (!goal || !goal.id) return;
  const status = String(goal.status || goal.state || '');
  let route = null;
  if (action === 'pause') {
    if (status !== 'running' && status !== 'paused') return;
    route = '/api/goals/' + encodeURIComponent(goal.id) + (status === 'paused' ? '/run' : '/pause');
  } else if (action === 'stop') {
    if (status !== 'running') return;
    route = '/api/goals/' + encodeURIComponent(goal.id) + '/stop';
  }
  if (!route) return;
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  let refusal = '';
  try {
    const res = await fetch(route, { method: 'POST', headers, body: '{}' });
    const body = await res.json().catch(() => null);
    if (!(res.ok && body && body.goal)) {
      refusal = 'The ' + action + ' was refused: ' + String((body && (body.error || body.detail)) || ('HTTP ' + res.status)) + '.';
    }
  } catch (error) {
    refusal = 'The ' + action + ' could not be sent: ' + String(error && error.message ? error.message : error) + '.';
  }
  paintGoals(await readJson('/api/goals'));
  if (refusal) text('cc-objective-note', refusal);
}

function paintPlan(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-step', 'NOT MEASURED'); text('cc-elapsed', 'NOT MEASURED'); text('cc-stops', 'NOT MEASURED');
    text('cc-current-note', answer.ok ? 'No plan is awaiting approval.' : 'The plan route could not be read.');
    railSum('current-card', answer.ok ? 'CURRENT · NO PLAN' : 'CURRENT · ROUTE NOT READ');
    return;
  }
  const plan = answer.body.plan && typeof answer.body.plan === 'object' ? answer.body.plan : answer.body;
  const steps = Array.isArray(plan.steps) ? plan.steps : null;
  text('cc-step', steps ? steps.length + ' steps' : 'NOT MEASURED');
  text('cc-elapsed', 'NOT MEASURED');
  text('cc-stops', 'NOT MEASURED');
  text('cc-current-note', steps ? 'The plan carries ' + steps.length + ' step(s).' : 'The plan route answered without a step list.');
  railSum('current-card', steps ? 'CURRENT · ' + steps.length + ' STEPS' : 'CURRENT · NO PLAN');
  const row = $('cc-steps');
  if (row) {
    row.replaceChildren();
    if (!steps || !steps.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'no steps read'; row.appendChild(li);
    } else {
      steps.slice(0, 6).forEach((step, index) => {
        const li = document.createElement('li');
        const b = document.createElement('b'); b.textContent = String(index + 1).padStart(2, '0') + ' ' + String(step.tool || step.name || 'STEP').toUpperCase(); li.appendChild(b);
        const s = document.createElement('span'); s.textContent = String(step.status || step.state || 'not reported'); li.appendChild(s);
        row.appendChild(li);
      });
    }
  }
}

function paintEvidence(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-events', 'ROUTE NOT READ'); text('cc-activity-note', 'The evidence route could not be read, so this panel has no edge.');
    railSum('activity-card', 'ACTIVITY · ROUTE NOT READ');
    return;
  }
  const receipts = Array.isArray(answer.body.receipts) ? answer.body.receipts : [];
  text('cc-events', receipts.length ? receipts.length + ' RECORDED' : 'NONE REPORTED');
  railSum('activity-card', receipts.length ? 'ACTIVITY · ' + receipts.length + ' EVENTS' : 'ACTIVITY · NO RECEIPTS');
  text('cc-activity-note', receipts.length ? 'Receipts are on record for this machine.' : 'This route answered nothing, so this panel has no edge.');
}

function paintPending(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-waiting', 'ROUTE NOT READ'); text('cc-asked', 'NOT MEASURED');
    text('cc-authority-note', 'The pending route could not be read.');
    railSum('authority-card', 'AUTHORITY · ROUTE NOT READ');
    railSum('cc-approval', 'APPROVAL · ROUTE NOT READ');
    railState('cc-approval', null);
    text('cc-approval-title', 'No decision can be shown.'); text('cc-approval-path', '');
    text('cc-approval-note', 'The route that would name it could not be read.');
    text('cc-foot-approval', 'APPROVAL NOT READ');
    return;
  }
  const pending = Array.isArray(answer.body.pending) ? answer.body.pending : [];
  state.pending = pending[0] || null;
  state.pendingList = pending;
  const operatorBtn = $('cc-operator');
  if (operatorBtn) operatorBtn.textContent = 'OPERATOR';
  paintDelegationPicker(state.pending);
  text('cc-waiting', pending.length + ' decision' + (pending.length === 1 ? '' : 's'));
  text('cc-asked', 'NOT MEASURED');
  railSum('authority-card', pending.length ? 'AUTHORITY · ' + pending.length + ' WAITING' : 'AUTHORITY · CLEAR');
  railSum('cc-approval', pending.length ? '! ' + pending.length + ' WAITING' : 'APPROVAL · CLEAR');
  railState('cc-approval', pending.length ? 'warn' : null);
  text('cc-authority-note', pending.length ? 'Nothing is deleted until you stamp it.' : 'Nothing is waiting for you.');
  text('cc-foot-approval', 'APPROVAL ' + pending.length + ' WAITING');
  if (!pending.length) {
    text('cc-approval-title', 'No decision is waiting.'); text('cc-approval-path', '');
    text('cc-approval-note', state.outcome ? state.outcome : '');
    return;
  }
  // The QUESTION names what is being approved ("Approve computer_click?"), and
  // the scrubbed argument summary says what it would do. The arguments
  // themselves never reach the browser (args_withheld).
  text('cc-approval-title', String(pending[0].question || pending[0].summary || pending[0].kind || 'A decision is waiting.'));
  text('cc-approval-path', String(pending[0].id || ''));
  text('cc-approval-note', 'It cannot finish the run without this. Nothing is deleted until you stamp it.' + (pending[0].args_summary ? ' It carries: ' + String(pending[0].args_summary) : ''));
}

async function decide(decision) {
  if (!state.pending) return;
  const rec = state.pending;
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/pending/decide', { method: 'POST', headers, body: JSON.stringify({ id: rec.id, decision }) });
    if (!res.ok) {
      text('cc-approval-note', 'The decision was refused: HTTP ' + res.status + '.');
      return;
    }
    // AN APPROVED ACTION RUNS. Recording the decision alone left the approved
    // capability unexecuted: the operator pressed APPROVE and nothing
    // happened. The execute route reads the capability and its arguments from
    // the RECORD, so this request carries only the id. A harness seam record
    // is executed by its own seam route, never by the workstation route.
    if (decision === 'approved' && rec.kind === 'approval' && rec.capability) {
      const seam = !!(rec.context && typeof rec.context === 'object' && rec.context.tier);
      const executeRoute = seam ? '/api/harness/pending/execute' : '/api/pending/execute';
      text('cc-approval-note', 'Approved. Running ' + rec.capability + ' now...');
      try {
        const run = await fetch(executeRoute, { method: 'POST', headers, body: JSON.stringify({ id: rec.id }) });
        const body = await run.json().catch(() => null);
        const ran = run.ok && !!body && (body.ok === true || !!(body.result && body.result.ok === true));
        const reason = body && (body.error || (body.result && body.result.error))
          ? String(body.error || body.result.error) : ('HTTP ' + run.status);
        state.outcome = ran
          ? 'Approved and executed: ' + rec.capability + ' ran.'
          : 'Approved, but ' + rec.capability + ' did not run: ' + reason + '.';
        text('cc-approval-note', state.outcome);
      } catch (error) {
        state.outcome = 'Approved, but the run could not be sent: ' + String(error && error.message ? error.message : error) + '.';
        text('cc-approval-note', state.outcome);
      }
      state.pending = null;
      return;
    }
    state.outcome = 'Recorded ' + decision + '.';
    text('cc-approval-note', state.outcome + ' The record is re-read on the next refresh.');
  } catch (error) {
    text('cc-approval-note', 'The decision could not be sent: ' + String(error && error.message ? error.message : error) + '.');
  }
}

// THE CLOUD DELEGATION QUESTION WINDOW. When the model asks to delegate (the
// cloud_ask capability), the server opens a pending 'question' record whose
// options list every cloud model available. This window lets the operator pick
// the model; the answer is recorded as <slot>|<model>.
function paintDelegationPicker(rec) {
  const modal = $('cc-delegate-modal');
  if (!modal) return;
  const picker = rec && rec.kind === 'question' && rec.options && rec.options.type === 'cloud_model_choice'
    && Array.isArray(rec.options.models) && rec.options.models.length;
  if (!picker) {
    if (!modal.hidden) modal.hidden = true;
    state.delegatePending = null;
    state.delegateShown = null;
    return;
  }
  if (state.delegateShown === rec.id) return;
  state.delegateShown = rec.id;
  state.delegatePending = rec.id;
  text('cc-delegate-question', String(rec.question || ''));
  text('cc-delegate-status', '');
  const select = $('cc-delegate-model');
  if (select) {
    while (select.firstChild) select.removeChild(select.firstChild);
    for (const option of rec.options.models) {
      const el = document.createElement('option');
      el.value = String(option.key || '');
      el.textContent = String(option.label || option.key || '');
      if (option.key === rec.options.recommended) el.selected = true;
      select.appendChild(el);
    }
  }
  modal.hidden = false;
}

async function answerDelegation(decision) {
  if (!state.delegatePending) return;
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  const body = { id: state.delegatePending, decision };
  if (decision === 'answered') {
    const select = $('cc-delegate-model');
    body.answer = select ? String(select.value || '') : '';
  } else {
    body.reason = 'operator denied cloud delegation';
  }
  try {
    const res = await fetch('/api/pending/decide', { method: 'POST', headers, body: JSON.stringify(body) });
    if (res.ok) {
      const modal = $('cc-delegate-modal');
      if (modal) modal.hidden = true;
      state.delegatePending = null;
      state.delegateShown = null;
      await refreshPending();
    } else {
      text('cc-delegate-status', 'The decision was refused: HTTP ' + res.status + '.');
    }
  } catch (error) {
    text('cc-delegate-status', 'The decision could not be sent: ' + String(error && error.message ? error.message : error) + '.');
  }
}

async function refreshPending() {
  const answer = await readJson('/api/pending');
  paintPending(answer);
}

function paintMemory(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-memory-count', 'NOT MEASURED'); text('cc-memory-note', 'The memory route could not be read.');
    return;
  }
  const count = typeof answer.body.count === 'number' ? answer.body.count : null;
  text('cc-memory-count', count === null ? 'NOT MEASURED' : count.toLocaleString('en-US'));
  railSum('memory-card', count === null ? 'MEMORY · NO COUNT' : 'MEMORY · ' + count.toLocaleString('en-US'));
  text('cc-memory-note', count === null ? 'The route answered without a count.' : 'It remembers ' + count + ' thing(s) from earlier sessions.');
}

// SUBAGENTS - background task agents (R1). One card: each task by role and
// state, its objective, and STOP while it is queued or running. A route that
// cannot be read is named; an empty list says NONE SPAWNED, never a zero.
function paintSubagents(answer) {
  const list = $('cc-subagents');
  if (!list) return;
  list.replaceChildren();
  if (!answer.ok || !answer.body) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'route not served'; list.appendChild(li);
    text('cc-subagents-note', 'The subagents route could not be read.');
    railSum('cc-subagents-card', 'SUBAGENTS · ROUTE NOT READ');
    return;
  }
  const tasks = Array.isArray(answer.body.tasks) ? answer.body.tasks : [];
  if (!tasks.length) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'NONE SPAWNED'; list.appendChild(li);
    text('cc-subagents-note', 'No background subagent task is on record.');
    railSum('cc-subagents-card', 'SUBAGENTS · NONE SPAWNED');
    return;
  }
  for (const task of tasks.slice(0, 6)) {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = String(task.role || 'task').toUpperCase() + ' - ' + String(task.status || 'state not reported'); li.appendChild(b);
    const s = document.createElement('span'); s.textContent = String(task.objective || '').slice(0, 80); li.appendChild(s);
    if (task.status === 'QUEUED' || task.status === 'RUNNING') {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn'; btn.textContent = 'STOP';
      btn.addEventListener('click', () => stopSubagent(String(task.id)));
      li.appendChild(btn);
    }
    list.appendChild(li);
  }
  const active = tasks.filter((t) => t.status === 'RUNNING' || t.status === 'QUEUED').length;
  text('cc-subagents-note', tasks.length + ' task(s) on record - ' + active + ' active.');
  railSum('cc-subagents-card', 'SUBAGENTS · ' + tasks.length + ' TASKS · ' + active + ' ACTIVE');
}

async function stopSubagent(id) {
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/subagents/stop', { method: 'POST', headers, body: JSON.stringify({ id }) });
    text('cc-subagents-note', res.ok ? 'Stop requested for ' + id + '.' : 'The stop was refused: HTTP ' + res.status + '.');
    await refreshSubagents();
  } catch (error) {
    text('cc-subagents-note', 'The stop could not be sent: ' + String(error && error.message ? error.message : error) + '.');
  }
}

async function refreshSubagents() {
  const answer = await readJson('/api/subagents');
  paintSubagents(answer);
}

// MODEL LINEUP - /api/models, painted into the composer MODEL menu. Every
// roster tier is shown with its honest state; a READY, non-active tier can be
// swapped from here (POST /api/models/swap, CSRF-protected, id only).
// Considered models stay counted, never offered.
function paintLineup(answer) {
  state.localAnswer = answer;
  const list = $('cc-model-local');
  if (!list) return;
  const model = lineupModel(answer);
  list.replaceChildren();
  if (!model.readable) {
    const li = document.createElement('li'); li.className = 'cc-model-empty'; li.textContent = 'route not served'; list.appendChild(li);
    text('cc-model-note', model.note);
    paintModelLabel();
    return;
  }
  for (const row of model.rows) {
    const li = document.createElement('li');
    if (row.active && !state.cloudPick) li.className = 'active';
    // HOVER SYNOPSIS: the roster's best_for text, plus params/quant, as the
    // native tooltip on the row. Nothing new is invented here - it is the
    // synopsis the roster carries for the model.
    if (row.best_for) li.title = row.best_for + (row.params_label || row.quant ? ' [' + [row.params_label, row.quant].filter(Boolean).join(' - ') + ']' : '');
    const b = document.createElement('b'); b.textContent = row.label; li.appendChild(b);
    const s = document.createElement('span'); s.textContent = ' - ' + row.state; li.appendChild(s);
    if (row.can_swap) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'mode'; btn.textContent = 'SWAP';
      btn.addEventListener('click', () => { unpickCloud(); swapTier(row.id); });
      li.appendChild(btn);
    }
    list.appendChild(li);
  }
  text('cc-model-note', model.note);
  paintOnDisk(model.onDisk || []);
  paintModelLabel();
}

// ON DISK - NOT IN THE ROSTER YET: read-only rows for downloaded models that
// are not roster tiers (their synopsis on hover, no SWAP button - only roster
// tiers can be swapped). A model appears here once its file is on disk.
function paintOnDisk(list) {
  const ul = $('cc-model-ondisk');
  if (!ul) return;
  ul.replaceChildren();
  if (!Array.isArray(list) || !list.length) {
    const li = document.createElement('li'); li.className = 'cc-model-empty'; li.textContent = 'nothing else on disk'; ul.appendChild(li);
    text('cc-model-ondisk-note', '');
    return;
  }
  for (const row of list) {
    const li = document.createElement('li');
    if (row.best_for) li.title = row.best_for + (row.arch ? ' [' + row.arch + ']' : '');
    const b = document.createElement('b'); b.textContent = row.label; li.appendChild(b);
    const s = document.createElement('span'); s.textContent = ' - ON DISK'; li.appendChild(s);
    ul.appendChild(li);
  }
  text('cc-model-ondisk-note', list.length + ' downloaded model(s) not in the roster yet - synopsis on hover; they become selectable after the engine gate.');
}

// CLOUD MODELS - /api/cloud/state, in the same menu. The route is slow, so it
// is read once, when the menu is first opened; the group names its own state
// instead of showing an empty list. A discovered model can be PICKED as the
// composer model pick: the next message is then sent to POST /api/cloud/mission
// (the gate: enabled + credential + discovered model + ceiling). The pick is
// kept in state.cloudPick and published on the seam for app.js to read.
let cloudCatalogue = 'NOT_LOADED';
function paintModelLabel() {
  const pick = state.cloudPick;
  if (pick && pick.model) { text('cc-model-label', 'CLOUD / ' + pick.model); return; }
  const local = $('cc-model-local');
  const active = local ? Array.from(local.children || []).find((li) => li && li.className === 'active') : null;
  const label = active && active.firstChild ? String(active.firstChild.textContent || '') : '';
  text('cc-model-label', label || 'MODEL NOT READ');
}
// Every place that names the running model repaints when the pick changes.
function repaintModelSelection() {
  paintModelLabel();
  paintEngine();
  if (typeof seam.repaintCard === 'function') seam.repaintCard();
}
function pickCloud(providerId, model) {
  state.cloudPick = (state.cloudPick && state.cloudPick.provider === providerId && state.cloudPick.model === model) ? null : { provider: providerId, model };
  seam.cloudPick = state.cloudPick;
  repaintModelSelection();
  paintCloudCatalogue(state.cloudAnswer);
  paintLineup(state.localAnswer);
}
function unpickCloud() {
  if (!state.cloudPick) return;
  state.cloudPick = null;
  seam.cloudPick = null;
  repaintModelSelection();
  paintCloudCatalogue(state.cloudAnswer);
  paintLineup(state.localAnswer);
}
function paintCloudCatalogue(answer) {
  state.cloudAnswer = answer;
  const list = $('cc-model-cloud');
  if (!list) return;
  list.replaceChildren();
  const discovery = answer && answer.ok && answer.body && Array.isArray(answer.body.discovery) ? answer.body.discovery : null;
  if (!discovery) {
    const li = document.createElement('li'); li.className = 'cc-model-empty';
    li.textContent = 'cloud catalogue not read (HTTP ' + String(answer ? answer.status : 0) + ')';
    list.appendChild(li);
    text('cc-model-cloud-note', 'The cloud catalogue route did not answer. Cloud missions run from the CLOUD tab.');
    return;
  }
  let count = 0;
  let at = '';
  for (const entry of discovery) {
    const providerId = entry && entry.provider ? String(entry.provider) : 'unknown';
    const provider = providerId.toUpperCase();
    const models = entry && Array.isArray(entry.models) ? entry.models : [];
    count += models.length;
    if (entry && entry.at) at = String(entry.at);
    for (const id of models) {
      const picked = state.cloudPick && state.cloudPick.provider === providerId && state.cloudPick.model === id;
      const li = document.createElement('li'); li.className = picked ? 'cloud active' : 'cloud';
      // The row truncates long ids (model ids can be 40+ chars); the native
      // tooltip always carries the full id and provider.
      li.title = String(id) + ' - ' + provider;
      const b = document.createElement('b'); b.textContent = String(id); li.appendChild(b);
      const s = document.createElement('span'); s.textContent = provider + ' - ' + String((entry && entry.state) || 'UNKNOWN'); li.appendChild(s);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mode'; btn.textContent = picked ? 'SELECTED' : 'USE';
      btn.addEventListener('click', () => pickCloud(providerId, String(id)));
      li.appendChild(btn);
      list.appendChild(li);
    }
  }
  if (!count) {
    const li = document.createElement('li'); li.className = 'cc-model-empty'; li.textContent = 'no cloud models discovered'; list.appendChild(li);
  }
  text('cc-model-cloud-note', count + ' cloud models on record, catalogue read ' + (at ? at.slice(0, 10) : 'date not read') + '. USE picks a model for the next message; it runs a metered cloud mission.');
}
async function loadCloudCatalogue() {
  if (cloudCatalogue !== 'NOT_LOADED') return;
  cloudCatalogue = 'LOADING';
  text('cc-model-cloud-note', 'reading the cloud catalogue...');
  const answer = await readJson('/api/cloud/state');
  cloudCatalogue = 'LOADED';
  paintCloudCatalogue(answer);
}

// WATCH A SWAP: the route answers at once and the engine reloads in the
// background. Poll the daemon's own reading until the new tier is READY (or
// the wait runs out) while the pulse card shows the progress bar.
async function watchSwap(sw) {
  const until = sw.startedAt + 15 * 60 * 1000;
  while (state.swap === sw) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (state.swap !== sw) return;
    const [en, mo] = await Promise.all([readJson('/api/engine'), readJson('/api/models')]);
    const e = en.ok ? en.body : null;
    const m = mo.ok ? mo.body : null;
    const eng = (e && e.system && e.system.engine) || {};
    const cfg = (e && e.system && e.system.config) || {};
    sw.phase = e ? (e.ready === true ? 'READY' : String(eng.lifecycle || 'reloading')) : 'unreachable';
    const row = m && Array.isArray(m.tiers) ? m.tiers.find((t) => t.id === sw.tierId) : null;
    const wantBase = row && row.file ? String(row.file).replace(/^.*[\\/]/, '') : '';
    const loadedName = String(eng.model || '');
    const loadedPath = String(cfg.model_path || '');
    const modelMatches = !wantBase || loadedName === wantBase || loadedPath.toLowerCase().endsWith(wantBase.toLowerCase());
    const activeTier = String((m && (m.live_tier || m.active_tier)) || '');
    if (e && e.ready === true && activeTier === sw.tierId && modelMatches) {
      const secs = Math.max(0.1, (Date.now() - sw.startedAt) / 1000).toFixed(1);
      state.swap = null;
      text('cc-model-note', 'ACTIVE: ' + sw.label + ' - engine READY after ' + secs + ' s.');
      await refreshLineup();
      await refreshEngine();
      if (typeof seam.refreshEngineCard === 'function') await seam.refreshEngineCard();
      return;
    }
    if (Date.now() > until) {
      state.swap = null;
      text('cc-model-note', 'The swap did not finish in 15 minutes: engine is ' + sw.phase + '. Nothing was rolled back silently - re-read the lineup.');
      await refreshLineup();
      await refreshEngine();
      if (typeof seam.refreshEngineCard === 'function') await seam.refreshEngineCard();
      return;
    }
  }
}

async function swapTier(tierId) {
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  text('cc-model-note', 'Swap to ' + tierId + ' requested. The engine reloads in the background.');
  try {
    const res = await fetch('/api/models/swap', { method: 'POST', headers, body: JSON.stringify({ tier_id: tierId }) });
    const body = await res.json().catch(() => null);
    if (res.ok && body && body.ok) {
      const label = String((body.tier && (body.tier.label || body.tier.id)) || tierId);
      text('cc-model-note', 'Swapping to ' + label + '. ' + String(body.note || ''));
      const sw = { tierId: String((body.tier && body.tier.id) || tierId), label, startedAt: Date.now(), phase: 'reloading' };
      state.swap = sw;
      paintSwap();
      watchSwap(sw);
    } else {
      state.swap = null;
      text('cc-model-note', 'The swap was refused: ' + String((body && (body.error || body.detail)) || ('HTTP ' + res.status)) + '.');
    }
  } catch (error) {
    state.swap = null;
    text('cc-model-note', 'The swap could not be sent: ' + String(error && error.message ? error.message : error) + '.');
  }
}

async function refreshLineup() {
  paintLineup(await readJson('/api/models'));
}

async function refreshEngine() {
  const [engine, turn] = await Promise.all([readJson('/api/engine'), readJson('/api/turn')]);
  state.engine = engine.ok ? engine.body : null;
  state.turn = turn.ok ? turn.body : null;
  paintEngine();
}

async function refreshPanels() {
  const [goals, plan, evidence, pending, memory, status, subagents, lineup] = await Promise.all([
    readJson('/api/goals'), readJson('/api/plan/current'), readJson('/api/evidence'), readJson('/api/pending'), readJson('/api/memory'), readJson('/api/status'), readJson('/api/subagents'), readJson('/api/models'),
  ]);
  paintGoals(goals);
  paintPlan(plan);
  paintEvidence(evidence);
  paintPending(pending);
  paintMemory(memory);
  paintSubagents(subagents);
  paintLineup(lineup);
  const now = new Date();
  text('cc-captured', 'CAPTURED ' + now.toTimeString().slice(0, 8));
  // RAIL SUMMARY TOKENS are painted by the painter that owns each reading
  // (paintEngine, paintPlan, paintEvidence, paintPending, paintMemory,
  // paintSubagents, paintGoalControls), so a collapsed row can never go stale
  // against its card. The LIVE row mirrors the LIVE card's own state readout.
  const waitingCount = Array.isArray(state.pendingList) ? state.pendingList.length : 0;
  const liveState = $('live-state');
  railSum('live-control', 'LIVE · ' + String((liveState && liveState.textContent) || 'NOT READ'));
  text('cc-workspace', status.ok && status.body && status.body.home ? String(status.body.home) : 'workspace not read');
  text('cc-foot-egress', 'EGRESS NOT MEASURED');
  // WHICH BUILD THIS FACE IS SERVING: version and commit from /api/status, so the
  // operator can see at a glance whether the running daemon matches the repo.
  text('cc-foot-build', status.ok && status.body
    ? ('BUILD ' + String(status.body.version || '?') + ' · ' + String(status.body.build || 'not reported'))
    : 'BUILD NOT READ');
}

// THE OPERATOR PILL ANSWERS WHEN CLICKED. With a cloud-delegation question
// waiting it opens the picker; otherwise it says so where the operator is
// looking - the pill itself and the APPROVAL note - instead of doing nothing.
function operatorClick() {
  const pending = Array.isArray(state.pendingList) ? state.pendingList : [];
  const rec = pending.find((r) => r && r.kind === 'question' && r.options && r.options.type === 'cloud_model_choice'
    && Array.isArray(r.options.models) && r.options.models.length);
  if (rec) {
    state.delegateShown = null;
    paintDelegationPicker(rec);
    return;
  }
  const msg = pending.length
    ? 'A decision is waiting - see the APPROVAL card (' + pending.length + ').'
    : 'Nothing is waiting for you.';
  text('cc-approval-note', msg);
  const btn = $('cc-operator');
  if (btn) btn.textContent = pending.length ? 'APPROVAL WAITING' : 'NOTHING WAITING';
  const card = $('cc-approval');
  if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'nearest' });
}

// D004 RAIL COLLAPSE. Every rail section is one summary row (title + state
// token) until opened; the header row and the summary row both toggle it. The
// operator's expanded set persists in localStorage so it survives a reload.
const RAIL_KEY = 'cipher.face.rail';
function railSum(id, token) {
  const card = $(id);
  if (!card) return;
  const sum = typeof card.querySelector === 'function' ? card.querySelector('.card-sum') : null;
  if (sum) sum.textContent = String(token);
}
function railState(id, tone) {
  const card = $(id);
  if (!card || !card.classList || typeof card.classList.toggle !== 'function') return;
  for (const t of ['ok', 'warn', 'bad']) card.classList.toggle('rail-state-' + t, t === tone);
}
function paintGoalCta(visible) {
  const cta = $('cc-goal-cta');
  if (cta) cta.hidden = !visible;
}
function initRail() {
  if (typeof document.querySelectorAll !== 'function') return;
  let cards = [];
  try { cards = Array.prototype.slice.call(document.querySelectorAll('.col.left .card, .col.right .card')); }
  catch { return; }
  cards = cards.filter((card) => card && typeof card.querySelector === 'function' && card.querySelector('.card-sum'));
  let saved = {};
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const raw = JSON.parse(String(localStorage.getItem(RAIL_KEY) || '{}'));
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) saved = raw;
    }
  } catch { saved = {}; }
  const persist = () => {
    const next = {};
    for (const card of cards) if (card.classList.contains('rail-open')) next[card.id || ''] = true;
    try { if (typeof localStorage !== 'undefined' && localStorage) localStorage.setItem(RAIL_KEY, JSON.stringify(next)); } catch { /* no storage: the state stands for the session */ }
  };
  for (const card of cards) {
    const open = saved[card.id || ''] === true;
    card.classList.toggle('rail-open', open);
    const toggleCard = () => {
      card.classList.toggle('rail-open', !card.classList.contains('rail-open'));
      persist();
    };
    const head = card.querySelector('h2');
    const sum = card.querySelector('.card-sum');
    if (head) head.addEventListener('click', toggleCard);
    if (sum) sum.addEventListener('click', toggleCard);
  }
}
// THE SET-A-GOAL CTA binds the real operator route (POST /api/goals, the same
// POST the goal API has always served). No new route, no dead button.
async function createGoalFromCta() {
  let objective = '';
  try {
    objective = String((typeof window !== 'undefined' && typeof window.prompt === 'function' ? window.prompt('Objective for the new goal:') : '') || '').trim();
  } catch { objective = ''; }
  if (!objective) return;
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/goals', { method: 'POST', headers, body: JSON.stringify({ objective }) });
    const body = await res.json().catch(() => null);
    if (res.ok && body && body.goal) {
      paintGoals(await readJson('/api/goals'));
      text('cc-objective-note', 'Goal ' + String((body.goal && body.goal.id) || '') + ' is on record - it runs once its plan is approved.');
    } else {
      text('cc-objective-note', 'The goal was refused: ' + String((body && (body.error || body.message)) || ('HTTP ' + res.status)) + '.');
    }
  } catch (error) {
    text('cc-objective-note', 'The goal could not be sent: ' + String(error && error.message ? error.message : error) + '.');
  }
}
function bind() {
  const operatorBtn = $('cc-operator'); if (operatorBtn) operatorBtn.addEventListener('click', operatorClick);
  const approve = $('cc-approve'); if (approve) approve.addEventListener('click', () => decide('approved'));
  const deny = $('cc-deny'); if (deny) deny.addEventListener('click', () => decide('denied'));
  const delegateAnswer = $('cc-delegate-answer'); if (delegateAnswer) delegateAnswer.addEventListener('click', () => answerDelegation('answered'));
  const delegateDeny = $('cc-delegate-deny'); if (delegateDeny) delegateDeny.addEventListener('click', () => answerDelegation('denied'));
  const goalPause = $('cc-pause'); if (goalPause) goalPause.addEventListener('click', () => goalControl('pause'));
  const goalStop = $('cc-stop'); if (goalStop) goalStop.addEventListener('click', () => goalControl('stop'));
  const goalCta = $('cc-goal-cta'); if (goalCta) goalCta.addEventListener('click', createGoalFromCta);
  const modelBtn = $('cc-model-btn');
  const modelMenu = $('cc-model-menu');
  if (modelBtn && modelMenu) {
    const closeMenu = () => { modelMenu.hidden = true; modelBtn.setAttribute('aria-expanded', 'false'); };
    modelBtn.addEventListener('click', () => {
      const open = modelMenu.hidden;
      modelMenu.hidden = !open;
      modelBtn.setAttribute('aria-expanded', String(open));
      if (open) loadCloudCatalogue();
    });
    document.addEventListener('click', (event) => {
      if (modelMenu.hidden) return;
      if (modelMenu.contains(event.target) || modelBtn.contains(event.target)) return;
      closeMenu();
    });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
  }
}

async function boot() {
  bind();
  initRail();
  // The LIVE summary mirrors the LIVE card's own state readout (painted by
  // live-control.js); it is read from the same face, never re-probed.
  setInterval(() => { const s = $('live-state'); railSum('live-control', 'LIVE · ' + String((s && s.textContent) || 'NOT READ')); }, 5000);
  const session = await readJson('/api/session');
  state.csrf = session.ok && session.body && session.body.csrf ? String(session.body.csrf) : null;
  await Promise.all([refreshEngine(), refreshPanels()]);
  setInterval(refreshEngine, 5000);
  setInterval(refreshPanels, 15000);
  setInterval(refreshPending, 2000);
  setInterval(refreshSubagents, 5000);
  setInterval(paintPulse, 80);
}

seam.refreshEngine = refreshEngine;
seam.refreshLineup = refreshLineup;
boot();

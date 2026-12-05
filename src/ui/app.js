import { initOcean } from './ocean.js';
import { initContextIntake } from './context-intake.js';
import { buildThinkingModeControl } from './thinking-control.js';
import { fetchJson, jget, jpost } from './http-client.js';
import { parseSlashCommand } from './slash-commands.js';
import { createOrb } from './orb.js';
import { initDeck, openDeck, closeDeck, deckIsOpen } from './deck.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

/* ------------------------------------------------------------------ boot */
initOcean($('#ocean'));
const orb = createOrb($('#orb'));
initDeck();
initContextIntake();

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

/* ------------------------------------------------------------ live streaming */
// The Engine can stream its answer as it is produced. What arrives here is a
// DRAFT: the bytes are the same ones the authoritative reply carries, but a
// turn may make more than one model call, so the draft is replaced when the
// turn finishes. The draft is never treated as the answer.
let liveEl = null;
let liveText = '';

function resetLive() {
  liveEl = null;
  liveText = '';
  pulseReset();
}

function appendLive(text) {
  liveText += text;
  if (!liveEl || !liveEl.isConnected) {
    liveEl = say('cipher', '', 'streaming');
    liveEl.title = 'Live draft from the local model. It is replaced by the final answer when the turn completes.';
  }
  liveEl.textContent = liveText;
  pulsePush(text);
  $('#log').scrollTop = $('#log').scrollHeight;
}

/* ---------------------------------------------------------- thinking trace */
const THINK_KEY = 'cipher.showThinking';
let showThinking = localStorage.getItem(THINK_KEY) !== '0';
const liveTracePanels = new Map();

function buildThinkingToggle() {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'thinktoggle';
  b.className = 'thinktoggle';
  b.setAttribute('aria-pressed', String(showThinking));
  b.textContent = showThinking ? '◉ thinking' : '○ thinking';
  b.setAttribute('aria-label', showThinking ? 'Hide Thinking trace' : 'Show Thinking trace');
  b.title = 'Show or hide the Thinking trace: model-provided summaries and observed activity.';
  b.addEventListener('click', () => {
    showThinking = !showThinking;
    localStorage.setItem(THINK_KEY, showThinking ? '1' : '0');
    b.setAttribute('aria-pressed', String(showThinking));
    b.textContent = showThinking ? '◉ thinking' : '○ thinking';
    b.setAttribute('aria-label', showThinking ? 'Hide Thinking trace' : 'Show Thinking trace');
    document.querySelectorAll('.execution-trace').forEach((el) => { el.hidden = !showThinking; });
  });
  return b;
}

function traceEventLabel(event) {
  const data = event?.data || {};
  const labels = {
    'turn.started': 'Request accepted',
    'model.call.started': `Model call ${data.step ?? ''} started`,
    'model.call.completed': `Model call ${data.step ?? ''} completed`,
    'model.reasoning_summary.completed': 'Model-provided summary',
    'tool.execution.started': `${data.tool || 'Tool'} started`,
    'tool.execution.completed': `${data.tool || 'Tool'} ${data.ok === true ? 'completed' : 'failed or was denied'}`,
    'tool.execution.blocked': `${data.tool || 'Tool'} blocked by a runtime guard`,
    'route.completed': 'Route completed',
    'decision.summary': 'Observed decision summary',
    'turn.completed': 'Turn completed',
  };
  return labels[event?.kind] || String(event?.kind || 'Activity');
}

function elapsedLabel(startedAt, endedAt) {
  const start = Date.parse(startedAt || '');
  const end = Date.parse(endedAt || '') || Date.now();
  if (!Number.isFinite(start) || end < start) return 'time unavailable';
  const seconds = Math.floor((end - start) / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function refreshTraceHeading(panel, { status, at } = {}) {
  const heading = panel?.querySelector(':scope > summary');
  if (!heading) return;
  const count = Number(panel.dataset.eventCount) || 0;
  const currentStatus = status || panel.dataset.status || 'active';
  if (status) panel.dataset.status = status;
  if (at && !panel.dataset.startedAt) panel.dataset.startedAt = at;
  heading.textContent = `Thinking · ${currentStatus} · ${elapsedLabel(panel.dataset.startedAt, currentStatus === 'active' ? new Date().toISOString() : at)} · ${count} activity items`;
}

function appendTraceEvent(panel, event) {
  if (!panel || !event) return;
  const data = event.data || {};
  if (event.kind === 'decision.summary' && typeof data.text === 'string') {
    panel.querySelector('.trace-summary-copy').textContent = data.text;
    panel.dataset.eventCount = String((Number(panel.dataset.eventCount) || 0) + 1);
    refreshTraceHeading(panel, { at: event.at });
    return;
  }
  if (event.kind === 'model.reasoning_summary.delta' && typeof data.text === 'string') {
    const summary = panel.querySelector('.trace-model-summary');
    const label = panel.querySelector('.trace-model-summary-label');
    if (summary) summary.textContent += data.text;
    if (label) label.hidden = false;
    panel.dataset.eventCount = String((Number(panel.dataset.eventCount) || 0) + 1);
    refreshTraceHeading(panel, { at: event.at });
    return;
  }
  panel.dataset.eventCount = String((Number(panel.dataset.eventCount) || 0) + 1);
  if (event.kind === 'turn.completed') {
    panel.dataset.status = String(data.status || 'completed');
  }
  if (event.kind === 'progress.update' && typeof data.message === 'string') {
    // Surface the latest observed progress in prose while keeping the full
    // chronological record available underneath.
    const rationale = panel.querySelector('.trace-summary-copy');
    if (rationale && panel.dataset.status === 'active') rationale.textContent = data.message;
    const row = document.createElement('div');
    row.className = `trace-progress trace-progress-${['running', 'completed', 'blocked', 'failed'].includes(data.status) ? data.status : 'running'}`;
    row.setAttribute('role', 'listitem');
    const time = document.createElement('time');
    time.dateTime = event.at || '';
    time.textContent = event.at ? new Date(event.at).toLocaleTimeString() : 'time unavailable';
    const stage = document.createElement('span');
    stage.className = 'trace-progress-stage';
    stage.textContent = String(data.stage || 'activity').replaceAll('-', ' ');
    const message = document.createElement('span');
    message.className = 'trace-progress-message';
    message.textContent = data.message;
    row.append(time, stage, message);
    panel.querySelector('.trace-events')?.append(row);
    refreshTraceHeading(panel, { at: event.at });
    return;
  }
  const row = document.createElement('details');
  row.className = 'trace-event';
  row.setAttribute('role', 'listitem');
  const label = document.createElement('summary');
  const time = event.at ? new Date(event.at).toLocaleTimeString() : 'time unavailable';
  label.textContent = `${time} · ${traceEventLabel(event)}`;
  const pre = document.createElement('pre');
  pre.textContent = JSON.stringify(data, null, 2);
  row.append(label, pre);
  panel.querySelector('.trace-events').append(row);
  refreshTraceHeading(panel, { at: event.at });
}

function renderTraceSnapshot(panel, trace) {
  if (!panel || !trace) return panel;
  const wasOpen = panel.open;
  panel.replaceChildren();
  panel.hidden = !showThinking;
  panel.dataset.traceId = String(trace.id || '');
  panel.dataset.status = String(trace.status || 'unknown');
  panel.dataset.startedAt = String(trace.createdAt || trace.events?.find((event) => event.kind === 'turn.started')?.at || '');
  panel.dataset.eventCount = String(Array.isArray(trace.events) ? trace.events.length : 0);
  const summary = document.createElement('summary');
  const eventCount = Array.isArray(trace.events) ? trace.events.length : 0;
  const finishedAt = [...(trace.events || [])].reverse().find((event) => event.kind === 'turn.completed')?.at;
  summary.textContent = `Thinking · ${trace.status || 'unknown'} · ${elapsedLabel(panel.dataset.startedAt, finishedAt)} · ${eventCount} activity items`;
  const rationale = document.createElement('p');
  rationale.className = 'trace-summary-copy';
  rationale.textContent = trace.decisionSummary || 'No observed decision summary was recorded.';
  const model = document.createElement('p');
  model.className = 'trace-model-capability';
  const reasoning = trace.reasoning || {};
  model.textContent = reasoning.userFacingSummary
    ? 'A separate model-provided summary was available. Private chain-of-thought is not displayed.'
    : reasoning.privateReasoningObserved
      ? 'The engine returned private reasoning text; its contents are withheld. The activity below is the observed execution trace.'
      : 'No user-facing reasoning summary was exposed by the model on this turn. The activity below is the observed execution trace.';
  const activity = document.createElement('details');
  activity.className = 'trace-activity';
  const activityLabel = document.createElement('summary');
  activityLabel.textContent = 'Execution details';
  const details = document.createElement('div');
  details.className = 'trace-events';
  details.setAttribute('role', 'list');
  details.setAttribute('aria-label', 'Observed activity and execution details');
  activity.append(activityLabel, details);
  panel.append(summary, rationale, model, activity);
  if (trace.model && (trace.model.provider || trace.model.name || trace.model.build)) {
    const identity = document.createElement('p');
    identity.className = 'trace-model-identity';
    identity.textContent = ['Model', trace.model.provider, trace.model.name, trace.model.build].filter(Boolean).join(' · ');
    panel.insertBefore(identity, activity);
  }
  if (reasoning.userFacingSummary && Array.isArray(trace.events)) {
    const complete = [...trace.events].reverse().find((event) => event.kind === 'model.reasoning_summary.completed');
    if (complete?.data?.text) {
      const title = document.createElement('p');
      title.className = 'trace-model-summary-label';
      title.textContent = 'Model-provided summary';
      const text = document.createElement('p');
      text.className = 'trace-model-summary';
      text.textContent = complete.data.text;
      panel.insertBefore(title, rationale);
      panel.insertBefore(text, rationale);
    }
  }
  for (const event of trace.events || []) {
    if (event.kind === 'model.reasoning_summary.delta' || event.kind === 'decision.summary') continue;
    appendTraceEvent(panel, event);
  }
  panel.dataset.eventCount = String(eventCount);
  refreshTraceHeading(panel, { at: finishedAt });
  if (trace.droppedEventCount) {
    const omitted = document.createElement('p');
    omitted.className = 'trace-omitted';
    omitted.textContent = `${trace.droppedEventCount} older trace events were omitted by the retention bound.`;
    panel.append(omitted);
  }
  panel.open = wasOpen || trace.status === 'active';
  return panel;
}

function ensureLiveTracePanel(traceId) {
  const id = String(traceId || '');
  if (!id) return null;
  let panel = liveTracePanels.get(id);
  if (!panel) {
    panel = document.createElement('details');
    panel.className = 'execution-trace';
    panel.dataset.traceId = id;
    panel.hidden = !showThinking;
    panel.open = true;
    panel.dataset.status = 'active';
    panel.dataset.eventCount = '0';
    const summary = document.createElement('summary');
    summary.textContent = 'Thinking · active';
    const rationale = document.createElement('p');
    rationale.className = 'trace-summary-copy';
    rationale.textContent = 'Cipher is routing the request. No execution result has been observed yet.';
    const model = document.createElement('p');
    model.className = 'trace-model-capability';
    model.textContent = 'Activity appears as it is observed. Private chain-of-thought is not displayed.';
    const modelSummaryLabel = document.createElement('p');
    modelSummaryLabel.className = 'trace-model-summary-label';
    modelSummaryLabel.textContent = 'Model-provided summary';
    modelSummaryLabel.hidden = true;
    const modelSummary = document.createElement('p');
    modelSummary.className = 'trace-model-summary';
    const activity = document.createElement('details');
    activity.className = 'trace-activity';
    const activityLabel = document.createElement('summary');
    activityLabel.textContent = 'Execution details';
    const events = document.createElement('div');
    events.className = 'trace-events';
    events.setAttribute('role', 'list');
    events.setAttribute('aria-label', 'Observed activity and execution details');
    events.setAttribute('aria-live', 'polite');
    events.setAttribute('aria-relevant', 'additions text');
    activity.append(activityLabel, events);
    panel.append(summary, modelSummaryLabel, modelSummary, rationale, model, activity);
    const log = $('#log');
    const last = log.lastElementChild;
    if (last?.classList.contains('operator')) last.after(panel);
    else log.append(panel);
    liveTracePanels.set(id, panel);
  }
  return panel;
}

function buildExecutionTracePanel(trace) {
  if (!trace || typeof trace !== 'object') return null;
  const panel = liveTracePanels.get(String(trace.id || '')) || document.createElement('details');
  panel.classList.add('execution-trace');
  return renderTraceSnapshot(panel, trace);
}

function buildThinkingBlock(out) {
  return buildExecutionTracePanel(out?.execution_trace);
}

/* ------------------------------------------------------------------ pulse */
// While the answer is arriving, the room should show WORK, not a spinner.
//
// The rate is measured here, in the browser, from the arrival of the draft
// itself: characters per second as the bytes actually land. That is a
// measurement of DELIVERY and it is labelled as such. It is NOT the engine's
// token rate, which is a different number, is measured on the engine's side,
// and is shown in the mark once the turn is finished.
const SVG_NS = 'http://www.w3.org/2000/svg';
const PULSE_POINTS = 56;
const PULSE_WINDOW_MS = 900;
const pulseSamples = [];
const pulseTrace = [];
let pulseEl = null;
let pulsePath = null;
let pulseText = null;
let pulseTimer = null;

function pulseReset() {
  pulseSamples.length = 0;
  pulseTrace.length = 0;
  if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
  if (pulseEl && pulseEl.isConnected) pulseEl.remove();
  pulseEl = null;
  pulsePath = null;
  pulseText = null;
  orb.setCadence(0);
}

function pulseRender() {
  if (!pulsePath) return;
  const now = performance.now();
  while (pulseSamples.length > 1 && now - pulseSamples[0].t > PULSE_WINDOW_MS) pulseSamples.shift();
  const first = pulseSamples[0];
  const last = pulseSamples[pulseSamples.length - 1];
  const span = first && last ? last.t - first.t : 0;
  let chars = 0;
  for (const s of pulseSamples) chars += s.n;
  const rate = span > 120 ? chars / (span / 1000) : 0;

  pulseTrace.push(rate);
  while (pulseTrace.length > PULSE_POINTS) pulseTrace.shift();

  let peak = 1;
  for (const r of pulseTrace) if (r > peak) peak = r;
  const pts = pulseTrace.map((r, i) => {
    const x = (i / Math.max(1, pulseTrace.length - 1)) * 56;
    const y = 11 - (r / peak) * 9.6;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  pulsePath.setAttribute('points', pts.join(' '));
  pulseText.textContent = rate > 0 ? `${Math.round(rate)} chars/s arriving` : 'arriving…';
  // The orb breathes at the model's own rhythm.
  orb.setCadence(Math.min(1, rate / 160));
}

function pulsePush(text) {
  pulseSamples.push({ t: performance.now(), n: text.length });
  if (!pulseEl) {
    pulseEl = document.createElement('div');
    pulseEl.className = 'pulse';
    pulseEl.title = 'How fast the draft is arriving, measured in this window from the bytes that land.';
    const spark = document.createElementNS(SVG_NS, 'svg');
    spark.setAttribute('class', 'pulse-spark');
    spark.setAttribute('viewBox', '0 0 56 12');
    spark.setAttribute('preserveAspectRatio', 'none');
    spark.setAttribute('aria-hidden', 'true');
    pulsePath = document.createElementNS(SVG_NS, 'polyline');
    pulsePath.setAttribute('class', 'pulse-line');
    spark.appendChild(pulsePath);
    pulseText = document.createElement('span');
    pulseText.className = 'pulse-text';
    pulseEl.append(spark, pulseText);
    $('#log').appendChild(pulseEl);
  }
  if (!pulseTimer) pulseTimer = setInterval(pulseRender, 110);
  pulseRender();
}

/* ------------------------------------------------------------------- mark */
// Every finished turn leaves a MARK.
//
// The facts are computed by the runtime (src/mark.mjs) from the turn's own
// measurements and carried on the reply; this only draws them. The sigil is
// the turn's fingerprint: a 3x3 lattice drawn from the fingerprint of the
// measurements, so the same work always draws the same mark and different
// work does not. It is a fingerprint, not a signature.
function buildSigil(seed) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'sigil');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  let s = (seed >>> 0) || 1;
  const bit = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s & 1;
  };
  const hue = 176 + (seed % 30);
  const pts = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      pts.push({ x: 6 + c * 6, y: 6 + r * 6, i: r * 3 + c });
    }
  }
  const on = pts.map(() => bit() === 1);
  for (const p of pts) {
    if (!on[p.i]) continue;
    for (const nb of [p.i % 3 < 2 ? p.i + 1 : -1, p.i < 6 ? p.i + 3 : -1]) {
      if (nb < 0 || !on[nb] || !bit()) continue;
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', String(p.x));
      line.setAttribute('y1', String(p.y));
      line.setAttribute('x2', String(pts[nb].x));
      line.setAttribute('y2', String(pts[nb].y));
      line.setAttribute('stroke', `hsl(${hue} 72% 64% / 0.45)`);
      line.setAttribute('stroke-width', '0.8');
      svg.appendChild(line);
    }
  }
  for (const p of pts) {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(p.x));
    dot.setAttribute('cy', String(p.y));
    dot.setAttribute('r', on[p.i] ? '2' : '0.9');
    dot.setAttribute('fill', on[p.i] ? `hsl(${hue} 85% 72%)` : 'rgba(127,212,230,0.2)');
    svg.appendChild(dot);
  }
  return svg;
}

function markRow(dt, dd) {
  const row = document.createElement('div');
  const k = document.createElement('dt');
  k.textContent = dt;
  const v = document.createElement('dd');
  v.textContent = dd;
  row.append(k, v);
  return row;
}

function buildMark(facts) {
  if (!facts || !facts.fingerprint) return null;
  const el = document.createElement('details');
  el.className = 'markcard';

  const sum = document.createElement('summary');
  sum.append(buildSigil(parseInt(facts.fingerprint, 16) || 0));
  const line = document.createElement('span');
  line.className = 'markcard-line';
  line.textContent = facts.summary || 'no measurements';
  sum.append(line);
  sum.title = "This turn's measured cost. The sigil is a fingerprint of these measurements.";

  const dl = document.createElement('dl');
  dl.className = 'markcard-facts';
  if (facts.model) dl.append(markRow('model', facts.model));
  if (facts.build) dl.append(markRow('build', facts.build));
  if (facts.run) dl.append(markRow('run', facts.run));
  for (const c of facts.calls || []) {
    const secs = (Number(c.ms || 0) / 1000).toFixed(1);
    const tok = c.prompt_tokens != null ? `${c.prompt_tokens}→${c.completion_tokens} tok` : '';
    const why = c.available === false ? c.reason || 'unavailable' : '';
    dl.append(markRow(`call ${Number(c.step || 0) + 1}`, [secs, tok, why].filter(Boolean).join(' · ')));
  }
  for (const t of facts.tools || []) {
    const bits = [t.ok ? 'ok' : `failed${t.error ? ` (${t.error})` : ''}`, t.tool || 'tool'];
    if (t.class != null) bits.push(`class ${t.class}`);
    if (t.receipt_id) bits.push(`receipt ${t.receipt_id}`);
    dl.append(markRow('tool', bits.join(' · ')));
  }
  dl.append(markRow('fingerprint', facts.fingerprint));

  el.append(sum, dl);
  return el;
}

/* ------------------------------------------------------------------ chat */
let sending = false;

$('#send').before(buildThinkingModeControl(), buildThinkingToggle());

$('#compose').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#input');
  const rawMessage = input.value.trim();
  if (!rawMessage || sending) return;
  const command = parseSlashCommand(rawMessage);

  if (command.kind === 'help' || command.kind === 'invalid') {
    input.value = '';
    say('operator', rawMessage);
    say('cipher', command.message);
    return;
  }

  if (command.kind === 'mode') {
    input.value = '';
    sending = true;
    $('#send').disabled = true;
    say('operator', rawMessage);
    try {
      const profile = await jpost('/api/operating-profile', { mode: command.mode });
      say('cipher', `Operating profile set to ${profile.label}. Conversations and projects stay shared; permissions do not change.`);
      refreshPanels();
    } catch (error) {
      say('cipher', `Profile change failed: ${error?.message || 'request unavailable'}.`);
    } finally {
      sending = false;
      $('#send').disabled = accessEnded;
      input.focus();
    }
    return;
  }

  if (command.kind === 'delegate') {
    input.value = '';
    say('operator', rawMessage);
    try {
      await openDeck('missions');
      const form = document.querySelector('[data-local-helper-form]');
      if (!form) throw new Error('Local helper form is unavailable.');
      form.elements.role.value = command.role;
      form.elements.objective.value = command.objective;
      form.elements.context.value = '';
      form.elements.acceptance_criteria.value = '';
      form.elements.constraints.value = '';
      form.elements.approved.checked = false;
      const status = form.querySelector('[data-local-helper-status]');
      if (status) status.textContent = 'Task staged for review. Add only evidence you want shared, define acceptance checks, then authorize one bounded local turn. Nothing has run.';
      form.elements.acceptance_criteria.focus();
      say('cipher', 'I staged that local helper request in Missions. Review the task, add any evidence you want shared, define acceptance checks, and authorize it there. No helper has started.');
    } catch (error) {
      say('cipher', `I could not stage the helper request: ${error?.message || 'Missions is unavailable'}. Nothing was started.`);
    }
    return;
  }

  const message = command.kind === 'workflow' ? command.message : rawMessage;
  input.value = '';
  sending = true;
  $('#send').disabled = true;
  say('operator', rawMessage);
  setState('listening', 'reading your message');
  try {
    if (command.kind === 'workflow') {
      const profile = await jget('/api/operating-profile');
      if (profile.mode !== 'developer') {
        say('cipher', 'That workflow command is for Developer Mode. Switch with /mode developer, then run it again.');
        return;
      }
    }
    // Preserve the composer's existing request lifetime. This authentication
    // repair does not shorten local diagnostic/model turns to the read budget.
    const out = await jpost('/api/chat', { message }, 0);
    setState(out.state || 'idle');
    // The live draft has done its job: the authoritative reply replaces it.
    if (liveEl && liveEl.isConnected) liveEl.remove();
    resetLive();
    const thinkEl = buildThinkingBlock(out);
    const replyEl = say('cipher', out.reply || '…');
    if (thinkEl) replyEl.before(thinkEl);
    // One card carries this turn's measured cost, its tools and its
    // fingerprint. The loose system lines it replaces said the same things
    // and were unreadable.
    const markEl = buildMark(out.mark);
    if (markEl) replyEl.after(markEl);
    if (out.engine_gate && out.engine_gate.certified === false) {
      say('system', 'the local model is not the certified engine — its answers are not trusted here.', 'blocked');
    }
    orb.pulse(0.9);
    refreshPanels();
  } catch {
    if (liveEl && liveEl.isConnected) liveEl.remove();
    resetLive();
    setState('concerned');
    say('cipher', "I couldn't reach my own server. Am I still running?");
  } finally {
    sending = false;
    $('#send').disabled = accessEnded;
    input.focus();
  }
});

/* ------------------------------------------------------------------- SSE */
let es = null;
let accessEnded = false;
function connect() {
  es = new EventSource('/api/events');
  es.onopen = () => {
    setLink(true);
    const pill = $('#link-text');
    if (pill) pill.dataset.streamLost = '';
    if (accessEnded) {
      accessEnded = false;
      $('#input').disabled = false;
      $('#send').disabled = sending;
      say('cipher', 'Private workspace reconnected.');
    }
  };
  es.onmessage = (m) => {
    try {
      const e = JSON.parse(m.data);
      if (e.type === 'state') setState(e.state);
      if (e.type === 'notify') say('cipher', e.text);
      if (e.type === 'model.delta' && typeof e.text === 'string') appendLive(e.text);
      if (e.type === 'execution.trace' && e.event) {
        appendTraceEvent(ensureLiveTracePanel(e.traceId), e.event);
      }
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
  es.onerror = async () => {
    setLink(false);
    // A LOST STREAM IS NOT A QUIET ONE. The pill is on every view, so the
    // stream that died is named there; the log says it once per outage.
    const pill = $('#link-text');
    if (pill) {
      pill.textContent = 'offline - /api/events';
      if (pill.dataset.streamLost !== '1') {
        pill.dataset.streamLost = '1';
        say('system', 'EVENT STREAM LOST - /api/events did not answer. Nothing shown here is live until the stream returns; it is being re-opened.');
      }
    }
    es.close();
    try {
      const session = await jget('/api/session');
      if (!session.authenticated && !accessEnded) {
        accessEnded = true;
        $('#input').disabled = true;
        $('#send').disabled = true;
        say('cipher', 'Your private session ended. Reopen Cipher to reconnect to your workspace.');
      }
    } catch { /* an offline backend still uses the existing recovery loop */ }
    setTimeout(connect, 4000);
  };
}

/* ------------------------------------------------------------- utilities */
function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function statLine(k, v, cls = '') {
  return `<div class="stat-line"><span class="k">${esc(k)}</span><span class="v ${cls}">${v === undefined || v === null || v === '' ? '—' : v}</span></div>`;
}
function unwrap(o) { return o && typeof o === 'object' && 'result' in o ? o.result : o; }

// AN UNREADABLE PANE IS NOT AN EMPTY ONE. Each pane below ships a static
// placeholder that states a fact ("No memories yet."). Leaving that text in
// place when the route behind the pane could not be read is a false claim, so
// a failed read names the route and the reason. A reading the pane still holds
// from before is kept and labelled as the last one it could take - a
// last-known reading is never presented as a current one.
const paneHeld = new Map();

function paneReason(error) {
  const message = error && error.message ? String(error.message) : '';
  if (!message) return 'the route did not answer';
  if (/failed to fetch|networkerror|load failed/i.test(message)) return 'the route did not answer';
  if (/abort/i.test(message)) return 'the read timed out';
  return message;
}

function paneUnreadable(selector, route, error) {
  const node = $(selector);
  if (!node) return;
  const line = '<p class="muted">Could not read ' + esc(route) + ' - ' + esc(paneReason(error)) + '.</p>';
  const held = paneHeld.get(selector);
  node.innerHTML = held ? line + '<p class="muted">LAST READING IT COULD TAKE</p>' + held : line;
}

// A PANE THAT RETURNS A STRING obeys the same law as a pane that writes into
// the page: a read that failed keeps its route and its reason, so the pane can
// name what it could not read instead of rendering a state nobody reported.
async function askRoute(route) {
  try {
    return { route: route, value: await jget(route) };
  } catch (error) {
    return { route: route, error: error };
  }
}

function unreadableLine(route, error) {
  return '<p class="muted">Could not read ' + esc(route) + ' - ' + esc(paneReason(error)) + '.</p>';
}

function paneRendered(selector) {
  const node = $(selector);
  if (node) paneHeld.set(selector, node.innerHTML);
}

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
    paneRendered('#ctx-body');
  } catch (error) { paneUnreadable('#ctx-body', '/api/status', error); }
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
    paneRendered('#mem-body');
  } catch (error) { paneUnreadable('#mem-body', '/api/memory', error); }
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
    paneRendered('#task-body');
  } catch (error) { paneUnreadable('#task-body', '/api/tasks', error); }
}

async function refreshWorkstation() {
  try {
    // A ROUTE THAT DID NOT ANSWER IS NOT A FEATURE THAT IS UNAVAILABLE. Each
    // read records its own failure, so the row it feeds says the route could
    // not be read instead of claiming this workstation has no such feature.
    const failed = [];
    const read = (route) => jget(route).catch((error) => { failed.push(route); return null; });
    const [dev, eng, adbRaw, adbDevRaw, browRaw] = await Promise.all([
      read('/api/device'),
      read('/api/engine'),
      read('/api/adb/status'),
      read('/api/adb/devices'),
      read('/api/browser/status'),
    ]);
    const unread = (route) => (failed.includes(route) ? 'could not read ' + route : '');
    const adb = unwrap(adbRaw) || {};
    const adbDev = unwrap(adbDevRaw) || {};
    const devices = Array.isArray(adbDev.devices) ? adbDev.devices : [];
    const brow = unwrap(browRaw) || {};
    const providerLabel = eng?.runtime_label || eng?.provider || eng?.system?.service || 'covert-engine';
    const providerReady = eng?.ready === true || eng?.supervisor?.ready === true || (eng?.reachable === true && eng?.ready !== false);
    const brain = unread('/api/engine')
      ? { t: unread('/api/engine'), c: 'bad' }
      : providerReady
        ? { t: `${providerLabel} ready`, c: 'good' }
        : eng?.reachable === false
          ? { t: `offline — ${eng?.reason || eng?.supervisor?.reason || 'unreachable'}`, c: 'warn' }
          : eng?.reachable === true
            ? { t: `starting — ${eng?.reason || eng?.supervisor?.reason || 'not ready'}`, c: 'warn' }
            : { t: 'not checked', c: 'dim' };
    $('#ws-body').innerHTML = [
      statLine('Brain', brain.t, brain.c),
      statLine('Host', unread('/api/device') || (dev?.host ? esc(dev.host) : '—'), unread('/api/device') ? 'bad' : 'dim'),
      statLine('CPU', unread('/api/device') || (dev?.cpu ? `${esc(dev.cpu.cores)} cores` : '—'), unread('/api/device') ? 'bad' : 'dim'),
      statLine('RAM', unread('/api/device') || (dev?.mem ? `${dev.mem.free_gb} GB free` : '—'), unread('/api/device') ? 'bad' : 'dim'),
      statLine('ADB', unread('/api/adb/status') || (adb.available ? 'ready' : 'unavailable'), unread('/api/adb/status') ? 'bad' : (adb.available ? '' : 'dim')),
      statLine('Tablet', unread('/api/adb/devices') || (devices.length ? `${devices.length} connected` : 'not connected'), unread('/api/adb/devices') ? 'bad' : (devices.length ? '' : 'dim')),
      statLine('Web', unread('/api/browser/status') || (brow.available ? 'ready' : 'unavailable'), unread('/api/browser/status') ? 'bad' : (brow.available ? '' : 'dim')),
    ].join('');
    paneRendered('#ws-body');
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
    paneRendered('#tools-body');
  } catch (error) { paneUnreadable('#tools-body', '/api/capabilities', error); }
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
    paneRendered('#auth-body');
  } catch (error) { paneUnreadable('#auth-body', '/api/authority', error); }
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
    const [stRead, vmRead, vpRead, camRead, devRead, adbRead, adbStatRead, browRead, engRead] = await Promise.all([
      askRoute('/api/status'), askRoute('/api/vision/mode'), askRoute('/api/voice/profile'),
      askRoute('/api/camera/status'), askRoute('/api/device'), askRoute('/api/adb/devices'),
      askRoute('/api/adb/status'), askRoute('/api/browser/status'), askRoute('/api/engine'),
    ]);
    // A dead route never renders a state: no 'starting' engine, no
    // 'speak allowed', no camera 'off', no adb 'not installed'. The pane still
    // shows everything it could read and names every route it could not.
    const reads = [stRead, vmRead, vpRead, camRead, devRead, adbRead, adbStatRead, browRead, engRead];
    const unreadableReads = reads.filter((read) => read.error).map((read) => unreadableLine(read.route, read.error)).join('');
    const st = stRead.value || {};
    const vmRaw = vmRead.value;
    const vpRaw = vpRead.value;
    const camRaw = camRead.value;
    const dev = devRead.value || {};
    const adbRaw = adbRead.value;
    const adbStatRaw = adbStatRead.value;
    const browRaw = browRead.value;
    const eng = engRead.value || {};
    const vm = vmRaw?.mode !== undefined ? vmRaw : unwrap(vmRaw) || {};
    const vp = unwrap(vpRaw) || {};
    const cam = unwrap(camRaw) || {};
    const adb = unwrap(adbRaw) || {};
    const adbStat = unwrap(adbStatRaw) || {};
    const brow = unwrap(browRaw) || {};
    const providerLabel = eng.runtime_label || eng.provider || eng.system?.service || 'covert-engine';
    const providerReady = eng.ready === true || eng.supervisor?.ready === true || (eng.reachable === true && eng.ready !== false);
    const brain = providerReady
      ? { text: `${providerLabel} ready`, ok: true }
      : eng.reachable === false
        ? { text: `offline — ${eng.reason || eng.supervisor?.reason || 'provider not reachable'}`, ok: false }
        : { text: `starting — ${eng.reason || eng.supervisor?.reason || 'not ready'}`, ok: false };
    const disks = Array.isArray(dev.disks) ? dev.disks : [];
    const r = [];
    if (unreadableReads) r.push(unreadableReads);
    const cipherRows = [];
    if (!stRead.error) {
      cipherRows.push(row('Name', esc(st.name)));
      cipherRows.push(row('Home', `<code>${esc(st.home)}</code>`));
      cipherRows.push(row('Version', esc(st.version)));
    }
    if (!engRead.error) cipherRows.push(row('Brain', brain.text, brain.ok));
    if (cipherRows.length) r.push(group('Cipher', cipherRows));
    const senseRows = [];
    if (!vmRead.error) senseRows.push(row('Eyes (screen)', `mode ${esc(vm.mode || 'OFF')}`, (vm.mode || 'OFF') !== 'OFF'));
    if (!vpRead.error) senseRows.push(row('Voice', vp.muted ? 'muted' : 'speak allowed', !vp.muted));
    if (!camRead.error) senseRows.push(row('Camera', cam.enabled ? 'consent ON — private' : 'off', !!cam.enabled));
    if (senseRows.length) r.push(group('Senses', senseRows));
    if (!devRead.error) {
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
    }
    const adev = Array.isArray(adb.devices) ? adb.devices : [];
    const tabletRows = [];
    if (!adbStatRead.error) tabletRows.push(row('ADB', esc(adbStat.adb || (adbStat.available ? 'available' : 'not installed')), !!adbStat.available));
    if (!adbRead.error) tabletRows.push(row('Connected', adev.length ? adev.map((d) => `${esc(d.model)} <code>${esc(d.serial)}</code>`).join(', ') : 'none (optional)', adev.length > 0));
    if (tabletRows.length) r.push(group('Tablet', tabletRows));
    const webRows = [];
    if (!browRead.error) {
      webRows.push(row('Open / search', brow.available ? 'ready' : 'unavailable', !!brow.available));
      webRows.push(row('Read pages', brow.read ? 'ready' : 'unavailable', !!brow.read));
      webRows.push(row('Live tab', brow.live_tab ? 'ready' : 'needs CDP bridge', !!brow.live_tab));
    }
    if (webRows.length) r.push(group('Web', webRows));
    r.push(actions([{ act: 'capture', label: 'Capture screen now' }]));
    return r.join('');
  },

  async projects() {
    const r = await jget('/api/projects');
    if (!r.commissioned) {
      return '<div class="empty">I have not surveyed this workstation yet. Use “Recommended setup” in the commissioning panel, or ask me to find your projects.</div>';
    }
    const s = r.summary || {};
    const rows = [];
    rows.push(group('Discovery', [
      row('Projects', `${s.projects || 0} · ${s.repositories || 0} Git repositories`, true),
      row('Active risk', `${s.dirty || 0} dirty · ${s.ahead || 0} ahead`, (s.dirty || s.ahead) ? undefined : true),
      row('Registry age', s.generated_at ? new Date(s.generated_at).toLocaleString() : '—', true),
      row('Missing since last scan', String(s.missing || 0), true),
      row('Roots', (r.roots || []).map((x) => `<code>${esc(x)}</code>`).join(' · ') || '—'),
    ]));
    const projects = (r.projects || []).map((p) => {
      const g = p.git?.repo
        ? `${esc(p.git.branch || 'detached')} · ${p.git.dirty ? 'dirty' : 'clean'}${p.git.ahead ? ` · ${p.git.ahead} ahead` : ''}`
        : 'not a Git repository';
      return `<div class="project-item">
        <div class="name">${esc(p.name)} <span class="meta">${esc(p.type || 'project')}</span></div>
        <div class="meta">${g}<br><code>${esc(p.path)}</code></div>
        <button class="act" data-act="project" data-arg="${esc(p.path)}">Details</button>
      </div>`;
    }).join('');
    rows.push(`<div class="group"><h3>Projects (${(r.projects || []).length})</h3>${projects || '<div class="empty">No projects under the authorized roots.</div>'}</div>`);
    if (r.relationships?.length) {
      rows.push(group('Relationships', r.relationships.slice(0, 8).map((rel) =>
        row(rel.type, rel.projects.map((p) => esc(p.name)).join(' · '), undefined))));
    }
    rows.push(actions([{ act: 'refresh', label: 'Refresh discovery' }, { act: 'briefing', label: 'Show briefing' }]));
    return rows.join('');
  },

  async suggestions() {
    const r = await jget('/api/initiative');
    if (!r.suggestions?.length) {
      return '<div class="empty">No evidence-backed suggestions yet. Run or refresh the workstation survey first.</div>' +
        actions([{ act: 'refresh', label: 'Refresh discovery' }]);
    }
    const list = r.suggestions.map((s) => {
      const evidence = (s.evidence || []).map((e) => e.detail || e.source).join('\n');
      const detail = [
        `Evidence: ${evidence}`,
        `Why it matters: ${s.why_it_matters}`,
        `Proposed action: ${s.proposed_action}`,
        `Expected benefit: ${s.expected_benefit}`,
        `Risks: ${s.risks}`,
        `Authority: ${s.authority_required} (no action taken)`,
        `Rollback: ${s.rollback}`,
        `Confidence: ${Math.round((s.confidence || 0) * 100)}%`,
      ].join('\n');
      return `<details class="suggestion">
        <summary><span class="pri ${esc(s.priority)}">${esc(s.priority)}</span>${esc(s.title)}</summary>
        <div class="finding">${esc(s.finding)}</div>
        <div class="detail">${esc(detail)}</div>
      </details>`;
    }).join('');
    const counts = r.summary?.by_priority || {};
    return group(`Evidence-backed proposals (${r.suggestions.length})`, [
      row('Priority', `${counts.HIGH || 0} high · ${counts.MEDIUM || 0} medium · ${counts.LOW || 0} low`, undefined),
      row('Rule', 'Proposals only; discovery never executes them', true),
    ]) + `<div class="group">${list}</div>` + actions([{ act: 'refresh', label: 'Refresh discovery' }]);
  },

  async assessment() {
    const a = await jget('/api/assessment');
    if (a.status !== 'COMPLETE') {
      return `<div class="empty">No completed work-evidence assessment yet (${esc(a.status || 'unknown')}${a.reason ? `: ${esc(a.reason)}` : ''}). I will not infer personal traits from nothing.</div>` +
        actions([{ act: 'assessment-refresh', label: 'Refresh assessment' }]);
    }
    const s = a.summary || {};
    const visible = (a.items || []).filter((i) => !['DELETED', 'REJECTED'].includes(i.status));
    const renderItem = (i) => {
      const evidence = (i.evidence || []).map((e) => `${e.source}${e.detail ? ` — ${e.detail}` : ''}`).join('\n');
      const buttons = ['ACTIVE', 'STALE'].includes(i.status)
        ? actions([
            { act: 'assessment-accept', label: 'Accept', arg: i.id },
            { act: 'assessment-correct', label: 'Correct', arg: i.id },
            { act: 'assessment-reject', label: 'Reject', arg: i.id },
            { act: 'assessment-delete', label: 'Delete', arg: i.id },
          ])
        : `<div class="meta">Status: ${esc(i.status)}${i.correction?.at ? ` · ${new Date(i.correction.at).toLocaleString()}` : ''}</div>`;
      return `<div class="assessment-item">
        <div><span class="pri ${i.color === 'RED' ? 'HIGH' : ''}">${esc(i.color)}</span>${esc(i.kind)} · ${esc(i.title)}</div>
        <div class="finding">${esc(i.finding || '')}</div>
        ${i.why_it_matters ? `<div class="detail">Why: ${esc(i.why_it_matters)}</div>` : ''}
        ${i.proposed_action ? `<div class="detail">Next: ${esc(i.proposed_action)}</div>` : ''}
        <div class="detail">Confidence ${Math.round((i.confidence || 0) * 100)}% · ${esc(i.freshness?.stale ? 'stale evidence' : 'current evidence')} · observed ${esc(i.observed_at || 'unknown')}\n${esc(evidence)}</div>
        ${buttons}
      </div>`;
    };
    const groups = [
      ['Strengths', 'strength'], ['Risks', 'risk'], ['Observed work patterns (hypotheses)', 'habit'], ['Recommendations', 'recommendation'],
    ].map(([label, kind]) => {
      const items = visible.filter((i) => i.kind === kind).map(renderItem).join('');
      return items ? `<div class="group"><h3>${esc(label)}</h3>${items}</div>` : '';
    }).join('');
    const r = [
      group('Work-evidence assessment', [
        row('Revision', `${a.revision || 1} · registry ${a.registry_generated_at ? new Date(a.registry_generated_at).toLocaleString() : '—'}`, true),
        row('R/Y/G', `${s.red || 0} red · ${s.yellow || 0} yellow · ${s.green || 0} green`, undefined),
        row('Basis', `${a.evidence_basis?.projects || 0} projects · ${a.evidence_basis?.readable_git_repositories || 0} readable Git repos`, true),
        row('Policy', 'Work evidence only · no personal traits · no execution authority', true),
      ]),
      groups,
      actions([{ act: 'assessment-refresh', label: 'Refresh assessment' }]),
    ];
    return r.join('');
  },

  async model() {
    const p = await jget('/api/model/profile');
    if (p.status !== 'AVAILABLE') {
      return `<div class="empty">No current model profile (${esc(p.status || 'not ready')}${p.reason ? `: ${esc(p.reason)}` : ''}). I will not assume a model, runtime, license, or account access.</div>` +
        actions([{ act: 'model-refresh', label: 'Discover model routes' }]);
    }
    const rec = p.recommendation || {};
    const licenseText = (r) => {
      const l = r.license || {};
      return `${l.name || 'unknown'} · commercial: ${l.commercial_use || 'UNKNOWN'}${l.requires_acknowledgement ? ' · acknowledgement required' : ''}`;
    };
    const routeHtml = (r) => {
      const missing = r.can_activate ? '' : `<div class="detail">Not runnable: ${esc(r.status || 'unknown')}${r.notes ? ` — ${esc(r.notes)}` : ''}</div>`;
      const files = [
        r.runtime?.path ? `runtime <code>${esc(r.runtime.path)}</code>` : null,
        r.model?.path ? `model <code>${esc(r.model.path)}</code> (${r.model.bytes || '?'} bytes)` : null,
        r.template?.path ? `template <code>${esc(r.template.path)}</code>` : null,
        r.tokenizer?.path ? `tokenizer <code>${esc(r.tokenizer.path)}</code>` : null,
      ].filter(Boolean).join('<br>');
      const verify = actions([
        ...(r.can_activate && r.route_id ? [{ act: 'model-select', label: p.selected_route?.route_id === r.route_id ? 'Reselect route' : 'Use this route', arg: r.route_id }] : []),
        { act: 'model-verify', label: 'Verify files', arg: r.route_id },
      ]);
      return `<div class="assessment-item">
        <div><span class="pri ${r.can_activate ? '' : 'HIGH'}">${esc(r.status || 'UNKNOWN')}</span>${esc(r.label || r.route_id)} · ${esc(r.provider || '')}</div>
        <div class="detail">License: ${esc(licenseText(r))}</div>
        <div class="detail">Resource fit: ${esc(r.resource_fit?.fit || 'UNKNOWN')} · verification: ${esc(r.verification?.status || 'UNKNOWN')}</div>
        <div class="detail">${files || 'No files detected.'}</div>
        ${missing}
        ${verify}
      </div>`;
    };
    const routes = (p.routes || []).map(routeHtml).join('');
    const candidates = (p.candidate_models || []).slice(0, 6).map((m) => `<li>${esc(m.family)} <span class="meta">${m.bytes || '?'} bytes · ${esc(m.license || 'unknown license')} · ${esc(m.status)}</span></li>`).join('');
    const external = (p.external_candidates || []).map((c) => `<li>${esc(c.label)} <span class="meta">${esc(c.status)} · ${esc(c.reason)} · presence is not access</span></li>`).join('');
    const selected = p.selected_route
      ? `<div class="group"><h3>Selected route</h3>${row('Route', esc(p.selected_route.label || p.selected_route.route_id), true)}${row('Status', esc(p.selected_route.status), ['RESTART_REQUIRED', 'APPLIED_THIS_PROCESS'].includes(p.selected_route.status))}${row('Note', esc(p.selected_route.reason || ''))}</div>`
      : `<div class="group"><h3>Selected route</h3><p class="commission-copy dim">No route selected. Nothing will be switched automatically.</p></div>`;
    return [
      group('Model / route profile', [
        row('Revision', `${p.revision || 1} · ${p.generated_at ? new Date(p.generated_at).toLocaleString() : '—'}`, true),
        row('CPU / RAM', `${esc(p.hardware?.cpu_model || 'unknown')} · ${p.hardware?.ram_gb || '?'} GB`, undefined),
        row('GPU', esc((p.hardware?.gpus || []).join(' · ') || 'not detected'), undefined),
        row('Policy', 'Detected assets only · no download · no credential read · selection is not installation', true),
      ]),
      group('Recommendation', [
        row('Route', esc(rec.label || 'none'), !!rec.route_id),
        row('Why', esc(rec.why || '—')),
        ...(rec.caveats || []).map((c) => row('Caveat', esc(c))),
        row('Fallback', esc(p.fallback?.status || 'unknown'), p.fallback?.status === 'CONFIGURED_NOT_LIVE_TESTED' ? undefined : true),
      ]),
      selected,
      `<div class="group"><h3>Detected local routes</h3>${routes || '<div class="empty">No local routes detected.</div>'}</div>`,
      candidates ? `<div class="group"><h3>Discovered model files (not wired)</h3><ul class="commission-list">${candidates}</ul><p class="commission-copy dim">Discovery only. Cipher did not load, download, hash, or modify these files.</p></div>` : '',
      external ? `<div class="group"><h3>External candidates</h3><ul class="commission-list">${external}</ul><p class="commission-copy dim">A tool or key name is not proof of access. No adapter or network test exists yet.</p></div>` : '',
      `<p class="commission-copy dim">Selecting a route stores a local preference and requires a restart. Verify files before relying on a hash. License summaries are evidence pointers, not legal advice.</p>`,
      actions([{ act: 'model-refresh', label: 'Refresh model discovery' }]),
    ].join('');
  },

  async cyber() {
    const s = await jget('/api/cyber-sop');
    if (!s.available) {
      return `<div class="empty">Cyber SOP Harness source is not present here (${esc(s.reason || s.status || 'not found')}). No harness execution or external-target capability is available through me.</div>` +
        `<p class="commission-copy dim">External target execution: DISABLED.</p>` +
        actions([{ act: 'cyber-refresh', label: 'Re-check source' }]);
    }
    const tests = s.tests || {};
    const blocker = tests.blocker || {};
    const skills = (s.inventory?.skills || []).map((x) => `<li>${esc(x.title)} <span class="meta">${esc(x.id)}</span></li>`).join('');
    const testRows = [
      row('Phase 2', tests.phase2 ? `${tests.phase2.passed}/${tests.phase2.total} passed` : 'not recorded', tests.phase2?.passed === tests.phase2?.total),
      row('Phase 3', tests.phase3 ? `${tests.phase3.passed}/${tests.phase3.total} passed · ${tests.phase3.not_executed || 0} not executed` : 'not recorded', tests.phase3?.not_executed === 0 ? true : undefined),
      row('Verdict', esc(s.tests_status || 'not run'), s.tests_status?.startsWith('PARTIAL') ? undefined : true),
    ];
    if (blocker.class) testRows.push(row('Blocker', `${esc(blocker.class)} — ${esc(blocker.detail || '')}`));
    return [
      group('Cyber SOP Harness — inspection only', [
        row('Source', `<code>${esc(s.source?.root || '')}</code>`, true),
        row('License', esc(s.source?.license?.spdx || 'unknown'), s.source?.license?.verified === true),
        row('Revision', esc(s.source?.git?.head || 'unknown'), !!s.source?.git?.head),
        row('Worktree', s.source?.git?.dirty === null ? 'unknown' : (s.source.git.dirty ? 'dirty' : 'clean'), s.source?.git?.dirty === false),
        row('Skills / schemas', `${s.inventory?.skill_count || 0} / ${s.inventory?.schema_count || 0}`, undefined),
      ]),
      `<div class="group"><h3>Test evidence (this home)</h3>${testRows.join('')}<p class="commission-copy dim">Recorded by local operator verification. A partial run is reported as partial; no full harness acceptance is claimed.</p></div>`,
      `<div class="group"><h3>Adapter boundary</h3>${[
        row('Mode', esc(s.adapter?.mode || 'unknown'), true),
        row('SOP execution', esc(s.adapter?.sop_execution || 'unknown'), false),
        row('Tool dispatch', esc(s.adapter?.tool_dispatch || 'unknown'), false),
        row('External targets', esc(s.adapter?.external_target_execution || 'unknown'), false),
        row('Network', esc(s.adapter?.network || 'unknown'), false),
      ].join('')}<p class="commission-copy dim">${esc((s.adapter?.live_requires || []).join(' · '))}</p></div>`,
      `<div class="group"><h3>Disclosed skills</h3>${skills ? `<ul class="commission-list">${skills}</ul>` : '<div class="empty">No skills discovered.</div>'}</div>`,
      `<p class="commission-copy dim">No cybersecurity certification or DoD readiness is claimed. This adapter does not execute a SOP, dispatch a tool, contact a target, or read harness runtime secrets.</p>`,
      actions([{ act: 'cyber-refresh', label: 'Re-check source' }]),
    ].join('');
  },

  async letter() {
    const s = await jget('/api/edition/letter');
    if (!s.eligible) {
      const why = s.reason === 'LETTER_PENDING_OPERATOR_APPROVAL'
        ? 'The personal letter is preserved byte-for-byte, but its final wording is PENDING_OPERATOR_APPROVAL. It will not display or leave Cipher until the operator signs off.'
        : (s.reason || 'The approved private letter is not available yet.');
      return `<div class="empty">${esc(why)}</div><div class="group"><h3>Gate</h3>${[
        row('Edition', esc(s.edition || 'operator'), s.edition === 'barry'),
        row('Approval', esc(s.approval_status || 'not recorded'), s.approval_status === 'OPERATOR_APPROVED'),
        row('Assessment', esc(s.assessment?.assessment_status || 'not complete'), s.assessment?.complete === true),
        row('Projects assessed', String(s.assessment?.projects || 0), (s.assessment?.projects || 0) > 0),
        row('Recommendations', String(s.assessment?.recommendations || 0), (s.assessment?.recommendations || 0) > 0),
        row('Private wording', s.wording_preserved ? 'preserved byte-for-byte' : 'unverified', s.wording_preserved === true),
      ].join('')}</div>`;
    }
    return `<div class="group"><h3>Private approved letter</h3>
      <p class="commission-copy">The approved letter is ready. I am showing the gate only. Open it when you choose; it is not stored in chat or memory.</p>
      ${row('Edition', 'private Barry edition', true)}
      ${row('Approval', esc(s.approval_status || 'approved'), true)}
      ${row('Assessment', `complete · revision ${s.assessment?.assessment_revision || s.assessment?.revision || 'current'}`, true)}
      ${row('Wording', 'preserved byte-for-byte', true)}
      ${actions([{ act: 'letter-read', label: 'Open the approved letter' }])}
    </div>`;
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
function bindPanelActions(surface) {
  const body = $('#panel-body');
  body.querySelectorAll('.act').forEach((b) =>
    b.addEventListener('click', () => onPanelAction(surface, b.dataset.act, b.dataset.arg, b)),
  );
}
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
    bindPanelActions(name);
  } catch (error) {
    // A PANEL THAT FAILED MUST NAME THE ROUTE IT COULD NOT READ. The shared
    // client carries the route on the error; a failure that carries none is
    // named as what it is, without inventing a route.
    const route = error && error.route ? String(error.route) : null;
    body.innerHTML = route
      ? '<div class="empty">Could not read ' + esc(route) + ' - ' + esc(paneReason(error)) + '. The ' + esc(name) + ' panel shows nothing it could not read.</div>'
      : '<div class="empty">Could not load ' + esc(name) + ' - ' + esc(paneReason(error)) + '.</div>';
  }
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function waitForCommission(timeoutMs = 180000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const s = await jget('/api/commission');
    if (s.status === 'complete') return s;
    if (s.status === 'failed') throw new Error(s.error || 'commission failed');
    await sleep(1200);
  }
  throw new Error('commission timed out');
}

function projectDetailHtml(d) {
  if (!d.ok) return `<div class="empty">${esc(d.error || 'Project not found')}</div>`;
  const p = d.project;
  const git = p.git?.repo
    ? `${p.git.branch || 'detached'} · ${p.git.dirty ? 'dirty' : 'clean'} · HEAD ${p.git.head || 'unknown'}${p.git.ahead ? ` · ${p.git.ahead} ahead` : ''}`
    : 'not a Git repository';
  const rows = [];
  rows.push(group(p.name, [
    row('Path', `<code>${esc(p.path)}</code>`),
    row('Type', esc(p.type || 'project')),
    row('Tech', (p.techs || []).map(esc).join(', ') || '—'),
    row('Build', (p.build_systems || []).map(esc).join(', ') || '—'),
    row('Git', git),
    row('Last commit', p.last_commit_subject ? `${esc(p.last_commit_subject)}${p.last_commit_at ? ` · ${esc(p.last_commit_at)}` : ''}` : '—'),
    row('Evidence', p.provenance?.observed_at ? `observed ${esc(p.provenance.observed_at)}` : '—', true),
  ]));
  if (p.readme?.excerpt) rows.push(`<div class="group"><h3>README excerpt</h3><div class="item"><pre class="scratch-note">${esc(p.readme.excerpt.slice(0, 2200))}</pre></div></div>`);
  if (d.suggestions?.length) rows.push(`<div class="group"><h3>Findings</h3>${d.suggestions.map((s) => `<div class="suggestion"><div><span class="pri ${esc(s.priority)}">${esc(s.priority)}</span>${esc(s.title)}</div><div class="finding">${esc(s.finding)}</div></div>`).join('')}</div>`);
  rows.push(actions([{ act: 'back-projects', label: 'Back to projects' }]));
  return rows.join('');
}

async function showProjectDetail(path) {
  const d = await jget(`/api/projects/detail?q=${encodeURIComponent(path)}`);
  $('#panel-title').textContent = d.ok ? d.project.name : 'project';
  $('#panel-body').innerHTML = projectDetailHtml(d);
  bindPanelActions('projects');
}

async function onPanelAction(surface, act, arg, btn) {
  const body = $('#panel-body');
  if (surface === 'letter' && act === 'letter-read') {
    btn.disabled = true;
    btn.textContent = 'opening…';
    const out = await jpost('/api/edition/letter/read', {});
    if (!out.ok) {
      btn.disabled = false;
      btn.textContent = 'Open the approved letter';
      body.insertAdjacentHTML('afterbegin', `<div class="empty">The letter remains gated: ${esc(out.error || 'not eligible')}.</div>`);
      return;
    }
    $('#panel-title').textContent = 'A letter from Nomad';
    body.innerHTML = `<div class="group"><h3>Private letter</h3><pre class="scratch-note">${esc(out.content)}</pre><div class="meta">Preserved byte-for-byte · ${esc(out.bytes)} bytes · ${esc(out.sha256)}</div>${actions([{ act: 'letter-read', label: 'Read again' }])}</div>`;
    bindPanelActions('letter');
    return;
  }
  if (surface === 'cyber' && act === 'cyber-refresh') {
    btn.disabled = true;
    btn.textContent = 'checking…';
    try { await fetchJson('/api/cyber-sop?fresh=1', {}, 20000); } catch { /* the panel will show the cached truth */ }
    await openSurface('cyber');
    return;
  }
  if (surface === 'model') {
    if (act === 'model-refresh') {
      btn.disabled = true;
      btn.textContent = 'discovering…';
      const out = await jpost('/api/model/refresh', {}, 90000);
      if (!out.ok) say('cipher', `Model discovery failed: ${out.error || 'unknown reason'}. Nothing was installed or switched.`, 'blocked');
      else say('cipher', 'Model discovery refreshed. Presence is still not a running claim, and nothing was installed or switched.');
      await openSurface('model');
      return;
    }
    if (act === 'model-select') {
      if (!window.confirm('Save this model route? Nothing will be installed or downloaded. License eligibility is your decision; restricted licenses require acknowledgement. The route is applied at the next restart.')) return;
      // No client deadline: this call runs the identity gate, whose deadline
      // is size-aware and lives in src/models/artifact-identity.mjs. A shorter
      // client bound would report a failure for a verification that completes.
      const out = await jpost('/api/model/select', { route_id: arg, confirm: true, acknowledge_license: true }, 0);
      if (!out.ok) {
        btn.disabled = false;
        say('cipher', `I did not select that route: ${out.error || 'unknown reason'}${out.detail ? ` — ${out.detail}` : ''}. Nothing was switched.`, 'blocked');
        return;
      }
      say('cipher', 'Route preference saved. Restart Cipher to apply it; I did not install, download, or switch anything live.');
      await openSurface('model');
      return;
    }
    if (act === 'model-verify') {
      if (!window.confirm('Hash the detected runtime/model/template/tokenizer files now? This reads the files; a multi-gigabyte model can take minutes. It does not install or load the model.')) return;
      btn.disabled = true;
      btn.textContent = 'verifying…';
      // No client deadline here either: the gate's own deadline governs, so a
      // long digest cannot be reported as a failure while the server finishes.
      const out = await jpost('/api/model/verify', { route_id: arg, confirm: true }, 0);
      if (!out.ok) say('cipher', `Verification failed: ${out.error || 'unknown reason'}${out.detail ? ` — ${out.detail}` : ''}.`, 'blocked');
      else say('cipher', 'File hashes recorded. Pinned hashes were compared; no model was loaded or installed.');
      await openSurface('model');
      return;
    }
  }
  if (surface === 'assessment') {
    if (act === 'assessment-refresh') {
      btn.disabled = true;
      btn.textContent = 'refreshing…';
      const out = await jpost('/api/assessment/refresh', {});
      if (!out.ok) say('cipher', `Assessment refresh failed: ${out.error || 'unknown reason'}. Nothing was granted or changed.`, 'blocked');
      await openSurface('assessment');
      return;
    }
    if (act === 'assessment-accept' || act === 'assessment-reject' || act === 'assessment-correct' || act === 'assessment-delete') {
      const action = act.slice('assessment-'.length);
      let corrected = null;
      if (action === 'correct') {
        corrected = window.prompt('What should this observation say instead?');
        if (!corrected || corrected.trim().length < 2) return;
      }
      if (action === 'delete' && !window.confirm('Delete this assessment item? Its evidence reference will be removed from the active assessment.')) return;
      btn.disabled = true;
      const out = await jpost('/api/assessment/action', {
        id: arg,
        action,
        corrected_finding: corrected,
      });
      if (!out.ok) {
        say('cipher', `Assessment correction failed: ${out.error || 'unknown reason'}. Nothing was granted.`, 'blocked');
        btn.disabled = false;
      } else {
        await openSurface('assessment');
      }
      return;
    }
  }
  if (act === 'refresh') {
    btn.disabled = true;
    btn.textContent = 'scanning…';
    try {
      await jpost('/api/commission/refresh', {});
      await waitForCommission();
      await openSurface(surface);
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Refresh discovery';
      body.insertAdjacentHTML('afterbegin', `<div class="empty">Refresh failed: ${esc(e.message || e)}</div>`);
    }
    return;
  }
  if (act === 'briefing') {
    const r = await jget('/api/commission/briefing');
    if (r.briefing) {
      $('#commission').hidden = false;
      renderBriefing(r.briefing);
    }
    return;
  }
  if (act === 'back-projects') {
    await openSurface('projects');
    return;
  }
  if (act === 'project') {
    await showProjectDetail(arg);
    return;
  }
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
    if (btn.dataset.send === '1' && !sending) {
      $('#compose').requestSubmit();
    } else {
      $('#input').focus();
    }
  });
}

async function loadHistory() {
  try {
    const r = await jget('/api/chat/history?limit=20');
    for (const t of r.turns || []) {
      if (t.operator) say('operator', t.operator);
      const traceEl = buildExecutionTracePanel(t.execution_trace);
      if (traceEl) $('#log').append(traceEl);
      if (t.reply) {
        const el = say('cipher', t.reply);
        // The mark travelled with the turn, so it is still here after a
        // reload. A turn recorded before marks existed simply has none.
        const markEl = buildMark(t.mark);
        if (markEl) el.after(markEl);
      }
    }
  } catch { /* an empty history is not an error */ }
}

/* --------------------------------------------------------------- senses */
let micBusy = false;
let micTicker = null;

function micReset() {
  micBusy = false;
  if (micTicker) { clearInterval(micTicker); micTicker = null; }
  const mic = $('#mic');
  mic.dataset.active = '0';
  mic.setAttribute('aria-pressed', 'false');
  mic.title = 'Push to talk';
}

$('#mic').addEventListener('click', async () => {
  if (micBusy) {
    // Second press: stop capture/transcription instead of waiting out the clip.
    $('#mic').title = 'Stopping…';
    await jpost('/api/audio/cancel');
    return;
  }
  micBusy = true;
  const started = Date.now();
  const mic = $('#mic');
  mic.dataset.active = '1';
  mic.setAttribute('aria-pressed', 'true');
  mic.title = 'Stop listening';
  setState('listening', 'recording — press the mic again to stop and transcribe');
  micTicker = setInterval(() => {
    if (!micBusy) return;
    setState('listening', `recording ${Math.floor((Date.now() - started) / 1000)}s — press the mic to stop`);
  }, 500);

  let res = {};
  try {
    const out = await jpost('/api/audio/listen', {}, 120000);
    res = out.result || (out.ok === false ? { ok: false, error: out.error, detail: out.detail } : {});
  } catch {
    res = { ok: false, error: 'SERVER_UNREACHABLE' };
  }
  micReset();

  if (res.ok && res.transcript) {
    say('cipher', `I heard: “${res.transcript}”`);
    $('#input').value = res.transcript;
    $('#compose').requestSubmit();
    return;
  }
  if (res.error === 'CANCELLED') {
    setState('curious', 'stopped listening');
    say('cipher', 'Stopped listening. Nothing was sent.');
    return;
  }

  setState('concerned');
  const level = res.audio_level || null;
  const hints = {
    AUDIO_OFF: 'My ears are off. Set audio mode to PUSH_TO_TALK before using the microphone.',
    WHISPER_MODEL_NOT_FOUND: 'No local speech model is installed, so I cannot transcribe speech yet.',
    STT_BACKEND_NOT_FOUND: 'No local speech-to-text runtime is available. I need whisper-cli or an ffmpeg build with the whisper filter.',
    NO_CAPTURE_DEVICE: 'I could not find a microphone to open.',
    CAPTURE_FAILED: 'The microphone could not record.',
    NO_TRANSCRIPT: level?.near_silence
      ? 'The microphone captured near-silence, so I could not hear words. Check the mic gain/privacy or speak closer to the mic.'
      : 'I recorded audio but could not make out words. Try again, closer to the microphone.',
    STT_TIMEOUT: 'Local transcription took too long and was stopped.',
    SERVER_UNREACHABLE: "I couldn't reach my own server. Am I still running?",
  };
  const hint = hints[res.error] || `My ears failed (${res.error || 'unknown error'}).`;
  say('cipher', hint, 'blocked');
  if (res.detail) say('system', String(res.detail).slice(0, 220));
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

/* --------------------------------------------------- first-run commissioning */
let commissionTimer = null;

function briefingHtml(b) {
  const counts = b.counts || {};
  const recent = (b.recent_projects || []).slice(0, 4).map((p) => `<li>${esc(p.name)} <span class="meta">${esc(p.type || 'project')} · ${esc(p.branch || 'no branch')} · ${p.dirty ? 'dirty' : 'clean'}${p.ahead ? ` · ${p.ahead} ahead` : ''}</span></li>`).join('');
  const suggestions = (b.top_suggestions || []).slice(0, 5).map((s) => `<li><span class="pri ${esc(s.priority)}">${esc(s.priority)}</span>${esc(s.title)}<span class="meta">${esc(s.finding)}</span></li>`).join('');
  const a = b.assessment || {};
  const aSummary = a.summary || {};
  const aItems = [
    ...(a.strengths || []).map((i) => `<li><span class="pri">GREEN</span>${esc(i.title)}<span class="meta">${esc(i.finding)}</span></li>`),
    ...(a.risks || []).slice(0, 3).map((i) => `<li><span class="pri HIGH">${esc(i.color || 'RED')}</span>${esc(i.title)}<span class="meta">${esc(i.finding)}</span></li>`),
    ...(a.habits || []).slice(0, 2).map((i) => `<li><span class="pri">YELLOW</span>${esc(i.title)}<span class="meta">${esc(i.finding)}</span></li>`),
    ...(a.recommendations || []).slice(0, 2).map((i) => `<li><span class="pri">NEXT</span>${esc(i.title)}<span class="meta">${esc(i.proposed_action || i.finding)}</span></li>`),
  ].join('');
  const assessmentBlock = a.available
    ? `<h3>How I work with you</h3><div class="commission-counts"><span><strong>${aSummary.green || 0}</strong> green</span><span><strong>${aSummary.yellow || 0}</strong> yellow</span><span><strong>${aSummary.red || 0}</strong> red</span></div><ul class="commission-list">${aItems}</ul><p class="commission-copy dim">This assessment uses work evidence only (projects, tools, accepted test receipts). It makes no personal-trait claims and grants no authority. You can accept, correct, reject or delete each item.</p>`
    : `<h3>How I work with you</h3><p class="commission-copy dim">The evidence assessment is not complete yet (${esc(a.status || 'not ready')}${a.reason ? `: ${esc(a.reason)}` : ''}). I will not infer personal traits without evidence.</p>`;
  const model = b.model || {};
  const modelRec = model.recommendation || {};
  const modelRoutes = (model.routes || []).map((r) => `<li>${esc(r.label)} <span class="meta">${esc(r.status)} · ${esc(r.license?.name || 'unknown license')} · fit ${esc(r.resource_fit || 'unknown')}${r.can_activate ? '' : ' · not runnable'}</span></li>`).join('');
  const modelBlock = model.available
    ? `<h3>Model setup</h3><p class="commission-copy">${modelRec.route_id ? `Recommended: ${esc(modelRec.label)}. ${esc(modelRec.why || '')}` : `No runnable local model route. ${esc(modelRec.why || '')}`}</p>${modelRoutes ? `<ul class="commission-list">${modelRoutes}</ul>` : ''}<p class="commission-copy dim">Detected assets only. No model was downloaded, purchased, or treated as access. Selection is explicit and applies at the next restart; the provider gate verifies hashes at load.</p>`
    : `<h3>Model setup</h3><p class="commission-copy dim">No model profile yet (${esc(model.status || 'not ready')}${model.reason ? `: ${esc(model.reason)}` : ''}). No model, runtime, license, or account access is assumed.</p>`;
  const gaps = [];
  if (!counts.projects) gaps.push('No projects were found under the authorized roots. The work-evidence assessment cannot be completed from nothing, so Nomad\'s letter stays queued.');
  else if (!counts.repositories) gaps.push('No readable Git repositories were found. The assessment is limited and may remain incomplete until Git access is available.');
  if (!a.available) gaps.push(`Work assessment is not complete (${a.status || 'unknown'}${a.reason ? `: ${a.reason}` : ''}). I will not infer personal traits or show the letter early.`);
  if (!model.available || !modelRec.route_id) gaps.push('No runnable local model route is available. Deterministic tools still work; Cipher will not download a model or assume account access.');
  else if (!model.selected_route) gaps.push('No model route is selected. Cipher will not switch models automatically; choose one in Model setup if you want model-backed answers.');
  const cyber = b.cyber_sop || {};
  const cyberBlock = cyber.available
    ? `<h3>Cyber SOP Harness</h3><p class="commission-copy">MIT source at ${esc(cyber.source?.head || 'unknown revision')}; tests: ${esc(cyber.tests_status || 'not run')}. My adapter is inspection-only: SOP execution, tool dispatch and external-target operations are disabled.</p>`
    : `<h3>Cyber SOP Harness</h3><p class="commission-copy dim">Not checked or not present (${esc(cyber.status || 'unknown')}). No harness execution or external-target capability is assumed.</p>`;
  return `
    <h3>${esc(b.headline || 'Initial workstation survey complete.')}</h3>
    <div class="commission-counts">
      <span><strong>${counts.projects || 0}</strong> projects</span>
      <span><strong>${counts.repositories || 0}</strong> repositories</span>
      <span><strong>${counts.dirty || 0}</strong> dirty</span>
      <span><strong>${counts.suggestions || 0}</strong> findings</span>
    </div>
    ${suggestions ? `<h3>Things I noticed</h3><ul class="commission-list">${suggestions}</ul>` : ''}
    ${assessmentBlock}
    ${modelBlock}
    ${cyberBlock}
    ${gaps.length ? `<h3>What is still missing</h3><ul class="commission-list">${gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
    ${recent ? `<h3>Recently active</h3><ul class="commission-list">${recent}</ul>` : ''}
    <p class="commission-copy dim">No project was modified or claimed. Everything above is grounded in local discovery evidence observed at ${esc(b.grounding?.registry_generated_at || 'the scan time')}.</p>
    <div class="commission-actions commission-dismiss">
      <button data-commission="projects" class="commission-primary">Review projects</button>
      <button data-commission="suggestions">Show suggestions</button>
      <button data-commission="assessment">Review assessment</button>
      <button data-commission="model">Review model setup</button>
      <button data-commission="cyber">Review Cyber SOP</button>
      <button data-commission="close">Close</button>
    </div>`;
}

async function refreshLetterEntry() {
  try {
    const s = await jget('/api/edition/letter');
    const button = $('#letter-surface');
    if (button) button.hidden = !s.eligible;
    return s;
  } catch { return null; }
}

function renderBriefing(b) {
  const box = $('#commission-briefing');
  $('#commission-title').textContent = "I've looked around this workstation.";
  const kicker = document.querySelector('#commission .commission-kicker');
  if (kicker) kicker.textContent = 'first run · survey complete';
  document.querySelectorAll('#commission .commission-card > .commission-copy').forEach((el) => { el.hidden = true; });
  box.innerHTML = briefingHtml(b || {});
  box.hidden = false;
  $('#commission-recommended').hidden = true;
  $('#commission-customize').hidden = true;
  $('#commission-start').hidden = true;
  $('#commission-roots-wrap').hidden = true;
  $('#commission-progress').hidden = true;
  $('#commission-error').hidden = true;
  box.querySelectorAll('[data-commission]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const what = btn.dataset.commission;
      if (what === 'close') {
        $('#commission').hidden = true;
        localStorage.setItem('cipher_commission_briefed', '1');
      } else {
        $('#commission').hidden = true;
        localStorage.setItem('cipher_commission_briefed', '1');
        openSurface(what);
      }
    }),
  );
  if (!sessionStorage.getItem('cipher_brief_spoken')) {
    sessionStorage.setItem('cipher_brief_spoken', '1');
    say('cipher', `${b.headline || 'Survey complete.'} Ask me what I found, which projects need attention, or what I noticed.`);
  }
  refreshLetterEntry().then((s) => {
    if (!s?.eligible) return;
    const actions = box.querySelector('.commission-dismiss');
    if (!actions) return;
    const button = document.createElement('button');
    button.textContent = "Read Nomad's letter";
    button.addEventListener('click', () => {
      $('#commission').hidden = true;
      localStorage.setItem('cipher_commission_briefed', '1');
      openSurface('letter');
    });
    const close = actions.querySelector('[data-commission="close"]');
    actions.insertBefore(button, close || null);
  });
}

function commissionProgress(status) {
  const phase = status?.progress?.phase || 'starting';
  const dirs = status?.progress?.directories_scanned || 0;
  const found = status?.progress?.projects_found || 0;
  $('#commission-progress').hidden = false;
  $('#commission-progress-text').textContent = phase === 'stage_a'
    ? 'Surveying the workstation and tools…'
    : phase === 'complete'
      ? `Complete: ${found} projects found.`
      : `Grounding projects… ${dirs} directories scanned, ${found} projects found.`;
  const width = phase === 'stage_a' ? 18 : phase === 'complete' ? 100 : Math.min(92, 25 + dirs * 2);
  $('#commission-bar').style.width = `${width}%`;
}

async function startCommission(roots = []) {
  $('#commission-error').hidden = true;
  $('#commission-recommended').hidden = true;
  $('#commission-customize').hidden = true;
  $('#commission-start').hidden = true;
  $('#commission-roots-wrap').hidden = true;
  $('#commission-progress').hidden = false;
  commissionProgress({ progress: { phase: 'stage_a' } });
  try {
    await jpost('/api/commission/start', { consent: true, roots });
    pollCommissionUi();
  } catch (e) {
    $('#commission-progress').hidden = true;
    $('#commission-error').hidden = false;
    $('#commission-error').textContent = `I could not start the survey: ${e.message || e}`;
    $('#commission-recommended').hidden = false;
    $('#commission-customize').hidden = false;
  }
}

async function pollCommissionUi() {
  if (commissionTimer) return;
  commissionTimer = setInterval(async () => {
    try {
      const s = await jget('/api/commission');
      if (s.status === 'scanning') {
        commissionProgress(s);
        return;
      }
      clearInterval(commissionTimer);
      commissionTimer = null;
      if (s.status === 'complete' && s.briefing) {
        renderBriefing(s.briefing);
      } else if (s.status === 'failed') {
        $('#commission-progress').hidden = true;
        $('#commission-error').hidden = false;
        $('#commission-error').textContent = `The survey did not complete: ${s.error || 'unknown reason'}. Nothing was modified.`;
        $('#commission-recommended').hidden = false;
        $('#commission-customize').hidden = false;
      } else if (s.status === 'interrupted') {
        $('#commission-progress').hidden = true;
        $('#commission-error').hidden = false;
        $('#commission-error').textContent = 'A previous survey was interrupted. Start a fresh read-only survey.';
        $('#commission-recommended').hidden = false;
        $('#commission-customize').hidden = false;
      }
    } catch (e) {
      clearInterval(commissionTimer);
      commissionTimer = null;
      $('#commission-error').hidden = false;
      $('#commission-error').textContent = `I could not read survey status: ${e.message || e}`;
    }
  }, 1200);
}

async function initCommission() {
  let s;
  try { s = await jget('/api/commission'); } catch { return; }
  if (s.status === 'not_commissioned' && localStorage.getItem('cipher_discovery_deferred') === '1') return;
  if (s.status === 'not_commissioned' || s.status === 'failed' || s.status === 'interrupted') {
    $('#commission').hidden = false;
    if (s.status === 'failed') {
      $('#commission-error').hidden = false;
      $('#commission-error').textContent = `The last survey did not complete: ${s.error || 'unknown reason'}. Nothing was modified.`;
    }
    return;
  }
  if (s.status === 'scanning') {
    $('#commission').hidden = false;
    commissionProgress(s);
    pollCommissionUi();
    return;
  }
  if (s.status === 'complete' && !localStorage.getItem('cipher_commission_briefed') && s.briefing) {
    $('#commission').hidden = false;
    renderBriefing(s.briefing);
  }
}

$('#commission-recommended').addEventListener('click', () => startCommission([]));
$('#commission-later').addEventListener('click', () => {
  localStorage.setItem('cipher_discovery_deferred', '1');
  $('#commission').hidden = true;
  $('#input').focus();
});
$('#commission').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    $('#commission-later').click();
  }
  if (event.key !== 'Tab') return;
  const controls = [...$('#commission').querySelectorAll('button,input')]
    .filter(control => !control.disabled && control.getClientRects().length);
  const target = event.shiftKey ? controls.at(-1) : controls[0];
  if ((!event.shiftKey && document.activeElement === controls.at(-1)) ||
      (event.shiftKey && document.activeElement === controls[0])) {
    event.preventDefault(); target?.focus();
  }
});
window.addEventListener('cipher-open-discovery', () => {
  closeDeck();
  $('#commission').hidden = false;
  $('#commission-recommended').focus();
});
$('#commission-customize').addEventListener('click', () => {
  $('#commission-roots-wrap').hidden = false;
  $('#commission-start').hidden = false;
  $('#commission-customize').hidden = true;
  $('#commission-roots').focus();
});
$('#commission-start').addEventListener('click', () => {
  const roots = $('#commission-roots').value.split(';').map((s) => s.trim()).filter(Boolean);
  startCommission(roots);
});

/* ------------------------------------------------------------------ boot */
(async () => {
  setState('idle');
  let session = null;
  let sessionError = null;
  try {
    session = await jget('/api/session');
  } catch (error) {
    sessionError = error;
  }
  if (sessionError) {
    // A session route that could not be read says NOTHING about authentication.
    // The window must not claim a state it never read, and it must not leave a
    // pane showing the static placeholder shipped in index.html, which states a
    // fact about data that was never fetched.
    setState('concerned');
    $('#input').disabled = true;
    $('#send').disabled = true;
    for (const id of ['ctx-body', 'mem-body', 'task-body', 'ws-body', 'tools-body', 'auth-body']) {
      paneUnreadable('#' + id, '/api/session', sessionError);
    }
    say('cipher', 'Could not read /api/session - ' + paneReason(sessionError) + '. This window cannot tell whether it is authenticated, so it has not opened your workspace and no pane was loaded.');
    return;
  }
  if (!session.authenticated || session.role !== 'operator') {
    setState('concerned');
    $('#input').disabled = true;
    $('#send').disabled = true;
    say('cipher', 'This window is not authenticated. Open Cipher from the desktop application to connect to your private workspace.');
    return;
  }
  connect();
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
  await loadHistory();
  await initCommission();
  await refreshLetterEntry();
  setInterval(refreshPanels, 20000);
  if ($('#commission').hidden) $('#input').focus();
  else $('#commission-recommended').focus();
})();

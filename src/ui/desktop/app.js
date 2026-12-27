// 01 LOCAL - the chat: transcript, composer, engine card and turn rail.
//
// Reads only same-origin /api routes. The engine card is a READER of
// /api/engine: it never infers a verdict from a transport string, and a probe
// that did not answer is UNREACHABLE rather than not-ready.

// MARKDOWN in the transcript: model replies are rendered (headings, lists,
// code, bold, links) by a DOM-building renderer that never uses innerHTML.
import { renderMarkdownInto, hasMarkdown } from './markdown.js';
import { parseSlash, slashCandidates, SLASH_COMMANDS } from './slash.js';
import { reasoningFromTurn, reasoningFromBody, cloudReasoning, headerInfo, stateText, noSummaryLine, foldOnFinish, logAtEnd, evidenceLine, failureLine, volumeLine, contextMeterLine, deliveryLines, cloudTurnFromMission, normaliseTurnEvidence, usageLine, delegationLine, guardRefusalsLine } from './reasoning.js';

const $ = (id) => document.getElementById(id);
const RAIL = { idle: 'st-idle', working: 'st-work', thinking: 'st-think', done: 'st-done', error: 'st-error' };
// A CANCELLED TURN IS THE OPERATOR'S OWN DECISION, NOT AN ERROR. The close
// receipt still says failure: CANCELLED; the rail returns to idle.
function cancelledTurnBody(body) {
  const f = body && body.failure;
  if (!f) return false;
  const kind = typeof f === 'string' ? f : String(f.kind || f.code || '');
  return kind.trim().toUpperCase() === 'CANCELLED';
}
function closedTurnState(body) {
  if (!body || !body.failure) return 'done';
  return cancelledTurnBody(body) ? 'idle' : 'error';
}
// THE FACE OPENS IN THE MODE THE DAEMON AND THE TERMINAL DEFAULT TO (BUILD) AND
// REMEMBERS THE OPERATOR'S CHOICE, the way the terminal persists it. D215
// shipped a TALK default here; the operator's own 2026-12-24 transcript shows
// what a tool-less default costs ("search online" answered from general
// knowledge). The choice stays one click away and the hint always says what
// the mode permits.
const MODE_KEY = 'cipher.face.mode';
const MODE_VALUES = ['talk', 'plan', 'build'];
function initialMode() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const saved = String(localStorage.getItem(MODE_KEY) || '').trim().toLowerCase();
      if (MODE_VALUES.includes(saved)) return saved;
    }
  } catch { /* no storage: the default stands */ }
  return 'build';
}
const state = { csrf: null, mode: initialMode(), sending: false, turn: { live: false, phase: null, outcome: null }, thinking: { read: false, enabled: null, available: null } };
const seam = (globalThis.window.__cipherFace = globalThis.window.__cipherFace || {});

// THE LIVE STREAMING BLOCK. The delta lane paints INTO this one block and the
// completed turn replaces it, so the transcript shows ONE exchange instead of a
// trail of fragments beside the real answer.
let liveBlock = null;
let liveBody = null;
let liveText = '';
// The reasoning-volume node of the latest turn's receipt line (/api/turn.ceiling).
let lastTurnVol = null;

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

function ageText(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return 'age not reported';
  return Math.round(ms / 1000) + ' s ago';
}

/**
 * THE ENGINE CARD, from the /api/engine projection body.
 * A body that is not the projection paints no verdict at all.
 */
export function engineCard(b) {
  if (!b || typeof b !== 'object') {
    return { badge: 'UNREACHABLE', model: 'engine not answered', detail: 'engine not answered', answered: false, tone: 'bad' };
  }
  const answered = b.reachable === true;
  const observedBuild = b.build_id_observed ? String(b.build_id_observed) : null;
  const reason = b.reason ? String(b.reason) : null;
  const engine = b.system && b.system.engine && typeof b.system.engine === 'object' ? b.system.engine : null;
  const modelName = engine && engine.model ? String(engine.model) : null;
  const loaded = Boolean(engine && engine.model_loaded === true);
  if (!answered) {
    if (b.busy === true) {
      const age = ageText(b.stale_age_ms);
      return {
        badge: 'BUSY',
        model: (modelName || 'engine not answered') + ' - observed ' + age,
        detail: [observedBuild, 'observed ' + age, reason].filter(Boolean).join(' - '),
        answered: false,
        tone: 'warn',
      };
    }
    return {
      badge: 'UNREACHABLE',
      model: 'engine not answered',
      detail: reason ? 'engine not answered - ' + reason : 'engine not answered',
      answered: false,
      tone: 'bad',
    };
  }
  if (!loaded || !modelName) {
    return { badge: 'NOT READY', model: 'no model loaded', detail: [observedBuild, reason].filter(Boolean).join(' - '), answered: true, tone: 'warn' };
  }
  if (b.ready === true) {
    return { badge: 'READY', model: modelName, detail: observedBuild || 'build not observed', answered: true, tone: 'ok' };
  }
  return { badge: 'NOT READY', model: modelName, detail: [observedBuild, reason].filter(Boolean).join(' - '), answered: true, tone: 'warn' };
}

// A long artifact name must not break mid-word. The text itself is never
// changed - the break opportunities are <wbr> elements between its own parts,
// so the element's text content is still exactly the name the engine reported.
function softBreak(node, value) {
  node.textContent = value;
  try {
    const parts = String(value).split(/(?<=[-_])/);
    if (parts.length < 2) return;
    node.replaceChildren();
    parts.forEach((part, index) => {
      node.appendChild(document.createTextNode(part));
      if (index < parts.length - 1) node.appendChild(document.createElement('wbr'));
    });
  } catch {
    // The plain text stands.
  }
}

let lastCard = null;
function paintCard(card) {
  lastCard = card;
  // A CLOUD MODEL PICKED IN THE MODEL MENU IS THE ACTIVE MODEL. The card's
  // engine reading still describes the local engine; when a cloud model is
  // selected the card names that model and says the local engine is standing by.
  const pick = seam.cloudPick;
  const cloudShown = pick && pick.model ? ('cloud:' + pick.provider + '/' + pick.model) : null;
  const badge = $('eng-text'); if (badge) badge.textContent = card.badge;
  const model = $('ec-model'); if (model) softBreak(model, cloudShown || card.model);
  const detail = $('ec-detail'); if (detail) detail.textContent = cloudShown ? ('cloud model selected - local engine: ' + card.model + ' (' + card.badge + ')') : card.detail;
  const tone = cloudShown ? 'ok' : card.tone;
  const dot = $('ec-dot'); if (dot) dot.className = tone === 'ok' ? 'dot' : (tone === 'warn' ? 'dot warn' : 'dot bad');
  const panel = $('engine-card'); if (panel && panel.dataset) panel.dataset.answered = card.answered ? 'true' : 'false';
  seam.engine = card;
}
// The model menu calls this after a pick so the identity card repaints now.
seam.repaintCard = () => { if (lastCard) paintCard(lastCard); };
// A model swap (or any engine change) asks the identity card for a fresh read.
seam.refreshEngineCard = refreshEngine;

async function refreshEngine() {
  const answer = await readJson('/api/engine');
  paintCard(engineCard(answer.ok ? answer.body : null));
}

function setState(name) {
  for (const [key, id] of Object.entries(RAIL)) {
    const node = $(id);
    if (node && node.classList && typeof node.classList.toggle === 'function') node.classList.toggle('lx-on', key === name);
  }
  seam.state = name;
}

// setAttribute is not present on every DOM stand-in the contract tests
// drive this module with; the attribute is set when the node supports it.
function setAttr(node, name, value) {
  if (node && typeof node.setAttribute === 'function') node.setAttribute(name, value);
}

// THE THINKING / INSTANT SWITCH. The preference lives on the server
// (/api/thinking) and switches real model behaviour: thinking on means the
// engine reasons before it answers; off means direct instant answers. The
// button states ONLY what the route reports: a route that did not answer is
// NOT READ, and an engine without the capability is UNAVAILABLE - the label
// is never guessed.
function paintThinking() {
  const btn = $('thinking-toggle');
  if (!btn) return;
  const t = state.thinking;
  if (!t.read) {
    btn.textContent = 'NOT READ';
    btn.disabled = true;
    btn.classList.remove('on');
    setAttr(btn, 'aria-pressed', 'false');
    setAttr(btn, 'aria-checked', 'false');
    btn.title = 'The thinking preference route did not answer.';
    return;
  }
  if (!t.available) {
    btn.textContent = 'UNAVAILABLE';
    btn.disabled = true;
    btn.classList.remove('on');
    setAttr(btn, 'aria-pressed', 'false');
    setAttr(btn, 'aria-checked', 'false');
    btn.title = 'The engine does not declare the thinking capability.';
    return;
  }
  btn.disabled = false;
  btn.textContent = t.enabled ? 'ON' : 'OFF';
  btn.classList.toggle('on', t.enabled === true);
  setAttr(btn, 'aria-pressed', t.enabled ? 'true' : 'false');
  setAttr(btn, 'aria-checked', t.enabled ? 'true' : 'false');
  btn.title = t.enabled
    ? 'Thinking on: the model reasons before answering. Click for instant direct answers.'
    : 'Instant: direct answers without reasoning. Click to turn thinking on.';
}

async function refreshThinking() {
  const answer = await readJson('/api/thinking');
  if (answer.ok && answer.body && typeof answer.body.enabled === 'boolean') {
    state.thinking = { read: true, enabled: answer.body.enabled === true, available: answer.body.available === true };
  } else {
    state.thinking = { read: false, enabled: null, available: null };
  }
  paintThinking();
}

async function toggleThinking() {
  const t = state.thinking;
  if (!t.read || !t.available) return;
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  let ok = false;
  try {
    const res = await fetch('/api/thinking', { method: 'POST', headers, body: JSON.stringify({ enabled: !t.enabled }) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    if (res.ok && body && typeof body.enabled === 'boolean') {
      state.thinking = { read: true, enabled: body.enabled === true, available: body.available === true };
      ok = true;
    }
  } catch {
    ok = false;
  }
  // A refused or failed switch RE-READS the route instead of painting the
  // click as if it had worked.
  if (!ok) await refreshThinking(); else paintThinking();
}

// THE THINKING PROCESS CARD — one per turn, rendered from the turn record.
// The engine streams the model's user-facing reasoning summary (the declared
// summary channel, never private chain-of-thought) as execution.trace frames
// (model.reasoning_summary.delta / .completed). A recorded turn carries the
// same summary under execution_trace, so every turn keeps its own card in the
// transcript: a single reused block hidden at the start of each send lost the
// previous turn's reasoning, and this replaces it. The extraction and the
// header/state wording live in reasoning.js (pure, shared with the terminal).
//
// Precedence for the turn that just finished: /api/chat/history first, then
// the POST body, then the event lane; only then an honest no-summary state
// that names why. The event lane closing is never taken as proof that a turn
// had no summary.
const thinkState = { liveCard: null, staticCard: null, logStick: true };

function thinkingNow() {
  const t = state.thinking;
  if (!t.read) return 'not-read';
  if (!t.available) return 'unavailable';
  return t.enabled ? 'on' : 'off';
}

// The edge of the log: follow new output while it is already at the end, and
// leave the scroll alone while the operator is reading further up.
function logMetrics(log) {
  if (!log) return null;
  return { scrollTop: Number(log.scrollTop) || 0, scrollHeight: Number(log.scrollHeight) || 0, clientHeight: Number(log.clientHeight) || 0 };
}

function scrollLogToEnd(force) {
  const log = $('chat-log');
  if (!log || typeof log.scrollTop !== 'number' || typeof log.scrollHeight !== 'number') return;
  if (force === true) thinkState.logStick = true;
  if (!thinkState.logStick) return;
  log.scrollTop = log.scrollHeight;
}

function watchLogStick() {
  const log = $('chat-log');
  if (!log || typeof log.addEventListener !== 'function') return;
  log.addEventListener('scroll', () => { thinkState.logStick = logAtEnd(logMetrics(log)); });
}

function wireCard(card) {
  if (!card || card.wired) return card;
  card.wired = true;
  // Native <details> toggles on a summary click; remember that the operator
  // opened it so a finishing turn does not fold it away under them.
  if (card.summary && card.summary.addEventListener) card.summary.addEventListener('click', () => { card.operatorOpened = true; });
  if (card.expand && card.expand.addEventListener) {
    card.expand.addEventListener('click', (event) => {
      if (event && event.preventDefault) event.preventDefault();
      setExpanded(card, !card.expanded);
    });
  }
  if (card.copy && card.copy.addEventListener) {
    card.copy.addEventListener('click', (event) => {
      if (event && event.preventDefault) event.preventDefault();
      copyReasoning(card);
    });
  }
  return card;
}

// A fresh card node: every recorded turn and every turn after the first.
function makeCard() {
  const root = el('details', 'think');
  root.hidden = true;
  const summary = el('summary');
  summary.appendChild(el('span', 'think-title', 'THINKING PROCESS'));
  summary.appendChild(el('span', 'think-flow'));
  summary.appendChild(el('span', 'think-meta'));
  summary.appendChild(el('span', 'think-info'));
  root.appendChild(summary);
  const text = el('div', 'think-text');
  root.appendChild(text);
  const actions = el('div', 'think-actions');
  const expand = el('button', 'mode think-btn', 'EXPAND FULL');
  expand.type = 'button';
  setAttr(expand, 'aria-pressed', 'false');
  const copy = el('button', 'mode think-btn', 'COPY');
  copy.type = 'button';
  const foot = el('span', 'think-foot');
  actions.appendChild(expand);
  actions.appendChild(copy);
  actions.appendChild(foot);
  root.appendChild(actions);
  return {
    root, summary, flow: summary.children[1], meta: summary.children[2], info: summary.children[3], text, expand, copy, foot,
    textValue: '', model: '', thinking: null, reasonState: 'not-reported', noSummary: false, expanded: false, operatorOpened: false, settled: false,
  };
}

// The static #think-block in index.html serves the first live turn; settled in
// the log it stays there as that turn's record.
function staticCard() {
  if (thinkState.staticCard) return thinkState.staticCard;
  const root = $('think-block');
  if (!root) return null;
  const summary = typeof root.querySelector === 'function' ? root.querySelector('summary') : null;
  thinkState.staticCard = {
    root, summary,
    flow: $('think-flow'), meta: $('think-state'), info: $('think-info'), text: $('think-text'),
    expand: $('think-expand'), copy: $('think-copy'), foot: $('think-foot'),
    textValue: '', model: '', thinking: null, reasonState: 'not-reported', noSummary: false, expanded: false, operatorOpened: false, settled: false,
  };
  return thinkState.staticCard;
}

function paintThinkCard(card, options) {
  if (!card || !card.root) return;
  const on = Boolean(options && options.live);
  const meta = options && options.meta ? String(options.meta) : '';
  if (card.root.classList && typeof card.root.classList.toggle === 'function') card.root.classList.toggle('live', on);
  if (card.flow) card.flow.textContent = on ? 'thinking process' : '';
  if (card.meta) card.meta.textContent = meta;
  if (card.info) card.info.textContent = headerInfo({ model: card.model || seam.model || 'cipher', chars: card.textValue.length, thinking: card.thinking || thinkingNow() });
  if (card.text) {
    card.text.textContent = card.textValue ? card.textValue : (card.noSummary ? noSummaryLine(card.reasonState) : '');
    if (card.text.classList && typeof card.text.classList.toggle === 'function') card.text.classList.toggle('think-none', Boolean(card.noSummary));
    if (on && typeof card.text.scrollHeight === 'number') card.text.scrollTop = card.text.scrollHeight;
  }
  if (card.copy) {
    card.copy.disabled = !card.textValue;
    card.copy.title = card.textValue ? 'Copy the reasoning summary' : 'No reasoning summary text to copy';
  }
}

function setExpanded(card, expanded) {
  if (!card) return;
  card.expanded = Boolean(expanded);
  if (card.root && card.root.classList && typeof card.root.classList.toggle === 'function') card.root.classList.toggle('expanded', card.expanded);
  if (card.expand) {
    card.expand.textContent = card.expanded ? 'COLLAPSE' : 'EXPAND FULL';
    setAttr(card.expand, 'aria-pressed', card.expanded ? 'true' : 'false');
  }
  // The whole summary only shows when the card is open.
  if (card.expanded && card.root) card.root.open = true;
}

async function copyReasoning(card) {
  if (!card) return;
  const value = card.textValue || '';
  if (!value) return;
  let copied = false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      copied = true;
    }
  } catch { copied = false; }
  if (card.copy) card.copy.textContent = copied ? 'COPIED' : 'COPY FAILED';
  if (card.foot) card.foot.textContent = copied ? (String(value.length) + ' ch copied') : 'clipboard not available';
  setTimeout(() => {
    if (card.copy) card.copy.textContent = 'COPY';
    if (card.foot) card.foot.textContent = '';
  }, 1600);
}

// A pending card from a refused or aborted send is taken back out; a settled
// card is that turn's reasoning record and is never hidden by the next send.
function resetReasoning() {
  const card = thinkState.liveCard;
  thinkState.liveCard = null;
  if (!card || !card.root) return;
  if (card.settled) return;
  card.root.hidden = true;
  const parent = card.root.parentNode;
  if (parent && typeof parent.removeChild === 'function') parent.removeChild(card.root);
}

// A prompt was sent: the purple card appears right away with the flowing
// "thinking process" line, before the first reasoning token arrives.
function beginReasoning() {
  let card = thinkState.liveCard;
  if (card && card.settled) { thinkState.liveCard = null; card = null; }
  if (!card) {
    const fixed = staticCard();
    card = fixed && !fixed.settled ? wireCard(fixed) : wireCard(makeCard());
    thinkState.liveCard = card;
  }
  card.root.hidden = false;
  card.root.open = true;
  card.model = card.model || seam.model || 'cipher';
  card.noSummary = false;
  const log = $('chat-log');
  if (log && typeof log.appendChild === 'function') {
    clearPlaceholder(log);
    if (card.root.parentNode !== log) log.appendChild(card.root);
  }
  paintThinkCard(card, { meta: 'thinking…', live: true });
  scrollLogToEnd();
  return card;
}

function appendReasoning(delta) {
  if (typeof delta !== 'string' || !delta) return;
  const card = thinkState.liveCard || beginReasoning();
  if (!card) return;
  card.textValue += delta;
  card.noSummary = false;
  paintThinkCard(card, { meta: 'streaming', live: true });
  scrollLogToEnd();
}

function completeReasoning(text) {
  const card = thinkState.liveCard || beginReasoning();
  if (!card) return;
  if (typeof text === 'string' && text.trim()) { card.textValue = text.trim(); card.noSummary = false; }
  paintThinkCard(card, { meta: 'complete', live: true });
  scrollLogToEnd();
}

// A finished turn KEEPS ITS REASONING READABLE (foldOnFinish): only a card with
// nothing to read folds to its header, and a card the operator touched is left
// exactly as they left it.
function applyFinishFold(card, hasText) {
  if (!card || !card.root) return;
  if (card.operatorOpened === true || card.expanded === true) return;
  card.root.open = !foldOnFinish({ operatorOpened: card.operatorOpened, expanded: card.expanded, hasText });
}

// The turn closed on the event lane. That closing is NOT the turn record: if
// no summary has arrived yet, the POST body and /api/chat/history are still to
// be read, so the card says so instead of asserting that none was returned.
function finishReasoning() {
  const card = thinkState.liveCard;
  if (!card || !card.root || card.root.hidden) return;
  if (card.textValue) {
    paintThinkCard(card, { meta: 'complete' });
    applyFinishFold(card, true);
    return;
  }
  // Nothing read yet: the card stays open and says so; settleTurnReasoning
  // reads the record and decides the fold.
  paintThinkCard(card, { meta: 'summary not read yet' });
}

// The just-finished turn is found in /api/chat/history by its own run id (or
// its operator text when the body carries no mark); an unanswered or empty
// history is retried twice briefly because the turn may still be settling.
async function readTurnRecord(body, message) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const answer = await readJson('/api/chat/history');
    const turns = answer.ok && answer.body && Array.isArray(answer.body.turns) ? answer.body.turns : null;
    if (turns && turns.length) {
      const last = turns[turns.length - 1];
      const runA = body && body.mark && body.mark.run ? String(body.mark.run) : '';
      const runB = last && last.mark && last.mark.run ? String(last.mark.run) : '';
      const same = runA && runB ? runA === runB : (typeof last.operator === 'string' && typeof message === 'string' && last.operator === message);
      if (same) return { matched: reasoningFromTurn(last), readable: true };
      if (attempt < 2) { await new Promise((resolve) => setTimeout(resolve, 300)); continue; }
      return { matched: null, readable: false };
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return { matched: null, readable: false };
}

async function settleTurnReasoning(body, message) {
  const card = thinkState.liveCard;
  if (!card) return;
  const fromBody = reasoningFromBody(body);
  const sseText = card.textValue && card.textValue.trim() ? card.textValue.trim() : '';
  const record = await readTurnRecord(body, message);
  const hist = record.matched;
  const wasCancelled = (hist && hist.state === 'cancelled') || (fromBody && fromBody.state === 'cancelled');
  let text = '';
  let reasonState = 'not-read';
  if (hist && hist.text) { text = hist.text; reasonState = 'recorded'; }
  else if (sseText) { text = sseText; reasonState = 'recorded'; }
  else if (fromBody && fromBody.text) { text = fromBody.text; reasonState = 'recorded'; }
  else if (hist && hist.state && hist.state !== 'recorded') reasonState = hist.state;
  else if (fromBody && fromBody.capability && fromBody.state && fromBody.state !== 'recorded') reasonState = fromBody.state;
  if (wasCancelled) reasonState = 'cancelled';
  card.textValue = text;
  card.reasonState = reasonState;
  card.noSummary = !text;
  if (hist && hist.model) card.model = hist.model;
  else if (fromBody && fromBody.model) card.model = fromBody.model;
  card.thinking = text ? 'on' : null;
  card.settled = true;
  paintThinkCard(card, { meta: stateText(reasonState) });
  applyFinishFold(card, Boolean(text));
  scrollLogToEnd();
}

// A recorded turn's card, built from its reasoning record (history on load and
// after a turn; cloud turns carry the honest no-reasoning-channel state).
function appendReasoningCard(log, reasoning) {
  if (!log) return null;
  const card = wireCard(makeCard());
  const r = reasoning && typeof reasoning === 'object' ? reasoning : {};
  card.model = r.model || seam.model || 'cipher';
  card.thinking = r.thinking || 'not-reported';
  card.textValue = typeof r.text === 'string' ? r.text : '';
  card.reasonState = r.state || (card.textValue ? 'recorded' : 'not-reported');
  card.noSummary = !card.textValue;
  card.settled = true;
  card.root.hidden = false;
  applyFinishFold(card, Boolean(card.textValue));
  paintThinkCard(card, { meta: stateText(card.reasonState) });
  log.appendChild(card.root);
  return card;
}

// STEER AND QUEUE ARE BUSY-TURN CONTROLS. Enabled only while a turn is live,
// disabled with the reason otherwise, like STOP: a control that cannot act
// never looks live.
function paintDelivery(live) {
  const isLive = Boolean(live);
  // STEER / QUEUE are busy-turn controls: they appear only while a turn is live,
  // the way coding apps surface interrupt/queue contextually instead of a wall
  // of idle buttons in the composer.
  const wrap = $('chat-live-actions');
  if (wrap) wrap.hidden = !isLive;
  const steer = $('chat-steer');
  if (steer) {
    steer.disabled = !isLive;
    steer.title = isLive ? 'Steer the live turn with this message' : 'No turn is live - SEND starts a new turn';
  }
  const queue = $('chat-queue');
  if (queue) {
    queue.disabled = !isLive;
    queue.title = isLive ? 'Queue this message for after the live turn' : 'No turn is live - SEND starts a new turn';
  }
}

// STOP IS ENABLED ONLY WHILE A TURN IS LIVE. The button has a real handler
// (POST /api/chat/cancel) and never pretends a control exists that does nothing.
function paintStop() {
  const btn = $('chat-stop');
  if (!btn) return;
  const live = Boolean(state.turn.live === true || state.sending === true);
  btn.disabled = !live;
  btn.hidden = !live;
  btn.title = live ? 'Cancel the live turn' : 'No turn is live';
  paintDelivery(live);
}

async function cancelTurn() {
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/chat/cancel', { method: 'POST', headers, body: JSON.stringify({}) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    if (!res.ok) {
      const log = $('chat-log');
      if (log) appendNote(log, 'The turn could not be cancelled: ' + (body && (body.detail || body.error) ? (body.detail || body.error) : 'HTTP ' + res.status) + '.');
    }
  } catch (error) {
    const log = $('chat-log');
    if (log) appendNote(log, 'The turn could not be cancelled: ' + String(error && error.message ? error.message : error) + '.');
  }
}

// A MESSAGE SENT WHILE A TURN IS LIVE MUST SAY WHICH IT IS. The daemon refuses
// to guess (409 DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE); the face offers
// STEER (the running turn reads it before its next model call) and QUEUE (it
// runs after the turn closes). A refusal is a refusal: the operator's text
// stays in the composer and no operator line is painted as if it were sent.
async function deliver(message, delivery) {
  const input = $('chat-input');
  const log = $('chat-log');
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/chat', { method: 'POST', headers, body: JSON.stringify({ message, delivery, mode: state.mode }) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    if (res.ok && body && body.ok !== false && (body.delivery === 'steer' || body.delivery === 'queued')) {
      if (log) {
        clearPlaceholder(log);
        const op = el('div', 'tl op');
        op.appendChild(el('div', 'who', '\u250C\u2500[operator@cipher]\u2500[~]'));
        op.appendChild(sayText(message));
        log.appendChild(op);
        const detail = body.detail ? String(body.detail) : (body.delivery === 'steer' ? 'The message steers the running turn.' : 'The message is queued and will be delivered when the running turn closes.');
        log.appendChild(el('div', 'turnfoot', '  delivery ' + body.delivery + ' accepted  ·  ' + detail));
        scrollLogToEnd();
      }
      if (input) clearComposer(input);
      return true;
    }
    // No turn was live after all: the daemon ran the message as an ordinary turn.
    if (res.ok && body && (body.reply !== undefined || body.mark || body.state)) {
      if (log) appendTurn(log, { ...body, reply: body.reply || '' });
      if (input) clearComposer(input);
      setState(closedTurnState(body));
      await refreshAffordances();
      return true;
    }
    const why = body && body.error
      ? (body.detail ? String(body.error) + ' — ' + String(body.detail) : String(body.error))
      : (body && body.detail ? String(body.detail) : 'HTTP ' + res.status);
    if (log) appendNote(log, 'The message was refused: ' + why + '. The message was not sent.');
    return false;
  } catch (error) {
    if (log) appendNote(log, 'The message could not be sent: ' + String(error && error.message ? error.message : error) + '.');
    return false;
  }
}

function steerOrQueue(delivery) {
  const input = $('chat-input');
  if (!input) return Promise.resolve(false);
  const message = String(input.value || '').trim();
  if (!message) return Promise.resolve(false);
  return deliver(message, delivery);
}

// MANUAL COMPACT. The daemon refuses it while a turn is live and reports a
// refusal; when it succeeds the face shows what was archived and the
// checkpoint. Nothing is shown as compacted unless the receipt says so.
async function compactSession() {
  const log = $('chat-log');
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/session/compact', { method: 'POST', headers, body: JSON.stringify({ requestedBy: 'operator' }) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    const result = body && body.result && typeof body.result === 'object' ? body.result : null;
    const ok = res.ok && body && body.ok !== false && result && result.ok !== false;
    if (ok && result) {
      const archivedItems = Array.isArray(result.archived)
        ? result.archived.length
        : (Number.isFinite(Number(result.archived)) ? Number(result.archived) : 0);
      const convoCountRaw = result.conversation_archived_count != null
        ? result.conversation_archived_count
        : (Array.isArray(result.conversation_archived) ? result.conversation_archived.length : null);
      const convoCount = Number.isFinite(Number(convoCountRaw)) ? Number(convoCountRaw) : 0;
      const convoBytes = Number.isFinite(Number(result.conversation_archived_bytes)) ? Number(result.conversation_archived_bytes) : 0;
      const checkpoint = result.checkpoint && result.checkpoint.id ? String(result.checkpoint.id) : '—';
      let line = 'compacted · archived ' + archivedItems + ' items · checkpoint ' + checkpoint;
      if (convoCount > 0) line += '  ·  conversation archived: ' + convoCount + ' archive(s), ' + convoBytes + ' bytes';
      if (log) { appendNote(log, line + '.'); scrollLogToEnd(); }
      return true;
    }
    const parts = [];
    if (result && result.reason) parts.push(String(result.reason));
    if (result && result.error) parts.push(String(result.error));
    if (body && body.error) parts.push(String(body.error));
    if (body && body.detail) parts.push(String(body.detail));
    const why = parts.length ? parts.join(' — ') : (res.ok ? 'the route returned no receipt' : 'HTTP ' + res.status);
    if (log) { appendNote(log, 'compact refused: ' + why + '.'); scrollLogToEnd(); }
    return false;
  } catch (error) {
    if (log) { appendNote(log, 'compact refused: ' + String(error && error.message ? error.message : error) + '.'); scrollLogToEnd(); }
    return false;
  }
}

// THE AFFORDANCE RECEIPTS. After a turn closes the daemon's session affordances
// report what happened to anything sent during it: a queued message delivered
// after the turn, or a steer the turn never read (STEER_NOT_SEEN). The face
// reads the route after the turn and prints only the closed turn's receipts,
// once each.
const affordanceSeen = { key: '' };

function receiptLines(receipts) {
  const list = Array.isArray(receipts) ? receipts : [];
  let closedIdx = -1;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i] && String(list[i].kind) === 'TURN_CLOSED') { closedIdx = i; break; }
  }
  if (closedIdx < 0) return { lines: [], key: '' };
  const closed = list[closedIdx] && typeof list[closedIdx] === 'object' ? list[closedIdx] : {};
  const notSeen = [];
  for (let i = closedIdx - 1; i >= 0; i -= 1) {
    const r = list[i];
    if (!r) continue;
    if (String(r.kind) === 'STEER_NOT_SEEN') notSeen.unshift(r);
    else if (String(r.kind) === 'TURN_CLOSED') break;
  }
  const lines = [];
  for (const r of notSeen) {
    const what = r.text ? ('"' + String(r.text) + '"') : String(r.id || '');
    lines.push('steer NOT_SEEN  ·  ' + what + ' — the turn closed before the model read it');
  }
  const queuedDelivered = Number(closed.queued_delivered) || 0;
  if (queuedDelivered > 0) {
    lines.push('queued  ·  ' + queuedDelivered + ' message' + (queuedDelivered === 1 ? '' : 's') + ' delivered after the turn');
  }
  return { lines, key: JSON.stringify([closed, notSeen]) };
}

async function refreshAffordances() {
  const answer = await readJson('/api/session/affordances');
  if (!answer.ok || !answer.body || typeof answer.body !== 'object') return false;
  const stateBody = answer.body.result && typeof answer.body.result === 'object' ? answer.body.result : answer.body;
  const { lines, key } = receiptLines(stateBody.receipts);
  if (!lines.length || !key || key === affordanceSeen.key) return false;
  const log = $('chat-log');
  if (!log) return false;
  affordanceSeen.key = key;
  for (const line of lines) log.appendChild(el('div', 'turnfoot', '  ' + line));
  scrollLogToEnd();
  return true;
}

function applyTurn(turn) {
  state.turn = turn && typeof turn === 'object' ? turn : { live: false, phase: null, outcome: null };
  if (state.turn.live) setState(state.turn.phase === 'prefill' ? 'thinking' : 'working');
  else {
    const cancelled = String(state.turn.reason || state.turn.failure_kind || '').toUpperCase() === 'CANCELLED';
    setState(state.turn.outcome === 'fault' && !cancelled ? 'error' : 'idle');
  }
  paintStop();
  // LIVE IS CLAIMED ONLY WHILE A TURN IS OPEN. An empty word and an unlit tag
  // are the states when nothing is running; there is no "idle LIVE".
  const word = $('presence-word');
  if (word) word.textContent = state.turn.live ? 'LIVE' : '';
  const tag = $('presence-tag');
  if (tag && tag.classList && typeof tag.classList.toggle === 'function') tag.classList.toggle('on', Boolean(state.turn.live));
  // A turn that closed as a FAULT is the moment the brain may have gone, so the
  // engine is re-read at once instead of waiting for the next poll.
  if (!state.turn.live && state.turn.outcome === 'fault') refreshEngine();
  // THE REASONING-VOLUME RECEIPT. /api/turn carries the last closed turn's
  // turn-budget receipt; the latest turn's receipt line shows it against the
  // ceiling. A snapshot with no receipt says NOT MEASURED - never a guessed
  // number.
  if (state.turn.live !== true && turn && typeof turn === 'object' && Object.prototype.hasOwnProperty.call(turn, 'ceiling') && lastTurnVol) {
    lastTurnVol.textContent = '  ·  ' + volumeLine(turn.ceiling);
  }
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

// THE PARROT SAY LINE: the prompt glyphs live in their own fixed column
// (say-lead) and the words wrap inside say-body, so a long message hangs to
// the right of the box rail instead of running under it.
function sayLine(body) {
  const say = el('div', 'say');
  say.appendChild(el('span', 'say-lead', '\u2514\u2500\u2500\u257C $ '));
  say.appendChild(body);
  return say;
}
function sayText(text) {
  return sayLine(el('span', 'say-body', String(text)));
}

// THE IDENTITY LINE reads cipher/<model actually serving>. The model is the
// serving identity the receipt records (mark.model, then turn.model), never
// the actor repeated as the model: no reported model says NOT REPORTED.
const MODEL_NOT_REPORTED = 'model NOT REPORTED';
function identityModel(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.toLowerCase() === 'cipher') return MODEL_NOT_REPORTED;
  return name;
}
function identityWho(value) {
  return '\u250C\u2500[cipher/' + identityModel(value) + ']';
}

// ACTIVITY ROWS — host-observed facts in the transcript: the tools a turn ran
// and the context the harness injected. They render in the model-name blue
// (--cyan), never in the model's violet words or the purple reasoning card:
// an activity row is something the harness SAW, not something the model said.
// Source: the turn's own execution_trace (live turns and history alike).
const TOOL_VERBS = {
  fs_read: 'Read file', workspace_read: 'Read file', fs_list: 'Listed', workspace_list: 'Listed',
  fs_write: 'Edited', workspace_write: 'Edited', fs_edit: 'Edited', workspace_edit: 'Edited',
  terminal_execute: 'Ran command', terminal_send: 'Sent to terminal', terminal_open: 'Opened terminal',
  job_start: 'Started job', test_execute: 'Ran tests', build_execute: 'Ran build',
  web_search: 'Searched web', doc_find: 'Searched docs', doc_read: 'Read doc',
  skill_search: 'Searched skills', skill_read: 'Read skill', helix_recall: 'Recalled memory', memory_retrieve: 'Recalled memory',
  computer_screenshot: 'Used computer', computer_click: 'Used computer', computer_type: 'Used computer',
  computer_desktop_state: 'Used computer', desktop_inspect: 'Used computer',
};
function toolVerb(tool) {
  const name = String(tool || '');
  if (TOOL_VERBS[name]) return TOOL_VERBS[name];
  if (/^(computer|desktop)_/.test(name)) return 'Used computer';
  if (/^(subagent|delegate|local_helper)_/.test(name)) return 'Delegated';
  if (/search|find/.test(name)) return 'Searched';
  if (/^(fs|workspace)_write|edit/.test(name)) return 'Edited';
  if (/^terminal/.test(name)) return 'Ran command';
  return 'Ran';
}
function toolDetail(args) {
  if (!args || typeof args !== 'object') return '';
  const pick = args.path || args.file || args.relPath || args.cmd || args.command || args.query || args.q || args.pattern || args.name || args.goal || args.objective || '';
  return String(pick).replace(/\s+/g, ' ').trim().slice(0, 72);
}
function actRow({ kind, detail, tool, failed, pending, extra }) {
  const row = el('div', 'act-row' + (failed ? ' act-failed' : '') + (pending ? ' act-pending' : '') + (kind === 'Context injection' ? ' act-inject' : ''));
  row.appendChild(el('span', 'act-mark', '\u25B8'));
  row.appendChild(el('span', 'act-kind', String(kind || '')));
  if (detail) row.appendChild(el('span', 'act-detail', String(detail)));
  if (tool) row.appendChild(el('span', 'act-tool', '\u00B7 ' + String(tool)));
  if (failed) row.appendChild(el('span', 'act-status', 'Failed' + (extra ? ' (' + String(extra).slice(0, 40) + ')' : '')));
  else if (pending) row.appendChild(el('span', 'act-status', 'running'));
  return row;
}
function traceEventsOf(turn) {
  const trace = turn && turn.execution_trace;
  if (Array.isArray(trace)) return trace;
  return trace && Array.isArray(trace.events) ? trace.events : [];
}
function activityRowsFromEvents(events) {
  const rows = [];
  const pending = [];
  for (const event of events || []) {
    if (!event || typeof event !== 'object') continue;
    const kind = String(event.kind || '');
    const data = event.data && typeof event.data === 'object' ? event.data : {};
    if (kind === 'context.injection') {
      for (const item of (Array.isArray(data.items) ? data.items : [])) rows.push(actRow({ kind: 'Context injection', detail: String(item) }));
      continue;
    }
    if (kind === 'tool.execution.started') {
      pending.push({ tool: String(data.tool || ''), args: data.args || {} });
      continue;
    }
    if (kind === 'tool.execution.completed') {
      const tool = String(data.tool || '');
      let at = -1;
      for (let i = 0; i < pending.length; i += 1) if (pending[i].tool === tool) { at = i; break; }
      const entry = at >= 0 ? pending.splice(at, 1)[0] : { tool, args: data.args || {} };
      const failed = data.ok === false;
      rows.push(actRow({ kind: toolVerb(tool), detail: toolDetail(data.args || entry.args), tool, failed, extra: failed && data.error ? String(data.error) : '' }));
      continue;
    }
    if (kind === 'tool.execution.blocked') {
      const tool = String(data.tool || '');
      rows.push(actRow({ kind: toolVerb(tool), tool, failed: true, extra: data.error ? String(data.error) : '' }));
    }
  }
  for (const entry of pending) rows.push(actRow({ kind: toolVerb(entry.tool), detail: toolDetail(entry.args), tool: entry.tool, pending: true }));
  return rows;
}
let liveActivity = null;
function resetLiveActivity() {
  if (liveActivity && liveActivity.parentNode) liveActivity.parentNode.removeChild(liveActivity);
  liveActivity = null;
}
function noteLiveActivity(event) {
  const log = $('chat-log');
  if (!log || !event || typeof event !== 'object') return;
  const kind = String(event.kind || '');
  if (kind !== 'context.injection' && kind !== 'tool.execution.completed' && kind !== 'tool.execution.blocked') return;
  if (!liveActivity || !liveActivity.parentNode) {
    liveActivity = el('div', 'act-live');
    log.appendChild(liveActivity);
  }
  for (const row of activityRowsFromEvents([event])) liveActivity.appendChild(row);
  scrollLogToEnd();
}

function appendTurn(log, turn, options) {
  const withReasoning = Boolean(options && options.withReasoning);
  const who = turn && (turn.operator || turn.user);
  // ONE TURN-EVIDENCE OBJECT: the local branch and the cloud branch both render
  // the same fields through the shared normaliser (src/ui/desktop/reasoning.js).
  const norm = normaliseTurnEvidence(turn);
  const reply = norm.reply;
  const mark = norm.mark;
  if (who) {
    const block = el('div', 'tl op');
    block.appendChild(el('div', 'who', '\u250C\u2500[operator@cipher]\u2500[~]'));
    block.appendChild(sayText(who));
    log.appendChild(block);
  }
  // The reasoning card belongs to its turn: between the operator line and the reply.
  if (turn && turn.reasoning && typeof turn.reasoning === 'object') appendReasoningCard(log, turn.reasoning);
  else if (withReasoning) appendReasoningCard(log, reasoningFromTurn(turn));
  // HOST ACTIVITY — the tools the turn ran and the context the harness injected,
  // in the model-name blue, read from the turn's own execution trace.
  for (const row of activityRowsFromEvents(traceEventsOf(turn))) log.appendChild(row);
  if (reply) {
    const block = el('div', 'tl model');
    // THE MODEL THAT ANSWERED is the turn's own receipt, not the engine poll or
    // the model menu pick; history rows carry the mark too. No reported model
    // says model NOT REPORTED instead of repeating the actor as cipher/cipher.
    const model = (mark && mark.model) || (turn && turn.model) || '';
    block.appendChild(el('div', 'who', identityWho(model)));
    // MARKDOWN: a reply that carries markdown syntax is rendered into a body
    // span; a plain reply stays one text node inside its own say-body cell.
    let body;
    if (hasMarkdown(String(reply))) {
      body = el('span', 'say-body md-body');
      renderMarkdownInto(body, String(reply));
    } else {
      body = el('span', 'say-body', String(reply));
    }
    block.appendChild(sayLine(body));
    log.appendChild(block);
  }
  // THE TURN RECEIPT — the same fields the terminal renderTurn prints:
  // mark.summary, serving evidence status/reason, state, failure kind and
  // headline, and delivery for a queued turn. Nothing is invented.
  // THE TURN RECEIPT. Telemetry (mark.summary, serving evidence, tokens,
  // delegation) moves into a per-turn "Execution details" disclosure, collapsed
  // by default; expanded it prints the same lines verbatim - numbers never
  // reformatted, NOT MEASURED preserved as its own state. Proof stays primary:
  // guard refusals, turn state, failures and delivery receipts stay in view.
  const tel = [];
  tel.push(mark && mark.summary ? String(mark.summary) : 'engine timings NOT MEASURED');
  const evLine = evidenceLine(norm.evidence);
  if (evLine) tel.push(evLine);
  tel.push(usageLine(norm.usage));
  const delLine = delegationLine(norm.delegation);
  if (delLine) tel.push(delLine);
  const guardLine = guardRefusalsLine(norm.guard_refusals);
  const stateName = turn && turn.state ? String(turn.state) : '';
  const failLine = failureLine(norm.failure);
  const details = el('details', 'turnfoot');
  const summaryRow = el('summary', null, 'Execution details');
  const telBody = el('div', 'turntel', '  ' + tel.join('  ·  '));
  // The reasoning volume against its ceiling lives on the receipt, shown when
  // the disclosure is opened. applyTurn refreshes it from /api/turn once the
  // turn's receipt exists; without one it says NOT MEASURED, never a zero.
  const vol = el('span', 'turnvol', '  ·  ' + volumeLine(turn && turn.ceiling));
  details.appendChild(summaryRow);
  details.appendChild(telBody);
  details.appendChild(vol);
  lastTurnVol = vol;
  log.appendChild(details);
  if (guardLine) log.appendChild(el('div', 'turnfoot', '  ' + guardLine));
  if (stateName && stateName !== 'idle') log.appendChild(el('div', 'turnfoot', '  state ' + stateName));
  if (failLine) log.appendChild(el('div', 'turnfoot', '  ' + failLine));
  for (const q of deliveryLines(turn && turn.delivery)) log.appendChild(el('div', 'turnfoot', '  ' + q));
  scrollLogToEnd();
}

// The empty-state note belongs to an empty transcript. Once there is a turn,
// it must go, or it sits above the exchange and reads as part of it.
function clearPlaceholder(log) {
  if (!log) return;
  for (const child of Array.from(log.children || [])) {
    if (child.className === 'note' && String(child.textContent || '').indexOf('No turn has been recorded') === 0) child.remove();
  }
}

function removeLiveBlock() {
  if (liveBlock && liveBlock.parentNode) liveBlock.parentNode.removeChild(liveBlock);
  liveBlock = null;
  liveBody = null;
  liveText = '';
  resetLiveActivity();
}

function appendNote(log, text) {
  log.appendChild(el('p', 'note', text));
}

async function loadHistory() {
  const log = $('chat-log');
  if (!log) return;
  const answer = await readJson('/api/chat/history');
  log.replaceChildren();
  const turns = answer.ok && answer.body && Array.isArray(answer.body.turns) ? answer.body.turns : [];
  if (!turns.length) { appendNote(log, 'No turn has been recorded on this machine yet.'); return; }
  for (const turn of turns) appendTurn(log, turn, { withReasoning: true });
  scrollLogToEnd(true);
}

async function refreshTurn() {
  const answer = await readJson('/api/turn');
  applyTurn(answer.ok ? answer.body : null);
}

// Read the just-closed turn's reasoning-volume receipt without touching the
// turn state. The POST /api/chat body carries no ceiling; /api/turn does, and
// the latest receipt line updates as soon as the turn closes instead of
// waiting for the next 5 s poll. Absent receipt -> NOT MEASURED, never a zero.
async function refreshTurnReceipt() {
  const answer = await readJson('/api/turn');
  const body = answer.ok && answer.body && typeof answer.body === 'object' ? answer.body : null;
  if (!body || body.live === true) return false;
  if (!Object.prototype.hasOwnProperty.call(body, 'ceiling')) return false;
  if (!lastTurnVol) return false;
  lastTurnVol.textContent = '  ·  ' + volumeLine(body.ceiling);
  return true;
}

function openLane() {
  if (typeof EventSource !== 'function') return;
  try {
    const lane = new EventSource('/api/events');
    lane.addEventListener('message', (event) => {
      let frame = null;
      try { frame = JSON.parse(event.data); } catch { frame = null; }
      if (!frame || typeof frame !== 'object') return;
      if (frame.type === 'turn') {
        // The purple THINKING PROCESS card opens with the turn and closes with
        // it; the flowing line shows while the model is working.
        if (frame.state === 'open') beginReasoning();
        if (frame.state === 'closed') finishReasoning();
        applyTurn({ live: frame.state === 'open', phase: frame.phase || null, outcome: frame.outcome || null });
        if (typeof seam.onTurn === 'function') seam.onTurn(frame);
        // When the turn closes, re-read /api/turn and /api/engine now instead of
        // waiting up to 5 s for the poll, so the token rate and FIRST TOKEN
        // show the finished turn immediately.
        if (frame.state === 'closed' && typeof seam.refreshEngine === 'function') seam.refreshEngine();
        if (frame.state === 'closed') refreshAffordances();
      }
      if (frame.type === 'model.delta' && typeof frame.text === 'string') {
        if (typeof seam.onDelta === 'function') seam.onDelta(frame);
        const log = $('chat-log');
        if (!log) return;
        clearPlaceholder(log);
        if (!liveBlock) {
          liveBlock = el('div', 'tl model');
          // A streaming delta carries no turn receipt yet; the completed turn
          // replaces this line with its own mark.model. The engine card and the
          // model menu are not the serving receipt, so until then it is honest.
          liveBlock.appendChild(el('div', 'who', identityWho('')));
          liveBody = el('span', 'say-body', '');
          liveBlock.appendChild(sayLine(liveBody));
          log.appendChild(liveBlock);
        }
        liveText += frame.text;
        scrollLogToEnd();
        if (liveBody) liveBody.textContent = liveText;
      }
      if (frame.type === 'execution.trace' && frame.event && typeof frame.event === 'object') {
        if (typeof seam.onTrace === 'function') seam.onTrace(frame.event);
        const kind = String(frame.event.kind || '');
        const data = frame.event.data && typeof frame.event.data === 'object' ? frame.event.data : {};
        if (kind === 'model.reasoning_summary.delta') appendReasoning(typeof data.text === 'string' ? data.text : '');
        if (kind === 'model.reasoning_summary.completed') completeReasoning(typeof data.text === 'string' ? data.text : '');
        // HOST ACTIVITY / CONTEXT INJECTION live rows (blue), inside one live
        // container removed when the turn settles; the finished turn re-renders
        // the same rows from its own execution_trace.
        noteLiveActivity(frame.event);
      }
    });
  } catch {
    // The lane is an enhancement; the poll still reads the turn.
  }
}

// THE COMPOSER IS A GROWING MULTI-LINE FIELD. Its height follows the text, so
// nothing the operator typed can scroll out of sight; the cap is CSS
// (max-height + overflow), so a very long prompt scrolls inside the box.
function growComposer(input) {
  const node = input || $('chat-input');
  if (!node || !node.style || typeof node.scrollHeight !== 'number') return;
  node.style.height = 'auto';
  node.style.height = node.scrollHeight + 'px';
  // The border sits outside a border-box height: close the last pixels so the
  // final line is never clipped (measured 2026-12-24: 153 needed, 151 shown).
  if (typeof node.clientHeight === 'number' && node.scrollHeight > node.clientHeight) {
    node.style.height = (node.scrollHeight + (node.scrollHeight - node.clientHeight)) + 'px';
  }
}

function clearComposer(input) {
  const node = input || $('chat-input');
  if (!node) return;
  node.value = '';
  growComposer(node);
}

// THE MODE CHIPS ARE REAL (the daemon narrows the legal tools per mode) AND
// THEY SAY SO. A chip that changes nothing visible reads as vanity, so the
// current mode and what it permits are printed at the point of use.
const MODE_HINT = {
  talk: 'TALK · prose only — the model answers from the conversation and may not use tools.',
  plan: 'PLAN · read-only — the model may inspect, then answers with a numbered plan. Nothing is changed.',
  build: 'BUILD · full loop — the model may use tools; anything that changes the machine asks for approval.',
};

function paintModeHint() {
  // The hint moved into the MODE select: the chosen option carries the label and
  // its title says what the mode permits. No separate mode-hint paragraph.
  const sel = $('chat-mode');
  if (sel) {
    sel.value = state.mode;
    sel.title = MODE_HINT[state.mode] || MODE_HINT.talk;
  }
}

function setMode(mode) {
  if (!MODE_HINT[mode]) return;
  state.mode = mode;
  // The top-right indicator follows the composer mode: BUILD = orb, TALK/PLAN = EKG strip.
  try { if (globalThis.window && globalThis.window.__cipherFace) globalThis.window.__cipherFace.mode = mode; } catch { /* face is best-effort */ }
  try {
    if (typeof localStorage !== 'undefined' && localStorage) localStorage.setItem(MODE_KEY, mode);
  } catch { /* the choice is a convenience; the daemon validates every turn */ }
  paintModeHint();
}

// DID THE DAEMON ACCEPT THE TURN WHOSE CONNECTION JUST DROPPED? live while it
// is still running, finished when the last recorded turn is this message, null
// when nothing can be proven - and nothing is claimed.
// readJson answers { ok, status, body }: the BODY is the daemon answer, and a
// helper that reads the wrapper instead of the body proves nothing.
async function turnWasAccepted(message) {
  const wanted = String(message || '').trim();
  try {
    const answer = await readJson('/api/turn');
    const turn = answer && answer.ok ? answer.body : null;
    if (turn && turn.live === true) return 'live';
  } catch { /* the daemon is unreachable: fall through to the history */ }
  try {
    const last = await lastHistoryTurn();
    if (last && String(last.operator || '').trim() === wanted) return 'finished';
  } catch { /* no history: nothing can be proven */ }
  return null;
}

async function lastHistoryTurn() {
  try {
    const answer = await readJson('/api/chat/history');
    const history = answer && answer.ok ? answer.body : null;
    const turns = history && Array.isArray(history.turns) ? history.turns : [];
    return turns[turns.length - 1] || null;
  } catch { return null; }
}

// A TURN WHOSE CONNECTION DROPPED KEEPS RUNNING ON THE DAEMON. Watch it to the
// end and paint the finished turn, so the operator is never left with an error
// note and no reply.
async function recoverDroppedTurn(log) {
  const deadline = Date.now() + 600000;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    let turn = null;
    try {
      const answer = await readJson('/api/turn');
      turn = answer && answer.ok ? answer.body : null;
    } catch { turn = null; }
    if (turn && turn.live === true) {
      if (Date.now() > deadline) return;
      continue;
    }
    const last = await lastHistoryTurn();
    if (log && last) appendTurn(log, last);
    setState('done');
    try { await refreshAffordances(); await refreshTurnReceipt(); } catch { /* best effort */ }
    return;
  }
}
async function send() {
  const input = $('chat-input');
  if (!input) return;
  const message = String(input.value || '').trim();
  if (!message) return;
  // A SLASH COMMAND IS NOT A CHAT MESSAGE. It runs a bound action and never
  // posts /api/chat. (Composer grammar: /compact /mode /model /thinking /advisor /help)
  const command = parseSlash(message);
  if (command) {
    hideSlashMenu();
    await executeSlash(command, input, $('chat-log'));
    return;
  }
  // WHILE A TURN IS LIVE A PLAIN SEND STEERS IT, exactly as the terminal's
  // plain text does; STEER and QUEUE choose explicitly. A cloud mission is a
  // different route and is not steered through /api/chat.
  const live = state.turn.live === true || state.sending === true;
  const liveCloudPick = seam.cloudPick;
  if (live && !(liveCloudPick && liveCloudPick.provider && liveCloudPick.model)) {
    await deliver(message, 'steer');
    return;
  }
  if (state.sending) return;
  resetReasoning();
  state.sending = true;
  paintStop();
  setState('working');
  const log = $('chat-log');
  // The operator's own line is painted when the message is sent, so the
  // transcript carries the question while the model is still thinking.
  if (log) {
    clearPlaceholder(log);
    const op = el('div', 'tl op');
    op.appendChild(el('div', 'who', '\u250C\u2500[operator@cipher]\u2500[~]'));
    op.appendChild(sayText(message));
    log.appendChild(op);
    scrollLogToEnd();
  }
  try {
    const headers = { 'content-type': 'application/json' };
    if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
    // A CLOUD MODEL PICKED IN THE MODEL MENU ROUTES THIS TURN TO THE CLOUD TIER.
    // /api/cloud/mission is the one gated cloud route: the provider slot must be
    // enabled with a credential, the model must be in its discovered catalogue,
    // and the call is metered against the slot ceiling. The reply is the run's
    // own text; a refusal is shown as a refusal, never as an empty answer.
    const pick = seam.cloudPick;
    if (pick && pick.provider && pick.model) {
      const res = await fetch('/api/cloud/mission', { method: 'POST', headers, body: JSON.stringify({ provider: pick.provider, model: pick.model, objective: message, acceptance_criteria: ['A reply text is returned'] }) });
      const text = await res.text();
      let body = null;
      try { body = JSON.parse(text); } catch { body = null; }
      removeLiveBlock();
      // THE SAME MAPPING THE TERMINAL USES (cloudMissionToTurn): a reply needs
      // a REAL_MODEL_RESULT and non-empty text; an empty or non-real answer is
      // a failure with its kind and headline, never an empty success.
      const cloudTurn = cloudTurnFromMission(body, pick, { error: body && body.error ? body.error : (res.ok ? '' : 'HTTP ' + res.status) });
      cloudTurn.reasoning = cloudReasoning(pick.provider, pick.model);
      const answeredCloud = cloudTurn.state === 'idle' && !cloudTurn.failure;
      if (log) appendTurn(log, cloudTurn);
      if (answeredCloud) {
        clearComposer(input);
        setState('done');
      } else {
        setState('error');
      }
      return;
    }
    // THE ROUTE'S CONTRACT, NOT A PREFERENCE. The operator chat route accepts
    // 'message', 'delivery' while a turn is live, and 'mode' (talk | plan |
    // build), which the daemon enforces (src/chat-mode.mjs). Any other body key
    // is refused with 400 INVALID_MESSAGE before the turn runs.
    // THE THINKING PROCESS CARD OPENS BETWEEN THE PROMPT AND THE ANSWER:
    // after the operator's line, so auto-scroll keeps it in view with the reply.
    beginReasoning();
    const res = await fetch('/api/chat', { method: 'POST', headers, body: JSON.stringify({ message, mode: state.mode }) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    if (res.ok && body) {
      // The completed turn is the truth and it REPLACES the streamed fragments.
      // The daemon's own receipt (mark, evidence, state, failure, delivery) is
      // passed through, not dropped: the face prints what the terminal prints.
      const streamed = liveText;
      removeLiveBlock();
      if (log) appendTurn(log, { ...body, reply: body.reply || streamed || '' });
      clearComposer(input);
      setState(closedTurnState(body));
      // The turn is closed: read what happened to anything sent during it.
      await refreshAffordances();
      // The reasoning record is read from /api/chat/history first, with the
      // POST body and the event lane as fallbacks (see settleTurnReasoning).
      await settleTurnReasoning(body, message);
      // The turn's own ceiling receipt is now on /api/turn; show it at once.
      await refreshTurnReceipt();
    } else {
      removeLiveBlock();
      if (log) appendNote(log, 'The turn was refused: ' + (body && body.error ? body.error : 'HTTP ' + res.status) + '.');
      setState('error');
      resetReasoning();
    }
  } catch (error) {
    // A DROPPED CONNECTION IS NOT A REFUSED TURN. The daemon may still be
    // running the turn, or may have finished it while the reply was in flight.
    // Read the daemon before telling the operator that nothing was sent, and
    // never leave a message that WAS sent in the composer, where one more click
    // would run it a second time.
    const detail = String(error && error.message ? error.message : error);
    const accepted = await turnWasAccepted(message);
    if (accepted === 'live') {
      if (log) appendNote(log, 'The connection dropped while the turn was running (' + detail + '). The daemon is still running it. The composer was cleared because the message WAS sent; the finished turn is painted here when the daemon reports it.');
      clearComposer(input);
      setState('working');
      void recoverDroppedTurn(log);
    } else if (accepted === 'finished') {
      if (log) appendNote(log, 'The connection dropped (' + detail + ') after the daemon had accepted the turn. The composer was cleared because the message WAS sent; the finished turn is shown below.');
      clearComposer(input);
      const last = await lastHistoryTurn();
      if (log && last) appendTurn(log, last);
      setState('done');
      await refreshAffordances();
      await refreshTurnReceipt();
    } else {
      if (log) appendNote(log, 'The turn could not be sent: ' + detail + '. Nothing was run and the message is still in the composer.');
      setState('error');
      resetReasoning();
    }
  } finally {
    state.sending = false;
    paintStop();
  }
}

// SLASH PALETTE: typing "/" in an empty composer opens a filtered list; Up/Down
// selects, Enter runs the highlighted command, Escape closes. Arguments typed
// after the name close the palette and the full line executes on Enter.
const slashState = { open: false, index: 0, items: [] };

function hideSlashMenu() {
  const menu = $('slash-menu');
  if (menu) menu.hidden = true;
  slashState.open = false;
  slashState.index = 0;
}

function paintSlashMenu(input) {
  const menu = $('slash-menu');
  if (!menu) return;
  const cand = slashCandidates(input ? input.value : '');
  if (!cand || !cand.active || !cand.items.length) { hideSlashMenu(); return; }
  slashState.items = cand.items;
  if (slashState.index >= cand.items.length) slashState.index = 0;
  menu.textContent = '';
  cand.items.forEach((c, i) => {
    const li = document.createElement('li');
    li.className = 'slash-item' + (i === slashState.index ? ' on' : '');
    if (typeof li.setAttribute === 'function') li.setAttribute('role', 'option');
    const key = document.createElement('b');
    key.textContent = '/' + c.name + (c.args ? ' ' + c.args : '');
    const desc = document.createElement('span');
    desc.textContent = c.desc;
    li.appendChild(key); li.appendChild(desc);
    li.addEventListener('mousedown', (ev) => {
      if (ev && ev.preventDefault) ev.preventDefault();
      slashState.index = i;
      return runSlashSelection(input);
    });
    menu.appendChild(li);
  });
  menu.hidden = false;
  slashState.open = true;
}

function runSlashSelection(input) {
  const c = slashState.items[slashState.index];
  if (!c) return;
  hideSlashMenu();
  return executeSlash({ name: c.name, args: [] }, input, $('chat-log'));
}

// EXECUTE A SLASH COMMAND. Every arm is a thin binding: an existing route or a
// client action; no command invents backend behaviour.
async function executeSlash(command, input, log) {
  const clear = () => { if (input) clearComposer(input); };
  const name = String(command && command.name ? command.name : '').toLowerCase();
  const args = Array.isArray(command && command.args) ? command.args : [];
  if (name === 'compact') { clear(); return compactSession(); }
  if (name === 'mode') {
    const want = String(args[0] || '').toLowerCase();
    if (!MODE_HINT[want]) { if (log) appendNote(log, 'Usage: /mode <talk|plan|build>'); return; }
    clear(); setMode(want);
    if (log) appendNote(log, 'Mode set to ' + want.toUpperCase() + ' — ' + MODE_HINT[want]);
    return;
  }
  if (name === 'model') {
    clear();
    const btn = $('cc-model-btn'); const menu = $('cc-model-menu');
    if (btn && menu && menu.hidden) btn.click();
    return;
  }
  if (name === 'thinking') { clear(); return toggleThinking(); }
  if (name === 'advisor') {
    clear();
    try { if (globalThis.location) globalThis.location.href = '/desktop/settings.html#advisor'; } catch { /* no navigation in tests */ }
    return;
  }
  if (name === 'help') {
    clear();
    if (log) appendNote(log, 'Commands: ' + SLASH_COMMANDS.map((c) => '/' + c.name + (c.args ? ' ' + c.args : '')).join(' · '));
    return;
  }
  if (log) appendNote(log, 'Unknown command: /' + (name || '?') + ' — type /help for the list.');
}

function bind() {
  const form = $('chat-form');
  if (form) form.addEventListener('submit', (event) => { if (event && event.preventDefault) event.preventDefault(); return send(); });
  const input = $('chat-input');
  if (input && input.addEventListener) {
    // Enter sends; Shift+Enter (or an input-method composition in progress)
    // keeps the newline. With the slash palette open, Up/Down move, Enter runs
    // the highlighted command and Escape closes the palette.
    input.addEventListener('keydown', (event) => {
      if (!event) return;
      if (slashState.open) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (event.preventDefault) event.preventDefault();
          const n = slashState.items.length;
          slashState.index = (slashState.index + (event.key === 'ArrowDown' ? 1 : -1) + n) % n;
          paintSlashMenu(input);
          return;
        }
        if (event.key === 'Escape') {
          if (event.preventDefault) event.preventDefault();
          hideSlashMenu();
          return;
        }
        if (event.key === 'Enter' && slashState.items.length) {
          if (event.preventDefault) event.preventDefault();
          return runSlashSelection(input);
        }
      }
      if (event.key !== 'Enter') return;
      if (event.shiftKey === true || event.isComposing === true) return;
      if (event.preventDefault) event.preventDefault();
      return send();
    });
    input.addEventListener('input', () => { growComposer(input); slashState.index = 0; paintSlashMenu(input); });
  }
  const stopBtn = $('chat-stop');
  if (stopBtn) stopBtn.addEventListener('click', (event) => { if (event && event.preventDefault) event.preventDefault(); return cancelTurn(); });
  const steerBtn = $('chat-steer');
  if (steerBtn) steerBtn.addEventListener('click', (event) => { if (event && event.preventDefault) event.preventDefault(); return steerOrQueue('steer'); });
  const queueBtn = $('chat-queue');
  if (queueBtn) queueBtn.addEventListener('click', (event) => { if (event && event.preventDefault) event.preventDefault(); return steerOrQueue('queued'); });
  const thinkingBtn = $('thinking-toggle');
  if (thinkingBtn) thinkingBtn.addEventListener('click', () => { toggleThinking(); });
  // MODE is one select now (BUILD / PLAN / TALK), never a row of mode buttons.
  const modeSelect = $('chat-mode');
  if (modeSelect) modeSelect.addEventListener('change', () => {
    setMode(String(modeSelect.value || 'build'));
    const field = $('chat-input');
    if (field && typeof field.focus === 'function') field.focus();
  });
  // The mode starts validated and broadcast (seam.mode = build so the BUILD orb shows).
  setMode(state.mode);
}

async function boot() {
  bind();
  watchLogStick();
  const session = await readJson('/api/session');
  state.csrf = session.ok && session.body && session.body.csrf ? String(session.body.csrf) : null;
  await Promise.all([refreshEngine(), loadHistory(), refreshThinking()]);
  await refreshTurn();
  openLane();
  setInterval(refreshTurn, 5000);
}

seam.applyTurn = applyTurn;
seam.setState = setState;
seam.send = send;
seam.cancelTurn = cancelTurn;
seam.deliver = deliver;
seam.compactSession = compactSession;
seam.refreshAffordances = refreshAffordances;
seam.paintStop = paintStop;
boot();

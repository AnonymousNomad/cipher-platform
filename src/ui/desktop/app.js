// 01 LOCAL - the chat: transcript, composer, engine card and turn rail.
//
// Reads only same-origin /api routes. The engine card is a READER of
// /api/engine: it never infers a verdict from a transport string, and a probe
// that did not answer is UNREACHABLE rather than not-ready.

// MARKDOWN in the transcript: model replies are rendered (headings, lists,
// code, bold, links) by a DOM-building renderer that never uses innerHTML.
import { renderMarkdownInto, hasMarkdown } from './markdown.js';

const $ = (id) => document.getElementById(id);
const RAIL = { idle: 'st-idle', working: 'st-work', thinking: 'st-think', done: 'st-done', error: 'st-error' };
const state = { csrf: null, mode: 'talk', sending: false, turn: { live: false, phase: null, outcome: null }, thinking: { read: false, enabled: null, available: null } };
const seam = (globalThis.window.__cipherFace = globalThis.window.__cipherFace || {});

// THE LIVE STREAMING BLOCK. The delta lane paints INTO this one block and the
// completed turn replaces it, so the transcript shows ONE exchange instead of a
// trail of fragments beside the real answer.
let liveBlock = null;
let liveText = '';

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
    btn.textContent = 'THINKING NOT READ';
    btn.disabled = true;
    btn.classList.remove('on');
    setAttr(btn, 'aria-pressed', 'false');
    btn.title = 'The thinking preference route did not answer.';
    return;
  }
  if (!t.available) {
    btn.textContent = 'THINKING UNAVAILABLE';
    btn.disabled = true;
    btn.classList.remove('on');
    setAttr(btn, 'aria-pressed', 'false');
    btn.title = 'The engine does not declare the thinking capability.';
    return;
  }
  btn.disabled = false;
  btn.textContent = t.enabled ? 'THINKING ON' : 'INSTANT';
  btn.classList.toggle('on', t.enabled === true);
  setAttr(btn, 'aria-pressed', t.enabled ? 'true' : 'false');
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

// THE THINKING SUMMARY. The engine streams the model's user-facing reasoning
// summary (the declared summary channel, never private chain-of-thought) and
// the resident publishes each piece as an execution.trace frame whose
// event.kind is model.reasoning_summary.delta. The lane receives those frames;
// this paints them in a collapsible block above the transcript. No summary
// arrives -> the block stays hidden.
let thinkText = '';
let thinkSeen = false;

// The THINKING PROCESS card's state line: flow = the green "thinking process"
// text while the turn is live; meta = thinking / streaming / complete / empty.
function setThinkState(next) {
  const block = $('think-block');
  const stateEl = $('think-state');
  const flowEl = $('think-flow');
  const live = next === 'thinking' || next === 'streaming';
  if (block && block.classList && typeof block.classList.toggle === 'function') block.classList.toggle('live', live);
  if (stateEl) stateEl.textContent = next === 'thinking' ? 'thinking…' : next === 'streaming' ? 'streaming' : next === 'empty' ? 'no summary' : next === 'complete' ? 'complete' : '';
  if (flowEl) flowEl.textContent = live ? 'thinking process' : '';
}

function resetReasoning() {
  thinkText = '';
  thinkSeen = false;
  const text = $('think-text');
  const block = $('think-block');
  if (text) text.textContent = '';
  setThinkState('idle');
  if (block) { block.hidden = true; block.open = false; }
}

function scrollLogToEnd() {
  const log = $('chat-log');
  if (log && typeof log.scrollTop === 'number' && typeof log.scrollHeight === 'number') log.scrollTop = log.scrollHeight;
}

function openReasoningBlock() {
  const block = $('think-block');
  if (!block) return;
  thinkSeen = true;
  block.hidden = false;
  block.open = true;
  // THE CARD BELONGS TO THIS EXCHANGE. It is placed IN the transcript,
  // directly above the answer it explains, and the log follows it down.
  const log = $('chat-log');
  if (log && typeof log.appendChild === 'function') {
    clearPlaceholder(log);
    log.appendChild(block);
  }
  const textEl = $('think-text');
  if (textEl) textEl.textContent = thinkText;
}

// A prompt was sent: the purple card appears right away with the flowing
// "thinking process" line, before the first reasoning token arrives.
function beginReasoning() {
  if (thinkSeen) return;
  openReasoningBlock();
  setThinkState('thinking');
  scrollLogToEnd();
}

// The turn closed: a summary means complete; no summary is said plainly
// instead of leaving an empty purple box.
function finishReasoning() {
  const block = $('think-block');
  if (!block || block.hidden) return;
  if (thinkText) {
    // A finished turn folds the card to its purple header (THINKING PROCESS ·
    // complete); one click drops the reasoning down again.
    setThinkState('complete');
    block.open = false;
    return;
  }
  thinkText = 'No reasoning summary was returned for this turn — the model answered directly.';
  const textEl = $('think-text');
  if (textEl) textEl.textContent = thinkText;
  setThinkState('empty');
  block.open = false;
  scrollLogToEnd();
}

function paintReasoning(mode) {
  const block = $('think-block');
  if (!block) return;
  if (!thinkSeen) openReasoningBlock();
  const textEl = $('think-text');
  if (textEl) textEl.textContent = thinkText;
  setThinkState(mode === 'complete' ? 'complete' : 'streaming');
  scrollLogToEnd();
}

function appendReasoning(delta) {
  if (typeof delta !== 'string' || !delta) return;
  thinkText += delta;
  paintReasoning('streaming');
}

function completeReasoning(text) {
  if (typeof text === 'string' && text.length) thinkText = text;
  paintReasoning('complete');
}

function applyTurn(turn) {
  state.turn = turn && typeof turn === 'object' ? turn : { live: false, phase: null, outcome: null };
  if (state.turn.live) setState(state.turn.phase === 'prefill' ? 'thinking' : 'working');
  else setState(state.turn.outcome === 'fault' ? 'error' : 'idle');
  // LIVE IS CLAIMED ONLY WHILE A TURN IS OPEN. An empty word and an unlit tag
  // are the states when nothing is running; there is no "idle LIVE".
  const word = $('presence-word');
  if (word) word.textContent = state.turn.live ? 'LIVE' : '';
  const tag = $('presence-tag');
  if (tag && tag.classList && typeof tag.classList.toggle === 'function') tag.classList.toggle('on', Boolean(state.turn.live));
  // A turn that closed as a FAULT is the moment the brain may have gone, so the
  // engine is re-read at once instead of waiting for the next poll.
  if (!state.turn.live && state.turn.outcome === 'fault') refreshEngine();
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function appendTurn(log, turn) {
  const who = turn && (turn.operator || turn.user);
  const reply = turn && (turn.reply || turn.assistant || turn.text);
  if (who) {
    const block = el('div', 'tl op');
    block.appendChild(el('div', 'who', '\u250C\u2500[operator@cipher]\u2500[~]'));
    block.appendChild(el('div', 'say', '\u2514\u2500\u2500\u257C $ ' + String(who)));
    log.appendChild(block);
  }
  if (reply) {
    const block = el('div', 'tl model');
    const model = (turn && turn.model) || seam.model || 'cipher';
    block.appendChild(el('div', 'who', '\u250C\u2500[cipher/' + model + ']'));
    const say = el('div', 'say', '\u2514\u2500\u2500\u257C $ ');
    // MARKDOWN: a reply that carries markdown syntax is rendered into a body
    // span; a plain reply stays exactly one text node (what it always was).
    if (hasMarkdown(String(reply))) {
      const body = document.createElement('span');
      body.className = 'md-body';
      renderMarkdownInto(body, String(reply));
      say.appendChild(body);
    } else {
      say.appendChild(document.createTextNode(String(reply)));
    }
    block.appendChild(say);
    log.appendChild(block);
  }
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
  liveText = '';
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
  for (const turn of turns) appendTurn(log, turn);
  scrollLogToEnd();
}

async function refreshTurn() {
  const answer = await readJson('/api/turn');
  applyTurn(answer.ok ? answer.body : null);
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
      }
      if (frame.type === 'model.delta' && typeof frame.text === 'string') {
        if (typeof seam.onDelta === 'function') seam.onDelta(frame);
        const log = $('chat-log');
        if (!log) return;
        clearPlaceholder(log);
        if (!liveBlock) {
          liveBlock = el('div', 'tl model');
          liveBlock.appendChild(el('div', 'who', '\u250C\u2500[cipher/' + (seam.model || 'cipher') + ']'));
          liveBlock.appendChild(el('div', 'say', ''));
          log.appendChild(liveBlock);
        }
        liveText += frame.text;
        const say = liveBlock.children[1];
        scrollLogToEnd();
        if (say) say.textContent = '\u2514\u2500\u2500\u257C $ ' + liveText;
      }
      if (frame.type === 'execution.trace' && frame.event && typeof frame.event === 'object') {
        if (typeof seam.onTrace === 'function') seam.onTrace(frame.event);
        const kind = String(frame.event.kind || '');
        const data = frame.event.data && typeof frame.event.data === 'object' ? frame.event.data : {};
        if (kind === 'model.reasoning_summary.delta') appendReasoning(typeof data.text === 'string' ? data.text : '');
        if (kind === 'model.reasoning_summary.completed') completeReasoning(typeof data.text === 'string' ? data.text : '');
      }
    });
  } catch {
    // The lane is an enhancement; the poll still reads the turn.
  }
}

async function send() {
  const input = $('chat-input');
  if (!input || state.sending) return;
  const message = String(input.value || '').trim();
  if (!message) return;
  resetReasoning();
  state.sending = true;
  setState('working');
  const log = $('chat-log');
  // The operator's own line is painted when the message is sent, so the
  // transcript carries the question while the model is still thinking.
  if (log) {
    clearPlaceholder(log);
    const op = el('div', 'tl op');
    op.appendChild(el('div', 'who', '\u250C\u2500[operator@cipher]\u2500[~]'));
    op.appendChild(el('div', 'say', '\u2514\u2500\u2500\u257C $ ' + message));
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
      if (res.ok && body && body.ok) {
        const run = body.run || {};
        const reply = run && run.text ? String(run.text) : '';
        if (log) appendTurn(log, { reply: reply || '(the cloud mission completed with no text)', model: 'cloud:' + pick.provider + '/' + pick.model });
        input.value = '';
        setState('done');
      } else {
        if (log) appendNote(log, 'The cloud mission was refused: ' + (body && body.error ? body.error : 'HTTP ' + res.status) + '.');
        setState('error');
        resetReasoning();
      }
      return;
    }
    // THE ROUTE'S CONTRACT, NOT A PREFERENCE. The operator chat route accepts
    // only 'message' and, while a turn is live, 'delivery'; any other body key
    // is refused with 400 INVALID_MESSAGE before the turn runs. The composer
    // mode (TALK / PLAN / BUILD) is a client-side selection, so it is NOT sent
    // as a wire field: the product has no talk/plan/build concept to receive
    // it, and a field nothing reads would be a lie on the wire.
    // THE THINKING PROCESS CARD OPENS BETWEEN THE PROMPT AND THE ANSWER:
    // after the operator's line, so auto-scroll keeps it in view with the reply.
    beginReasoning();
    const res = await fetch('/api/chat', { method: 'POST', headers, body: JSON.stringify({ message }) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    if (res.ok && body) {
      // The completed turn is the truth and it REPLACES the streamed fragments.
      const streamed = liveText;
      removeLiveBlock();
      if (log) appendTurn(log, { reply: body.reply || streamed || '' });
      input.value = '';
      setState('done');
    } else {
      removeLiveBlock();
      if (log) appendNote(log, 'The turn was refused: ' + (body && body.error ? body.error : 'HTTP ' + res.status) + '.');
      setState('error');
      resetReasoning();
    }
  } catch (error) {
    if (log) appendNote(log, 'The turn could not be sent: ' + String(error && error.message ? error.message : error) + '.');
    setState('error');
    resetReasoning();
  } finally {
    state.sending = false;
  }
}

function bind() {
  const form = $('chat-form');
  if (form) form.addEventListener('submit', (event) => { if (event && event.preventDefault) event.preventDefault(); send(); });
  const thinkingBtn = $('thinking-toggle');
  if (thinkingBtn) thinkingBtn.addEventListener('click', () => { toggleThinking(); });
  for (const mode of ['talk', 'plan', 'build']) {
    const node = $('mode-' + mode);
    if (node) node.addEventListener('click', () => {
      state.mode = mode;
      for (const other of ['talk', 'plan', 'build']) {
        const button = $('mode-' + other);
        if (button && button.classList) button.classList.toggle('on', other === mode);
      }
    });
  }
}

async function boot() {
  bind();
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
boot();

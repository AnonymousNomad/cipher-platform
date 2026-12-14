// 01 LOCAL - the chat: transcript, composer, engine card and turn rail.
//
// Reads only same-origin /api routes. The engine card is a READER of
// /api/engine: it never infers a verdict from a transport string, and a probe
// that did not answer is UNREACHABLE rather than not-ready.

const $ = (id) => document.getElementById(id);
const RAIL = { idle: 'st-idle', working: 'st-work', thinking: 'st-think', done: 'st-done', error: 'st-error' };
const state = { csrf: null, mode: 'talk', sending: false, turn: { live: false, phase: null, outcome: null } };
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

function paintCard(card) {
  const badge = $('eng-text'); if (badge) badge.textContent = card.badge;
  const model = $('ec-model'); if (model) softBreak(model, card.model);
  const detail = $('ec-detail'); if (detail) detail.textContent = card.detail;
  const dot = $('ec-dot'); if (dot) dot.className = card.tone === 'ok' ? 'dot' : (card.tone === 'warn' ? 'dot warn' : 'dot bad');
  const panel = $('engine-card'); if (panel && panel.dataset) panel.dataset.answered = card.answered ? 'true' : 'false';
  seam.engine = card;
}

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
    const model = seam.model || 'cipher';
    block.appendChild(el('div', 'who', '\u250C\u2500[cipher/' + model + ']'));
    block.appendChild(el('div', 'say', '\u2514\u2500\u2500\u257C $ ' + String(reply)));
    log.appendChild(block);
  }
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
      if (frame.type === 'turn') applyTurn({ live: frame.state === 'open', phase: frame.phase || null, outcome: frame.outcome || null });
      if (frame.type === 'model.delta' && typeof frame.text === 'string') {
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
        if (say) say.textContent = '\u2514\u2500\u2500\u257C $ ' + liveText;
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
  }
  try {
    const headers = { 'content-type': 'application/json' };
    if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
    // THE ROUTE'S CONTRACT, NOT A PREFERENCE. The operator chat route accepts
    // only 'message' and, while a turn is live, 'delivery'; any other body key
    // is refused with 400 INVALID_MESSAGE before the turn runs. The composer
    // mode (TALK / PLAN / BUILD) is a client-side selection, so it is NOT sent
    // as a wire field: the product has no talk/plan/build concept to receive
    // it, and a field nothing reads would be a lie on the wire.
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
    }
  } catch (error) {
    if (log) appendNote(log, 'The turn could not be sent: ' + String(error && error.message ? error.message : error) + '.');
    setState('error');
  } finally {
    state.sending = false;
  }
}

function bind() {
  const form = $('chat-form');
  if (form) form.addEventListener('submit', (event) => { if (event && event.preventDefault) event.preventDefault(); send(); });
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
  await Promise.all([refreshEngine(), loadHistory()]);
  await refreshTurn();
  openLane();
  setInterval(refreshTurn, 5000);
}

seam.applyTurn = applyTurn;
seam.setState = setState;
seam.send = send;
boot();

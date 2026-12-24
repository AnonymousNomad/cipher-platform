import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The operator chat route accepts 'message', 'delivery' while a turn is live,
// and 'mode' (talk | plan | build), which the daemon enforces (src/chat-mode.mjs).
// Any other body key is refused with 400 INVALID_MESSAGE before the route runs.
// This test drives the SHIPPED client module against that contract, so a body
// the route would refuse fails here instead of in the operator's face.

function node(extra = {}) {
  const n = {
    id: '', textContent: '', value: '', disabled: false, className: '', dataset: {},
    children: [],
    listeners: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    replaceChildren(...kids) { this.children = kids; for (const k of kids) k.parentNode = this; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    querySelectorAll() { return []; },
    focus() {},
    ...extra,
  };
  return n;
}

function dom() {
  const nodes = new Map();
  return {
    nodes,
    getElementById(id) { if (!nodes.has(id)) nodes.set(id, node({ id })); return nodes.get(id); },
    createElement() { return node(); },
    createTextNode(text) { return node({ textContent: text }); },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
}

function innerText(node) {
  let out = String(node.textContent || '');
  for (const child of node.children || []) out += innerText(child);
  return out;
}

function textsOf(root, cls) {
  const found = [];
  const walk = (node) => {
    for (const child of node.children || []) {
      if (child.className === cls) found.push(innerText(child));
      walk(child);
    }
  };
  walk(root);
  return found;
}

test('the shipped composer sends a body the operator chat route accepts', async () => {
  const document = dom();
  const calls = [];
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return ok({ turns: [] });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return ok({ live: false });
    if (path === '/api/chat' && options.method === 'POST') return ok({ reply: 'Lisbon.' });
    return ok({});
  };

  await import('../src/ui/desktop/app.js');
  const seam = globalThis.window.__cipherFace;
  assert.ok(seam && typeof seam.send === 'function', 'the shipped client exposes no send path');
  await new Promise((resolve) => setTimeout(resolve, 50));

  document.getElementById('chat-input').value = 'In one sentence, what is the capital of Portugal?';
  await seam.send();

  const post = calls.find((call) => call.options.method === 'POST');
  assert.ok(post, 'the composer sent nothing');
  const sent = JSON.parse(post.options.body);
  const refused = Object.keys(sent).filter((key) => key !== 'message' && key !== 'delivery' && key !== 'mode');
  assert.deepEqual(refused, [], 'the chat body carries keys the route refuses with 400 INVALID_MESSAGE');
  assert.equal(sent.message, 'In one sentence, what is the capital of Portugal?');
  // The composer mode (TALK / PLAN / BUILD) is a real wire field the daemon enforces, and
  // the face opens in the mode the daemon and the terminal default to (BUILD).
  assert.equal(sent.mode, 'build', 'a fresh face is in BUILD mode and says so on the wire');
});

test('the shipped composer keeps the operator text when the route refuses the turn', async () => {
  const document = dom();
  const calls = [];
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return ok({ turns: [] });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return ok({ live: false });
    if (path === '/api/chat' && options.method === 'POST') return { ok: false, status: 409, text: async () => JSON.stringify({ error: 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE' }) };
    return ok({});
  };

  await import('../src/ui/desktop/app.js?refusal');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const input = document.getElementById('chat-input');
  input.value = 'keep this text';
  await seam.send();
  assert.equal(input.value, 'keep this text', 'a refused turn must not clear the operator message');
});

test('the streaming lane paints one exchange, not a trail of fragments', async () => {
  const document = dom();
  const calls = [];
  let lane = null;
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = class {
    constructor(url) { this.url = url; lane = this; }
    addEventListener(name, fn) { this.listeners = this.listeners || {}; this.listeners[name] = fn; }
  };
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return ok({ turns: [] });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return ok({ live: false });
    if (path === '/api/chat' && options.method === 'POST') return ok({ reply: 'The capital of Portugal is Lisbon.' });
    return ok({});
  };

  await import('../src/ui/desktop/app.js?lane');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const log = document.getElementById('chat-log');
  assert.ok(lane && lane.listeners && lane.listeners.message, 'the client opened no event lane');

  lane.listeners.message({ data: JSON.stringify({ type: 'model.delta', text: 'The capital ' }) });
  lane.listeners.message({ data: JSON.stringify({ type: 'model.delta', text: 'of Portugal is Lisbon.' }) });
  const live = textsOf(log, 'tl model');
  assert.equal(live.length, 1, 'the streamed reply was painted as separate fragments');
  assert.match(String(live[0]), /The capital of Portugal is Lisbon\./);

  document.getElementById('chat-input').value = 'In one sentence, what is the capital of Portugal?';
  await seam.send();
  const after = textsOf(log, 'tl model');
  assert.equal(after.length, 1, 'the completed turn was painted beside the streamed fragments');
  assert.match(String(after[0]), /The capital of Portugal is Lisbon\./);
  const placeholders = textsOf(log, 'note').filter((text) => String(text).indexOf('No turn has been recorded') === 0);
  assert.equal(placeholders.length, 0, 'the empty-state note was left in the transcript');
});

test('the composer field is a growing multi-line textarea, not a single-line input', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.match(html, /<textarea[^>]*id="chat-input"/, 'the composer must be a multi-line field');
  assert.equal(/<input[^>]*id="chat-input"/.test(html), false, 'a single-line input hides the operator text');
  const css = fs.readFileSync(new URL('../src/ui/desktop/design-instrument.css', import.meta.url), 'utf8');
  const rule = css.match(/#chat-input\{[^}]*\}/);
  assert.ok(rule, 'the composer field has no rule of its own');
  assert.match(rule[0], /min-height:\d+px/, 'the field has a real minimum height');
  assert.match(rule[0], /white-space:pre-wrap/, 'the text wraps instead of scrolling out of sight');
  assert.match(rule[0], /max-height:/, 'a very long prompt scrolls inside the field');
});

test('Enter sends the composer text and Shift+Enter keeps the newline', async () => {
  const document = dom();
  const calls = [];
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return ok({ turns: [] });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return ok({ live: false });
    if (path === '/api/chat' && options.method === 'POST') return ok({ reply: 'pong' });
    return ok({});
  };

  await import('../src/ui/desktop/app.js?enter');
  await new Promise((resolve) => setTimeout(resolve, 50));
  const input = document.getElementById('chat-input');
  const handlers = input.listeners.keydown || [];
  assert.ok(handlers.length >= 1, 'the composer has no key handler: Enter cannot send');

  input.value = 'first line\nsecond line';
  let prevented = 0;
  handlers[0]({ key: 'Enter', shiftKey: true, preventDefault() { prevented += 1; } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls.some((c) => c.options.method === 'POST'), false, 'Shift+Enter must keep the newline, not send');
  assert.equal(prevented, 0);

  handlers[0]({ key: 'Enter', shiftKey: false, preventDefault() { prevented += 1; } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const post = calls.find((c) => c.options.method === 'POST');
  assert.ok(post, 'Enter did not send');
  assert.equal(JSON.parse(post.options.body).message, 'first line\nsecond line');
  assert.equal(prevented, 1, 'Enter must not also submit the form');
  assert.equal(input.value, '', 'a sent message clears the composer');
});

test('a mode chip states what the mode does at the point of use and the next turn carries it', async () => {
  const document = dom();
  const calls = [];
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return ok({ turns: [] });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return ok({ live: false });
    if (path === '/api/chat' && options.method === 'POST') return ok({ reply: 'planned' });
    return ok({});
  };

  await import('../src/ui/desktop/app.js?mode');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const hint = document.getElementById('mode-hint');
  assert.match(hint.textContent, /BUILD/, 'the face opens in BUILD and says what BUILD permits');

  const talk = document.getElementById('mode-talk');
  assert.ok(talk.listeners.click && talk.listeners.click.length >= 1, 'the TALK chip has no click handler');
  talk.listeners.click[0]();
  assert.match(hint.textContent, /TALK/, 'clicking a chip must change what the face says the mode does');
  assert.match(hint.textContent, /may not use tools/, 'the hint names what the mode forbids');

  document.getElementById('chat-input').value = 'just talk';
  await seam.send();
  const post = calls.find((c) => c.options.method === 'POST');
  assert.equal(JSON.parse(post.options.body).mode, 'talk', 'the chosen mode reaches the wire');
});


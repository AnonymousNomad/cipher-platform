// WS-2 ITEM 11 — the desktop face's busy-turn delivery, manual compact and
// affordance receipts.
//
// The face used to send during a live turn with no delivery mode and get 409
// DELIVERY_MODE_REQUIRED with only an error note; it had no COMPACT control and
// nothing read /api/session/affordances. These tests drive the shipped module
// against a stand-in DOM and a stubbed daemon.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function node(extra = {}) {
  const n = {
    id: '', textContent: '', value: '', disabled: false, className: '', dataset: {}, hidden: false, open: false,
    children: [], listeners: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    replaceChildren(...kids) { this.children = kids; for (const k of kids) k.parentNode = this; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    querySelectorAll() { return []; },
    querySelector() { return null; },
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

function innerText(target) {
  let out = String(target.textContent || '');
  for (const child of target.children || []) out += innerText(child);
  return out;
}

function textsOf(root, cls) {
  const found = [];
  const walk = (n) => {
    for (const child of n.children || []) {
      if (child.className === cls) found.push(innerText(child));
      walk(child);
    }
  };
  walk(root);
  return found;
}

const ENGINE_MODEL = 'test-model.gguf';

function wall({ chatPost, compactPost, affordances, historyTurn } = {}) {
  const document = dom();
  const calls = [];
  let posted = false;
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: ENGINE_MODEL }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/thinking') return ok({ enabled: true, available: true });
    if (path === '/api/turn') return ok({ live: false, phase: null, outcome: 'ok' });
    if (path === '/api/chat/history') return ok({ turns: posted && historyTurn ? [historyTurn] : [] });
    if (path === '/api/chat' && options.method === 'POST') {
      posted = true;
      if (typeof chatPost === 'function') return chatPost(options);
      return ok({ reply: 'ok' });
    }
    if (path === '/api/session/affordances') return ok(affordances || { ok: true, name: 'conversation_affordances', result: { receipts: [] } });
    if (path === '/api/session/compact' && options.method === 'POST') {
      if (typeof compactPost === 'function') return compactPost(options);
      return ok({ ok: true, name: 'conversation_compact', result: { ok: true, reason: null, archived: [], checkpoint: { id: 'ckpt-main-1' } } });
    }
    return ok({});
  };
  return { document, calls };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 60));

function clickOf(document, id) {
  const target = document.getElementById(id);
  const click = (target.listeners.click || [])[0];
  assert.ok(click, id + ' must have a click handler');
  return () => click({ preventDefault() {} });
}

// A slash command is typed in the composer and submitted (no COMPACT button).
async function runSlash(document, text) {
  const input = document.getElementById('chat-input');
  input.value = text;
  const form = document.getElementById('chat-form');
  const submit = (form.listeners.submit || [])[0];
  assert.ok(submit, 'the composer form must have a submit handler');
  await submit({ preventDefault() {} });
}

test('face: STEER is disabled while idle and posts delivery steer while a turn is live', async () => {
  const { document, calls } = wall({
    chatPost: () => ({ ok: true, status: 202, text: async () => JSON.stringify({ ok: true, delivery: 'steer', id: 'msg-2', detail: 'The message steers the running turn.' }) }),
  });
  await import('../src/ui/desktop/app.js?ws2-steer');
  const seam = globalThis.window.__cipherFace;
  await tick();
  const steer = document.getElementById('chat-steer');
  assert.equal(steer.disabled, true, 'STEER is disabled when no turn is live');
  assert.equal(document.getElementById('chat-queue').disabled, true, 'QUEUE is disabled when no turn is live');
  seam.applyTurn({ live: true, phase: null, outcome: null });
  assert.equal(steer.disabled, false, 'STEER is enabled while a turn is live');
  assert.equal(document.getElementById('chat-queue').disabled, false, 'QUEUE is enabled while a turn is live');
  const input = document.getElementById('chat-input');
  input.value = 'focus on the failing test';
  await clickOf(document, 'chat-steer')();
  const post = calls.find((c) => c.path === '/api/chat' && c.options.method === 'POST');
  assert.ok(post, 'STEER must post /api/chat');
  const sent = JSON.parse(post.options.body);
  assert.equal(sent.message, 'focus on the failing test');
  assert.equal(sent.delivery, 'steer', 'STEER posts delivery steer');
  assert.equal(input.value, '', 'the input clears when the daemon accepted the steer');
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('delivery steer accepted'), 'the accepted delivery is shown: ' + text);
  assert.ok(text.includes('The message steers the running turn.'), 'the daemon detail is shown: ' + text);
  assert.equal(textsOf(log, 'tl op').length, 1, 'the operator line is painted once, on acceptance');
});

test('face: QUEUE posts delivery queued and clears the input on acceptance', async () => {
  const { document, calls } = wall({
    chatPost: () => ({ ok: true, status: 202, text: async () => JSON.stringify({ ok: true, delivery: 'queued', id: 'msg-3', detail: 'The message is queued and will be delivered when the running turn closes.' }) }),
  });
  await import('../src/ui/desktop/app.js?ws2-queue');
  const seam = globalThis.window.__cipherFace;
  await tick();
  seam.applyTurn({ live: true, phase: null, outcome: null });
  const input = document.getElementById('chat-input');
  input.value = 'later question';
  await clickOf(document, 'chat-queue')();
  const post = calls.find((c) => c.path === '/api/chat' && c.options.method === 'POST');
  assert.ok(post, 'QUEUE must post /api/chat');
  const sent = JSON.parse(post.options.body);
  assert.equal(sent.delivery, 'queued', 'QUEUE posts delivery queued');
  assert.equal(sent.message, 'later question');
  assert.equal(input.value, '', 'the input clears when the daemon accepted the queued message');
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('delivery queued accepted'), 'the accepted delivery is shown: ' + text);
  assert.ok(text.includes('queued'), text);
});

test('face: a plain SEND while a turn is live steers the running turn, as the terminal does', async () => {
  const { document, calls } = wall({
    chatPost: () => ({ ok: true, status: 202, text: async () => JSON.stringify({ ok: true, delivery: 'steer', id: 'msg-4', detail: 'The message steers the running turn.' }) }),
  });
  await import('../src/ui/desktop/app.js?ws2-live-send');
  const seam = globalThis.window.__cipherFace;
  await tick();
  seam.applyTurn({ live: true, phase: null, outcome: null });
  document.getElementById('chat-input').value = 'plain text during a turn';
  const form = document.getElementById('chat-form');
  const submit = (form.listeners.submit || [])[0];
  assert.ok(submit, 'the composer form must have a submit handler');
  await submit({ preventDefault() {} });
  const post = calls.find((c) => c.path === '/api/chat' && c.options.method === 'POST');
  assert.ok(post, 'the live SEND must post /api/chat');
  const sent = JSON.parse(post.options.body);
  assert.equal(sent.delivery, 'steer', 'plain SEND while a turn is live steers it');
  assert.equal(sent.message, 'plain text during a turn');
});

test('face: a refused delivery is shown as a refusal, never as a sent message, and keeps the input', async () => {
  const { document } = wall({
    chatPost: () => ({ ok: false, status: 409, text: async () => JSON.stringify({ error: 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE', detail: 'A message that arrives while a turn is live must either steer that turn or wait for it.' }) }),
  });
  await import('../src/ui/desktop/app.js?ws2-refused');
  const seam = globalThis.window.__cipherFace;
  await tick();
  seam.applyTurn({ live: true, phase: null, outcome: null });
  const input = document.getElementById('chat-input');
  input.value = 'keep this text';
  await clickOf(document, 'chat-steer')();
  assert.equal(input.value, 'keep this text', 'a refused delivery must not clear the operator message');
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('refused'), 'the refusal is named as a refusal: ' + text);
  assert.ok(text.includes('DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE'), 'the refusal error is shown: ' + text);
  assert.equal(textsOf(log, 'tl op').length, 0, 'a refused delivery must not be painted as a sent message');
  assert.equal(text.includes('delivery steer accepted'), false, 'a refusal never claims acceptance');
});

test('face: COMPACT posts /api/session/compact with CSRF and shows the archived receipt', async () => {
  const { document, calls } = wall({
    compactPost: () => ({ ok: true, status: 200, text: async () => JSON.stringify({
      ok: true,
      name: 'conversation_compact',
      result: {
        ok: true,
        reason: null,
        checkpoint: { id: 'ckpt-main-3' },
        archived: [{ id: 'a1', bytes: 10 }],
        conversation_archived: [{ id: 'c1', bytes: 1234 }],
        conversation_archived_count: 1,
        conversation_archived_bytes: 1234,
      },
    }) }),
  });
  await import('../src/ui/desktop/app.js?ws2-compact');
  await tick();
  await runSlash(document, '/compact');
  const post = calls.find((c) => c.path === '/api/session/compact' && c.options.method === 'POST');
  assert.ok(post, 'COMPACT must post /api/session/compact');
  assert.equal((post.options.headers || {})['x-cipher-csrf'], 'test-csrf', 'the compact POST carries the CSRF header');
  const sent = JSON.parse(post.options.body);
  assert.equal(sent.requestedBy, 'operator');
  const text = innerText(document.getElementById('chat-log'));
  assert.ok(text.includes('compacted · archived 1 items · checkpoint ckpt-main-3'), 'the compact receipt is shown: ' + text);
  assert.ok(text.includes('conversation archived: 1 archive(s), 1234 bytes'), 'the conversation archive is shown: ' + text);
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.equal(/id="chat-compact"/.test(html), false, 'no COMPACT button: compaction is automatic plus /compact');
  assert.match(html, /id="slash-menu"/, 'the composer ships the slash palette');
  assert.match(html, /id="chat-mode"/, 'the composer ships the MODE select');
});

test('face: a refused compact is shown as a refusal, not as compacted', async () => {
  const { document } = wall({
    compactPost: () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: false, error: 'CAPABILITY_FAILED', detail: 'COMPACT_REFUSED_WHILE_A_TURN_IS_LIVE' }) }),
  });
  await import('../src/ui/desktop/app.js?ws2-compact-refused');
  await tick();
  await runSlash(document, '/compact');
  const text = innerText(document.getElementById('chat-log'));
  assert.ok(text.includes('compact refused'), 'the refusal is named: ' + text);
  assert.ok(text.includes('COMPACT_REFUSED_WHILE_A_TURN_IS_LIVE'), 'the refusal reason is shown: ' + text);
  assert.equal(text.includes('compacted ·'), false, 'a refused compact is never shown as compacted');
});

test('face: after a turn closes it reads /api/session/affordances and shows delivered-after-turn and NOT_SEEN receipts once', async () => {
  const summary = '1.0 tok/s';
  const { document, calls } = wall({
    chatPost: () => ({ ok: true, status: 200, text: async () => JSON.stringify({ reply: 'done', state: 'idle', mark: { run: 'run-9', model: ENGINE_MODEL, summary } }) }),
    historyTurn: { id: 't9', operator: 'hello', reply: 'done', state: 'idle', mark: { run: 'run-9', model: ENGINE_MODEL, summary } },
    affordances: {
      ok: true,
      name: 'conversation_affordances',
      result: {
        schema: 'cipher-harness-conversation-affordance/1',
        receipts: [
          { kind: 'DELIVERED', delivery: 'steer', id: 'msg-2' },
          { kind: 'DELIVERED', delivery: 'queued', id: 'msg-3' },
          { kind: 'STEER_NOT_SEEN', id: 'msg-2', text: 'arrived after the last call', outcome: 'ok' },
          { kind: 'TURN_CLOSED', outcome: 'ok', queued_delivered: 1, steers_not_seen: 1 },
        ],
      },
    },
  });
  await import('../src/ui/desktop/app.js?ws2-receipts');
  const seam = globalThis.window.__cipherFace;
  await tick();
  document.getElementById('chat-input').value = 'hello';
  await seam.send();
  const postIdx = calls.findIndex((c) => c.path === '/api/chat' && c.options.method === 'POST');
  const affordanceIdx = calls.findIndex((c) => c.path === '/api/session/affordances');
  assert.ok(postIdx >= 0, 'the turn was posted');
  assert.ok(affordanceIdx > postIdx, 'the affordances route is read after the turn closed');
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('NOT_SEEN'), 'the unread steer is reported NOT_SEEN: ' + text);
  assert.ok(text.includes('arrived after the last call'), 'the NOT_SEEN receipt names the steer text: ' + text);
  assert.ok(text.includes('delivered after the turn'), 'the queued delivery after the turn is shown: ' + text);
  const before = textsOf(log, 'turnfoot').filter((line) => line.includes('NOT_SEEN')).length;
  assert.equal(before, 1, 'the NOT_SEEN receipt is rendered once');
  await seam.refreshAffordances();
  const after = textsOf(log, 'turnfoot').filter((line) => line.includes('NOT_SEEN')).length;
  assert.equal(after, 1, 'a repeated read of the same receipts does not duplicate them');
});

test('face: no fork or side-chat control exists in the DOM', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  for (const id of ['chat-steer', 'chat-queue', 'chat-stop', 'chat-send', 'chat-live-actions', 'slash-menu', 'chat-mode']) {
    assert.match(html, new RegExp('id="' + id + '"'), 'the face ships ' + id);
  }
  assert.equal(/id="chat-compact"/.test(html), false, 'the face does not ship a COMPACT button');
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g)).map((m) => m[1]);
  assert.deepEqual(ids.filter((id) => /fork|side[-_]?chat/i.test(id)), [], 'no fork or side-chat control id exists');
  const buttons = Array.from(html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)).map((m) => m[1].replace(/<[^>]+>/g, ''));
  assert.deepEqual(buttons.filter((label) => /\b(FORK|SIDE CHAT)\b/i.test(label)), [], 'no fork or side-chat button exists');
  assert.equal(app.includes('/api/session/fork'), false, 'the face does not post /api/session/fork');
  assert.equal(app.includes('/api/session/side-chat'), false, 'the face does not post /api/session/side-chat');
});

test('face: STEER, QUEUE and STOP appear only while a turn is live', async () => {
  const { document } = wall({});
  await import('../src/ui/desktop/app.js?ws2-live-controls');
  const seam = globalThis.window.__cipherFace;
  await tick();
  const wrap = document.getElementById('chat-live-actions');
  const stop = document.getElementById('chat-stop');
  assert.equal(wrap.hidden, true, 'STEER/QUEUE are hidden while idle');
  assert.equal(stop.hidden, true, 'STOP is hidden while idle');
  seam.applyTurn({ live: true, phase: null, outcome: null });
  assert.equal(wrap.hidden, false, 'STEER/QUEUE appear while a turn is live');
  assert.equal(stop.hidden, false, 'STOP appears while a turn is live');
  assert.equal(document.getElementById('chat-steer').disabled, false);
  seam.applyTurn({ live: false, phase: null, outcome: 'ok' });
  assert.equal(wrap.hidden, true, 'STEER/QUEUE hide again when the turn closes');
  assert.equal(stop.hidden, true, 'STOP hides again when the turn closes');
});

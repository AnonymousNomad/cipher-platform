// WS-4 ITEM 4 - the reasoning-volume / output-ceiling receipt in both clients.
// The daemon's /api/turn snapshot carries the turn-budget receipt (ceiling).
// Both clients must render exactly what the daemon sent: "thinking N tok of
// ceiling M (output O)", and NOT MEASURED at the point of use when absent.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/tui/main.mjs';

const RECEIPT = {
  schema: 'cipher-harness-turn-budget/1',
  thinking_tokens: 812, output_tokens: 356, used_tokens: 1168,
  ceiling_tokens: 2048, headroom_tokens: 880, over_ceiling: false, reason: null,
  thinking_tokens_source: 'estimated from the thinking text; the engine reports no thinking token count',
  output_limit_tokens: 2048,
  output_allowance: { schema: 'cipher-harness-turn-budget/1', output_ceiling_tokens: 2048, ceiling_tokens: 2048, remaining_room_tokens: 6000, output_reserve_tokens: 2048, floor_tokens: 256, output_allowance: { thinking_tokens: 0, allowance_tokens: 2048 }, allowance_tokens: 2048, limit_tokens: 2048 },
};

test('terminal sendTurn attaches /api/turn.ceiling and renderTurn prints it', async () => {
  const asked = [];
  const client = {
    token: null, baseUrl: '',
    post: async (path) => { asked.push(path); return { ok: true, status: 200, data: { reply: 'pong', state: 'idle', mark: { model: 'm.gguf', summary: '8.7 tok/s' } } }; },
    get: async (path) => { asked.push(path); return { ok: true, status: 200, data: { live: false, ceiling: RECEIPT } }; },
  };
  const ctx = { client, mode: 'none', stream: { isTTY: false }, cloud: null };
  const res = await M.sendTurn(ctx, 'ping');
  assert.ok(asked.includes('/api/turn'), 'the terminal reads the turn receipt snapshot');
  assert.deepEqual(res.data.ceiling, RECEIPT);
  const text = M.renderTurn('none', res.data, 90).join('\n');
  assert.match(text, /thinking 812 tok of ceiling 2048 \(output 356\)/);
});

test('terminal sendTurn with no ceiling says NOT MEASURED, never a zero', async () => {
  const client = {
    token: null, baseUrl: '',
    post: async () => ({ ok: true, status: 200, data: { reply: 'pong', state: 'idle', mark: { model: 'm.gguf', summary: '8.7 tok/s' } } }),
    get: async () => ({ ok: false, status: 503, data: null, error: 'HTTP_503' }),
  };
  const ctx = { client, mode: 'none', stream: { isTTY: false }, cloud: null };
  const res = await M.sendTurn(ctx, 'ping');
  const text = M.renderTurn('none', res.data, 90).join('\n');
  assert.match(text, /thinking NOT MEASURED/);
  assert.equal(/thinking \d+ tok of ceiling/.test(text), false);
});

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
    querySelectorAll() { return []; }, querySelector() { return null; }, focus() {},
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

test('face: the finished live turn reads /api/turn and shows the ceiling receipt without waiting for the poll', async () => {
  const document = dom();
  let posted = false;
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
    if (path === '/api/thinking') return ok({ enabled: true, available: true });
    if (path === '/api/turn') return ok({ live: false, phase: null, outcome: 'ok', ceiling: posted ? RECEIPT : null });
    if (path === '/api/chat' && options.method === 'POST') {
      posted = true;
      return ok({ reply: 'pong', state: 'idle', mark: { run: 'r1', model: 'm.gguf', summary: '8.7 tok/s' } });
    }
    return ok({});
  };
  await import('../src/ui/desktop/app.js?ws4-ceiling-live');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 60));
  const log = document.getElementById('chat-log');
  document.getElementById('chat-input').value = 'ping';
  await seam.send();
  const foot = log.children.filter((c) => c.className === 'turnfoot').at(-1);
  const vol = foot && (foot.children || []).find((c) => c.className === 'turnvol');
  assert.ok(vol, 'the turn receipt carries the volume node');
  assert.match(String(vol.textContent), /thinking 812 tok of ceiling 2048 \(output 356\)/, 'live turn receipt: ' + innerText(foot));
  assert.ok(calls.filter((c) => c.path === '/api/turn').length >= 2, 'the face re-read /api/turn after the turn closed');
});

test('face: a turn with no ceiling receipt shows NOT MEASURED even after the receipt refresh', async () => {
  const document = dom();
  let posted = false;
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') return ok({ turns: [] });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/thinking') return ok({ enabled: true, available: true });
    if (path === '/api/turn') return ok({ live: false, phase: null, outcome: 'ok', ceiling: null });
    if (path === '/api/chat' && options.method === 'POST') { posted = true; return ok({ reply: 'pong', state: 'idle', mark: { model: 'm.gguf', summary: '8.7 tok/s' } }); }
    return ok({});
  };
  await import('../src/ui/desktop/app.js?ws4-ceiling-none');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 60));
  document.getElementById('chat-input').value = 'ping';
  await seam.send();
  const log = document.getElementById('chat-log');
  const foot = log.children.filter((c) => c.className === 'turnfoot').at(-1);
  const vol = foot && (foot.children || []).find((c) => c.className === 'turnvol');
  assert.ok(vol);
  assert.match(String(vol.textContent), /thinking NOT MEASURED/);
  assert.equal(/thinking \d+ tok of ceiling/.test(String(vol.textContent)), false);
});

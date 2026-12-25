// WS4 - THE IDENTITY LINE NAMES THE MODEL ACTUALLY SERVING.
//
// Owner requirement (2026-12-23): the identity line reads ACTOR / MODEL,
// cipher/<the model actually serving>, and never cipher/cipher. The desktop
// reply line and the terminal prompt both carry it. The model comes from the
// turn's own receipt (mark.model / serving identity record), never from a
// model menu selection and never from an engine card poll; when the daemon has
// reported no model the line says "model NOT REPORTED" plainly.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promptLines, visibleLength } from '../src/tui/render.mjs';
import * as tuiMain from '../src/tui/main.mjs';

const refreshContext = (...args) => tuiMain.refreshContext(...args);
const promptModel = (...args) => tuiMain.promptModel(...args);

// ---- terminal: prompt composer identity ------------------------------------

test('terminal: the prompt identity reads cipher/<model> and keeps the READY tag', () => {
  const [top] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'LFM3-Omni 2B', engine: 'READY', width: 80, model: 'LFM3-Omni-2B.gguf' });
  assert.match(top, /^┌──\[cipher\/LFM3-Omni-2B\.gguf\]-\[E:\/pc-manager\]/);
  assert.ok(top.includes('● READY · LFM3-Omni 2B'), 'the READY tag shape is unchanged');
  assert.equal(top.includes('cipher/cipher'), false);
  assert.equal(visibleLength(top), 80);
});

test('terminal: the identity never reads cipher/cipher and says NOT REPORTED honestly', () => {
  const [missing] = promptLines('none', { tier: '', engine: 'READY', width: 90 });
  assert.ok(missing.includes('[cipher/model NOT REPORTED]'));
  assert.equal(missing.includes('cipher/cipher'), false);
  // A model record that merely repeats the actor is not a model identity.
  const [repeatsActor] = promptLines('none', { tier: '', engine: 'READY', width: 90, model: 'cipher' });
  assert.ok(repeatsActor.includes('[cipher/model NOT REPORTED]'));
  assert.equal(repeatsActor.includes('cipher/cipher'), false);
});

test('terminal: the identity follows a model switch', () => {
  const [a] = promptLines('none', { tier: 'LFM3-Omni 2B', engine: 'READY', width: 90, model: 'Model-A.gguf' });
  const [b] = promptLines('none', { tier: 'LFM3-Omni 2B', engine: 'READY', width: 90, model: 'Model-B.gguf' });
  assert.ok(a.includes('[cipher/Model-A.gguf]'));
  assert.ok(b.includes('[cipher/Model-B.gguf]'));
  assert.notEqual(a, b, 'a switched serving model changes the identity line');
  assert.equal(visibleLength(a), 90);
  assert.equal(visibleLength(b), 90);
});

// ---- terminal: serving record plumbing -------------------------------------

function withHome(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws4-id-'));
  const prev = process.env.CIPHER_HOME;
  process.env.CIPHER_HOME = dir;
  t.after(() => { if (prev === undefined) delete process.env.CIPHER_HOME; else process.env.CIPHER_HOME = prev; fs.rmSync(dir, { recursive: true, force: true }); });
  return dir;
}

function fakeClient(handler) {
  const call = (method) => async (pathName, body, opts = {}) => handler({ method, pathName, body, opts });
  return { get: call('GET'), post: call('POST') };
}

test('terminal: refreshContext follows the serving identity record on a swap without a reload', async (t) => {
  withHome(t);
  let liveModel = 'Model-A.gguf';
  const c = fakeClient(({ pathName }) => pathName === '/api/engine'
    ? { ok: true, status: 200, data: { ready: true, system: { engine: { model: liveModel, arch_family: 'lfm3', lifecycle: 'READY' }, config: { ctx_len: 8192 } } } }
    : { ok: true, status: 200, data: { active_tier: 'cipher', active_label: 'LFM3-Omni 2B', live_tier: 'cipher', live_model: liveModel, tiers: [{ id: 'cipher', label: 'LFM3-Omni 2B', ready: true }] } });
  const ctx = { client: c };
  const first = await refreshContext(ctx);
  assert.equal(first.servingModel, 'Model-A.gguf');
  assert.equal(promptModel(first), 'Model-A.gguf');
  liveModel = 'Model-B.gguf';
  const second = await refreshContext(ctx);
  assert.equal(second.servingModel, 'Model-B.gguf', 'a swap re-reads the serving model without a reload');
  assert.equal(promptModel(second), 'Model-B.gguf');
  const [top] = promptLines('none', { tier: 'LFM3-Omni 2B', engine: 'READY', width: 90, model: promptModel(second) });
  assert.ok(top.includes('[cipher/Model-B.gguf]'));
});

test('terminal: an unreported serving model yields the honest identity', async (t) => {
  withHome(t);
  const c = fakeClient(({ pathName }) => pathName === '/api/engine'
    ? { ok: true, status: 200, data: { ready: true, system: { engine: {}, config: {} } } }
    : { ok: true, status: 200, data: { active_tier: 'cipher', active_label: '', live_tier: '', tiers: [] } });
  const e = await refreshContext({ client: c });
  assert.equal(e.servingModel, '');
  assert.equal(promptModel(e), '');
  const [top] = promptLines('none', { tier: e.tier || '', engine: e.status, width: 90, model: promptModel(e) });
  assert.ok(top.includes('[cipher/model NOT REPORTED]'));
  assert.equal(top.includes('cipher/cipher'), false);
});

test('terminal: a selected cloud model supplies the identity label the receipt carries', () => {
  assert.equal(
    promptModel({ cloud: { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' }, servingModel: 'Local.gguf' }),
    'cloud:nvidia/qwen/qwen4-35b-a3b',
  );
});

// ---- desktop: the shipped transcript identity line -------------------------

function node(extra = {}) {
  const n = {
    id: '', textContent: '', value: '', disabled: false, className: '', dataset: {},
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

function innerText(n) {
  let out = String(n.textContent || '');
  for (const child of n.children || []) out += innerText(child);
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

const modelWhos = (log) => textsOf(log, 'who').filter((t) => t.startsWith('┌─[cipher/'));

function installBase(windowExtra = {}) {
  const document = dom();
  globalThis.window = { __cipherFace: { ...windowExtra } };
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  return document;
}

const okBody = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });

test('desktop: a completed turn names the model its receipt reports', async () => {
  const document = installBase();
  globalThis.fetch = async (p) => {
    if (p === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (p === '/api/chat/history') return okBody({
      turns: [{ operator: 'hello', reply: 'hi there', mark: { model: 'LFM3-Omni-2B.gguf', summary: '12 tok/s' } }],
    });
    if (p === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'card-card-model' } });
    if (p === '/api/turn') return okBody({ live: false });
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?ws4-known');
  await new Promise((resolve) => setTimeout(resolve, 60));
  const log = document.getElementById('chat-log');
  assert.deepEqual(modelWhos(log), ['┌─[cipher/LFM3-Omni-2B.gguf]']);
  assert.equal(innerText(log).includes('cipher/cipher'), false);
});

test('desktop: an unreported model says NOT REPORTED, never cipher/cipher', async () => {
  const document = installBase({ model: 'cipher' });
  globalThis.fetch = async (p) => {
    if (p === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (p === '/api/chat/history') return okBody({
      turns: [{ operator: 'hello', reply: 'hi there' }],
    });
    if (p === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'cipher' } });
    if (p === '/api/turn') return okBody({ live: false });
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?ws4-unknown');
  await new Promise((resolve) => setTimeout(resolve, 60));
  const log = document.getElementById('chat-log');
  assert.deepEqual(modelWhos(log), ['┌─[cipher/model NOT REPORTED]']);
  assert.equal(innerText(log).includes('cipher/cipher'), false, 'the actor must never stand in for the model');
});

test('desktop: the identity follows a model switch without a reload', async () => {
  const document = installBase();
  const turns = [{ operator: 'first', reply: 'first answer', mark: { model: 'Model-A.gguf', summary: 'a', run: 'run-1' } }];
  globalThis.fetch = async (p, options = {}) => {
    if (p === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (p === '/api/chat/history') return okBody({ turns });
    if (p === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'Model-A.gguf' } });
    if (p === '/api/turn') return okBody({ live: false });
    if (p === '/api/chat' && options.method === 'POST') {
      const body = { reply: 'second answer', mark: { model: 'Model-B.gguf', summary: 'b', run: 'run-2' } };
      turns.push({ operator: JSON.parse(options.body).message, reply: body.reply, mark: body.mark });
      return okBody(body);
    }
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?ws4-switch');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 60));
  const log = document.getElementById('chat-log');
  assert.deepEqual(modelWhos(log), ['┌─[cipher/Model-A.gguf]']);
  document.getElementById('chat-input').value = 'second question';
  await seam.send();
  assert.deepEqual(modelWhos(log), ['┌─[cipher/Model-A.gguf]', '┌─[cipher/Model-B.gguf]']);
  assert.equal(innerText(log).includes('cipher/cipher'), false);
});

test('desktop: the live streaming line does not borrow the engine card or menu pick as the model', async () => {
  const document = installBase({ model: 'cipher' });
  let lane = null;
  globalThis.EventSource = class {
    constructor() { lane = this; }
    addEventListener(name, fn) { this.listeners = this.listeners || {}; this.listeners[name] = fn; }
  };
  globalThis.fetch = async (p) => {
    if (p === '/api/session') return okBody({ csrf: 'test-csrf' });
    if (p === '/api/chat/history') return okBody({ turns: [] });
    if (p === '/api/engine') return okBody({ supervisor: { ready: true, phase: 'READY', model: 'card-card-model' } });
    if (p === '/api/turn') return okBody({ live: false });
    return okBody({});
  };
  await import('../src/ui/desktop/app.js?ws4-live');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.ok(lane && lane.listeners && lane.listeners.message);
  lane.listeners.message({ data: JSON.stringify({ type: 'model.delta', text: 'streaming ' }) });
  const log = document.getElementById('chat-log');
  assert.deepEqual(modelWhos(log), ['┌─[cipher/model NOT REPORTED]']);
  assert.equal(innerText(log).includes('cipher/cipher'), false);
});

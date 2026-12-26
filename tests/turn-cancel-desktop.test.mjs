// TURN CANCELLATION — DESKTOP FACE.
// The STOP control is disabled unless a turn is live and posts the cancel
// route when clicked; a cancelled turn's THINKING PROCESS card says cancelled,
// never complete.

import test from 'node:test';
import assert from 'node:assert/strict';
import { reasoningFromBody, reasoningFromTurn, stateText, noSummaryLine } from '../src/ui/desktop/reasoning.js';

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

test('a cancelled turn reasoning record is state cancelled, never recorded/complete', () => {
  const bodyReasoning = reasoningFromBody({
    failure: { kind: 'CANCELLED', cause: ['the operator cancelled the turn'] },
    execution_trace: {
      events: [{ kind: 'model.reasoning_summary.completed', data: { text: 'partial thought' } }],
      reasoning: { capability: 'declared-summary-channel-observed', userFacingSummary: true },
      model: { name: 'test-model' },
    },
    mark: { model: 'test-model' },
  });
  assert.equal(bodyReasoning.state, 'cancelled');
  assert.equal(bodyReasoning.text, 'partial thought', 'reasoning that arrived before cancellation is kept');
  const turnReasoning = reasoningFromTurn({
    failure: { kind: 'CANCELLED' },
    mark: { model: 'test-model' },
    execution_trace: { events: [{ kind: 'route.completed', data: { failureKind: 'CANCELLED', cancelled: true } }] },
  });
  assert.equal(turnReasoning.state, 'cancelled');
  const traceOnly = reasoningFromTurn({
    mark: { model: 'test-model' },
    execution_trace: { events: [{ kind: 'route.completed', data: { failureKind: 'CANCELLED', cancelled: true } }] },
  });
  assert.equal(traceOnly.state, 'cancelled', 'history without a turn.failure field still carries the cancelled marker');
  assert.equal(stateText('cancelled'), 'cancelled');
  assert.doesNotMatch(stateText('cancelled'), /complete/i);
  assert.match(noSummaryLine('cancelled'), /cancel/i);
});

test('the shipped face STOP control is disabled unless a turn is live and posts the cancel route', async () => {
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
    if (path === '/api/chat/cancel' && options.method === 'POST') return ok({ ok: true, cancelled: true });
    return ok({});
  };

  await import('../src/ui/desktop/app.js?stop-control');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const stop = document.getElementById('chat-stop');
  assert.ok(stop, 'the face must have a STOP control');
  assert.equal(stop.disabled, true, 'STOP is disabled when no turn is live');
  seam.applyTurn({ live: true, phase: null, outcome: null });
  assert.equal(stop.disabled, false, 'STOP is enabled while a turn is live');
  seam.applyTurn({ live: false, phase: null, outcome: 'ok' });
  assert.equal(stop.disabled, true, 'STOP is disabled again after the turn closes');
  seam.applyTurn({ live: true, phase: null, outcome: null });
  const click = (stop.listeners.click || [])[0];
  assert.ok(click, 'STOP must have a click handler');
  await click({ preventDefault() {} });
  const cancel = calls.find((c) => c.path === '/api/chat/cancel' && c.options.method === 'POST');
  assert.ok(cancel, 'clicking STOP must post /api/chat/cancel');
  const headers = cancel.options.headers || {};
  assert.equal(headers['x-cipher-csrf'], 'test-csrf');
});

test('a cancelled turn paints its THINKING PROCESS card as cancelled, never complete', async () => {
  const document = dom();
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  const message = 'a long question that gets cancelled';
  globalThis.fetch = async (path, options = {}) => {
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/chat/history') {
      return ok({ turns: [{
        operator: message,
        reply: 'The turn was cancelled before it finished. Failure class: CANCELLED.',
        failure: { kind: 'CANCELLED' },
        mark: { run: 'run-cancelled-1', model: 'test-model' },
        execution_trace: {
          model: { name: 'test-model' },
          events: [{ kind: 'route.completed', data: { failureKind: 'CANCELLED', cancelled: true } }],
        },
      }] });
    }
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'test-model' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/turn') return ok({ live: false });
    if (path === '/api/chat' && options.method === 'POST') {
      return ok({
        reply: 'The turn was cancelled before it finished. Failure class: CANCELLED.',
        failure: { kind: 'CANCELLED' },
        mark: { run: 'run-cancelled-1', model: 'test-model' },
        execution_trace: { events: [{ kind: 'route.completed', data: { failureKind: 'CANCELLED', cancelled: true } }] },
      });
    }
    return ok({});
  };

  await import('../src/ui/desktop/app.js?cancelled-card');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 50));
  document.getElementById('chat-input').value = message;
  await seam.send();
  const meta = document.getElementById('think-state').textContent;
  assert.match(meta, /cancelled/i, 'the THINKING PROCESS card must say cancelled');
  assert.doesNotMatch(meta, /complete/i, 'a cancelled turn must never show the card as complete');
  assert.equal(seam.state, 'idle', 'a cancelled turn returns the rail to idle, never ERROR');
  seam.applyTurn({ live: false, phase: null, outcome: 'fault', reason: 'CANCELLED' });
  assert.equal(seam.state, 'idle', 'a cancelled close reason is not an error chip');
  seam.applyTurn({ live: false, phase: null, outcome: 'fault', reason: 'ENGINE_UNAVAILABLE' });
  assert.equal(seam.state, 'error', 'a real fault still paints ERROR');
});

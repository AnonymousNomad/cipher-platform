// WS-4 ITEMS 1-4 — the desktop face renders the turn receipt the daemon sends.
// The face used to pass only { reply } to appendTurn, paint an empty cloud
// reply as success, label the reply with the engine poll model instead of
// mark.model, and fold THINKING PROCESS with no reasoning volume. These tests
// drive the shipped module against a stand-in DOM and a stubbed daemon.
import test from 'node:test';
import assert from 'node:assert/strict';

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

const MODEL = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
const ENGINE_POLL_MODEL = 'seam-poll-model.gguf';

function wall({ history = [], chat = null, cloud = null } = {}) {
  const document = dom();
  const calls = [];
  let posted = false;
  globalThis.window = globalThis.window || {};
  globalThis.document = document;
  globalThis.setInterval = () => 0;
  globalThis.EventSource = undefined;
  globalThis.fetch = async (path, options = {}) => {
    calls.push({ path, options });
    const ok = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (path === '/api/session') return ok({ csrf: 'test-csrf' });
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: ENGINE_POLL_MODEL }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/thinking') return ok({ enabled: true, available: true });
    if (path === '/api/turn') return ok({ live: false, phase: null, outcome: 'ok' });
    if (path === '/api/chat/history') return ok({ turns: posted && chat && chat.historyTurn ? [chat.historyTurn] : history });
    if (path === '/api/chat' && options.method === 'POST') {
      posted = true;
      return ok(chat ? chat.body : { reply: 'ok' });
    }
    if (path === '/api/cloud/mission' && options.method === 'POST') return ok(cloud || {});
    return ok({});
  };
  return { document, calls };
}

test('face: a local turn prints mark.summary, serving evidence, state, failure, delivery and the answering model', async () => {
  const { document } = wall({
    chat: {
      body: {
        reply: 'Lisbon.',
        state: 'concerned',
        mark: { run: 'run-4', model: MODEL, summary: '24.1 tok/s · 2246→130 tok' },
        evidence: { status: 'UNMEASURED', matches_serving_model: false, reason: 'model digest not measured' },
        failure: { kind: 'ENGINE_LIMIT', headline: 'the turn stopped early' },
        delivery: { queued_delivered: 1, queued_turns: [{ id: 'q1', reply: 'queued follow-up', state: 'idle' }] },
      },
      historyTurn: { id: 't1', operator: 'hello', reply: 'Lisbon.', mark: { run: 'run-4', model: MODEL, summary: '24.1 tok/s · 2246→130 tok' } },
    },
  });
  await import('../src/ui/desktop/app.js?ws4-local');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 60));
  document.getElementById('chat-input').value = 'hello';
  await seam.send();
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('24.1 tok/s · 2246→130 tok'), 'mark.summary is rendered: ' + text);
  assert.ok(text.includes('serving evidence UNMEASURED · model digest not measured'), 'serving evidence status and reason: ' + text);
  assert.ok(text.includes('state concerned'), 'state is rendered: ' + text);
  assert.ok(text.includes('failure: ENGINE_LIMIT — the turn stopped early'), 'failure kind and headline: ' + text);
  assert.ok(text.includes('queued → queued follow-up'), 'delivery of a queued turn: ' + text);
  const headers = textsOf(log, 'who');
  assert.ok(headers.some((h) => h.includes(MODEL)), 'reply header names mark.model: ' + headers.join(' | '));
  assert.equal(headers.some((h) => h.includes(ENGINE_POLL_MODEL)), false, 'reply header must not name the engine poll model');
  assert.equal(seam.state, 'error', 'a failed turn sets the error state');
});

test('face: a cloud mission with an empty run.text is a failure, never an answer', async () => {
  const { document } = wall({
    cloud: {
      ok: true,
      run: { text: '', model_result: 'NOT_A_MODEL_RESULT', run_id: 'harness-run-y', started_at: '2026-12-23T00:00:00.000Z', finished_at: '2026-12-23T00:00:05.000Z' },
      honesty: { provider_refusal: { error: 'PROVIDER_TRANSPORT_FAILED', detail: 'read ECONNRESET' }, usage: { total: 0 } },
      mission: { state: 'FAILED', error: 'PROVIDER_TRANSPORT_FAILED' },
    },
  });
  await import('../src/ui/desktop/app.js?ws4-cloud-empty');
  const seam = globalThis.window.__cipherFace;
  seam.cloudPick = { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' };
  await new Promise((resolve) => setTimeout(resolve, 60));
  document.getElementById('chat-input').value = 'hello cloud';
  await seam.send();
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('NO MODEL ANSWER'), 'failure mapping is shown: ' + text);
  assert.ok(text.includes('PROVIDER_TRANSPORT_FAILED'), 'refusal error is named: ' + text);
  assert.ok(text.includes('failure: PROVIDER_TRANSPORT_FAILED — read ECONNRESET'), 'failure kind and headline: ' + text);
  assert.ok(text.includes('NOT A MODEL RESULT'), 'mark summary says NOT A MODEL RESULT: ' + text);
  assert.equal(text.includes('completed with no text'), false, 'an empty cloud reply must not be painted as a success');
  assert.equal(seam.state, 'error', 'an empty cloud reply sets the error state');
  const headers = textsOf(log, 'who');
  assert.ok(headers.some((h) => h.includes('cloud:nvidia/qwen/qwen4-35b-a3b')), 'reply header names the cloud mark model: ' + headers.join(' | '));
});

test('face: a cloud mission with text but a non-REAL result is a failure, never an answer', async () => {
  const { document } = wall({
    cloud: {
      ok: true,
      run: { text: 'looks like an answer', model_result: 'NOT_A_MODEL_RESULT', run_id: 'harness-run-z' },
      honesty: { usage: { total: 0 } },
      mission: { state: 'FAILED', error: 'NOT_A_MODEL_RESULT' },
    },
  });
  await import('../src/ui/desktop/app.js?ws4-cloud-notreal');
  const seam = globalThis.window.__cipherFace;
  seam.cloudPick = { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' };
  await new Promise((resolve) => setTimeout(resolve, 60));
  document.getElementById('chat-input').value = 'hello cloud';
  await seam.send();
  const text = innerText(document.getElementById('chat-log'));
  assert.ok(text.includes('NO MODEL ANSWER'), text);
  assert.equal(text.includes('looks like an answer'), false, 'a non-REAL result must not be painted as an answer');
  assert.equal(seam.state, 'error');
});

test('face: a cloud mission with REAL_MODEL_RESULT and text renders the reply with the cloud mark', async () => {
  const { document } = wall({
    cloud: {
      ok: true,
      run: { text: 'pong', model_result: 'REAL_MODEL_RESULT', run_id: 'harness-run-x', started_at: '2026-12-23T00:00:00.000Z', finished_at: '2026-12-23T00:00:42.000Z' },
      honesty: { usage: { total: 45 } },
      mission: { state: 'DONE' },
    },
  });
  await import('../src/ui/desktop/app.js?ws4-cloud-real');
  const seam = globalThis.window.__cipherFace;
  seam.cloudPick = { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' };
  await new Promise((resolve) => setTimeout(resolve, 60));
  document.getElementById('chat-input').value = 'ping cloud';
  await seam.send();
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('pong'));
  assert.ok(text.includes('cloud:nvidia/qwen/qwen4-35b-a3b · 42s · 45 tok'), 'cloud mark summary: ' + text);
  assert.equal(text.includes('NO MODEL ANSWER'), false);
  assert.equal(seam.state, 'done');
  const headers = textsOf(log, 'who');
  assert.ok(headers.some((h) => h.includes('cloud:nvidia/qwen/qwen4-35b-a3b')));
});

test('face: history rows render the recorded mark model and summary', async () => {
  const { document } = wall({
    history: [{
      id: 'h1', ts: '2026-12-23T17:42:45.186Z', operator: 'what is cipher?', reply: 'A local AI assistant.', state: 'idle',
      mark: { model: MODEL, summary: '12.0 tok/s · 40→12 tok' },
      execution_trace: {
        model: { name: MODEL },
        reasoning: { capability: 'declared-summary-channel-observed', userFacingSummary: true, privateReasoningObserved: true },
        events: [{ kind: 'model.reasoning_summary.completed', data: { text: 'A short plan.' } }],
      },
    }],
  });
  await import('../src/ui/desktop/app.js?ws4-history');
  await new Promise((resolve) => setTimeout(resolve, 60));
  const log = document.getElementById('chat-log');
  const text = innerText(log);
  assert.ok(text.includes('12.0 tok/s · 40→12 tok'), 'history mark.summary: ' + text);
  const headers = textsOf(log, 'who');
  assert.ok(headers.some((h) => h.includes(MODEL)), 'history reply header names mark.model: ' + headers.join(' | '));
  assert.equal(headers.some((h) => h.includes(ENGINE_POLL_MODEL)), false, 'history header must not use the engine poll model');
});

test('face: the reasoning-volume receipt is shown against its ceiling, NOT MEASURED when absent', async () => {
  const { document } = wall({
    history: [{
      id: 'vol-1', ts: '2026-12-23T17:42:45.186Z', operator: 'q', reply: 'a', state: 'idle',
      mark: { model: MODEL, summary: '12.0 tok/s' },
      execution_trace: {
        model: { name: MODEL },
        reasoning: { capability: 'declared-summary-channel-observed', userFacingSummary: true, privateReasoningObserved: true },
        events: [{ kind: 'model.reasoning_summary.completed', data: { text: 'Plan first.' } }],
      },
    }],
  });
  await import('../src/ui/desktop/app.js?ws4-volume');
  const seam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 60));
  const log = document.getElementById('chat-log');
  const vol = () => {
    const foot = log.children.filter((c) => c.className === 'turnfoot').at(-1);
    const node = foot && (foot.children || []).find((c) => c.className === 'turnvol');
    return node ? String(node.textContent) : '';
  };
  assert.ok(vol(), 'the latest turn receipt carries a reasoning-volume node');
  assert.match(vol(), /thinking NOT MEASURED/, 'no receipt yet -> NOT MEASURED');
  seam.applyTurn({ live: false, phase: null, outcome: 'ok', ceiling: { schema: 'cipher.turn-budget/1', thinking_tokens: 812, output_tokens: 356, used_tokens: 1168, ceiling_tokens: 2048 } });
  assert.match(vol(), /thinking 812 tok of ceiling 2048 \(output 356\)/, 'receipt line: ' + vol());
  const text = innerText(log);
  assert.ok(text.includes('thinking 812 tok of ceiling 2048 (output 356)'), 'the volume is printed in the transcript: ' + text);
  seam.applyTurn({ live: false, phase: null, outcome: 'ok', ceiling: null });
  assert.match(vol(), /thinking NOT MEASURED/, 'receipt absent again -> NOT MEASURED');
});

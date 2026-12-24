// WS-5 ITEM 5 + WS-4 ITEM 6 — ONE TURN-EVIDENCE OBJECT FOR LOCAL AND CLOUD.
//
// A local turn body (/api/chat) and a cloud mission body (/api/cloud/mission)
// normalise to the same evidence object, the face and the terminal render that
// one object with the same fields, and the per-provider contract fixtures prove
// the three cloud slots' real response shapes all normalise identically past
// the mocked seam.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normaliseTurnEvidence, evidenceLine, usageLine, delegationLine, guardRefusalsLine,
} from '../src/ui/desktop/reasoning.js';
import { renderTurn, cloudMissionToTurn } from '../src/tui/main.mjs';
import { createCloudTransport } from '../src/cloud/transport.mjs';
import { createCloudModelProvider } from '../src/cloud/provider.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { slotById } from '../src/cloud/providers.mjs';
import { createHarnessService, SERVICE_TOOLS } from '../src/harness/service.mjs';

const EVIDENCE_KEYS = ['reply', 'mark', 'evidence', 'usage', 'failure', 'delegation', 'guard_refusals'];

const LOCAL_BODY = {
  reply: 'Lisbon.',
  state: 'idle',
  mark: { model: 'gemma.gguf', summary: '24.1 tok/s · 2246→130 tok', usage: { prompt_tokens: 2246, completion_tokens: 130, total_tokens: 2376 } },
  evidence: { status: 'MEASURED', matches_serving_model: true, reason: null, revision: { artifact_sha256: 'sha' } },
  failure: null,
  data: { guard_refusals: [{ reason: 'CLAIM_REJECTED', tool: 'fs_read' }] },
  delegation: { schema: 'cipher-delegation-turn/1', mode: 'ASK', reviewer: 'injected', reviews: [], main_model_unchanged: true },
};

const CLOUD_BODY = {
  ok: true,
  run: { text: 'pong', model_result: 'REAL_MODEL_RESULT', run_id: 'harness-run-x', started_at: '2026-12-23T00:00:00.000Z', finished_at: '2026-12-23T00:00:42.000Z' },
  receipts: [],
  mission: { state: 'COMPLETE' },
  honesty: {
    provider: 'cloud:nvidia',
    model_result: 'REAL_MODEL_RESULT',
    real_model_gate: 'RUN',
    network_egress: 'DECLARED',
    egress_host: 'integrate.api.nvidia.com',
    credits_spent: 0,
    cost_state: 'NOT_REPORTED',
    usage: { prompt: 20, completion: 4, total: 24 },
    provider_refusal: null,
  },
  longitudinal: null,
  error: null,
};

// ---- pure normaliser ---------------------------------------------------------

test('a local turn body and a cloud mission body produce the same seven keys', () => {
  const local = normaliseTurnEvidence(LOCAL_BODY);
  const cloud = normaliseTurnEvidence(CLOUD_BODY, { pick: { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' } });
  assert.deepEqual(Object.keys(local).sort(), EVIDENCE_KEYS.slice().sort());
  assert.deepEqual(Object.keys(cloud).sort(), EVIDENCE_KEYS.slice().sort());
  assert.equal(local.reply, 'Lisbon.');
  assert.equal(local.evidence, LOCAL_BODY.evidence, 'the local serving evidence passes through unchanged');
  assert.deepEqual(local.usage, { prompt_tokens: 2246, completion_tokens: 130, total_tokens: 2376 });
  assert.deepEqual(local.guard_refusals, LOCAL_BODY.data.guard_refusals);
  assert.equal(local.delegation.mode, 'ASK');
  assert.equal(cloud.reply, 'pong');
  assert.equal(cloud.evidence.status, 'NOT_APPLICABLE');
  assert.equal(cloud.evidence.matches_serving_model, false);
  assert.deepEqual(cloud.evidence.honesty, CLOUD_BODY.honesty, 'the provider honesty block travels whole');
  assert.equal(cloud.guard_refusals, null, 'a cloud mission runs no guard; null, never an empty array');
  assert.equal(cloud.failure, null);
});

test('the cloud evidence is the explicit NOT APPLICABLE plus honesty form', () => {
  const cloud = normaliseTurnEvidence(CLOUD_BODY, { pick: { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' } });
  const line = evidenceLine(cloud.evidence);
  assert.ok(line.includes('serving evidence NOT APPLICABLE'), line);
  assert.ok(line.includes('cloud mission'), line);
  assert.ok(line.includes('provider cloud:nvidia'), line);
  assert.ok(line.includes('REAL_MODEL_RESULT'), line);
  assert.ok(line.includes('gate RUN'), line);
  assert.ok(line.includes('egress DECLARED'), line);
  assert.ok(line.includes('credits 0'), line);
});

test('an unmeasured local field stays unmeasured and is marked at the point of use', () => {
  const norm = normaliseTurnEvidence({ reply: 'pong' });
  assert.equal(norm.evidence, null, 'no evidence is invented');
  assert.equal(norm.mark, null);
  assert.deepEqual(norm.usage, { prompt_tokens: null, completion_tokens: null, total_tokens: null });
  assert.equal(norm.delegation, null);
  assert.equal(norm.guard_refusals, null);
  assert.equal(evidenceLine(norm.evidence), 'serving evidence NOT MEASURED');
  assert.equal(usageLine(norm.usage), 'tokens NOT MEASURED');
  assert.equal(delegationLine(norm.delegation), '');
  assert.equal(guardRefusalsLine(norm.guard_refusals), '');
  const partial = normaliseTurnEvidence({ reply: 'x', evidence: { status: 'UNMEASURED', matches_serving_model: false, reason: null } });
  assert.equal(partial.evidence.reason, null, 'a missing reason is not filled in');
  assert.equal(evidenceLine(partial.evidence), 'serving evidence UNMEASURED');
});

// ---- per-provider contract fixtures past the mocked seam ---------------------

const SLOT_FIXTURES = {
  minimax: {
    model: 'MiniMax-M4',
    total: 24,
    response: {
      id: 'mm-chat-1', object: 'chat.completion', created: 1766500000, model: 'MiniMax-M4',
      choices: [{ index: 0, message: { role: 'assistant', content: 'DONE' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 18, completion_tokens: 6, total_tokens: 24, prompt_tokens_details: { cached_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 0 } },
      base_resp: { status_code: 0, status_msg: '' },
    },
  },
  nvidia: {
    model: 'qwen/qwen4-35b-a3b',
    total: 24,
    response: {
      id: 'nv-chat-1', object: 'chat.completion', created: 1766500000, model: 'qwen/qwen4-35b-a3b',
      choices: [{ index: 0, message: { role: 'assistant', content: 'DONE', reasoning_content: null }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 20, completion_tokens: 4, total_tokens: 24 },
    },
  },
  'amd-token-plan': {
    model: 'Clef',
    total: 21,
    response: {
      id: 'amd-chat-1', object: 'chat.completion', created: 1766500000, model: 'Clef',
      choices: [{ index: 0, message: { role: 'assistant', content: 'DONE' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 16, completion_tokens: 5, total_tokens: 21 },
    },
  },
};

async function cloudMissionFor(slotId) {
  const fixture = SLOT_FIXTURES[slotId];
  const slot = slotById(slotId);
  const fetchImpl = async () => ({ status: 200, headers: { get: () => null }, text: async () => JSON.stringify(fixture.response) });
  const transport = createCloudTransport({ slot, env: { [slot.key_env]: 'sk-TESTKEY-ONLY' }, fetchImpl });
  const meter = createMeter({ model: fixture.model, unit: slot.billing_unit, ceiling: { tokens: 100000, cost: null } });
  const provider = createCloudModelProvider({ slot, model: fixture.model, transport, meter, tools: SERVICE_TOOLS });
  const receipts = [];
  const service = createHarnessService({ receipts: { write: (r) => { receipts.push(r); return r; }, read: () => receipts.slice() } });
  const result = await service.runMission({
    objective: 'state the manifest',
    acceptance_criteria: ['the manifest exists'],
    model: { id: fixture.model, tier: 'cloud', execution: 'remote', role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_DISCOVERED', hosted_api_id: fixture.model },
    tier: 'cloud', execution: 'remote', provider, maxSteps: 3,
  });
  return {
    ok: result.ok === true,
    run: result.run || null,
    receipts: result.receipts || [],
    mission: result.mission || null,
    honesty: result.honesty || null,
    longitudinal: result.longitudinal,
    error: result.ok === true ? null : (result.error || 'MISSION_FAILED'),
  };
}

test('the three slots real response shapes normalise to one evidence object', async () => {
  const shaped = {};
  for (const slotId of ['minimax', 'nvidia', 'amd-token-plan']) {
    const fixture = SLOT_FIXTURES[slotId];
    const body = await cloudMissionFor(slotId);
    assert.equal(body.ok, true, slotId + ': ' + JSON.stringify(body.error || null));
    const norm = normaliseTurnEvidence(body, { pick: { provider: slotId, model: fixture.model } });
    assert.deepEqual(Object.keys(norm).sort(), EVIDENCE_KEYS.slice().sort(), slotId + ' emits the same keys');
    assert.equal(norm.reply, 'DONE', slotId);
    assert.equal(norm.evidence.status, 'NOT_APPLICABLE', slotId);
    assert.equal(norm.evidence.matches_serving_model, false, slotId);
    assert.deepEqual(norm.evidence.honesty, body.honesty, slotId + ' carries the honesty block whole');
    assert.equal(norm.evidence.honesty.model_result, 'REAL_MODEL_RESULT', slotId);
    assert.equal(norm.usage.total_tokens, fixture.total, slotId + ' keeps the measured total');
    assert.equal(norm.failure, null, slotId);
    assert.equal(norm.guard_refusals, null, slotId);
    const line = evidenceLine(norm.evidence);
    assert.ok(line.includes('serving evidence NOT APPLICABLE'), slotId + ': ' + line);
    assert.ok(line.includes('REAL_MODEL_RESULT'), slotId + ': ' + line);
    assert.ok(line.includes('egress DECLARED'), slotId + ': ' + line);
    // Without a pick the body itself names the provider and model.
    const derived = normaliseTurnEvidence(body);
    assert.ok(derived.mark.model.startsWith('cloud:' + slotId + '/'), slotId + ' mark: ' + derived.mark.model);
    shaped[slotId] = norm;
  }
  const base = shaped.minimax;
  for (const slotId of ['nvidia', 'amd-token-plan']) {
    assert.deepEqual(Object.keys(shaped[slotId]).sort(), Object.keys(base).sort());
    assert.deepEqual(Object.keys(shaped[slotId].evidence).sort(), Object.keys(base.evidence).sort());
    assert.deepEqual(Object.keys(shaped[slotId].usage).sort(), Object.keys(base.usage).sort());
  }
});

// ---- UI level: the face renders the same evidence fields ---------------------

function node(extra = {}) {
  return {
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
    if (path === '/api/engine') return ok({ supervisor: { ready: true, phase: 'READY', model: 'poll.gguf' }, model_identity: { sha256_observed: 'x' } });
    if (path === '/api/thinking') return ok({ enabled: true, available: true });
    if (path === '/api/turn') return ok({ live: false, phase: null, outcome: 'ok' });
    if (path === '/api/chat/history') return ok({ turns: posted && chat && chat.historyTurn ? [chat.historyTurn] : history });
    if (path === '/api/chat' && options.method === 'POST') { posted = true; return ok(chat ? chat.body : { reply: 'ok' }); }
    if (path === '/api/cloud/mission' && options.method === 'POST') return ok(cloud || {});
    return ok({});
  };
  return { document, calls };
}

function localUiBody() {
  return {
    reply: 'Lisbon.',
    state: 'idle',
    mark: { model: 'gemma.gguf', summary: '24.1 tok/s · 2246→130 tok', usage: { prompt_tokens: 2246, completion_tokens: 130, total_tokens: 2376 } },
    evidence: { status: 'UNMEASURED', matches_serving_model: false, reason: 'model digest not measured' },
    data: { guard_refusals: [{ reason: 'CLAIM_REJECTED', tool: 'fs_read' }] },
    delegation: { mode: 'ASK', reviewer: 'injected', reviews: [] },
  };
}

test('face: a local turn and a cloud turn render the same evidence fields in the chat log', async () => {
  const localBody = localUiBody();
  const localWall = wall({ chat: { body: localBody, historyTurn: { id: 't1', operator: 'hello', reply: 'Lisbon.', mark: localBody.mark } } });
  await import('../src/ui/desktop/app.js?ws5-local-evidence');
  const localSeam = globalThis.window.__cipherFace;
  await new Promise((resolve) => setTimeout(resolve, 60));
  localWall.document.getElementById('chat-input').value = 'hello';
  await localSeam.send();
  const localText = innerText(localWall.document.getElementById('chat-log'));
  assert.ok(localText.includes('serving evidence UNMEASURED · model digest not measured'), localText);
  assert.ok(localText.includes('tokens 2246→130 tok · total 2376'), localText);
  assert.ok(localText.includes('guard refusals CLAIM_REJECTED fs_read'), localText);
  assert.ok(localText.includes('delegation ASK'), localText);
  assert.ok(localText.includes('24.1 tok/s · 2246→130 tok'), localText);

  const cloudWall = wall({ cloud: CLOUD_BODY });
  await import('../src/ui/desktop/app.js?ws5-cloud-evidence');
  const cloudSeam = globalThis.window.__cipherFace;
  cloudSeam.cloudPick = { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' };
  await new Promise((resolve) => setTimeout(resolve, 60));
  cloudWall.document.getElementById('chat-input').value = 'ping cloud';
  await cloudSeam.send();
  const cloudText = innerText(cloudWall.document.getElementById('chat-log'));
  assert.ok(cloudText.includes('serving evidence NOT APPLICABLE'), cloudText);
  assert.ok(cloudText.includes('cloud mission'), cloudText);
  assert.ok(cloudText.includes('provider cloud:nvidia'), cloudText);
  assert.ok(cloudText.includes('REAL_MODEL_RESULT'), cloudText);
  assert.ok(cloudText.includes('egress DECLARED'), cloudText);
  assert.ok(cloudText.includes('tokens 20→4 tok · total 24'), cloudText);
  assert.ok(cloudText.includes('cloud:nvidia/qwen/qwen4-35b-a3b · 42s · 24 tok'), cloudText);
  assert.equal(cloudText.includes('guard refusals'), false, 'a cloud mission runs no guard, so no guard line is invented');

  // Both branches show the same receipt rows: evidence and tokens (the mark
  // row differs only where the tier does: a cloud call has no tok/s reading).
  for (const needle of ['serving evidence', 'tokens ', ' tok']) {
    assert.ok(localText.includes(needle), 'local face row missing ' + needle);
    assert.ok(cloudText.includes(needle), 'cloud face row missing ' + needle);
  }
});

// ---- UI level: the terminal renders the same evidence fields -----------------

test('terminal: renderTurn renders the same evidence fields for a local turn and a cloud turn', () => {
  const localText = renderTurn('none', {
    reply: 'Lisbon.', state: 'idle',
    mark: { model: 'gemma.gguf', summary: '24.1 tok/s', usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
    evidence: { status: 'UNMEASURED', matches_serving_model: false, reason: 'model digest not measured' },
    data: { guard_refusals: [] },
  }, 110).join('\n');
  const cloudTurn = cloudMissionToTurn({ ok: true, status: 200, data: CLOUD_BODY }, { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
  const cloudText = renderTurn('none', cloudTurn.data, 110).join('\n');
  assert.ok(localText.includes('serving evidence UNMEASURED · model digest not measured'), localText);
  assert.ok(localText.includes('tokens 10→5 tok · total 15'), localText);
  assert.ok(localText.includes('guard refusals none'), localText);
  assert.ok(cloudText.includes('serving evidence NOT APPLICABLE'), cloudText);
  assert.ok(cloudText.includes('cloud mission'), cloudText);
  assert.ok(cloudText.includes('provider cloud:nvidia'), cloudText);
  assert.ok(cloudText.includes('REAL_MODEL_RESULT'), cloudText);
  assert.ok(cloudText.includes('egress DECLARED'), cloudText);
  assert.ok(cloudText.includes('tokens 20→4 tok · total 24'), cloudText);
  assert.ok(cloudText.includes('cloud:nvidia/qwen/qwen4-35b-a3b'), cloudText);
  assert.equal(cloudText.includes('guard refusals'), false, 'no guard line for a cloud turn');
  for (const needle of ['serving evidence', 'tokens ', ' tok']) {
    assert.ok(localText.includes(needle), 'local terminal row missing ' + needle);
    assert.ok(cloudText.includes(needle), 'cloud terminal row missing ' + needle);
  }
});

test('terminal: an unmeasured local turn marks evidence and tokens NOT MEASURED', () => {
  const text = renderTurn('none', { reply: 'pong' }, 110).join('\n');
  assert.ok(text.includes('serving evidence NOT MEASURED'), text);
  assert.ok(text.includes('tokens NOT MEASURED'), text);
});

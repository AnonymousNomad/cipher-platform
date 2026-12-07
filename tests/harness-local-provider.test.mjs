import test from 'node:test';
import assert from 'node:assert/strict';

// THE LOCAL HALF OF THE SEAM - a real local model drives the harness.
//
// THE DEFECT THIS LOCKS: the seam had exactly one real-model provider, the
// cloud one. Every local mission ran the deterministic fixture, so "my local
// models and my cloud endpoints work the same project through one harness"
// could not be true.
//
// THE LAWS THIS FILE LOCKS:
//   1. a real model is claimed only AFTER the certified engine answered;
//   2. an engine that is not the certified build, or whose loaded model is not
//      the one the mission asked for, is refused BEFORE any prompt is sent;
//   3. a local engine that is not on loopback is refused - a "local" provider
//      that reached the network would be a cloud provider wearing a local label;
//   4. no tools array ever reaches the engine: the certified wire contract
//      refuses unknown top-level fields, so the legal tools are named in the
//      prompt and the reply is read with the SAME parser the Resident uses;
//   5. a tool intent that is malformed, ambiguous or names a capability that
//      does not exist is REFUSED, never executed;
//   6. REVISED 2026-12-05 - the local model receives a BOUNDED machine digest; the raw
//      payload still never travels, and the cloud provider keeps the original law;
//   7. a model may propose arguments; it may never propose permission;
//   8. a zero credit reading is honest only with the reason that no metered
//      provider was called, and the receipt carries the unit and the reason.

const { createLocalModelProvider, LOCAL_MODEL_PROVIDER_SCHEMA } = await import('../src/harness/local-provider.mjs');
const { createHarnessService, SERVICE_TOOLS } = await import('../src/harness/service.mjs');

const RESIDENT_FILE = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
// The engine refuses unknown top-level fields, so the provider may pass only
// what the certified client accepts.
const ALLOWED_CHAT_KEYS = ['messages', 'maxTokens', 'timeoutMs', 'endpoint', 'namespace', 'stream', 'thinking'];

function certifiedGate(overrides = {}) {
  return async () => ({
    certified: true,
    reason: 'CERTIFIED',
    build_id_expected: 'CERTIFIED-BUILD',
    build_id_observed: 'CERTIFIED-BUILD',
    model_file_name: RESIDENT_FILE,
    model_sha256_observed: 'a'.repeat(64),
    model_tie: { tier_id: 'cipher', label: 'Cipher (resident)', via: 'CERTIFIED_RESIDENT_PIN' },
    ...overrides,
  });
}

const answer = (text, usage = { prompt_tokens: 10, completion_tokens: 4 }) => async () => ({ available: true, reply: text, usage, engine_build_id: 'CERTIFIED-BUILD' });
const parseTool = (tool, args) => () => ({ kind: 'tool', normalized: { ok: true, tool, args, source: 'canonical' }, parsed: { tool, args } });
const parseAnswer = (text) => () => ({ kind: 'answer', text });
const MISSION = { goal: 'state the mission manifest', acceptance: ['the manifest names the objective'] };

function makeProvider(options = {}) {
  const chatCalls = [];
  const chat = options.chat || answer('DONE');
  const provider = createLocalModelProvider({
    chat: async (opts) => { chatCalls.push(opts); return chat(opts); },
    gate: options.gate || certifiedGate(),
    parse: options.parse || parseAnswer('DONE'),
    sanitize: options.sanitize || ((args) => args),
    tools: options.tools || SERVICE_TOOLS,
    model: options.model === undefined ? 'cipher' : options.model,
    endpoint: options.endpoint === undefined ? { host: '127.0.0.1', port: 8791 } : options.endpoint,
    now: () => 'AT',
  });
  return { provider, chatCalls };
}

test('a local provider claims a real model only after the engine answered', async () => {
  const { provider } = makeProvider();
  assert.equal(provider.schema, LOCAL_MODEL_PROVIDER_SCHEMA);
  assert.equal(provider.real_model, false, 'nothing has answered yet');
  assert.equal(provider.model_result, 'NOT_A_MODEL_RESULT');
  const decision = await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(decision.done, true);
  assert.equal(provider.real_model, true);
  assert.equal(provider.model_result, 'REAL_MODEL_RESULT');
});

test('an engine that is not the certified build is refused before any prompt is sent', async () => {
  const { provider, chatCalls } = makeProvider({
    gate: async () => ({ certified: false, reason: 'BUILD_ID_MISMATCH', build_id_expected: 'X', build_id_observed: 'Y' }),
  });
  const decision = await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(decision.done, true);
  assert.equal(decision.text, null);
  assert.equal(provider.refusal.error, 'BUILD_ID_MISMATCH');
  assert.equal(chatCalls.length, 0, 'no prompt may reach an engine that is not certified');
  assert.equal(provider.real_model, false);
});

test('a model that is not the loaded one is refused before any prompt is sent', async () => {
  const { provider, chatCalls } = makeProvider({ model: 'cipher-forge' });
  await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(provider.refusal.error, 'LOCAL_MODEL_MISMATCH');
  assert.equal(provider.refusal.detail.observed_file, RESIDENT_FILE);
  assert.equal(chatCalls.length, 0);
});

test('a local engine that is not on loopback is refused', async () => {
  const { provider, chatCalls } = makeProvider({ endpoint: { host: '10.0.0.5', port: 8791 } });
  await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(provider.refusal.error, 'LOCAL_ENGINE_NOT_LOOPBACK');
  assert.equal(chatCalls.length, 0);
  assert.equal(provider.egress.state, 'NONE', 'nothing left the machine');
  assert.equal(provider.egress.host, null);
});

test('an engine refusal stops the mission and names the engine own reason', async () => {
  const { provider } = makeProvider({ chat: async () => ({ available: false, reason: 'EMPTY_MODEL_REPLY', status: 200 }) });
  await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(provider.refusal.error, 'EMPTY_MODEL_REPLY');
  assert.equal(provider.real_model, false, 'a refused call is not a real model result');
  const service = createHarnessService();
  const result = await service.runMission({
    objective: MISSION.goal,
    acceptance_criteria: MISSION.acceptance,
    model: { id: 'cipher', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
    provider,
    maxSteps: 4,
  });
  assert.equal(result.ok, false, 'a refusal is a failed mission, never a success');
  assert.equal(result.mission.state, 'FAILED');
  assert.equal(result.mission.error, 'EMPTY_MODEL_REPLY');
});

test('REVISED 2026-12-05 - the local model receives a bounded digest, never the raw payload', async () => {
  // THE ORIGINAL LAW SAID THE PAYLOAD NEVER TRAVELS. It was written when no production service
  // bound an own computer, so a local mission's projection was session-only and the law cost
  // nothing. With the own computer wired, that law made the model blind to the machine it had
  // just been given, and no seam tool could answer either. The local provider now hands the model
  // a BOUNDED digest; the raw payload still never travels, and the cloud provider is unchanged.
  const { provider, chatCalls } = makeProvider();
  const projection = {
    schema: 'cipher-harness-context/1',
    sources: [{ id: 'workspace', kind: 'workspace', grant: { approved_by: 'operator' }, payload: { capability: 'fs_read', observed_at: 'AT', calls: [], result: { root: 'E:/proj', listing: { entries: [{ name: 'SECRET-ENTRY-MARKER', type: 'file' }] }, files: [] }, error: null, refusal: null }, error: null }],
    omitted: [],
  };
  await provider.next({ projection, step: 0, mission: MISSION, last: null });
  const sent = JSON.stringify(chatCalls[0].messages);
  assert.equal(sent.includes('workspace'), true, 'the source id travels');
  assert.equal(sent.includes('SECRET-ENTRY-MARKER'), true, 'a bounded reading of the payload travels');
  assert.equal(sent.includes('"calls"'), false, 'the raw call log of a projection never travels');
  assert.equal(sent.includes('"args"'), false, 'the raw arguments of a projection never travel');
});

test('no tools array ever reaches the engine and no unknown field is sent', async () => {
  const { provider, chatCalls } = makeProvider();
  await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  const keys = Object.keys(chatCalls[0]);
  assert.equal(keys.includes('tools'), false, 'the certified wire contract refuses a tools field');
  for (const key of keys) {
    assert.equal(ALLOWED_CHAT_KEYS.includes(key), true, 'the engine refuses unknown top-level fields: ' + key);
  }
});

test('the prompt names only the tools the seam registered', async () => {
  const { provider, chatCalls } = makeProvider();
  await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  const system = chatCalls[0].messages.find((message) => message.role === 'system').content;
  for (const tool of SERVICE_TOOLS) {
    assert.equal(system.includes(tool.id), true, tool.id + ' must be named in the prompt');
  }
  assert.equal(system.includes('"tool"'), true, 'the reply shape must be taught');
});

test('a hallucinated capability is refused, never executed', async () => {
  const { provider } = makeProvider({
    parse: () => ({ kind: 'tool', normalized: { ok: false, reason: 'NO_SUCH_CAPABILITY', detail: 'not in the legal capability universe', hallucination: true } }),
  });
  const decision = await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(decision.tool, undefined, 'nothing may be executed');
  assert.equal(provider.refusal.error, 'NO_SUCH_CAPABILITY');
});

test('a malformed or ambiguous tool intent is refused, never executed', async () => {
  for (const reason of ['INTENT_MALFORMED', 'INTENT_INCOMPLETE', 'MULTIPLE_TOOL_INTENTS']) {
    const { provider } = makeProvider({ parse: () => ({ kind: 'tool', normalized: { ok: false, reason } }) });
    const decision = await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
    assert.equal(decision.tool, undefined, reason + ' must not execute');
    assert.equal(provider.refusal.error, reason);
  }
});

test('a parsed tool call becomes one tool request and never carries an approval', async () => {
  const { provider } = makeProvider({
    parse: parseTool('mission_manifest', { approval: { by: 'model' }, objective: 'x' }),
    sanitize: (args) => { const copy = { ...args }; delete copy.approval; return copy; },
  });
  const decision = await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  assert.equal(decision.tool, 'mission_manifest');
  assert.deepEqual(decision.args, { objective: 'x' });
  assert.equal(Object.prototype.hasOwnProperty.call(decision, 'approval'), false, 'a model may never propose permission');
});

test('local inference reports zero credits only with the reason that no metered provider was called', async () => {
  const { provider } = makeProvider();
  const before = provider.spend();
  assert.equal(before.credits_spent, 0);
  assert.equal(before.state, 'MEASURED');
  assert.equal(before.unit, 'NONE');
  assert.equal(before.reason, 'LOCAL_INFERENCE_NO_METERED_PROVIDER');
  await provider.next({ projection: null, step: 0, mission: MISSION, last: null });
  const after = provider.spend();
  assert.equal(after.tokens.state, 'MEASURED');
  assert.equal(after.tokens.total, 14);
  assert.equal(after.calls, 1);
});

test('a local mission drives the seam and the receipt carries the unit and the reason', async () => {
  const { provider } = makeProvider();
  const service = createHarnessService();
  const result = await service.runMission({
    objective: MISSION.goal,
    acceptance_criteria: MISSION.acceptance,
    model: { id: 'cipher', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
    provider,
    maxSteps: 4,
  });
  assert.equal(result.ok, true);
  assert.equal(result.honesty.real_model_gate, 'RUN');
  assert.equal(result.honesty.network_egress, 'NONE');
  assert.equal(result.honesty.cost_state, 'MEASURED');
  assert.equal(result.honesty.credits_spent, 0);
  assert.equal(result.honesty.cost_unit, 'NONE');
  assert.equal(result.honesty.cost_reason, 'LOCAL_INFERENCE_NO_METERED_PROVIDER');
  const receipt = service.receipts.read().find((record) => record.kind === 'mission');
  assert.equal(receipt.cost_unit, 'NONE');
  assert.equal(receipt.cost_reason, 'LOCAL_INFERENCE_NO_METERED_PROVIDER');
});

test('the shipped parser drives the seam end to end and the receipt names what ran', async () => {
  const { parseToolMessage, sanitizeToolArgs } = await import('../src/resident.mjs');
  let turn = 0;
  const chat = async () => {
    turn += 1;
    if (turn === 1) return { available: true, reply: '{"tool":"mission_manifest","args":{}}', usage: { prompt_tokens: 5, completion_tokens: 2 } };
    return { available: true, reply: 'The manifest names the objective.', usage: { prompt_tokens: 7, completion_tokens: 3 } };
  };
  const { provider } = makeProvider({ chat, parse: parseToolMessage, sanitize: sanitizeToolArgs });
  const service = createHarnessService();
  const result = await service.runMission({
    objective: MISSION.goal,
    acceptance_criteria: MISSION.acceptance,
    model: { id: 'cipher', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
    provider,
    maxSteps: 4,
  });
  assert.equal(result.ok, true);
  assert.equal(result.run.calls.length, 1);
  assert.equal(result.run.calls[0].tool_id, 'mission_manifest');
  assert.equal(result.run.calls[0].ok, true);
  assert.equal(result.run.text, 'The manifest names the objective.');
  assert.equal(result.mission.model, 'cipher');
  assert.equal(result.mission.provider, 'local:covert-engine');
});

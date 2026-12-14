import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// C5 PART 2 - THE LOCAL MISSION ROUTE.
//
// THE DEFECT THIS LOCKS: the seam had a real local provider and no way to
// start a local mission with it. Every local mission a surface could start
// ran the deterministic fixture, so a real local model could not be reached
// through the product at all.
//
// NOTHING HERE STARTS AN ENGINE, READS A TOKEN OR REACHES THE NETWORK. The
// route's provider factory is a documented measurement seam; the tests
// substitute the ENGINE behind the real local provider, so the route, the
// seam and the provider are all the product's own code.

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-local-routes-'));
process.env.CIPHER_HOME = path.join(DIR, 'home');
process.env.CIPHER_LOCAL_RECEIPTS = path.join(DIR, 'local-receipts.jsonl');

const routes = await import('../src/harness/local-routes.mjs');
const { createLocalModelProvider } = await import('../src/harness/local-provider.mjs');
const { parseToolMessage, sanitizeToolArgs } = await import('../src/resident.mjs');

const RESIDENT_FILE = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
const MISSION = { objective: 'state the mission manifest', acceptance_criteria: ['the manifest names the objective'] };

// THE REAL PROVIDER, WITH A STUBBED ENGINE BEHIND IT. The gate says the
// engine is the certified build with the resident loaded; the chat answers
// one tool call and then final text; the parser is the SHIPPED one.
function useStubbedEngine({ gate } = {}) {
  let turn = 0;
  let chatCalls = 0;
  routes.localRouteInternals.createProvider = (options = {}) => createLocalModelProvider({
    ...options,
    chat: async () => {
      chatCalls += 1;
      turn += 1;
      if (turn === 1) return { available: true, reply: '{"tool":"mission_manifest","args":{}}', usage: { prompt_tokens: 6, completion_tokens: 4 } };
      return { available: true, reply: 'The manifest names the objective.', usage: { prompt_tokens: 9, completion_tokens: 5 } };
    },
    gate: gate || (async () => ({
      certified: true,
      reason: 'CERTIFIED',
      model_file_name: RESIDENT_FILE,
      model_tie: { tier_id: 'cipher', label: 'Cipher (resident)', via: 'CERTIFIED_RESIDENT_PIN' },
    })),
    parse: parseToolMessage,
    sanitize: sanitizeToolArgs,
    endpoint: { host: '127.0.0.1', port: 8791 },
    now: () => 'AT',
  });
  return { chatCalls: () => chatCalls };
}

test('the local route table is declarative, method-exact and every route has a handler', () => {
  const ids = routes.LOCAL_ROUTES.map((route) => route.id);
  assert.deepEqual(ids, ['local-mission']);
  for (const route of routes.LOCAL_ROUTES) {
    assert.equal(typeof routes.localRouteHandlers[route.id], 'function', route.id + ' has no handler');
    assert.equal(route.auth, 'OPERATOR', route.id + ' must be operator-only');
  }
  assert.equal(routes.matchLocalRoute('/api/local/mission', 'POST').id, 'local-mission');
  assert.equal(routes.matchLocalRoute('/api/local/mission', 'GET'), null, 'a method the route does not serve must get nothing');
  assert.equal(routes.matchLocalRoute('/api/cloud/mission', 'POST'), null, 'the local table must never answer for a cloud path');
});

test('the route refuses a missing objective, acceptance and model with their own codes', async () => {
  let built = 0;
  routes.localRouteInternals.createProvider = () => { built += 1; return {}; };
  const handler = routes.localRouteHandlers['local-mission'];
  assert.equal((await handler({ body: {} })).error, 'OBJECTIVE_REQUIRED');
  assert.equal((await handler({ body: { objective: 'x' } })).error, 'ACCEPTANCE_CRITERIA_REQUIRED');
  assert.equal((await handler({ body: { objective: 'x', acceptance_criteria: ['y'] } })).error, 'MODEL_REQUIRED');
  assert.equal((await handler({ body: { objective: 'x', acceptance_criteria: ['y'], model: 'not-a-model' } })).error, 'MODEL_NOT_REGISTERED');
  assert.equal(built, 0, 'a refusal must never construct a provider');
});

test('the local route runs LOCAL-tier models and only local-tier models', async () => {
  routes.localRouteInternals.createProvider = () => { throw new Error('must not build a provider for a cloud model'); };
  const result = await routes.localRouteHandlers['local-mission']({
    body: { objective: 'x', acceptance_criteria: ['y'], model: 'minimax-m3.1-flash' },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'LOCAL_TIER_MODEL_REQUIRED', 'a cloud model on the local route would be a silent tier swap');
});

test('the route runs a local mission through the seam and the reading is honest', async () => {
  const engine = useStubbedEngine();
  const result = await routes.localRouteHandlers['local-mission']({
    body: { ...MISSION, model: 'cipher' },
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.run.calls.length, 1);
  assert.equal(result.run.calls[0].tool_id, 'mission_manifest');
  assert.equal(result.run.calls[0].ok, true);
  assert.equal(result.run.text, 'The manifest names the objective.');
  assert.equal(result.mission.provider, 'local:covert-engine');
  assert.equal(result.honesty.real_model_gate, 'RUN');
  assert.equal(result.honesty.network_egress, 'NONE');
  assert.equal(result.honesty.egress_host, null);
  assert.equal(result.honesty.credits_spent, 0);
  assert.equal(result.honesty.cost_state, 'MEASURED');
  assert.equal(result.honesty.cost_unit, 'NONE');
  assert.equal(result.honesty.cost_reason, 'LOCAL_INFERENCE_NO_METERED_PROVIDER');
  assert.equal(engine.chatCalls(), 2, 'the real provider drove two turns');
});

test('a provider refusal fails the mission and the route names the refusal', async () => {
  let chatCalls = 0;
  routes.localRouteInternals.createProvider = (options = {}) => createLocalModelProvider({
    ...options,
    chat: async () => { chatCalls += 1; return { available: true, reply: 'never reached' }; },
    gate: async () => ({ certified: false, reason: 'ENGINE_UNREACHABLE' }),
    parse: parseToolMessage,
    sanitize: sanitizeToolArgs,
    endpoint: { host: '127.0.0.1', port: 8791 },
    now: () => 'AT',
  });
  const result = await routes.localRouteHandlers['local-mission']({ body: { ...MISSION, model: 'cipher' } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'ENGINE_UNREACHABLE', 'the refusal must be named, never flattened to FAILED');
  assert.equal(chatCalls, 0, 'an uncertified engine must be refused before any prompt is sent');
});

test('the mission receipt lands in the local log and never in the cloud log', async () => {
  useStubbedEngine();
  const result = await routes.localRouteHandlers['local-mission']({ body: { ...MISSION, model: 'cipher' } });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const records = fs.readFileSync(process.env.CIPHER_LOCAL_RECEIPTS, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  const receipt = records.find((record) => record.kind === 'mission');
  assert.ok(receipt, 'a mission receipt must exist');
  assert.equal(receipt.provider, 'local:covert-engine');
  assert.equal(receipt.model_result, 'REAL_MODEL_RESULT');
  assert.equal(receipt.cost_reason, 'LOCAL_INFERENCE_NO_METERED_PROVIDER');
  assert.equal(fs.existsSync(path.join(DIR, 'home', 'state', 'cloud', 'providers.json')), false, 'the local route must never touch cloud provider state');
});

test('the local route carries no operator state: a body cannot enable a provider', async () => {
  useStubbedEngine();
  const result = await routes.localRouteHandlers['local-mission']({
    body: { ...MISSION, model: 'cipher', slot: 'minimax', enabled: true, ceiling: { tokens: 999 } },
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.honesty.provider, 'local:covert-engine');
  assert.equal(fs.existsSync(path.join(DIR, 'home', 'state', 'cloud', 'providers.json')), false, 'no field on this route may change provider state');
});

test('the production local counterpart is inert until the engine answers', async () => {
  const { createLocalCounterpart } = await import('../src/harness/counterpart.mjs');
  const factory = createLocalCounterpart();
  const missing = await factory({});
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'COUNTERPART_ROUTE_REQUIRED');
  const wrongTier = await factory({ route: { model: 'cipher' }, tier: 'cloud' });
  assert.equal(wrongTier.ok, false);
  assert.equal(wrongTier.error, 'COUNTERPART_TIER_MISMATCH', 'a local factory must never answer for another tier');
  const built = await factory({ route: { model: 'cipher' }, tier: 'local' });
  assert.equal(built.ok, true);
  assert.equal(built.provider.id, 'local:covert-engine');
  assert.equal(built.provider.real_model, false, 'nothing has answered, so no real model may be claimed');
  assert.equal(built.provider.model_result, 'NOT_A_MODEL_RESULT');
  assert.deepEqual(built.provider.egress, { state: 'NONE', host: null });
});

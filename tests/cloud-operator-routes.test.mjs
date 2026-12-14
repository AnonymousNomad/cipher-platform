import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// PHASE C CONTRACT, PART 4 - the operator routes, the projection and the
// rate table.
//
// THE LAWS THIS FILE LOCKS:
//   1. a disabled provider, an absent credential and an undiscovered model
//      each refuse the mission with their OWN typed code;
//   2. live discovery is an operator act that leaves a receipt;
//   3. the projection's honesty block is DERIVED from the receipts, never a
//      fixed sentence;
//   4. a slot cannot be enabled without a ceiling, and only the operator
//      route may change either;
//   5. a verified rate turns measured tokens into a measured cost in the
//      receipt.
//
// No test in this file reaches the network: the route's transport factory is
// a documented measurement seam and every test substitutes one.

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-routes-'));
process.env.CIPHER_HOME = path.join(DIR, 'home');
process.env.CIPHER_CLOUD_RECEIPTS = path.join(DIR, 'receipts.jsonl');
process.env.CIPHER_CLOUD_PROVIDER_STATE = path.join(DIR, 'providers.json');
process.env.CIPHER_CLOUD_RATES = path.join(DIR, 'rates.json');
delete process.env.CIPHER_CLOUD_MINIMAX_KEY;

const routes = await import('../src/cloud/routes.mjs');
const { projectCloudState } = await import('../src/cloud/projection.mjs');

const SLOT = 'minimax';
const MODEL = 'MiniMax-M4';

function fakeTransport({ models = [MODEL], chat = null } = {}) {
  return {
    egress: () => ({ state: 'DECLARED', host: 'api.minimax.io' }),
    discover: async () => ({ ok: true, kind: 'discovery', provider: SLOT, models, count: models.length, state: 'CATALOGUE_READ', status: 200, at: 'AT', egress: { state: 'DECLARED', host: 'api.minimax.io' } }),
    chat: async () => chat || ({ ok: true, kind: 'chat', provider: SLOT, model: MODEL, text: 'CLOUD_LIVE_OK', tool_calls: [], finish_reason: 'stop', usage: { prompt_tokens: 5, completion_tokens: 2 }, response_id: 'r1', status: 200, at: 'AT', egress: { state: 'DECLARED', host: 'api.minimax.io' } }),
  };
}

function useTransport(options) {
  routes.cloudRouteInternals.createTransport = () => fakeTransport(options);
}

async function operatorEnables({ ceiling = { tokens: 100000, cost: null }, key = 'sk-TESTKEY-DO-NOT-LEAK-000' } = {}) {
  const set = await routes.cloudRouteHandlers['cloud-provider-set']({ body: { slot: SLOT, ceiling } });
  assert.equal(set.ok, true, JSON.stringify(set.error || null));
  const on = await routes.cloudRouteHandlers['cloud-provider-set']({ body: { slot: SLOT, enabled: true } });
  assert.equal(on.ok, true, JSON.stringify(on.error || null));
  if (key) process.env.CIPHER_CLOUD_MINIMAX_KEY = key;
}

test('the route table carries the operator routes and every route has a handler', () => {
  const ids = routes.CLOUD_ROUTES.map((route) => route.id);
  assert.deepEqual(ids.sort(), ['cloud-discover', 'cloud-mission', 'cloud-provider-set', 'cloud-state']);
  for (const route of routes.CLOUD_ROUTES) {
    assert.equal(typeof routes.cloudRouteHandlers[route.id], 'function', route.id + ' has no handler');
    assert.equal(route.auth, 'OPERATOR', route.id + ' must be operator-only');
  }
  assert.equal(routes.matchCloudRoute('/api/cloud/provider', 'POST').id, 'cloud-provider-set');
  assert.equal(routes.matchCloudRoute('/api/cloud/discover', 'POST').id, 'cloud-discover');
});

test('the projection lists every slot OFF with its ceiling, credential presence and egress', () => {
  const state = projectCloudState({ receipts: [] });
  assert.equal(state.providers.length, 4);
  const slot = state.providers.find((entry) => entry.id === SLOT);
  assert.equal(slot.enabled, false);
  assert.equal(slot.credential.present, false);
  assert.equal(slot.credential.env_name, 'CIPHER_CLOUD_MINIMAX_KEY');
  assert.equal(JSON.stringify(state.providers).includes('sk-'), false, 'no key value may appear in the projection');
  assert.deepEqual(slot.egress, { state: 'DECLARED', host: 'api.minimax.io' });
  assert.equal(slot.billing_unit, 'M_PLAN');
});

test('a disabled provider cannot run a mission', async () => {
  const result = await routes.cloudRouteHandlers['cloud-mission']({ body: { objective: 'x', acceptance_criteria: ['y'], model: MODEL, provider: SLOT } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'PROVIDER_DISABLED');
});

test('a slot cannot be enabled without a ceiling', async () => {
  const result = await routes.cloudRouteHandlers['cloud-provider-set']({ body: { slot: SLOT, enabled: true } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'CEILING_REQUIRED');
});

test('an unknown slot is refused by name', async () => {
  const result = await routes.cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'not-a-provider', ceiling: { tokens: 1 } } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'UNKNOWN_PROVIDER_SLOT');
});

test('discovery is refused for a disabled slot and for an absent credential', async () => {
  useTransport();
  const disabled = await routes.cloudRouteHandlers['cloud-discover']({ body: { slot: SLOT } });
  assert.equal(disabled.error, 'PROVIDER_DISABLED');
  await operatorEnables({ key: null });
  const noKey = await routes.cloudRouteHandlers['cloud-discover']({ body: { slot: SLOT } });
  assert.equal(noKey.error, 'PROVIDER_CREDENTIAL_ABSENT');
});

test('a model that was never discovered is refused', async () => {
  useTransport();
  await operatorEnables();
  const result = await routes.cloudRouteHandlers['cloud-mission']({ body: { objective: 'x', acceptance_criteria: ['y'], model: MODEL, provider: SLOT } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_NOT_DISCOVERED');
});

test('discovery leaves a receipt, the mission then runs, and the receipt is honest', async () => {
  useTransport();
  await operatorEnables();
  const discovered = await routes.cloudRouteHandlers['cloud-discover']({ body: { slot: SLOT } });
  assert.equal(discovered.ok, true);
  assert.equal(discovered.receipt.kind, 'discovery');
  assert.deepEqual(discovered.receipt.models, [MODEL]);
  const result = await routes.cloudRouteHandlers['cloud-mission']({
    body: { objective: 'prove the cloud tier answers', acceptance_criteria: ['a real model replied'], model: MODEL, provider: SLOT },
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.run.text, 'CLOUD_LIVE_OK');
  assert.equal(result.honesty.real_model_gate, 'RUN');
  assert.equal(result.honesty.network_egress, 'DECLARED');
  const receipts = routes.cloudService.receipts.read();
  const mission = receipts.filter((r) => r.kind === 'mission').pop();
  assert.equal(mission.real_model_gate, 'RUN');
  assert.equal(mission.usage.total, 7);
  assert.equal(mission.credits_spent, null);
  assert.equal(mission.cost_state, 'NOT_REPORTED');
});

test('a verified rate makes the mission receipt carry a measured cost', async () => {
  fs.writeFileSync(process.env.CIPHER_CLOUD_RATES, JSON.stringify({ [MODEL]: { input_per_1m: 1000, output_per_1m: 1000, unit: 'USD' } }), 'utf8');
  useTransport();
  await operatorEnables({ ceiling: { tokens: 100000, cost: 10 } });
  await routes.cloudRouteHandlers['cloud-discover']({ body: { slot: SLOT } });
  const result = await routes.cloudRouteHandlers['cloud-mission']({
    body: { objective: 'measure the cost', acceptance_criteria: ['a cost is recorded'], model: MODEL, provider: SLOT },
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.honesty.cost_state, 'MEASURED');
  // THE RECEIPT CARRIES THE COMPUTED FLOAT, NOT A ROUNDED DISPLAY VALUE.
  assert.ok(Math.abs(result.honesty.credits_spent - 0.007) < 1e-9, 'credits_spent=' + result.honesty.credits_spent);
});

test('the projection derives its honesty from the receipts', () => {
  const receipts = routes.cloudService.receipts.read();
  const state = projectCloudState({ receipts });
  assert.equal(state.honesty.real_model_gate, 'RUN');
  assert.equal(state.honesty.network_egress, 'DECLARED');
  assert.equal(state.honesty.provider, 'cloud:minimax');
  assert.equal(state.discovery.length >= 1, true);
  assert.equal(state.discovery[0].provider, SLOT);
});

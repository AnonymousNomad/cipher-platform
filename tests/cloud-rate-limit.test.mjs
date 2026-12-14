// A 429 is an ANSWER: a state, a retry-after and a remedy - never a model failure.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudTransport } from '../src/cloud/transport.mjs';
import { createCloudModelProvider } from '../src/cloud/provider.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { slotById } from '../src/cloud/providers.mjs';
import { createHarnessService, SERVICE_TOOLS } from '../src/harness/service.mjs';

const KEY = 'sk-TESTKEY-DO-NOT-LEAK-000';
const slot = slotById('minimax');
const env = { [slot.key_env]: KEY };

function stub({ status = 200, body = '{}', headers = {} } = {}) {
  return async () => ({
    status,
    headers: { get: (name) => headers[String(name).toLowerCase()] ?? null },
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  });
}
const transportWith = (options) => createCloudTransport({ slot, env, fetchImpl: stub(options) });

test('a 429 with a numeric retry-after is RATE_LIMITED, retryable, and says when', async () => {
  const r = await transportWith({ status: 429, body: 'slow down', headers: { 'retry-after': '30' } }).discover();
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PROVIDER_RATE_LIMITED');
  assert.equal(r.state, 'RATE_LIMITED');
  assert.equal(r.retryable, true);
  assert.equal(r.retry_after_s, 30);
  const delta = Date.parse(r.retry_at) - Date.now();
  assert.ok(delta > 25000 && delta <= 31000, 'retry_at is about thirty seconds ahead');
});

test('an HTTP-date retry-after is read too', async () => {
  const at = new Date(Date.now() + 60000).toUTCString();
  const r = await transportWith({ status: 429, body: '', headers: { 'retry-after': at } }).discover();
  assert.ok(r.retry_after_s > 50 && r.retry_after_s <= 61, 'got ' + r.retry_after_s);
});

test('a 429 with no retry-after leaves it null, never zero', async () => {
  const r = await transportWith({ status: 429, body: 'slow down' }).discover();
  assert.equal(r.retry_after_s, null);
  assert.equal(r.retry_at, null);
});

test('a usage-limit code is a different answer from a rate limit', async () => {
  const body = { base_resp: { status_code: 2056, status_msg: 'usage limit exceeded' } };
  const r = await transportWith({ status: 429, body }).discover();
  assert.equal(r.error, 'PROVIDER_USAGE_LIMIT_REACHED');
  assert.equal(r.state, 'USAGE_LIMIT_REACHED');
  assert.equal(r.retryable, false, 'waiting a minute does not clear a usage window');
  assert.equal(r.provider_code, 2056);
});

test('a 200 that carries an error envelope is a refusal, not an empty answer', async () => {
  const r = await transportWith({ body: { base_resp: { status_code: 1002, status_msg: 'rate limit' } } })
    .chat({ model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(r.ok, false);
  assert.equal(r.state, 'RATE_LIMITED');
  assert.equal(r.provider_code, 1002);
});

test('an error envelope the platform cannot classify is named as itself', async () => {
  const r = await transportWith({ body: { error: { message: 'something odd', code: 'weird' } } })
    .chat({ model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PROVIDER_ERROR_ENVELOPE');
  assert.equal(r.state, undefined, 'never filed under a limit state whose remedy would be wrong');
  assert.equal(r.provider_code, 'weird');
});

test('a 200 with no choices is not a successful empty answer', async () => {
  const r = await transportWith({ body: { id: 'resp-empty' } }).chat({ model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PROVIDER_NO_CHOICES');
});

test('a 500 whose body says "rate limit" is not relabelled as a rate limit', async () => {
  const r = await transportWith({ status: 500, body: 'upstream said rate limit' }).discover();
  assert.equal(r.error, 'PROVIDER_HTTP_ERROR');
  assert.equal(r.state, undefined);
});

test('a key echoed in a refusal body never survives', async () => {
  const r = await transportWith({ status: 429, body: 'slow down for ' + KEY }).discover();
  assert.equal(r.detail.includes(KEY), false);
});

test('a rate-limited mission is FAILED, typed, and records that no model answered', async () => {
  const transport = transportWith({ status: 429, body: 'slow down', headers: { 'retry-after': '5' } });
  const meter = createMeter({ model: 'MiniMax-M4', unit: slot.billing_unit, ceiling: { tokens: 1000, cost: null } });
  const provider = createCloudModelProvider({ slot, model: 'MiniMax-M4', transport, meter, tools: SERVICE_TOOLS });
  const receipts = [];
  const service = createHarnessService({ receipts: { write: (r) => { receipts.push(r); return r; }, read: () => receipts.slice() } });
  const result = await service.runMission({
    objective: 'state the manifest',
    acceptance_criteria: ['the manifest exists'],
    model: { id: 'MiniMax-M4', tier: 'cloud', execution: 'remote', role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_DISCOVERED', hosted_api_id: 'MiniMax-M4' },
    tier: 'cloud', execution: 'remote', provider, maxSteps: 3,
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'PROVIDER_RATE_LIMITED');
  assert.equal(result.honesty.real_model_gate, 'NOT_RUN', 'no model answered');
  assert.equal(result.honesty.model_result, 'NOT_A_MODEL_RESULT');
  const receipt = receipts.find((r) => r.kind === 'mission');
  assert.equal(receipt.provider_refusal.state, 'RATE_LIMITED');
  assert.equal(receipt.provider_refusal.retry_after_s, 5);
  assert.equal(receipt.provider_refusal.retryable, true);
  assert.equal(receipt.provider_identity.kind, 'cloud');
  assert.equal(receipt.provider_identity.provider, 'minimax');
  assert.equal(receipt.provider_identity.model, 'MiniMax-M4');
  assert.equal(receipt.provider_identity.endpoint, 'https://api.minimax.io/v1');
});

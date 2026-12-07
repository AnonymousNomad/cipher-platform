import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// PHASE C CONTRACT, PART 1 - the cloud provider registry, the operator-only
// enable, and the cost meter.
//
// THE LAWS THIS FILE LOCKS:
//   1. every cloud provider is OFF until the operator enables it;
//   2. a provider cannot be enabled without a spend ceiling;
//   3. only the operator may enable a provider or change a ceiling, and no
//      harness tool exists that could do it on a model's behalf;
//   4. a key is reported as PRESENCE only, never as a value;
//   5. a cost that was not measured is NOT_REPORTED, never zero;
//   6. a ceiling that cannot be evaluated refuses the call instead of guessing.

import {
  CLOUD_PROVIDER_SCHEMA,
  cloudProviderSlots,
  slotById,
  credentialState,
  resolveBaseUrl,
  egressFor,
} from '../src/cloud/providers.mjs';
import {
  PROVIDER_STATE_SCHEMA,
  readProviderState,
  setProviderEnabled,
  setCeiling,
} from '../src/cloud/state.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { DEFAULT_POLICY_BY_CLASS } from '../src/harness/schema.mjs';
import { SERVICE_TOOLS } from '../src/harness/service.mjs';

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-state-'));

test('the cloud tier declares the operator endpoints and both AMD plans, and nothing else', () => {
  const slots = cloudProviderSlots();
  assert.equal(CLOUD_PROVIDER_SCHEMA, 'cipher-cloud-providers/1');
  assert.deepEqual(slots.map((s) => s.id), ['minimax', 'nvidia', 'amd-token-plan', 'amd-token-plan2']);
  for (const slot of slots) {
    assert.equal(slot.default_enabled, false, slot.id + ' must default to OFF');
    assert.equal(slot.metered, true, slot.id + ' must be declared metered');
    assert.match(slot.base_url, /^https:\/\//, slot.id + ' must default to an https gateway');
    assert.equal(slot.discovery_path, '/models');
    assert.equal(slot.chat_path, '/chat/completions');
    assert.match(slot.key_env, /^CIPHER_CLOUD_[A-Z0-9_]+_KEY$/, slot.id + ' must read a Cipher-owned key variable');
  }
});

test('a slot reports credential PRESENCE and never a value', () => {
  const slot = slotById('minimax');
  const present = credentialState(slot, { CIPHER_CLOUD_MINIMAX_KEY: 'sk-not-a-real-key-000' });
  assert.equal(present.present, true);
  assert.equal(present.env_name, 'CIPHER_CLOUD_MINIMAX_KEY');
  assert.equal(JSON.stringify(present).includes('sk-not-a-real-key-000'), false, 'the key value must never appear');
  const absent = credentialState(slot, {});
  assert.equal(absent.present, false);
  assert.equal(JSON.stringify(absent).includes('sk-'), false);
});

test('a gateway may be repointed by environment and a loopback route is not egress', () => {
  const nvidia = slotById('nvidia');
  assert.equal(resolveBaseUrl(nvidia, {}), nvidia.base_url);
  const local = resolveBaseUrl(nvidia, { CIPHER_CLOUD_NVIDIA_BASE_URL: 'http://127.0.0.1:17865/v1' });
  assert.equal(local, 'http://127.0.0.1:17865/v1');
  assert.deepEqual(egressFor(local), { state: 'NONE', host: '127.0.0.1' });
  assert.deepEqual(egressFor(nvidia.base_url), { state: 'DECLARED', host: 'integrate.api.nvidia.com' });
});

test('every provider is OFF when no state file exists', () => {
  const state = readProviderState(path.join(scratch(), 'providers.json'));
  assert.equal(state.schema, PROVIDER_STATE_SCHEMA);
  for (const slot of cloudProviderSlots()) {
    assert.equal(state.slots[slot.id].enabled, false, slot.id + ' must read OFF');
    assert.equal(state.slots[slot.id].enabled_by, null);
  }
});

test('a provider cannot be enabled without a spend ceiling', () => {
  const file = path.join(scratch(), 'providers.json');
  const refused = setProviderEnabled({ file, slot: 'nvidia', enabled: true, actor: 'operator', now: () => 'AT' });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'CEILING_REQUIRED');
  assert.equal(readProviderState(file).slots.nvidia.enabled, false);
});

test('only the operator may enable a provider or change a ceiling', () => {
  const file = path.join(scratch(), 'providers.json');
  const ceiling = setCeiling({ file, slot: 'minimax', ceiling: { tokens: 1000, cost: null }, actor: 'model', now: () => 'AT' });
  assert.equal(ceiling.ok, false);
  assert.equal(ceiling.error, 'OPERATOR_ONLY');
  const byOperator = setCeiling({ file, slot: 'minimax', ceiling: { tokens: 1000, cost: null }, actor: 'operator', now: () => 'AT' });
  assert.equal(byOperator.ok, true);
  const enabledByModel = setProviderEnabled({ file, slot: 'minimax', enabled: true, actor: 'model', now: () => 'AT' });
  assert.equal(enabledByModel.ok, false);
  assert.equal(enabledByModel.error, 'OPERATOR_ONLY');
  assert.equal(readProviderState(file).slots.minimax.enabled, false, 'a model must not have enabled the slot');
  const enabled = setProviderEnabled({ file, slot: 'minimax', enabled: true, actor: 'operator', now: () => 'AT' });
  assert.equal(enabled.ok, true);
  const state = readProviderState(file);
  assert.equal(state.slots.minimax.enabled, true);
  assert.equal(state.slots.minimax.enabled_by, 'operator');
  assert.equal(state.slots.minimax.ceiling.tokens, 1000);
});

test('a provider state write leaves no temporary file behind and reads back', () => {
  const dir = scratch();
  const file = path.join(dir, 'providers.json');
  setCeiling({ file, slot: 'amd-token-plan', ceiling: { tokens: 500, cost: 1 }, actor: 'operator', now: () => 'AT' });
  setProviderEnabled({ file, slot: 'amd-token-plan', enabled: true, actor: 'operator', now: () => 'AT' });
  const leftovers = fs.readdirSync(dir).filter((name) => name.includes('.tmp'));
  assert.deepEqual(leftovers, []);
  const state = readProviderState(file);
  assert.equal(state.slots['amd-token-plan'].enabled, true);
  assert.equal(state.slots['amd-token-plan'].ceiling.cost, 1);
  assert.equal(state.slots['amd-token-plan2'].enabled, false, 'one slot must not enable another');
});

test('no harness tool exists that could enable a provider or raise a ceiling', () => {
  const classes = SERVICE_TOOLS.map((tool) => tool.capability_class);
  assert.equal(classes.includes('provider-change'), false, 'no tool may carry the provider-change class');
  assert.equal(DEFAULT_POLICY_BY_CLASS['provider-change'], 'DENY');
});

test('a call that reports no usage leaves tokens NOT_REPORTED, never zero', () => {
  const meter = createMeter({ model: 'MiniMax-M4', unit: 'M_PLAN', ceiling: { tokens: 1000, cost: null }, rates: {} });
  meter.record(null);
  const state = meter.state();
  assert.equal(state.calls, 1);
  assert.equal(state.tokens.state, 'NOT_REPORTED');
  assert.equal(state.cost.state, 'NOT_REPORTED');
  assert.equal(state.cost.value, null);
});

test('a verified rate turns measured tokens into a measured cost', () => {
  const meter = createMeter({
    model: 'MiniMax-M4',
    unit: 'M_PLAN',
    ceiling: { tokens: 100000, cost: 10 },
    rates: { 'MiniMax-M4': { input_per_1m: 1, output_per_1m: 2, unit: 'USD' } },
  });
  meter.record({ prompt_tokens: 1_000_000, completion_tokens: 500_000 });
  const state = meter.state();
  assert.equal(state.tokens.state, 'MEASURED');
  assert.equal(state.tokens.total, 1_500_000);
  assert.equal(state.cost.state, 'MEASURED');
  assert.equal(state.cost.unit, 'USD');
  assert.equal(state.cost.value, 2);
});

test('no rate for the model leaves the cost NOT_REPORTED with a reason', () => {
  const meter = createMeter({ model: 'unknown-model', unit: 'M_PLAN', ceiling: { tokens: 1000, cost: null }, rates: {} });
  meter.record({ prompt_tokens: 10, completion_tokens: 5 });
  const state = meter.state();
  assert.equal(state.tokens.state, 'MEASURED');
  assert.equal(state.cost.state, 'NOT_REPORTED');
  assert.equal(state.cost.reason, 'RATE_NOT_VERIFIED');
  assert.equal(state.cost.value, null);
});

test('a token ceiling refuses the next call once it is reached', () => {
  const meter = createMeter({ model: 'm', unit: 'M_PLAN', ceiling: { tokens: 100, cost: null }, rates: {} });
  assert.equal(meter.checkBeforeCall().ok, true);
  meter.record({ prompt_tokens: 90, completion_tokens: 20 });
  const verdict = meter.checkBeforeCall();
  assert.equal(verdict.ok, false);
  assert.equal(verdict.error, 'CEILING_EXCEEDED');
  assert.equal(verdict.detail.bound, 'tokens');
  assert.equal(verdict.detail.limit, 100);
  assert.equal(verdict.detail.measured, 110);
});

test('a cost ceiling refuses the next call once it is reached', () => {
  const meter = createMeter({
    model: 'm',
    unit: 'USD',
    ceiling: { tokens: null, cost: 1 },
    rates: { m: { input_per_1m: 1, output_per_1m: 0, unit: 'USD' } },
  });
  meter.record({ prompt_tokens: 1_500_000, completion_tokens: 0 });
  const verdict = meter.checkBeforeCall();
  assert.equal(verdict.ok, false);
  assert.equal(verdict.error, 'CEILING_EXCEEDED');
  assert.equal(verdict.detail.bound, 'cost');
  assert.equal(verdict.detail.limit, 1);
  assert.equal(verdict.detail.measured, 1.5);
});

test('a ceiling that cannot be evaluated refuses the call instead of guessing', () => {
  const meter = createMeter({ model: 'm', unit: 'M_PLAN', ceiling: { tokens: 100, cost: null }, rates: {} });
  meter.record(null);
  const verdict = meter.checkBeforeCall();
  assert.equal(verdict.ok, false);
  assert.equal(verdict.error, 'CEILING_NOT_EVALUABLE');
  assert.equal(verdict.detail.bound, 'tokens');
});

test('the meter never invents or negates a number', () => {
  const meter = createMeter({ model: 'm', unit: 'M_PLAN', ceiling: { tokens: null, cost: null }, rates: {} });
  meter.record({ prompt_tokens: -50, completion_tokens: 'many', total_tokens: NaN });
  const state = meter.state();
  assert.equal(state.tokens.prompt, 0);
  assert.equal(state.tokens.completion, 0);
  assert.equal(state.tokens.total, 0);
  assert.equal(state.tokens.state, 'NOT_REPORTED');
});

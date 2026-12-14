// THE GATE'S FIRST HALF, AS A TEST: a REAL provider on the cloud tier and a REAL
// provider on the local tier emit one evidence schema. Neither side is the
// deterministic fixture, and neither side reaches a network or an engine: the
// transport's socket and the local provider's chat and gate are the documented
// seams.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudTransport } from '../src/cloud/transport.mjs';
import { createCloudModelProvider } from '../src/cloud/provider.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { slotById } from '../src/cloud/providers.mjs';
import { createLocalModelProvider } from '../src/harness/local-provider.mjs';
import { createHarnessService, SERVICE_TOOLS } from '../src/harness/service.mjs';

const KEY = 'sk-TESTKEY-DO-NOT-LEAK-000';

function service() {
  const receipts = [];
  return {
    receipts,
    service: createHarnessService({ receipts: { write: (r) => { receipts.push(r); return r; }, read: () => receipts.slice() } }),
  };
}

function cloudProvider(slotId) {
  const slot = slotById(slotId);
  const fetchImpl = async () => ({
    status: 200,
    headers: { get: () => null },
    text: async () => JSON.stringify({ id: 'resp', choices: [{ message: { content: 'DONE' } }], usage: { prompt_tokens: 12, completion_tokens: 4 } }),
  });
  const transport = createCloudTransport({ slot, env: { [slot.key_env]: KEY }, fetchImpl });
  const meter = createMeter({ model: 'hosted/model', unit: slot.billing_unit, ceiling: { tokens: 100000, cost: null } });
  return createCloudModelProvider({ slot, model: 'hosted/model', transport, meter, tools: SERVICE_TOOLS });
}

function localProvider() {
  return createLocalModelProvider({
    model: 'cipher',
    endpoint: { host: '127.0.0.1', port: 8788 },
    tools: SERVICE_TOOLS,
    gate: async () => ({
      certified: true,
      model_tie: { tier_id: 'cipher', via: 'CERTIFIED_ROSTER' },
      model_file_name: 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
      model_sha256_observed: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc',
    }),
    chat: async () => ({ available: true, reply: 'DONE', usage: { prompt_tokens: 12, completion_tokens: 4 } }),
    parse: (reply) => ({ kind: 'text', text: reply }),
    sanitize: (args) => args,
  });
}

const CLOUD_MODEL = { id: 'hosted/model', tier: 'cloud', execution: 'remote', role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_DISCOVERED', hosted_api_id: 'hosted/model' };
const LOCAL_MODEL = { id: 'cipher', tier: 'local', execution: 'local', role: 'resident', qualification_scope: 'R7_CERTIFIED', hosted_api_id: null };

async function runBoth() {
  const cloud = service();
  const local = service();
  const cloudResult = await cloud.service.runMission({
    objective: 'state the manifest', acceptance_criteria: ['the manifest exists'],
    model: CLOUD_MODEL, tier: 'cloud', execution: 'remote', provider: cloudProvider('minimax'), maxSteps: 3,
  });
  const localResult = await local.service.runMission({
    objective: 'state the manifest', acceptance_criteria: ['the manifest exists'],
    model: LOCAL_MODEL, tier: 'local', execution: 'local', provider: localProvider(), maxSteps: 3,
  });
  return {
    cloudResult, localResult,
    cloudReceipt: cloud.receipts.find((r) => r.kind === 'mission'),
    localReceipt: local.receipts.find((r) => r.kind === 'mission'),
  };
}

test('a real cloud provider and a real local provider emit one evidence schema', async () => {
  const { cloudResult, localResult, cloudReceipt, localReceipt } = await runBoth();
  assert.equal(cloudResult.ok, true, JSON.stringify(cloudResult.error || null));
  assert.equal(localResult.ok, true, JSON.stringify(localResult.error || null));
  assert.equal(cloudResult.run.schema, localResult.run.schema);
  assert.deepEqual(Object.keys(cloudResult.run).sort(), Object.keys(localResult.run).sort());
  assert.deepEqual(Object.keys(cloudReceipt).sort(), Object.keys(localReceipt).sort());
  assert.deepEqual(Object.keys(cloudResult.honesty).sort(), Object.keys(localResult.honesty).sort());
});

test('the tiers differ only where the tier itself differs', async () => {
  const { cloudResult, localResult, cloudReceipt, localReceipt } = await runBoth();
  assert.equal(cloudReceipt.execution, 'remote');
  assert.equal(localReceipt.execution, 'local');
  assert.equal(cloudReceipt.network_egress, 'DECLARED');
  assert.equal(localReceipt.network_egress, 'NONE');
  assert.equal(cloudReceipt.real_model_gate, 'RUN');
  assert.equal(localReceipt.real_model_gate, 'RUN');
  assert.equal(cloudReceipt.provider_identity.kind, 'cloud');
  assert.equal(localReceipt.provider_identity.kind, 'local');
  assert.equal(cloudReceipt.usage.cached_state, 'NOT_REPORTED');
  assert.equal(localReceipt.usage.cached_state, 'NOT_APPLICABLE');
  assert.equal(cloudReceipt.credits_spent, null, 'no verified rate, so no number at all');
  assert.equal(localReceipt.credits_spent, 0);
  assert.equal(cloudReceipt.provider_refusal, null);
  assert.equal(localReceipt.provider_refusal, null);
  assert.equal(cloudResult.honesty.usage.total, localResult.honesty.usage.total);
});

test('every slot builds a provider that emits the same receipt keys', async () => {
  const base = await runBoth();
  const expected = Object.keys(base.cloudReceipt).sort();
  for (const slotId of ['nvidia', 'amd-token-plan', 'amd-token-plan2']) {
    const s = service();
    const result = await s.service.runMission({
      objective: 'state the manifest', acceptance_criteria: ['the manifest exists'],
      model: CLOUD_MODEL, tier: 'cloud', execution: 'remote', provider: cloudProvider(slotId), maxSteps: 3,
    });
    assert.equal(result.ok, true, slotId + ': ' + JSON.stringify(result.error || null));
    const receipt = s.receipts.find((r) => r.kind === 'mission');
    assert.deepEqual(Object.keys(receipt).sort(), expected, slotId + ' emits the same receipt keys');
    assert.equal(receipt.provider_identity.provider, slotId);
  }
});

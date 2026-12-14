// The prefix a provider can cache must not move between rounds, and cache reads
// must be a reading rather than a silent discount.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudTransport } from '../src/cloud/transport.mjs';
import { createCloudModelProvider } from '../src/cloud/provider.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { slotById } from '../src/cloud/providers.mjs';
import { createHarnessService, SERVICE_TOOLS } from '../src/harness/service.mjs';

const KEY = 'sk-TESTKEY-DO-NOT-LEAK-000';
const slot = slotById('minimax');
const MODEL = 'MiniMax-M4';

function harness(responses, rates = {}) {
  const capture = [];
  let index = 0;
  const fetchImpl = async (url, init) => {
    capture.push({ url, init, body: JSON.parse(init.body) });
    const next = responses[Math.min(index, responses.length - 1)];
    index += 1;
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(next) };
  };
  const transport = createCloudTransport({ slot, env: { [slot.key_env]: KEY }, fetchImpl });
  const meter = createMeter({ model: MODEL, unit: slot.billing_unit, ceiling: { tokens: 100000, cost: null }, rates });
  const provider = createCloudModelProvider({ slot, model: MODEL, transport, meter, tools: SERVICE_TOOLS });
  const receipts = [];
  const service = createHarnessService({ receipts: { write: (r) => { receipts.push(r); return r; }, read: () => receipts.slice() } });
  const run = () => service.runMission({
    objective: 'state the mission manifest',
    acceptance_criteria: ['the manifest names the objective'],
    model: { id: MODEL, tier: 'cloud', execution: 'remote', role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_DISCOVERED', hosted_api_id: MODEL },
    tier: 'cloud', execution: 'remote', provider, maxSteps: 4,
  });
  return { capture, receipts, meter, run };
}

const toolReply = (usage) => ({
  id: 'r1',
  choices: [{ message: { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'mission_manifest', arguments: '{}' } }] } }],
  usage,
});
const textReply = (text, usage) => ({ id: 'r2', choices: [{ message: { content: text } }], usage });

test('the stable prefix is byte-identical across rounds and the volatile part is last', async () => {
  const h = harness([toolReply({ prompt_tokens: 10, completion_tokens: 2 }), textReply('DONE', { prompt_tokens: 20, completion_tokens: 3 })]);
  const result = await h.run();
  assert.equal(result.ok, true);
  const first = h.capture[0].body.messages;
  const second = h.capture[1].body.messages;
  assert.equal(first.length, 3, 'system, stable, volatile');
  assert.equal(second.length, 5, 'system, stable, assistant tool call, tool result, volatile');
  assert.deepEqual(second.slice(0, 2), first.slice(0, 2), 'the prefix a cache can reuse');
  assert.notEqual(second[second.length - 1].content, first[first.length - 1].content, 'the volatile message is the one that changed');
  assert.equal(second[2].role, 'assistant');
  assert.equal(second[3].role, 'tool');
  assert.equal(second[second.length - 1].role, 'user');
});

test('cache reads are recorded when reported and NOT_REPORTED when they are not', async () => {
  const withCache = harness([textReply('DONE', { prompt_tokens: 20, completion_tokens: 3, prompt_tokens_details: { cached_tokens: 12 } })]);
  const a = await withCache.run();
  const receiptA = withCache.receipts.find((r) => r.kind === 'mission');
  assert.equal(receiptA.usage.cached, 12);
  assert.equal(receiptA.usage.cached_state, 'MEASURED');
  assert.equal(a.honesty.usage.cached, 12);

  const without = harness([textReply('DONE', { prompt_tokens: 20, completion_tokens: 3 })]);
  await without.run();
  const receiptB = without.receipts.find((r) => r.kind === 'mission');
  assert.equal(receiptB.usage.cached, 0);
  assert.equal(receiptB.usage.cached_state, 'NOT_REPORTED', 'an absent reading is not a zero reading');
});

test('the cost formula does not discount cache reads', () => {
  const meter = createMeter({
    model: MODEL, unit: slot.billing_unit, ceiling: { tokens: 10000000, cost: null },
    rates: { [MODEL]: { input_per_1m: 1, output_per_1m: 1, unit: 'USD' } },
  });
  const reading = meter.record({ prompt_tokens: 1000000, completion_tokens: 0, prompt_tokens_details: { cached_tokens: 900000 } });
  assert.equal(reading.cost.state, 'MEASURED');
  assert.equal(reading.cost.value, 1, 'every prompt token is priced at the input rate');
  assert.equal(reading.tokens.cached, 900000);
});

test('some calls reporting cache reads and some not is PARTIAL, never a guess', () => {
  const meter = createMeter({ model: MODEL, unit: slot.billing_unit, ceiling: {} });
  meter.record({ prompt_tokens: 5, completion_tokens: 1, prompt_tokens_details: { cached_tokens: 4 } });
  const reading = meter.record({ prompt_tokens: 5, completion_tokens: 1 });
  assert.equal(reading.tokens.cached_state, 'PARTIAL');
  assert.equal(reading.tokens.cached, 4);
});

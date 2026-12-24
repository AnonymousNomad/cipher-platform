import test from 'node:test';
import assert from 'node:assert/strict';

// PHASE C CONTRACT, PART 3 - a real cloud model answering through the seam.
//
// THE DEFECT THIS LOCKS DOWN: the seam recorded network_egress NONE,
// credits_spent 0 and real_model_gate NOT_RUN for EVERY provider, so a real
// metered model would have produced a receipt that lied in three fields.
//
// THE LAWS THIS FILE LOCKS:
//   1. the honesty block and the receipt are DERIVED from the provider that
//      ran, never from a constant;
//   2. a cost that was not measured is NOT_REPORTED, never zero;
//   3. a provider refusal FAILS the mission and names the refusal;
//   4. the model is sent the mission, the acceptance criteria and the tool
//      set - and never a machine context payload;
//   5. the model is handed the result of the tool it asked for, so a second
//      round is grounded instead of blind;
//   6. the fixture path is unchanged: NONE, zero credits, NOT_RUN.
//
// No test in this file reaches the network: the transport takes its fetch as
// a parameter.

import { createCloudModelProvider } from '../src/cloud/provider.mjs';
import { createCloudTransport } from '../src/cloud/transport.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { slotById } from '../src/cloud/providers.mjs';
import { createHarnessService, SERVICE_TOOLS } from '../src/harness/service.mjs';

const KEY = 'sk-TESTKEY-DO-NOT-LEAK-000';
const MODEL = 'MiniMax-M4';
const OBJECTIVE = 'state the mission manifest';
const CRITERIA = ['the manifest names the objective'];

function harness({ responses, ceiling = { tokens: 100000, cost: null }, rates = {}, tools = SERVICE_TOOLS } = {}) {
  const slot = slotById('minimax');
  const capture = [];
  let index = 0;
  const fetchImpl = async (url, init) => {
    capture.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    const next = responses[Math.min(index, responses.length - 1)];
    index += 1;
    return { status: next.status || 200, text: async () => (typeof next.body === 'string' ? next.body : JSON.stringify(next.body)) };
  };
  const transport = createCloudTransport({ slot, env: { [slot.key_env]: KEY }, fetchImpl });
  const meter = createMeter({ model: MODEL, unit: slot.billing_unit, ceiling, rates });
  const provider = createCloudModelProvider({ slot, model: MODEL, transport, meter, tools });
  const receipts = [];
  const service = createHarnessService({
    receipts: { write: (record) => { receipts.push(record); return record; }, read: () => receipts.slice() },
  });
  const run = () => service.runMission({
    objective: OBJECTIVE,
    acceptance_criteria: CRITERIA,
    model: { id: MODEL, tier: 'cloud', execution: 'remote', role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_NOT_RUN', hosted_api_id: 'UNVERIFIED' },
    tier: 'cloud',
    execution: 'remote',
    provider,
    maxSteps: 4,
  });
  return { capture, provider, service, receipts, meter, run };
}

const textReply = (text, usage = null) => ({ body: { id: 'resp-' + text, choices: [{ message: { content: text } }], usage } });
const toolReply = (name, args, usage = null) => ({
  body: {
    id: 'resp-tool',
    choices: [{ message: { content: '', tool_calls: [{ id: 'call-1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }],
    usage,
  },
});

test('a real provider records its own egress, the gate and the unmeasured cost', async () => {
  const { run, receipts, capture } = harness({ responses: [textReply('DONE', { prompt_tokens: 10, completion_tokens: 4 })] });
  const result = await run();
  assert.equal(result.ok, true);
  assert.equal(result.run.text, 'DONE');
  assert.equal(result.honesty.model_result, 'REAL_MODEL_RESULT');
  assert.equal(result.honesty.real_model_gate, 'RUN');
  assert.equal(result.honesty.network_egress, 'DECLARED');
  assert.equal(result.honesty.egress_host, 'api.minimax.io');
  // NO VERIFIED RATE EXISTS, SO THE COST IS NOT A NUMBER AT ALL.
  assert.equal(result.honesty.credits_spent, null);
  assert.equal(result.honesty.cost_state, 'NOT_REPORTED');
  const receipt = receipts.find((r) => r.kind === 'mission');
  assert.equal(receipt.network_egress, 'DECLARED');
  assert.equal(receipt.egress_host, 'api.minimax.io');
  assert.equal(receipt.real_model_gate, 'RUN');
  assert.equal(receipt.credits_spent, null);
  assert.equal(receipt.cost_state, 'NOT_REPORTED');
  // THE TOKENS ARE MEASURED EVEN WHEN THE MONEY IS NOT.
  assert.equal(receipt.usage.total, 14);
  assert.equal(result.honesty.usage.total, 14);
  assert.equal(receipt.status, 'COMPLETE');
  // THE MODEL RECEIVED THE MISSION, NOT A GENERIC PROMPT.
  const sent = JSON.stringify(capture[0].body.messages);
  assert.equal(sent.includes(OBJECTIVE), true);
  assert.equal(sent.includes(CRITERIA[0]), true);
  assert.equal(capture[0].body.tools.some((t) => t.function.name === 'mission_manifest'), true);
});

test('a verified rate makes the spend a measured number in the receipt', async () => {
  const { run } = harness({
    responses: [textReply('DONE', { prompt_tokens: 1_000_000, completion_tokens: 0 })],
    rates: { [MODEL]: { input_per_1m: 1, output_per_1m: 0, unit: 'USD' } },
  });
  const result = await run();
  assert.equal(result.honesty.credits_spent, 1);
  assert.equal(result.honesty.cost_state, 'MEASURED');
});

test('a provider that reports no usage records NOT_REPORTED, never zero', async () => {
  const { run, receipts } = harness({ responses: [textReply('DONE', null)] });
  const result = await run();
  assert.equal(result.honesty.credits_spent, null);
  assert.equal(result.honesty.cost_state, 'NOT_REPORTED');
  const receipt = receipts.find((r) => r.kind === 'mission');
  assert.equal(receipt.credits_spent, null);
  assert.equal(receipt.usage.state, 'NOT_REPORTED');
});

test('the machine context payload is never sent to a cloud provider', async () => {
  const { run, capture } = harness({ responses: [textReply('DONE')] });
  await run();
  const sent = JSON.stringify(capture[0].body);
  assert.equal(sent.includes('objective_sha256'), false, 'a session payload must not travel to a hosted model');
});

test('the model chooses a tool, the kernel runs it, and the next round is grounded', async () => {
  const { run, capture } = harness({
    responses: [toolReply('mission_manifest', {}, { prompt_tokens: 5, completion_tokens: 1 }), textReply('DONE', { prompt_tokens: 6, completion_tokens: 2 })],
  });
  const result = await run();
  assert.equal(result.ok, true);
  assert.equal(result.run.calls.length, 1);
  assert.equal(result.run.calls[0].tool_id, 'mission_manifest');
  assert.equal(result.run.calls[0].ok, true);
  assert.equal(result.run.text, 'DONE');
  // THE SECOND REQUEST CARRIES THE TOOL RESULT THE MODEL ASKED FOR.
  const second = JSON.stringify(capture[1].body.messages);
  assert.equal(second.includes('mission_manifest'), true);
  assert.equal(second.includes(OBJECTIVE), true, 'the tool result must carry the manifest');
});

test('a ceiling refusal fails the mission and names the refusal', async () => {
  const { run, receipts } = harness({
    responses: [toolReply('mission_manifest', {}, { prompt_tokens: 500, completion_tokens: 0 }), textReply('DONE')],
    ceiling: { tokens: 1, cost: null },
  });
  const result = await run();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'CEILING_EXCEEDED');
  assert.equal(result.mission.state, 'FAILED');
  const receipt = receipts.find((r) => r.kind === 'mission');
  assert.equal(receipt.status, 'FAILED');
  assert.equal(receipt.error, 'CEILING_EXCEEDED');
});

test('a transport refusal fails the mission and executes no tool', async () => {
  const { run } = harness({ responses: [{ status: 401, body: '{"error":"bad key"}' }] });
  const result = await run();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'PROVIDER_UNAUTHORIZED');
  assert.equal(result.run.calls.length, 0);
});

test('a malformed tool call is refused rather than executed', async () => {
  const { run } = harness({
    responses: [{ body: { choices: [{ message: { content: '', tool_calls: [{ id: 'c', function: { name: 'mission_manifest', arguments: 'not json' } }] } }] } }],
  });
  const result = await run();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'TOOL_ARGUMENTS_NOT_JSON');
  assert.equal(result.run.calls.length, 0);
});

test('the fixture path is unchanged: no egress, zero credits, gate NOT_RUN', async () => {
  // 2026-12-23 (WS-5 item 6): a provider-less cloud mission is now refused by
  // name (PROVIDER_REQUIRED); the deterministic fixture is a test instrument
  // behind an explicit switch. The refusal is asserted first and the
  // no-egress/zero-credit guarantee is proved through that explicit fixture lane.
  const receipts = [];
  const service = createHarnessService({
    receipts: { write: (record) => { receipts.push(record); return record; }, read: () => receipts.slice() },
  });
  const refused = await service.runMission({
    objective: OBJECTIVE,
    acceptance_criteria: CRITERIA,
    model: 'minimax-m3.1-flash',
    tier: 'cloud',
    execution: 'remote',
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'PROVIDER_REQUIRED');
  assert.equal(refused.honesty ?? null, null, 'no honesty block is produced for a refused mission');
  const result = await service.runMission({
    objective: OBJECTIVE,
    acceptance_criteria: CRITERIA,
    model: 'minimax-m3.1-flash',
    tier: 'cloud',
    execution: 'remote',
    fixture: true,
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.honesty.model_result, 'NOT_A_MODEL_RESULT');
  assert.equal(result.honesty.real_model_gate, 'NOT_RUN');
  assert.equal(result.honesty.network_egress, 'NONE');
  assert.equal(result.honesty.credits_spent, 0);
  assert.equal(receipts.find((r) => r.kind === 'mission').credits_spent, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';

// PHASE D CONTRACT, PART 1 - the review capabilities carried across from the
// operator's DSH collaboration suite become GOVERNED Cipher capabilities.
//
// THE LAWS THIS FILE LOCKS:
//   1. both capabilities are read-class, local and egress none - they cannot
//      mutate the machine, reach the network or spend;
//   2. a mandate is work for the model that CALLED the tool. It never claims
//      a second model ran and never claims an independent review happened;
//   3. a mandate without its subject is REFUSED with a typed code, never
//      returned as an empty instruction;
//   4. the call is governed: the run's own evidence records the capability
//      class and the matrix decision, so this is not a bypass.

const { createHarnessService, SERVICE_TOOLS } = await import('../src/harness/service.mjs');

function runWith(tool, args) {
  const service = createHarnessService();
  return service.runMission({
    objective: 'carry the review capabilities across as governed capabilities',
    acceptance_criteria: ['the mandate is returned and recorded'],
    model: { id: 'cipher-review-probe', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
    plan: [{ tool: tool, args: args }],
  });
}

test('both review capabilities are registered read-class, local and egress none', () => {
  for (const id of ['review_mandate', 'challenge_mandate']) {
    const tool = SERVICE_TOOLS.find((entry) => entry.id === id);
    assert.ok(tool, id + ' must be registered');
    assert.equal(tool.capability_class, 'read', id + ' must be read-class');
    assert.equal(tool.execution, 'local');
    assert.equal(tool.egress, 'none');
    assert.equal(tool.binding && tool.binding.kind, 'internal');
  }
});

test('a review mandate is work for the active model and says no second model ran', async () => {
  const result = await runWith('review_mandate', { subject: 'the cost meter reports NOT_REPORTED', impact: 'high' });
  const call = result.run.calls[0];
  assert.equal(call.ok, true, 'the mandate must be produced');
  assert.equal(call.result.kind, 'review_mandate');
  assert.equal(call.result.executed_by, 'ACTIVE_MODEL');
  assert.equal(call.result.second_model_ran, false);
  assert.equal(call.result.subject, 'the cost meter reports NOT_REPORTED');
  assert.equal(call.result.impact, 'high');
  assert.equal(Array.isArray(call.result.steps) && call.result.steps.length > 0, true);
  assert.equal(call.result.limits.some((line) => /no second model ran/i.test(line)), true,
    'the mandate must state that no second model ran');
});

test('a challenge mandate steelmans before it attacks', async () => {
  const result = await runWith('challenge_mandate', { idea: 'run every review through a second model' });
  const call = result.run.calls[0];
  assert.equal(call.ok, true);
  assert.equal(call.result.kind, 'challenge_mandate');
  assert.equal(call.result.second_model_ran, false);
  assert.equal(call.result.idea, 'run every review through a second model');
  assert.equal(call.result.steps[0].startsWith('STEELMAN'), true, 'the steelman must come first');
});

test('a mandate without its subject is refused with a typed code', async () => {
  const review = await runWith('review_mandate', { subject: '   ' });
  assert.equal(review.run.calls[0].ok, false);
  assert.equal(review.run.calls[0].error, 'SUBJECT_REQUIRED');
  const challenge = await runWith('challenge_mandate', {});
  assert.equal(challenge.run.calls[0].ok, false);
  assert.equal(challenge.run.calls[0].error, 'IDEA_REQUIRED');
});

test('the call is governed and recorded, not a bypass', async () => {
  const result = await runWith('review_mandate', { subject: 'a governed call' });
  const call = result.run.calls[0];
  assert.equal(call.tool_id, 'review_mandate');
  assert.equal(call.capability_class, 'read');
  assert.equal(call.policy_decision, 'ALLOW');
  assert.equal(call.policy_reason, 'DEFAULT_POLICY_ALLOW');
  assert.equal(typeof call.result_sha256, 'string');
});

// THE MODEL-VISIBLE HALF OF THE PORT. A capability whose arguments a model
// cannot see is a capability it will call wrong, so the argument schema
// travels with the tool entry and reaches the tool list the model receives.
test('a model is told what the capability needs before it calls it', async () => {
  const { createCloudModelProvider } = await import('../src/cloud/provider.mjs');
  const { createMeter } = await import('../src/cloud/meter.mjs');
  const { slotById } = await import('../src/cloud/providers.mjs');
  const slot = slotById('minimax');
  let sent = null;
  const transport = {
    chat: async (payload) => { sent = payload; return { ok: true, text: 'DONE', usage: null, tool_calls: [] }; },
    egress: () => ({ state: 'DECLARED', host: 'example.invalid' }),
  };
  const provider = createCloudModelProvider({
    slot,
    model: 'MiniMax-M4',
    transport,
    meter: createMeter({ model: 'MiniMax-M4', unit: slot.billing_unit, ceiling: { tokens: 1000, cost: null }, rates: {} }),
    tools: SERVICE_TOOLS,
  });
  await provider.next({ projection: null, step: 0, mission: { goal: 'carry the review capabilities across', acceptance: ['the tool list names them'] }, last: null });
  const review = sent.tools.find((entry) => entry.function.name === 'review_mandate');
  const challenge = sent.tools.find((entry) => entry.function.name === 'challenge_mandate');
  assert.ok(review, 'review_mandate must be offered to the model');
  assert.ok(challenge, 'challenge_mandate must be offered to the model');
  assert.equal(review.function.parameters.properties.subject.type, 'string');
  assert.equal(review.function.parameters.required.includes('subject'), true);
  assert.equal(challenge.function.parameters.properties.idea.type, 'string');
  assert.equal(challenge.function.parameters.required.includes('idea'), true);
  assert.equal(/second model/i.test(review.function.description), true,
    'the description a model reads must not let it believe a second model will run');
});

test('an impact outside the declared set is refused with a typed code', async () => {
  const result = await runWith('review_mandate', { subject: 'a governed call', impact: 'critical' });
  assert.equal(result.run.calls[0].ok, false);
  assert.equal(result.run.calls[0].error, 'IMPACT_INVALID');
});

test('an unbounded subject or idea is refused with a typed code', async () => {
  const review = await runWith('review_mandate', { subject: 'x'.repeat(3001) });
  assert.equal(review.run.calls[0].ok, false);
  assert.equal(review.run.calls[0].error, 'SUBJECT_TOO_LONG');
  const challenge = await runWith('challenge_mandate', { idea: 'x'.repeat(3001) });
  assert.equal(challenge.run.calls[0].ok, false);
  assert.equal(challenge.run.calls[0].error, 'IDEA_TOO_LONG');
});

test('the mandate never asks for private reasoning to be exposed', async () => {
  const result = await runWith('review_mandate', { subject: 'the plan claims a second model reviewed it' });
  const mandate = result.run.calls[0].result;
  assert.equal(mandate.limits.some((line) => /private reasoning/i.test(line)), true,
    'the limits must forbid exposing private reasoning');
  assert.equal(mandate.steps.some((step) => /chain[- ]of[- ]thought/i.test(step)), false,
    'no step may ask for a chain of thought');
  const challenged = await runWith('challenge_mandate', { idea: 'expose the reasoning trace' });
  assert.equal(challenged.run.calls[0].result.steps.some((step) => /chain[- ]of[- ]thought/i.test(step)), false);
});

// THE SCHEMA A MODEL READS AND THE VALIDATION THE SEAM ENFORCES ARE ONE
// CONTRACT. If they were two, a model could be told a maximum the seam then
// refuses, or the seam could accept an argument the schema forbade.
test('the declared argument schema and the enforced validation cannot drift', async () => {
  const { REVIEW_MANDATE_PARAMETERS, CHALLENGE_MANDATE_PARAMETERS, IMPACT_VALUES, MAX_MANDATE_CHARS } = await import('../src/harness/mandates.mjs');
  const reviewTool = SERVICE_TOOLS.find((entry) => entry.id === 'review_mandate');
  const challengeTool = SERVICE_TOOLS.find((entry) => entry.id === 'challenge_mandate');
  assert.equal(reviewTool.parameters, REVIEW_MANDATE_PARAMETERS,
    'the seam must declare the argument contract the module that owns it exports');
  assert.equal(challengeTool.parameters, CHALLENGE_MANDATE_PARAMETERS);
  assert.deepEqual(REVIEW_MANDATE_PARAMETERS.properties.impact.enum, IMPACT_VALUES);
  assert.equal(REVIEW_MANDATE_PARAMETERS.properties.subject.maxLength, MAX_MANDATE_CHARS);
  assert.equal(CHALLENGE_MANDATE_PARAMETERS.properties.idea.maxLength, MAX_MANDATE_CHARS);
  const atLimit = await runWith('review_mandate', { subject: 'x'.repeat(MAX_MANDATE_CHARS) });
  assert.equal(atLimit.run.calls[0].ok, true, 'the declared maximum must be accepted, not refused');
  const overLimit = await runWith('challenge_mandate', { idea: 'x'.repeat(MAX_MANDATE_CHARS + 1) });
  assert.equal(overLimit.run.calls[0].error, 'IDEA_TOO_LONG');
});

test('a malformed optional field is dropped and named, never silently carried', async () => {
  const result = await runWith('review_mandate', { subject: 'a governed call', constraints: { not: 'a string' }, goal: 'ship the port' });
  const mandate = result.run.calls[0].result;
  assert.deepEqual(mandate.omitted_fields, ['constraints']);
  assert.equal(mandate.goal, 'ship the port');
  assert.equal(Object.prototype.hasOwnProperty.call(mandate, 'constraints'), false,
    'a field that was not carried must not appear as though it was');
});

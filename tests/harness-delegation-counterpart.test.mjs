import test from 'node:test';
import assert from 'node:assert/strict';

// C5 PART 2 - A DELEGATION MUST RUN THE COUNTERPART'S PROVIDER, AND THE
// RECEIPT MUST CARRY THE SUBTASK'S OWN READING.
//
// THE THREE DEFECTS THIS LOCKS, all measured in src/harness/service.mjs:
//
//   1. delegate() ran the subtask with NO provider, so the deterministic
//      fixture answered every delegated subtask in BOTH directions. "My local
//      models and my cloud endpoints work the same project through one
//      harness, in both directions" could not be true, whatever the route
//      layer published.
//
//   2. The delegation receipt HARDCODED provider FIXTURE, model_result
//      NOT_A_MODEL_RESULT, network_egress NONE and credits_spent 0. A real
//      metered counterpart would have produced a receipt reporting ZERO
//      credits for a call that spent credits.
//
//   3. The subtask was handed executing_identity = the ROUTE's model, so the
//      child's own record named a model that never ran while the fixture
//      answered - the exact provenance blur the seam exists to prevent.
//
// NOTHING HERE REACHES THE NETWORK, A CREDENTIAL OR A REAL ENGINE. Every
// counterpart is a stub that satisfies the seam's provider contract; the
// metered stub reports a number so the receipt's cost can be checked.

const { createHarnessService } = await import('../src/harness/service.mjs');

// 2026-12-23 (WS-5 item 6): a provider-less cloud mission and a provider-less
// cloud subtask are now refused with PROVIDER_REQUIRED. A test that exercises
// the deterministic fixture lane sets the explicit test switch; every
// guarantee it asserted before (schema, cost, identity, no egress) is unchanged.
const FIXTURE_ENV = 'CIPHER_DELEGATION_FIXTURE';
async function withFixtureSwitch(fn) {
  const saved = process.env[FIXTURE_ENV];
  process.env[FIXTURE_ENV] = '1';
  try { return await fn(); } finally {
    if (saved === undefined) delete process.env[FIXTURE_ENV]; else process.env[FIXTURE_ENV] = saved;
  }
}

// A route-layer-shaped counterpart. The seam reads only these fields, and
// the route layer is the only thing allowed to name one.
function routeFor(overrides = {}) {
  return {
    specialist: 'cipher-cloud-fixture',
    kind: 'cipher-cloud',
    model: 'stub/cloud-counterpart',
    tier: 'cloud',
    platform_tier: 'cloud',
    execution: 'remote',
    state: 'PUBLISHED',
    available: true,
    provider: { provider: 'STUB' },
    inference: 'STUB_NO_EGRESS',
    egress: 'NONE',
    real_model: true,
    model_result: 'REAL_MODEL_RESULT',
    reason: 'STUB_ROUTE',
    ...overrides,
  };
}

// A stub provider that answers with final text and declares its own reading.
// `real_model` is a GETTER for the same reason the local provider's is: a
// provider that declared a real model before it answered would put RUN in a
// receipt for a run that never reached a model.
function stubProvider({ id = 'stub:counterpart', credits = 0, unit = 'NONE', reason = 'STUB_NO_METERED_PROVIDER', egress = { state: 'NONE', host: null } } = {}) {
  let answered = 0;
  return {
    id,
    get real_model() { return answered > 0; },
    get model_result() { return answered > 0 ? 'REAL_MODEL_RESULT' : 'NOT_A_MODEL_RESULT'; },
    egress,
    executing_identity: () => id + '/identity',
    spend: () => ({
      credits_spent: credits,
      state: 'MEASURED',
      unit,
      reason,
      tokens: { prompt: 3, completion: 2, total: 5, state: 'MEASURED' },
      calls: answered,
    }),
    async next() {
      answered += 1;
      return { done: true, text: 'the counterpart answered' };
    },
  };
}

const PARENT = {
  objective: 'a mission that hands one bounded subtask to the other tier',
  acceptance_criteria: ['the subtask ran'],
};

function delegating(overrides = {}) {
  return {
    ...PARENT,
    model: 'cipher',
    tier: 'local',
    execution: 'local',
    delegations: [{ tier: 'cloud', objective: 'a bounded cloud subtask', acceptance_criteria: ['the cloud subtask ran'] }],
    ...overrides,
  };
}

test('a delegation runs the counterpart provider and the receipt names it', async () => {
  const counterpart = stubProvider({ id: 'stub:cloud-counterpart' });
  const service = createHarnessService({
    resolveRoute: async () => routeFor(),
    counterpart: async () => ({ ok: true, provider: counterpart }),
  });
  const result = await service.runMission(delegating());
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const receipt = result.receipts[0];
  assert.equal(receipt.policy_decision, 'ALLOW');
  assert.equal(receipt.provider, 'stub:cloud-counterpart', 'the receipt must name the provider that ran the subtask');
  assert.equal(receipt.model_result, 'REAL_MODEL_RESULT');
  assert.equal(receipt.real_model_gate, 'RUN');
});

test('the receipt carries the subtask cost, never a hardcoded zero', async () => {
  const metered = stubProvider({ id: 'stub:metered-counterpart', credits: 7, unit: 'CREDITS', reason: 'STUB_METERED' });
  const service = createHarnessService({
    resolveRoute: async () => routeFor(),
    counterpart: async () => ({ ok: true, provider: metered }),
  });
  const result = await service.runMission(delegating());
  const receipt = result.receipts[0];
  assert.equal(receipt.credits_spent, 7, 'a metered subtask must never be reported as free');
  assert.equal(receipt.cost_state, 'MEASURED');
  assert.equal(receipt.cost_unit, 'CREDITS');
  assert.equal(receipt.cost_reason, 'STUB_METERED');
  assert.deepEqual(receipt.usage, { prompt: 3, completion: 2, total: 5, state: 'MEASURED' });
});

test('the other direction: a cloud mission hands a bounded subtask to the local tier', async () => {
  const local = stubProvider({ id: 'local:covert-engine' });
  const service = createHarnessService({
    resolveRoute: async () => routeFor({
      specialist: 'cipher',
      kind: 'cipher-claw',
      model: 'cipher',
      tier: 'local',
      platform_tier: 'local',
      execution: 'local',
    }),
    counterpart: async () => ({ ok: true, provider: local }),
  });
  const result = await withFixtureSwitch(() => service.runMission(delegating({
    model: 'minimax-m3.1-flash',
    tier: 'cloud',
    execution: 'remote',
    delegations: [{ tier: 'local', objective: 'a bounded local subtask', acceptance_criteria: ['the local subtask ran'] }],
  })));
  const receipt = result.receipts[0];
  assert.equal(receipt.from.tier, 'cloud');
  assert.equal(receipt.to.tier, 'local');
  assert.equal(receipt.to.specialist, 'cipher', 'the counterpart is named by the route layer');
  assert.equal(receipt.provider, 'local:covert-engine');
  assert.equal(receipt.model_result, 'REAL_MODEL_RESULT');
});

test('both directions carry one schema', async () => {
  const toCloud = createHarnessService({
    resolveRoute: async () => routeFor(),
    counterpart: async () => ({ ok: true, provider: stubProvider({ id: 'stub:cloud-counterpart' }) }),
  });
  const toLocal = createHarnessService({
    resolveRoute: async () => routeFor({ specialist: 'cipher', kind: 'cipher-claw', model: 'cipher', platform_tier: 'local', execution: 'local' }),
    counterpart: async () => ({ ok: true, provider: stubProvider({ id: 'local:covert-engine' }) }),
  });
  const a = (await toCloud.runMission(delegating())).receipts[0];
  const b = (await withFixtureSwitch(() => toLocal.runMission(delegating({
    model: 'minimax-m3.1-flash',
    tier: 'cloud',
    execution: 'remote',
    delegations: [{ tier: 'local', objective: 'a bounded local subtask', acceptance_criteria: ['the local subtask ran'] }],
  })))).receipts[0];
  assert.equal(a.schema, 'cipher-delegation-receipt/1');
  assert.equal(a.schema, b.schema);
  assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
});

test('a counterpart that refuses refuses the delegation and no subtask runs', async () => {
  const service = createHarnessService({
    resolveRoute: async () => routeFor(),
    counterpart: async () => ({ ok: false, error: 'COUNTERPART_ROUTE_NOT_A_REAL_MODEL', detail: 'fixture/cloud-tier' }),
  });
  const result = await service.runMission(delegating());
  const receipt = result.receipts[0];
  assert.equal(receipt.policy_decision, 'DENY');
  assert.equal(receipt.policy_reason, 'COUNTERPART_ROUTE_NOT_A_REAL_MODEL');
  assert.equal(receipt.evidence, null, 'no subtask ran, so there is no child evidence');
  const missions = service.receipts.read().filter((record) => record.kind === 'mission');
  assert.equal(missions.length, 1, 'only the parent mission may be recorded');
});

test('a route that declares it is not a real model keeps its fixture lane', async () => {
  const service = createHarnessService({
    resolveRoute: async () => routeFor({ real_model: false, model_result: 'NOT_A_MODEL_RESULT' }),
    counterpart: async () => ({ ok: false, error: 'COUNTERPART_TIER_MISMATCH' }),
  });
  const result = await withFixtureSwitch(() => service.runMission(delegating()));
  const receipt = result.receipts[0];
  assert.equal(receipt.policy_decision, 'ALLOW', 'the fixture is exactly what that route publishes');
  assert.equal(receipt.provider, 'FIXTURE');
  assert.equal(receipt.real_model_gate, 'NOT_RUN');
  assert.equal(receipt.network_egress, 'NONE');
  assert.equal(receipt.credits_spent, 0);
});

test('with no counterpart factory the fixture runs and the receipt says so', async () => {
  // 2026-12-23 (WS-5 item 6): the fixture subtask needs the explicit test
  // switch; also assert the policy decision so the test cannot pass on the
  // refusal receipt's FIXTURE defaults without the subtask having run.
  const service = createHarnessService({ resolveRoute: async () => routeFor({ real_model: false, model_result: 'NOT_A_MODEL_RESULT' }) });
  const result = await withFixtureSwitch(() => service.runMission(delegating()));
  const receipt = result.receipts[0];
  assert.equal(receipt.policy_decision, 'ALLOW', 'the fixture lane actually ran the subtask');
  assert.equal(receipt.provider, 'FIXTURE');
  assert.equal(receipt.model_result, 'NOT_A_MODEL_RESULT');
  assert.equal(receipt.real_model_gate, 'NOT_RUN');
  assert.equal(receipt.network_egress, 'NONE');
  assert.equal(receipt.credits_spent, 0);
});

test('the subtask record names the identity that ran, not the route model', async () => {
  const service = createHarnessService({ resolveRoute: async () => routeFor({ real_model: false, model_result: 'NOT_A_MODEL_RESULT' }) });
  const result = await withFixtureSwitch(() => service.runMission(delegating()));
  const receipt = result.receipts[0];
  assert.equal(receipt.evidence.model_id, 'fixture/cloud-tier', 'the child run must name the identity that ran');
  assert.equal(receipt.evidence.requested_model_id, 'stub/cloud-counterpart', 'and the route model as what was requested');
});

test('lineage survives a counterpart run', async () => {
  const service = createHarnessService({
    resolveRoute: async () => routeFor(),
    counterpart: async () => ({ ok: true, provider: stubProvider({ id: 'stub:cloud-counterpart' }) }),
  });
  const result = await service.runMission(delegating());
  const receipt = result.receipts[0];
  assert.equal(receipt.from.mission_id, result.run.mission_id, 'the receipt must name the delegating mission');
  assert.equal(receipt.from.run_id, result.run.run_id, 'the receipt must name the delegating run');
  assert.ok(receipt.evidence && receipt.evidence.mission_id, 'the receipt must carry the child run as evidence');
  assert.notEqual(receipt.evidence.mission_id, result.run.mission_id, 'the child run must be its own mission');
  assert.match(String(receipt.evidence_sha256), /^[a-f0-9]{64}$/);
  assert.match(String(receipt.result_sha256), /^[a-f0-9]{64}$/);
});

test('the parent reading stays the parent own, and the subtask reading is its own', async () => {
  const metered = stubProvider({ id: 'stub:metered-counterpart', credits: 7, unit: 'CREDITS', reason: 'STUB_METERED' });
  const service = createHarnessService({
    resolveRoute: async () => routeFor(),
    counterpart: async () => ({ ok: true, provider: metered }),
  });
  const result = await service.runMission(delegating());
  assert.equal(result.honesty.provider, 'FIXTURE', 'the parent ran the fixture');
  assert.equal(result.honesty.credits_spent, 0, 'the parent spent nothing');
  assert.equal(result.receipts[0].credits_spent, 7, 'the subtask spent seven');
});

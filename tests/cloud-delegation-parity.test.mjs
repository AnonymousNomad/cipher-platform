import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

// PHASE 3B/3C CONTRACT - the harness service seam, the cipher-cloud route and
// the local/cloud parity gate.
//
// THE LAWS THIS FILE LOCKS:
//   1. ONE EXECUTION PATH. The seam runs both tiers, so a cloud turn and a
//      local turn must emit the SAME evidence schema with the same keys.
//   2. ONE APPROVAL MATRIX. The same capability class gets the same decision
//      on both paths, and a refusal happens BEFORE the binding is reached.
//   3. BIDIRECTIONAL DELEGATION. A cloud mission may delegate to a local route
//      and a local mission to a cloud route; both receipts carry one schema,
//      name the counterpart and carry its hashes.
//   4. THE COUNTERPART IS NAMED BY THE ROUTE LAYER, never by a hand-typed
//      string, and the cloud route must not claim a hosted model that has
//      never run on this machine.
//   5. HONESTY. The provider is a deterministic fixture, a hosted identifier
//      is UNVERIFIED, nothing left this machine and no credits were spent.

// ISOLATED STATE. The broker and the service write receipts and task records.
// The scratch home keeps the production CipherHome untouched.
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
process.env.CIPHER_HOME = path.join(os.tmpdir(), 'cloud-parity-' + STAMP);
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';
// The local fixture lane is the LOCAL counterpart in this gate. This is the
// documented switch for that lane, not a bypass of a product gate.
process.env.CIPHER_DELEGATION_FIXTURE = '1';

const { createHarnessService } = await import('../src/harness/service.mjs');
const adapter = await import('../src/delegation/specialist-adapter.mjs');

// THE PRODUCT RESOLVER: the counterpart route always comes from the route
// layer, never from a string written into a receipt.
async function resolveOwnedRoute({ tier }) {
  const owned = await adapter.ownedRoutes({ platform_tier: tier });
  return owned.find((route) => route.available) || null;
}

function recordingService() {
  const invoked = [];
  const service = createHarnessService({
    resolveRoute: resolveOwnedRoute,
    invoke: async ({ binding, args }) => {
      invoked.push({ name: binding && binding.name, args: args || null });
      return { ok: true, result: { echo: args || null } };
    },
  });
  return { service, invoked };
}

test('the seam runs both tiers on one evidence schema', async () => {
  const { service } = recordingService();
  const cloud = await service.runMission({
    objective: 'prove the cloud tier runs on the shared harness',
    acceptance_criteria: ['a run record exists', 'the evidence is replayable'],
    model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  });
  const local = await service.runMission({
    objective: 'prove the local tier runs on the same harness',
    acceptance_criteria: ['a run record exists', 'the evidence is replayable'],
    model: 'cipher', tier: 'local', execution: 'local',
  });
  assert.equal(cloud.ok, true, JSON.stringify(cloud.error || null));
  assert.equal(local.ok, true, JSON.stringify(local.error || null));
  assert.equal(cloud.run.schema, 'cipher-harness-evidence/1');
  assert.equal(cloud.run.schema, local.run.schema);
  assert.deepEqual(Object.keys(cloud.run).sort(), Object.keys(local.run).sort());
  assert.equal(cloud.run.execution, 'remote');
  assert.equal(local.run.execution, 'local');
  // THE RECORD NAMES THE IDENTITY THAT RAN. The operator asked for a
  // hosted candidate; the deterministic fixture is what actually ran, and
  // the journal must never blur the two.
  assert.equal(cloud.run.model_id, 'fixture/cloud-tier', 'the cloud run must name the identity that ran');
  assert.equal(cloud.run.requested_model_id, 'minimax-m3.1-flash', 'the cloud run must also name what was requested');
  assert.equal(local.run.model_id, 'fixture/local-tier', 'the local run must name the identity that ran');
  assert.equal(local.run.requested_model_id, 'cipher', 'the local run must also name what was requested');
  for (const result of [cloud, local]) {
    assert.equal(result.run.provider, 'FIXTURE');
    assert.equal(result.run.model_result, 'NOT_A_MODEL_RESULT');
    assert.equal(result.honesty.real_model_gate, 'NOT_RUN');
    assert.equal(result.honesty.network_egress, 'NONE');
    assert.equal(result.honesty.credits_spent, 0);
    assert.equal(result.run.calls.length >= 3, true, 'the mission must record its calls');
    for (const call of result.run.calls) {
      assert.equal(typeof call.tool_id, 'string');
      assert.equal(typeof call.capability_class, 'string');
      assert.equal(typeof call.ok, 'boolean');
    }
  }
});

test('one approval matrix decides identically on both tiers', async () => {
  const cloud = recordingService();
  const local = recordingService();
  const plan = [
    { tool: 'context_observe', args: { value: 'read' } },
    { tool: 'file_write', args: { path: 'nope.txt' } },
    { tool: 'network_probe', args: { url: 'https://example.invalid' } },
  ];
  const cloudRun = await cloud.service.runMission({
    objective: 'compare the matrix on the cloud tier',
    acceptance_criteria: ['the matrix decided'],
    model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote', plan,
  });
  const localRun = await local.service.runMission({
    objective: 'compare the matrix on the local tier',
    acceptance_criteria: ['the matrix decided'],
    model: 'cipher', tier: 'local', execution: 'local', plan,
  });
  // THE MATRIX IS THE SAME OBJECT ON BOTH TIERS, so the DECISION for a
  // capability class is identical. The raw evidence records that decision
  // on every attempt, including the ones a model-shaped patch refused
  // earlier than the matrix could act.
  const policyShape = (result) => result.run.calls.map((call) => [call.tool_id, call.policy_decision || null, call.policy_reason || null]);
  assert.deepEqual(policyShape(cloudRun), policyShape(localRun), 'the matrix must decide identically on both tiers');
  assert.equal(cloudRun.run.calls[0].policy_decision, 'ALLOW', 'read is allowed on the cloud tier');
  assert.equal(cloudRun.run.calls[1].policy_decision, 'ASK', 'write-file asks on the cloud tier');
  assert.equal(localRun.run.calls[1].policy_decision, 'ASK', 'write-file asks on the local tier');
  assert.equal(cloudRun.run.calls[2].policy_decision, 'DENY', 'network is denied on the cloud tier');
  assert.equal(localRun.run.calls[2].policy_decision, 'DENY', 'network is denied on the local tier');
  // THE NEGATIVE CONTROL: the network class is refused identically on both
  // paths, and the binding is never reached on either one.
  assert.equal(cloudRun.run.calls[2].ok, false);
  assert.equal(cloudRun.run.calls[2].error, 'HARNESS_POLICY_DENIED');
  assert.equal(localRun.run.calls[2].error, 'HARNESS_POLICY_DENIED');
  assert.equal(cloudRun.run.calls[2].policy_reason, localRun.run.calls[2].policy_reason);
  assert.equal(cloud.invoked.length, 1, 'only the read-class call may reach the binding');
  assert.equal(local.invoked.length, 1, 'only the read-class call may reach the binding');
  // A MODEL-SHAPED PATCH IS A DIFFERENT MECHANISM, AND IT IS VISIBLE AS ONE.
  // The cloud model carries a structural patch on file_write: it refuses
  // earlier than the matrix and says so, while the matrix still says ASK
  // on both tiers. That difference is recorded, never hidden.
  assert.equal(cloudRun.run.calls[1].capability_class, 'patch-refusal');
  assert.equal(localRun.run.calls[1].capability_class, 'write-file');
});

test('delegation receipts run in both directions on one schema', async () => {
  const service = createHarnessService({ resolveRoute: resolveOwnedRoute });
  const cloud = await service.runMission({
    objective: 'a cloud mission that delegates a bounded subtask',
    acceptance_criteria: ['the subtask ran'],
    model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
    delegations: [{ tier: 'local', objective: 'a bounded local subtask', acceptance_criteria: ['the local subtask ran'] }],
  });
  const local = await service.runMission({
    objective: 'a local mission that delegates a bounded subtask',
    acceptance_criteria: ['the subtask ran'],
    model: 'cipher', tier: 'local', execution: 'local',
    delegations: [{ tier: 'cloud', objective: 'a bounded cloud subtask', acceptance_criteria: ['the cloud subtask ran'] }],
  });
  assert.equal(cloud.receipts.length, 1, 'the cloud mission must record one delegation receipt');
  assert.equal(local.receipts.length, 1, 'the local mission must record one delegation receipt');
  const a = cloud.receipts[0];
  const b = local.receipts[0];
  assert.equal(a.schema, 'cipher-delegation-receipt/1');
  assert.equal(a.schema, b.schema);
  assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
  assert.equal(a.from.tier, 'cloud');
  assert.equal(a.to.tier, 'local');
  assert.equal(b.from.tier, 'local');
  assert.equal(b.to.tier, 'cloud');
  assert.match(a.evidence_sha256, /^[a-f0-9]{64}$/);
  assert.match(a.result_sha256, /^[a-f0-9]{64}$/);
  assert.match(b.evidence_sha256, /^[a-f0-9]{64}$/);
  assert.equal(a.evidence.schema, 'cipher-harness-evidence/1', 'the receipt carries raw evidence');
  assert.equal(a.provider, 'FIXTURE');
  assert.equal(a.model_result, 'NOT_A_MODEL_RESULT');
  assert.equal(a.network_egress, 'NONE');
  assert.equal(a.credits_spent, 0);
  const routes = await adapter.routes();
  const specialists = routes.map((route) => route.specialist);
  assert.equal(specialists.includes(a.to.specialist), true, 'the counterpart is named by the route layer');
  assert.equal(specialists.includes(b.to.specialist), true, 'the counterpart is named by the route layer');
});


// LINEAGE. A delegation receipt that names only a tier and a model cannot be traced back
// to the mission that issued it, so a subtask could be attributed to nothing. The receipt
// must name the delegating mission and run, and must still carry the CHILD run as evidence.
test('a delegation receipt names the mission and the run that issued it', async () => {
  const service = createHarnessService({ resolveRoute: resolveOwnedRoute });
  const result = await service.runMission({
    objective: 'a mission that delegates and must stay traceable',
    acceptance_criteria: ['the subtask ran'],
    model: 'cipher', tier: 'local', execution: 'local',
    delegations: [{ tier: 'cloud', objective: 'a bounded cloud subtask', acceptance_criteria: ['the cloud subtask ran'] }],
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const receipt = result.receipts[0];
  assert.ok(receipt, 'the mission must record one delegation receipt');
  assert.equal(receipt.from.mission_id, result.run.mission_id, 'the receipt must name the delegating mission');
  assert.equal(receipt.from.run_id, result.run.run_id, 'the receipt must name the delegating run');
  assert.ok(receipt.evidence && receipt.evidence.mission_id, 'the receipt must carry the child run as evidence');
  assert.notEqual(receipt.evidence.mission_id, result.run.mission_id, 'the child run must be its own mission');
});

test('the cloud route is registered and never claims a hosted model that never ran', async () => {
  const routes = await adapter.routes();
  const cloud = routes.find((route) => route.kind === 'cipher-cloud');
  assert.ok(cloud, 'the cipher-cloud route must exist in the route layer');
  assert.equal(cloud.available, true);
  assert.equal(cloud.platform_tier, 'cloud');
  assert.equal(cloud.inference, 'DETERMINISTIC_FIXTURE_NO_EGRESS');
  assert.equal(cloud.egress, 'NONE');
  assert.equal(cloud.real_model, false);
  assert.equal(cloud.model_result, 'NOT_A_MODEL_RESULT');
  assert.equal(String(cloud.model).includes('fixture'), true, 'the route must name the identity that actually runs');
  assert.equal(['minimax-m3.1-flash', 'kimi-k3.1-pro'].includes(cloud.model), false, 'the route must not claim a hosted model');
  assert.equal(cloud.hosted_api_id === null || String(cloud.hosted_api_id).includes('UNVERIFIED'), true);
});

test('the broker accepts the cloud specialist and records the seam receipt', async () => {
  const broker = await import('../src/delegation/broker.mjs');
  const created = await broker.create({
    objective: 'run a cloud-tier mission through the broker',
    specialist: 'cipher-cloud-fixture',
    acceptance_criteria: ['a run record exists'],
    delegations: [{ tier: 'local', objective: 'a bounded local subtask', acceptance_criteria: ['the local subtask ran'] }],
  });
  assert.equal(created.ok, true, String(created.error || 'the broker refused the cloud specialist'));
  const done = await broker.wait(created.task.id, { timeoutMs: 30000, pollMs: 250 });
  assert.equal(done.status, 'COMPLETE', 'the cloud delegation must complete: ' + String(done.error || done.dispatch_status || ''));
  assert.equal(done.adapter.kind, 'cipher-cloud');
  assert.equal(done.model, 'fixture/cloud-tier');
  // THE JOURNAL CARRIES THE RAW EVIDENCE, NOT A SUMMARY OF IT.
  assert.equal(done.evidence && done.evidence.schema, 'cipher-harness-evidence/1');
  assert.match(String(done.evidence_sha256), /^[a-f0-9]{64}$/);
  // AND THE DELEGATION RECEIPT, WHICH NAMES THE COUNTERPART.
  const receipt = done.delegation_receipt;
  assert.equal(receipt && receipt.schema, 'cipher-delegation-receipt/1');
  assert.equal(receipt.from.tier, 'cloud');
  assert.equal(receipt.to.tier, 'local');
  assert.ok(receipt.to.specialist, 'the receipt names the counterpart route');
  assert.match(String(receipt.evidence_sha256), /^[a-f0-9]{64}$/);
});

// THE REPLAY MUST EXERCISE THE SEAM BINDINGS, NOT A COPY OF THEM.
// A replay that re-runs a COPY would prove that the copy is deterministic,
// not that the harness is. So the seam hands back the bindings it used for
// a named mission, and the replay calls exactly those.
test('the replay runs the seam bindings and never a copy of them', async () => {
  const { replayRun } = await import('../src/harness/index.mjs');
  const service = createHarnessService({ resolveRoute: resolveOwnedRoute });
  const result = await service.runMission({
    objective: 'prove the replay re-executes the seam bindings',
    acceptance_criteria: ['the sequence is reproduced', 'no model is called'],
    model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const replayInvoke = service.invokeForReplay(result.run.mission_id);
  assert.equal(typeof replayInvoke, 'function', 'the seam must expose the bindings it used for this mission');
  const replay = await replayRun(result.run, { invoke: replayInvoke });
  assert.equal(replay.sequence_reproduced, true, JSON.stringify(replay.sequence || []));
  assert.equal(replay.result_stable, true, JSON.stringify(replay.mismatches || []));
  assert.equal(replay.model_calls, 0);
});

// THE PROVENANCE LAW, AT THE RECORD LEVEL.
// The cloud route layer refuses to publish a route that NAMED a hosted model
// that has never run here, because the journal would then say a hosted model
// produced a result it never produced. The HTTP mission path is held to the
// same law: the record names the identity that ran AND the model that was
// requested, as two different fields.
test('the record names the identity that ran, never a hosted model that never ran', async () => {
  const service = createHarnessService({ resolveRoute: resolveOwnedRoute });
  const result = await service.runMission({
    objective: 'prove the requested model and the executing identity are distinct',
    acceptance_criteria: ['the record names both'],
    model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.run.model_id, 'fixture/cloud-tier', 'the run must name the identity that actually ran');
  assert.equal(result.run.requested_model_id, 'minimax-m3.1-flash', 'the run must also name what was requested');
  assert.equal(['minimax-m3.1-flash', 'kimi-k3.1-pro'].includes(result.run.model_id), false, 'a hosted candidate must never appear as the executing identity');
  const receipt = service.receipts.read().find((record) => record.kind === 'mission');
  assert.ok(receipt, 'a mission receipt must exist');
  assert.equal(receipt.model, 'fixture/cloud-tier', 'the receipt must name the identity that ran');
  assert.equal(receipt.requested_model, 'minimax-m3.1-flash', 'the receipt must also name what was requested');
  assert.equal(receipt.model_result, 'NOT_A_MODEL_RESULT');
});

// THE ROUTE TABLE HAS AN ORDER, AND THE ORDER IS A LAW.
// The table's own contract says the Cipher-owned claw lane comes first: it
// is the route Cipher owns, it runs locally with no egress, and the external
// CLI is never preferred by a deterministic selector. A lane added ahead of
// the claw short-circuits that selector before it ever evaluates the
// resident, and the resident then vanishes from the rejected list.
test('every Cipher-owned claw route precedes every other lane in the route table', async () => {
  const routes = await adapter.routes();
  const clawIndexes = routes.map((route, index) => (route.kind === 'cipher-claw' ? index : -1)).filter((index) => index >= 0);
  const otherIndexes = routes.map((route, index) => (route.kind === 'cipher-claw' ? -1 : index)).filter((index) => index >= 0);
  assert.ok(clawIndexes.length > 0, 'the claw lane must be in the route table');
  assert.ok(otherIndexes.length > 0, 'the table must carry more than the claw lane');
  const lastClaw = Math.max(...clawIndexes);
  const firstOther = Math.min(...otherIndexes);
  assert.ok(lastClaw < firstOther, 'every Cipher-owned claw route must precede every other lane');
});

// A REJECTION MUST NAME THE ROUTE THAT WAS REJECTED. The resident keeps its
// established token; any other route reports its OWN reason, so a cloud
// route is never recorded in the evidence as a resident.
test('a route that is not an implementation specialist is rejected with its own reason', async () => {
  const dispatch = await import('../src/delegation/mission-dispatch.mjs');
  const cloudSelection = await dispatch.selectImplementationSpecialist({ preferred: 'cipher-cloud-fixture' });
  const cloudRejection = (cloudSelection.rejected || []).find((entry) => entry.specialist === 'cipher-cloud-fixture');
  assert.ok(cloudRejection, 'the cloud route must be rejected for not being an implementation specialist');
  assert.equal(cloudRejection.reason, 'CLOUD_TIER_IS_NOT_AN_IMPLEMENTATION_SPECIALIST');
  assert.notEqual(cloudRejection.reason, 'RESIDENT_NOT_IMPLEMENTATION_SPECIALIST');
  const residentSelection = await dispatch.selectImplementationSpecialist({ preferred: 'cipher' });
  const residentRejection = (residentSelection.rejected || []).find((entry) => entry.specialist === 'cipher');
  assert.ok(residentRejection, 'the resident must be rejected');
  assert.equal(residentRejection.reason, 'RESIDENT_NOT_IMPLEMENTATION_SPECIALIST');
});

// THE OWNED ROUTE PROJECTION MUST NOT DOUBLE-COUNT A ROUTE.
// The cloud surface shows this list and counts it. A duplicate row made
// the surface claim five routes where four existed, and hid the claw's own
// code tier behind the test lane that substitutes for it.
test('the owned route projection lists every route once', async () => {
  const owned = await adapter.ownedRoutes();
  const ids = owned.map((route) => String(route.specialist || '').toLowerCase()).filter(Boolean);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  assert.deepEqual(duplicates, [], 'the owned route list must not repeat a route');
  const substituted = owned.filter((route) => route.specialist === 'cipher-code');
  assert.equal(substituted.length, 1, 'the cipher-code id must appear exactly once in the owned list');
  assert.equal(substituted[0].kind, 'local-fixture', 'the owned row must name the lane that would run the id');
  assert.equal(substituted[0].substitutes, 'cipher-claw:cipher-code', 'the owned row must name the lane it stands in for');
});

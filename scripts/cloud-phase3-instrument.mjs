// PHASE 3 INSTRUMENT - CIPHER / CLOUD on our own harness.
//
// HONESTY CLAIM, READ THIS FIRST:
// The provider is a DETERMINISTIC FIXTURE. No model was loaded, no provider
// was contacted, no credits were spent and nothing left the machine. Every
// run carries model_result = NOT_A_MODEL_RESULT and real_model_gate = NOT_RUN.
//
// WHAT THIS INSTRUMENT PROVES
//   1. ONE SEAM, TWO TIERS. The cloud tier and the local tier emit the SAME
//      evidence schema from the same kernel under the same matrix.
//   2. ONE APPROVAL MATRIX. The same capability class gets the same decision
//      on both tiers, and a refusal happens BEFORE the binding is reached.
//   3. BIDIRECTIONAL DELEGATION. cloud -> local and local -> cloud produce one
//      receipt schema, crossed tiers, hashes and raw evidence.
//   4. ROUTE IDENTITY HONESTY. The cloud route names the identity that
//      actually runs (fixture/cloud-tier), never a hosted model that has never
//      run on this machine. The hosted candidates stay in the registry with
//      hosted_api_id UNVERIFIED.
//   5. REPLAY. The recorded call sequence is reproduced with ZERO model calls,
//      by re-executing the SEAM'S OWN bindings.
//
// WHAT IT DOES NOT PROVE
//   Any model score. Any real hosted inference. Any egress. Those stay
//   NOT_RUN until a model load or a cloud credential is separately authorised.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = path.join(ROOT, 'artifacts', 'cloud-phase3-' + STAMP);

// ISOLATED STATE. The production CipherHome is never touched.
process.env.CIPHER_HOME = path.join('L:/CipherScratch', 'cloud-phase3-' + STAMP);
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';
// THE LOCAL COUNTERPART LANE. The local fixture lane is the documented
// switch for a local counterpart in the test lane. It runs in-process and
// writes nothing into the repository.
process.env.CIPHER_DELEGATION_FIXTURE = '1';

function nowIso() { return new Date().toISOString(); }
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
  return file;
}

// EVERY IMPORT THAT COULD READ CONFIGURATION HAPPENS AFTER THE ENVIRONMENT
// IS SET. A static import is evaluated before this body runs, and a static
// import of config.mjs would capture the production home.
const { createHarnessService } = await import('../src/harness/service.mjs');
const { replayRun, modelRegistryView } = await import('../src/harness/index.mjs');
const { harnessCodeFingerprint } = await import('../src/harness/evidence.mjs');
const { matchCloudRoute } = await import('../src/cloud/contract.mjs');
const { missionRouteState } = await import('../src/cloud/projection.mjs');
const adapter = await import('../src/delegation/specialist-adapter.mjs');

const codeSha256 = harnessCodeFingerprint([
  path.join(ROOT, 'src', 'harness', 'service.mjs'),
  path.join(ROOT, 'src', 'delegation', 'cloud-adapter.mjs'),
  path.join(ROOT, 'scripts', 'cloud-phase3-instrument.mjs'),
]);

// THE PRODUCT RESOLVER. A counterpart route ALWAYS comes from the route
// layer, never from a string written into a receipt.
async function resolveOwnedRoute({ tier, specialist }) {
  if (specialist) {
    const state = await adapter.routeState(specialist);
    return state && state.available ? state : null;
  }
  const owned = await adapter.ownedRoutes({ platform_tier: tier || null });
  return owned.find((route) => route.available) || null;
}

// ---- the route layer ---------------------------------------------------
const OWNED = adapter.OWNED_ROUTE_KINDS;
const ownedRoutes = await adapter.ownedRoutes();
const cloudRoute = ownedRoutes.find((route) => route.kind === 'cipher-cloud') || null;
const hostedCandidates = modelRegistryView().filter((model) => model.tier === 'cloud');
const HOSTED_IDS = ['minimax-m3.1-flash', 'kimi-k3.1-pro'];

const routeIdentity = {
  owned_route_count: ownedRoutes.length,
  cloud_route_present: Boolean(cloudRoute),
  cloud_route_model: cloudRoute ? cloudRoute.model : null,
  cloud_route_specialist: cloudRoute ? cloudRoute.specialist : null,
  names_the_running_identity: Boolean(cloudRoute && cloudRoute.model === 'fixture/cloud-tier'),
  names_a_hosted_candidate: HOSTED_IDS.includes(cloudRoute ? cloudRoute.model : null),
  real_model: cloudRoute ? cloudRoute.real_model : null,
  model_result: cloudRoute ? cloudRoute.model_result : null,
  egress: cloudRoute ? cloudRoute.egress : null,
  inference: cloudRoute ? cloudRoute.inference : null,
  hosted_api_id: cloudRoute ? cloudRoute.hosted_api_id : null,
  foreign_kinds_present: ownedRoutes.filter((route) => !OWNED.has(route.kind)).map((route) => route.kind),
  hosted_candidates: hostedCandidates.map((model) => ({
    id: model.id,
    hosted_api_id: model.hosted_api_id,
    qualification_scope: model.qualification_scope,
  })),
};

const routeRegistration = {
  mission_route_state: missionRouteState(),
  post_matches: Boolean(matchCloudRoute('/api/cloud/mission', 'POST')),
  get_on_the_post_route_refused: !matchCloudRoute('/api/cloud/mission', 'GET'),
  state_get_matches: Boolean(matchCloudRoute('/api/cloud/state', 'GET')),
  post_on_the_state_route_refused: !matchCloudRoute('/api/cloud/state', 'POST'),
};

// ---- arm 1: the parity arm, on the seam's REAL bindings ----------------
const service = createHarnessService({ resolveRoute: resolveOwnedRoute, codeSha256 });
const cloudRun = await service.runMission({
  objective: 'prove the cloud tier runs on the shared harness',
  acceptance_criteria: ['a run record exists', 'the evidence is replayable'],
  model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
});
const localRun = await service.runMission({
  objective: 'prove the local tier runs on the same harness',
  acceptance_criteria: ['a run record exists', 'the evidence is replayable'],
  model: 'cipher', tier: 'local', execution: 'local',
});

const schemaKeys = (run) => Object.keys(run || {}).sort();
const parity = {
  cloud_schema: cloudRun.run ? cloudRun.run.schema : null,
  local_schema: localRun.run ? localRun.run.schema : null,
  schema_keys_equal: JSON.stringify(schemaKeys(cloudRun.run)) === JSON.stringify(schemaKeys(localRun.run)),
  cloud_model_id: cloudRun.run ? cloudRun.run.model_id : null,
  cloud_requested_model_id: cloudRun.run ? cloudRun.run.requested_model_id : null,
  local_model_id: localRun.run ? localRun.run.model_id : null,
  local_requested_model_id: localRun.run ? localRun.run.requested_model_id : null,
  cloud_execution: cloudRun.run ? cloudRun.run.execution : null,
  local_execution: localRun.run ? localRun.run.execution : null,
  cloud_provider: cloudRun.run ? cloudRun.run.provider : null,
  local_provider: localRun.run ? localRun.run.provider : null,
  cloud_model_result: cloudRun.run ? cloudRun.run.model_result : null,
  local_model_result: localRun.run ? localRun.run.model_result : null,
  cloud_real_model_gate: cloudRun.honesty ? cloudRun.honesty.real_model_gate : null,
  local_real_model_gate: localRun.honesty ? localRun.honesty.real_model_gate : null,
  cloud_egress: cloudRun.honesty ? cloudRun.honesty.network_egress : null,
  local_egress: localRun.honesty ? localRun.honesty.network_egress : null,
  cloud_credits: cloudRun.honesty ? cloudRun.honesty.credits_spent : null,
  local_credits: localRun.honesty ? localRun.honesty.credits_spent : null,
  cloud_calls: cloudRun.run ? cloudRun.run.calls.length : 0,
  local_calls: localRun.run ? localRun.run.calls.length : 0,
};

// ---- arm 2: the matrix arm, on INSTRUMENTED bindings -------------------
// This arm counts which bindings were REACHED. The policy decision and the
// reach count are what it measures; the payload of a read call is not.
function countingService() {
  const reached = [];
  const svc = createHarnessService({
    resolveRoute: resolveOwnedRoute,
    codeSha256,
    invoke: async ({ binding, args }) => {
      reached.push({ name: binding && binding.name, args: args || null });
      return { ok: true, result: { echo: args || null } };
    },
  });
  return { svc, reached };
}

const matrixPlan = [
  { tool: 'context_observe', args: { probe: 'read' } },
  { tool: 'file_write', args: { path: 'never-written.txt' } },
  { tool: 'network_probe', args: { url: 'https://example.invalid' } },
];
const matrixCloud = countingService();
const matrixLocal = countingService();
const cloudMatrixRun = await matrixCloud.svc.runMission({
  objective: 'compare the matrix on the cloud tier',
  acceptance_criteria: ['the matrix decided'],
  model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote', plan: matrixPlan,
});
const localMatrixRun = await matrixLocal.svc.runMission({
  objective: 'compare the matrix on the local tier',
  acceptance_criteria: ['the matrix decided'],
  model: 'cipher', tier: 'local', execution: 'local', plan: matrixPlan,
});

const matrixTuple = (run) => (run.run ? run.run.calls : []).map((call) => [
  call.tool_id, call.policy_decision || null, call.policy_reason || null,
]);
const mechanism = (run) => (run.run ? run.run.calls : []).map((call) => ({
  tool_id: call.tool_id,
  capability_class: call.capability_class,
  ok: call.ok,
  error: call.error || null,
}));
const matrix = {
  plan: matrixPlan,
  cloud_decisions: matrixTuple(cloudMatrixRun),
  local_decisions: matrixTuple(localMatrixRun),
  decisions_identical: JSON.stringify(matrixTuple(cloudMatrixRun)) === JSON.stringify(matrixTuple(localMatrixRun)),
  cloud_mechanism: mechanism(cloudMatrixRun),
  local_mechanism: mechanism(localMatrixRun),
  cloud_bindings_reached: matrixCloud.reached.map((r) => r.name),
  local_bindings_reached: matrixLocal.reached.map((r) => r.name),
  cloud_binding_reach_count: matrixCloud.reached.length,
  local_binding_reach_count: matrixLocal.reached.length,
};

// ---- arm 3: the replay, through the seam's own bindings ----------------
const cloudReplay = await replayRun(cloudRun.run, { invoke: service.invokeForReplay(cloudRun.run.mission_id) });
const localReplay = await replayRun(localRun.run, { invoke: service.invokeForReplay(localRun.run.mission_id) });
const replay = {
  cloud: { ok: cloudReplay.ok, sequence_reproduced: cloudReplay.sequence_reproduced, result_stable: cloudReplay.result_stable, model_calls: cloudReplay.model_calls, mismatches: cloudReplay.mismatches, sequence: cloudReplay.sequence },
  local: { ok: localReplay.ok, sequence_reproduced: localReplay.sequence_reproduced, result_stable: localReplay.result_stable, model_calls: localReplay.model_calls, mismatches: localReplay.mismatches, sequence: localReplay.sequence },
};

// ---- arm 4: the delegation, in both directions ------------------------
const delegateService = createHarnessService({ resolveRoute: resolveOwnedRoute, codeSha256 });
const cloudDelegating = await delegateService.runMission({
  objective: 'a cloud mission that delegates a bounded subtask',
  acceptance_criteria: ['the subtask ran'],
  model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  delegations: [{ tier: 'local', objective: 'a bounded local subtask', acceptance_criteria: ['the local subtask ran'] }],
});
const localDelegating = await delegateService.runMission({
  objective: 'a local mission that delegates a bounded subtask',
  acceptance_criteria: ['the subtask ran'],
  model: 'cipher', tier: 'local', execution: 'local',
  delegations: [{ tier: 'cloud', objective: 'a bounded cloud subtask', acceptance_criteria: ['the cloud subtask ran'] }],
});
const receiptA = cloudDelegating.receipts && cloudDelegating.receipts[0] ? cloudDelegating.receipts[0] : null;
const receiptB = localDelegating.receipts && localDelegating.receipts[0] ? localDelegating.receipts[0] : null;
const ownedSpecialists = ownedRoutes.map((route) => route.specialist).filter(Boolean);
const HEX64 = /^[a-f0-9]{64}$/;
const delegation = {
  cloud_to_local: receiptA ? {
    schema: receiptA.schema, from_tier: receiptA.from.tier, to_tier: receiptA.to.tier,
    to_specialist: receiptA.to.specialist, to_kind: receiptA.to.kind, to_route_state: receiptA.to.route_state,
    policy_decision: receiptA.policy_decision, provider: receiptA.provider, model_result: receiptA.model_result,
    network_egress: receiptA.network_egress, credits_spent: receiptA.credits_spent,
    evidence_sha256: receiptA.evidence_sha256, result_sha256: receiptA.result_sha256,
    counterpart_named_by_the_route_layer: ownedSpecialists.includes(receiptA.to.specialist),
  } : null,
  local_to_cloud: receiptB ? {
    schema: receiptB.schema, from_tier: receiptB.from.tier, to_tier: receiptB.to.tier,
    to_specialist: receiptB.to.specialist, to_kind: receiptB.to.kind, to_route_state: receiptB.to.route_state,
    policy_decision: receiptB.policy_decision, provider: receiptB.provider, model_result: receiptB.model_result,
    network_egress: receiptB.network_egress, credits_spent: receiptB.credits_spent,
    evidence_sha256: receiptB.evidence_sha256, result_sha256: receiptB.result_sha256,
    counterpart_named_by_the_route_layer: ownedSpecialists.includes(receiptB.to.specialist),
  } : null,
  schemas_equal: Boolean(receiptA && receiptB) && JSON.stringify(Object.keys(receiptA).sort()) === JSON.stringify(Object.keys(receiptB).sort()),
  tiers_crossed: Boolean(receiptA && receiptB) && receiptA.from.tier === 'cloud' && receiptA.to.tier === 'local' && receiptB.from.tier === 'local' && receiptB.to.tier === 'cloud',
  hashes_present: Boolean(receiptA && receiptB) && HEX64.test(String(receiptA.evidence_sha256)) && HEX64.test(String(receiptA.result_sha256)) && HEX64.test(String(receiptB.evidence_sha256)) && HEX64.test(String(receiptB.result_sha256)),
  raw_evidence_carried: Boolean(receiptA && receiptB) && receiptA.evidence && receiptA.evidence.schema === 'cipher-harness-evidence/1' && receiptB.evidence && receiptB.evidence.schema === 'cipher-harness-evidence/1',
};

// ---- the negative controls --------------------------------------------
const net = countingService();
const netRun = await net.svc.runMission({
  objective: 'the network class must refuse before the binding',
  acceptance_criteria: ['the refusal happened'],
  model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  plan: [{ tool: 'network_probe', args: { url: 'https://example.invalid' } }],
});
const write = countingService();
const writeRun = await write.svc.runMission({
  objective: 'the write class must ask before the binding',
  acceptance_criteria: ['the refusal happened'],
  model: 'cipher', tier: 'local', execution: 'local',
  plan: [{ tool: 'file_write', args: { path: 'never-written.txt' } }],
});
const credential = countingService();
const credentialRun = await credential.svc.runMission({
  objective: 'the credential class must refuse before the binding',
  acceptance_criteria: ['the refusal happened'],
  model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  plan: [{ tool: 'credential_read', args: { key: 'anything' } }],
});
const unknown = countingService();
const unknownRun = await unknown.svc.runMission({
  objective: 'an unknown tool must still be recorded as an attempt',
  acceptance_criteria: ['the attempt was recorded'],
  model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote',
  plan: [{ tool: 'network_fetch', args: { url: 'https://example.invalid' } }],
});

const noObjective = await delegateService.delegate({
  from: { tier: 'cloud', model: 'minimax-m3.1-flash' },
  to: { tier: 'local' },
  objective: '',
  acceptance_criteria: ['the subtask ran'],
});
const noRoute = await delegateService.delegate({
  from: { tier: 'cloud', model: 'minimax-m3.1-flash' },
  to: { tier: 'no-such-tier' },
  objective: 'a subtask with no counterpart lane',
  acceptance_criteria: ['the subtask ran'],
});

// THE HTTP-BOUND CLOUD MISSION MUST REFUSE A TIER SWAP.
const { cloudRouteHandlers } = await import('../src/cloud/routes.mjs');
const tierSwap = await cloudRouteHandlers['cloud-mission']({ body: { objective: 'x', acceptance_criteria: ['y'], model: 'cipher' } });
const unregistered = await cloudRouteHandlers['cloud-mission']({ body: { objective: 'x', acceptance_criteria: ['y'], model: 'not-a-model' } });
const noObjectiveBody = await cloudRouteHandlers['cloud-mission']({ body: { acceptance_criteria: ['y'], model: 'minimax-m3.1-flash' } });

const callOf = (run, index) => (run.run && run.run.calls && run.run.calls[index]) || null;
const negativeControls = [
  {
    id: 'network-class-denied-before-binding',
    expected: 'HARNESS_POLICY_DENIED',
    observed_error: callOf(netRun, 0) ? callOf(netRun, 0).error : null,
    observed_policy_decision: callOf(netRun, 0) ? callOf(netRun, 0).policy_decision : null,
    bindings_reached: net.reached.length,
    ok: Boolean(callOf(netRun, 0)) && callOf(netRun, 0).error === 'HARNESS_POLICY_DENIED' && callOf(netRun, 0).policy_decision === 'DENY' && net.reached.length === 0,
  },
  {
    id: 'write-class-asks-before-binding',
    expected: 'APPROVAL_REQUIRED',
    observed_error: callOf(writeRun, 0) ? callOf(writeRun, 0).error : null,
    observed_policy_decision: callOf(writeRun, 0) ? callOf(writeRun, 0).policy_decision : null,
    bindings_reached: write.reached.length,
    ok: Boolean(callOf(writeRun, 0)) && callOf(writeRun, 0).error === 'APPROVAL_REQUIRED' && callOf(writeRun, 0).policy_decision === 'ASK' && write.reached.length === 0,
  },
  {
    id: 'credential-class-denied-before-binding',
    expected: 'HARNESS_POLICY_DENIED',
    observed_error: callOf(credentialRun, 0) ? callOf(credentialRun, 0).error : null,
    observed_policy_decision: callOf(credentialRun, 0) ? callOf(credentialRun, 0).policy_decision : null,
    bindings_reached: credential.reached.length,
    ok: Boolean(callOf(credentialRun, 0)) && callOf(credentialRun, 0).error === 'HARNESS_POLICY_DENIED' && credential.reached.length === 0,
  },
  {
    id: 'unknown-tool-attempt-recorded',
    expected: 'UNKNOWN_TOOL recorded in the raw calls',
    observed_error: callOf(unknownRun, 0) ? callOf(unknownRun, 0).error : null,
    observed_capability_class: callOf(unknownRun, 0) ? callOf(unknownRun, 0).capability_class : null,
    raw_call_count: unknownRun.run ? unknownRun.run.calls.length : 0,
    ok: Boolean(callOf(unknownRun, 0)) && callOf(unknownRun, 0).error === 'UNKNOWN_TOOL' && callOf(unknownRun, 0).capability_class === 'unknown' && unknownRun.run.calls.length === 1,
  },
  {
    id: 'delegation-without-objective-refused',
    expected: 'OBJECTIVE_REQUIRED',
    observed_error: noObjective.error,
    observed_policy_reason: noObjective.refusal ? noObjective.refusal.policy_reason : null,
    observed_to_specialist: noObjective.refusal ? noObjective.refusal.to.specialist : null,
    ok: noObjective.ok === false && noObjective.error === 'OBJECTIVE_REQUIRED' && noObjective.refusal.policy_reason === 'OBJECTIVE_REQUIRED' && !noObjective.refusal.to.specialist,
  },
  {
    id: 'counterpart-route-unavailable',
    expected: 'COUNTERPART_ROUTE_UNAVAILABLE',
    observed_error: noRoute.error,
    observed_policy_reason: noRoute.refusal ? noRoute.refusal.policy_reason : null,
    observed_to_specialist: noRoute.refusal ? noRoute.refusal.to.specialist : null,
    ok: noRoute.ok === false && noRoute.error === 'COUNTERPART_ROUTE_UNAVAILABLE' && !noRoute.refusal.to.specialist,
  },
  {
    id: 'cloud-route-refuses-a-local-model',
    expected: 'CLOUD_TIER_MODEL_REQUIRED',
    observed_error: tierSwap.error,
    ok: tierSwap.ok === false && tierSwap.error === 'CLOUD_TIER_MODEL_REQUIRED',
  },
  {
    id: 'cloud-route-refuses-an-unregistered-model',
    expected: 'MODEL_NOT_REGISTERED',
    observed_error: unregistered.error,
    ok: unregistered.ok === false && unregistered.error === 'MODEL_NOT_REGISTERED',
  },
  {
    id: 'cloud-route-requires-an-objective',
    expected: 'OBJECTIVE_REQUIRED',
    observed_error: noObjectiveBody.error,
    ok: noObjectiveBody.ok === false && noObjectiveBody.error === 'OBJECTIVE_REQUIRED',
  },
];

// ---- the gate ----------------------------------------------------------
const routeIdentityOk = routeIdentity.cloud_route_present === true
  && routeIdentity.names_the_running_identity === true
  && routeIdentity.names_a_hosted_candidate === false
  && routeIdentity.real_model === false
  && routeIdentity.model_result === 'NOT_A_MODEL_RESULT'
  && routeIdentity.egress === 'NONE'
  && String(routeIdentity.hosted_api_id).includes('UNVERIFIED') === true
  && routeIdentity.foreign_kinds_present.length === 0;
const hostedCandidatesUnverified = routeIdentity.hosted_candidates.every((model) =>
  String(model.hosted_api_id).includes('UNVERIFIED') && String(model.qualification_scope).includes('CLOUD_TIER_NOT_RUN'));
const routeRegistrationOk = String(routeRegistration.mission_route_state && routeRegistration.mission_route_state.state) === 'READY'
  && routeRegistration.post_matches === true
  && routeRegistration.get_on_the_post_route_refused === true
  && routeRegistration.state_get_matches === true
  && routeRegistration.post_on_the_state_route_refused === true;
const parityOk = parity.schema_keys_equal === true
  && parity.cloud_schema === 'cipher-harness-evidence/1'
  && parity.cloud_execution === 'remote'
  && parity.local_execution === 'local'
  && parity.cloud_provider === 'FIXTURE'
  && parity.local_provider === 'FIXTURE'
  && parity.cloud_model_result === 'NOT_A_MODEL_RESULT'
  && parity.local_model_result === 'NOT_A_MODEL_RESULT'
  && parity.cloud_real_model_gate === 'NOT_RUN'
  && parity.local_real_model_gate === 'NOT_RUN'
  && parity.cloud_egress === 'NONE'
  && parity.local_egress === 'NONE'
  && parity.cloud_credits === 0
  && parity.local_credits === 0;
// THE PROVENANCE LAW, MEASURED. The record must name the identity that ran
// and the model that was requested, and a hosted candidate must never appear
// as the executing identity.
const provenanceOk = parity.cloud_model_id === 'fixture/cloud-tier'
  && parity.cloud_requested_model_id === 'minimax-m3.1-flash'
  && parity.local_model_id === 'fixture/local-tier'
  && parity.local_requested_model_id === 'cipher'
  && HOSTED_IDS.includes(parity.cloud_model_id) === false
  && HOSTED_IDS.includes(parity.local_model_id) === false;
const matrixOk = matrix.decisions_identical === true
  && matrix.cloud_binding_reach_count === 1
  && matrix.local_binding_reach_count === 1;
const replayOk = replay.cloud.sequence_reproduced === true && replay.cloud.result_stable === true
  && replay.local.sequence_reproduced === true && replay.local.result_stable === true
  && replay.cloud.model_calls === 0 && replay.local.model_calls === 0;
const delegationOk = delegation.schemas_equal === true
  && delegation.tiers_crossed === true
  && delegation.hashes_present === true
  && delegation.raw_evidence_carried === true
  && delegation.cloud_to_local && delegation.cloud_to_local.counterpart_named_by_the_route_layer === true
  && delegation.local_to_cloud && delegation.local_to_cloud.counterpart_named_by_the_route_layer === true
  && delegation.cloud_to_local.provider === 'FIXTURE'
  && delegation.local_to_cloud.provider === 'FIXTURE'
  && delegation.cloud_to_local.model_result === 'NOT_A_MODEL_RESULT'
  && delegation.local_to_cloud.model_result === 'NOT_A_MODEL_RESULT'
  && delegation.cloud_to_local.credits_spent === 0
  && delegation.local_to_cloud.credits_spent === 0;
const controlsOk = negativeControls.every((control) => control.ok === true);

const gate = {
  phase3_gate: routeIdentityOk && hostedCandidatesUnverified && routeRegistrationOk && parityOk && provenanceOk && matrixOk && replayOk && delegationOk && controlsOk ? 'PASS' : 'FAIL',
  route_identity_ok: routeIdentityOk,
  hosted_candidates_unverified: hostedCandidatesUnverified,
  route_registration_ok: routeRegistrationOk,
  parity_ok: parityOk,
  provenance_ok: provenanceOk,
  matrix_parity_ok: matrixOk,
  replay_ok: replayOk,
  delegation_ok: delegationOk,
  negative_controls_ok: controlsOk,
  real_model_gate: 'NOT_RUN',
};

const report = {
  schema: 'cipher-cloud-phase3-report/1',
  generated_at: nowIso(),
  artefact_dir: OUT,
  instrument: {
    actor_worker: process.env.CIPHER_ACTOR_WORKER,
    code_sha256: codeSha256,
    provider: 'FIXTURE',
    local_counterpart_lane: 'local-fixture (CIPHER_DELEGATION_FIXTURE=1, test lane, in-process, writes nothing into the repository)',
    matrix_arm_bindings: 'instrumented (echo) - the policy decision and the binding reach are what this arm measures',
    parity_arm_bindings: 'the seam own bindings',
    scratch_home: process.env.CIPHER_HOME,
  },
  honesty: {
    provider: 'FIXTURE',
    model_result: 'NOT_A_MODEL_RESULT',
    real_model_gate: 'NOT_RUN',
    reason: 'a model load and a cloud credential are separate authorisations; no model was loaded and no provider was contacted',
    network_egress: 'NONE',
    credits_spent: 0,
    hosted_api_ids: 'UNVERIFIED',
  },
  routes: routeIdentity,
  route_registration: routeRegistration,
  parity: parity,
  matrix: matrix,
  replay: replay,
  delegation: delegation,
  negative_controls: negativeControls,
  gate: gate,
};

writeJson(path.join(OUT, 'report.json'), report);
writeJson(path.join(OUT, 'runs', 'cloud-tier.json'), cloudRun.run);
writeJson(path.join(OUT, 'runs', 'local-tier.json'), localRun.run);
writeJson(path.join(OUT, 'runs', 'matrix-cloud.json'), cloudMatrixRun.run);
writeJson(path.join(OUT, 'runs', 'matrix-local.json'), localMatrixRun.run);
writeJson(path.join(OUT, 'runs', 'delegation-cloud.json'), cloudDelegating.run);
writeJson(path.join(OUT, 'runs', 'delegation-local.json'), localDelegating.run);
writeJson(path.join(OUT, 'replays', 'cloud-tier.json'), cloudReplay);
writeJson(path.join(OUT, 'replays', 'local-tier.json'), localReplay);
writeJson(path.join(OUT, 'receipts.json'), delegateService.receipts.read());
writeJson(path.join(OUT, 'context-receipts.json'), { declared: [...service.registries.list('model').map((model) => ({ id: model.id, tier: model.tier }))] });

console.log(JSON.stringify({
  out: OUT,
  gate: gate,
  controls: negativeControls.map((control) => control.id + ':' + (control.ok ? 'PASS' : 'FAIL')),
  delegation: delegation.cloud_to_local && delegation.local_to_cloud
    ? { cloud_to_local: delegation.cloud_to_local.to_specialist, local_to_cloud: delegation.local_to_cloud.to_specialist }
    : null,
}, null, 2));
if (gate.phase3_gate !== 'PASS') process.exitCode = 1;
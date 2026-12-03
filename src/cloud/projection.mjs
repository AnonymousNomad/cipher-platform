// THE CLOUD PROJECTION - one registry, two tiers, one approval matrix.
//
// This is the ONLY thing the cloud surface is allowed to render. It answers
// one question honestly: what is the cloud tier, what is actually proven
// about it, and what may it do.
//
// HONESTY RULES BAKED IN HERE:
//   * a hosted identifier is UNVERIFIED until a credential path exists;
//   * a role is a HYPOTHESIS until our own instrument scores it;
//   * a model that has never run says NOT RUN;
//   * the provider is the deterministic FIXTURE until a real path is
//     authorised, and the projection says FIXTURE rather than a vendor name;
//   * absence is stated. An empty receipt list is NONE, not a success.

import { modelRegistryView, MODEL_ROLE_TABLE } from '../harness/model-adapters.mjs';
import { DEFAULT_POLICY_BY_CLASS, HARNESS_SCHEMA } from '../harness/schema.mjs';
import { CLOUD_ROUTES } from './contract.mjs';

export const CLOUD_STATE_SCHEMA = 'cipher-cloud-state/1';

export function missionRouteState() {
  const route = CLOUD_ROUTES.find((r) => r.id === 'cloud-mission');
  return route
    ? { state: 'READY', path: route.path, method: route.method }
    : { state: 'NOT_READY', path: '/api/cloud/mission', method: 'POST', reason: 'ROUTE_NOT_REGISTERED' };
}

// THE RECEIPT PROJECTION.
// A receipt is a record with a schema; the surface needs a row it can
// read. The projection keeps the identifiers and the hashes and drops
// nothing that names a model, a counterpart or a verdict.
export function projectReceipts(receipts = []) {
  return (Array.isArray(receipts) ? receipts : []).map((receipt) => ({
    id: receipt.id || null,
    kind: receipt.kind || (receipt.schema === 'cipher-delegation-receipt/1' ? 'delegation' : 'mission'),
    model_id: receipt.model || (receipt.to ? receipt.to.model : null) || null,
    // THE REQUESTED MODEL IS NOT THE MODEL THAT RAN. The row keeps both so
    // the surface cannot present a request as a result.
    requested_model_id: receipt.requested_model || null,
    tier: receipt.tier || (receipt.to ? receipt.to.tier : null) || null,
    status: receipt.status || (receipt.policy_decision === 'ALLOW' ? 'COMPLETE' : 'DENIED'),
    counterpart: receipt.to ? receipt.to.specialist : null,
    evidence_sha256: receipt.evidence_sha256 || null,
  }));
}

export function projectCloudState({ routes = [], receipts = [], mission = null, now = () => new Date().toISOString() } = {}) {
  const models = modelRegistryView();
  const cloudModels = models.filter((m) => m.tier === 'cloud');
  const localModels = models.filter((m) => m.tier === 'local');
  return {
    schema: CLOUD_STATE_SCHEMA,
    at: now(),
    product: { platform: 'CIPHER', surface: 'CLOUD', harness_schema: HARNESS_SCHEMA },
    honesty: {
      provider: 'FIXTURE',
      model_result: 'NOT_A_MODEL_RESULT',
      real_model_gate: 'NOT_RUN',
      network_egress: 'NONE',
      credits_spent: 0,
      hosted_api_ids: 'UNVERIFIED',
      note: 'The cloud tier is bound to a deterministic fixture provider. No model was loaded, no provider was contacted, nothing left this machine and no credits were spent.',
    },
    models: models.map((m) => ({
      id: m.id,
      tier: m.tier,
      execution: m.execution,
      role: m.role ?? null,
      qualification_scope: m.qualification_scope ?? null,
      hosted_api_id: m.hosted_api_id ?? null,
      file: m.file ?? null,
      evidence_refs: Array.isArray(m.evidence_refs) ? m.evidence_refs : [],
    })),
    cloud_tier: { registered: cloudModels.length, ids: cloudModels.map((m) => m.id) },
    local_tier: { registered: localModels.length },
    roles: MODEL_ROLE_TABLE.map((role) => ({ ...role })),
    policy: { ...DEFAULT_POLICY_BY_CLASS },
    mission_route: missionRouteState(),
    mission: mission || { state: 'NONE', reason: 'NO_MISSION_RECORDED' },
    delegation: { routes: Array.isArray(routes) ? routes : [], route_count: Array.isArray(routes) ? routes.length : 0 },
    receipts: projectReceipts(receipts),
    receipt_state: Array.isArray(receipts) && receipts.length ? receipts.length + ' RECORDED' : 'NONE',
  };
}

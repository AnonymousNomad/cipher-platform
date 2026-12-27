// THE CLOUD PROJECTION - one registry, two tiers, one approval matrix.
//
// This is the ONLY thing the cloud surface is allowed to render. It answers
// one question honestly: what is the cloud tier, what is actually proven
// about it, and what may it do.
//
// HONESTY RULES BAKED IN HERE:
//   * the honesty block is DERIVED from the recorded receipts, never a fixed
//     sentence: a real provider that answered says so, and a cost that was
//     not measured says NOT_REPORTED;
//   * a hosted identifier is UNVERIFIED until a credential path exists;
//   * a role is a HYPOTHESIS until our own instrument scores it;
//   * a model that has never run says NOT RUN;
//   * absence is stated. An empty receipt list is NONE, not a success.

import path from 'node:path';
import { modelRegistryView, MODEL_ROLE_TABLE } from '../harness/model-adapters.mjs';
import { roleAssignments, dossierConfig } from '../harness/dossier.mjs';
import { DEFAULT_POLICY_BY_CLASS, HARNESS_SCHEMA } from '../harness/schema.mjs';
import { CIPHER_HOME } from '../config.mjs';
import { CLOUD_ROUTES } from './contract.mjs';
import { cloudProviderSlots, credentialState, resolveBaseUrl, egressFor } from './providers.mjs';
import { readProviderState } from './state.mjs';

export const CLOUD_STATE_SCHEMA = 'cipher-cloud-state/1';

const DEFAULT_STATE_FILE = process.env.CIPHER_CLOUD_PROVIDER_STATE
  || path.join(CIPHER_HOME, 'state', 'cloud', 'providers.json');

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
    // D005 R3: the receipt's metered cache reading rides with the row.
    cached_tokens: receipt.usage && typeof receipt.usage.cached_tokens === 'number' ? receipt.usage.cached_tokens : null,
    cached_state: receipt.usage && typeof receipt.usage.cached_state === 'string' && receipt.usage.cached_state ? receipt.usage.cached_state : 'NOT_REPORTED',
  }));
}

// EVERY SLOT, WITH WHAT THE OPERATOR DECIDED AND WHAT IS PRESENT.
// A key appears as PRESENCE ONLY; the projection has no field that could
// carry a value.
export function projectProviders(stateFile = DEFAULT_STATE_FILE, env = process.env) {
  const state = readProviderState(stateFile);
  return cloudProviderSlots().map((slot) => {
    const entry = state.slots[slot.id] || { enabled: false, enabled_by: null, enabled_at: null, ceiling: { tokens: null, cost: null, unit: slot.billing_unit } };
    const base = resolveBaseUrl(slot, env);
    return {
      id: slot.id,
      display_name: slot.display_name,
      base_url: base,
      egress: egressFor(base),
      billing_unit: slot.billing_unit,
      metered: slot.metered,
      terms: slot.terms,
      enabled: entry.enabled === true,
      enabled_by: entry.enabled_by || null,
      enabled_at: entry.enabled_at || null,
      ceiling: entry.ceiling,
      credential: credentialState(slot, env),
    };
  });
}

// THE LATEST DISCOVERY PER PROVIDER. A catalogue is a reading taken at a
// time, not a permanent fact, so the time travels with it.
export function projectDiscovery(receipts = []) {
  const latest = new Map();
  for (const receipt of Array.isArray(receipts) ? receipts : []) {
    if (receipt && receipt.kind === 'discovery' && receipt.provider) latest.set(receipt.provider, receipt);
  }
  return [...latest.values()].map((receipt) => ({
    provider: receipt.provider,
    models: Array.isArray(receipt.models) ? receipt.models : [],
    count: receipt.count || 0,
    state: receipt.state || null,
    at: receipt.at || null,
    egress: receipt.egress || null,
  }));
}

// THE HONESTY BLOCK, DERIVED FROM WHAT WAS RECORDED.
// THE LAST TYPED LIMIT PER PROVIDER. A rate limit is an answer the operator
// can act on - when to retry, or that retrying will not help - so it is
// surfaced from the receipts rather than left inside a failed mission.
export function projectRateLimit(receipts = []) {
  const latest = new Map();
  for (const receipt of Array.isArray(receipts) ? receipts : []) {
    const refusal = receipt && receipt.provider_refusal;
    if (!refusal || !refusal.state) continue;
    latest.set(receipt.provider || 'UNKNOWN', {
      provider: receipt.provider || 'UNKNOWN',
      state: refusal.state,
      retryable: refusal.retryable ?? null,
      retry_after_s: refusal.retry_after_s ?? null,
      retry_at: refusal.retry_at ?? null,
      provider_code: refusal.provider_code ?? null,
      at: refusal.at || receipt.at || null,
    });
  }
  return [...latest.values()];
}

export function deriveHonesty(receipts = []) {
  const missions = (Array.isArray(receipts) ? receipts : []).filter((record) => record && record.kind === 'mission');
  const last = missions.length ? missions[missions.length - 1] : null;
  const real = missions.some((record) => record.real_model_gate === 'RUN');
  const egress = missions.some((record) => record.network_egress && record.network_egress !== 'NONE') ? 'DECLARED' : 'NONE';
  let credits = 0;
  let unreported = false;
  for (const record of missions) {
    if (typeof record.credits_spent === 'number') credits += record.credits_spent;
    else if (record.cost_state === 'NOT_REPORTED') unreported = true;
  }
  // D005 R3: the cache reading of the LAST mission, derived from its receipt's
  // metered usage. Absence is named: no mission says NOT_RUN, a receipt whose
  // usage carries no cache reading says NOT_REPORTED — never a zero.
  const lastUsage = last && typeof last === 'object' && last.usage && typeof last.usage === 'object' ? last.usage : null;
  return {
    provider: last && last.provider ? last.provider : 'FIXTURE',
    model_result: last && last.model_result ? last.model_result : 'NOT_A_MODEL_RESULT',
    real_model_gate: real ? 'RUN' : 'NOT_RUN',
    network_egress: egress,
    credits_spent: credits,
    cost_state: unreported ? 'NOT_REPORTED' : (credits > 0 ? 'MEASURED' : 'NONE_SPENT'),
    cached_tokens: lastUsage && typeof lastUsage.cached_tokens === 'number' ? lastUsage.cached_tokens : null,
    // NOT_RUN = no mission at all; NOT_REPORTED = a mission ran and its meter
    // carried no cache reading. Two honest absences, never a zero.
    cached_state: lastUsage === null ? 'NOT_RUN' : (typeof lastUsage.cached_state === 'string' && lastUsage.cached_state ? lastUsage.cached_state : 'NOT_REPORTED'),
    hosted_api_ids: 'UNVERIFIED',
    note: real
      ? 'A real provider answered on this tier. Every reading above is derived from the recorded receipts, not from a fixed sentence.'
      : 'The cloud tier is bound to a deterministic fixture provider. No model was loaded, no provider was contacted, nothing left this machine and no credits were spent.',
  };
}

export function projectCloudState({ routes = [], receipts = [], mission = null, stateFile = DEFAULT_STATE_FILE, env = process.env, now = () => new Date().toISOString(), roles = null, roleSource = 'static-hypothesis' } = {}) {
  const models = modelRegistryView();
  const cloudModels = models.filter((m) => m.tier === 'cloud');
  const localModels = models.filter((m) => m.tier === 'local');
  return {
    schema: CLOUD_STATE_SCHEMA,
    at: now(),
    product: { platform: 'CIPHER', surface: 'CLOUD', harness_schema: HARNESS_SCHEMA },
    honesty: deriveHonesty(receipts),
    providers: projectProviders(stateFile, env),
    discovery: projectDiscovery(receipts),
    rate_limit: projectRateLimit(receipts),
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
    // The roles are whatever the caller resolved. With no dossier configured
    // that is the static hypothesis table, and every row says so.
    roles: Array.isArray(roles) ? roles.map((role) => ({ ...role })) : MODEL_ROLE_TABLE.map((role) => ({ ...role })),
    role_source: roleSource,
    policy: { ...DEFAULT_POLICY_BY_CLASS },
    mission_route: missionRouteState(),
    mission: mission || { state: 'NONE', reason: 'NO_MISSION_RECORDED' },
    delegation: { routes: Array.isArray(routes) ? routes : [], route_count: Array.isArray(routes) ? routes.length : 0 },
    receipts: projectReceipts(receipts),
    receipt_state: Array.isArray(receipts) && receipts.length ? receipts.length + ' RECORDED' : 'NONE',
  };
}

/**
 * The projection with its roles resolved from the dossier.
 *
 * With no dossier configured this is identical to projectCloudState: the roles
 * stay the static hypotheses and say so. With one, a refused store EMPTIES the
 * role surface instead of being served around, and a measured role replaces its
 * hypothesis.
 */
export async function projectCloudStateWithDossier(options = {}) {
  const { dossierBinary = null, dossierStore = null, taskClass = null, artifactProfileId = null, envKey = null, ...rest } = options;
  const cfg = dossierConfig();
  const binary = dossierBinary ?? cfg.binary;
  const store = dossierStore ?? cfg.store;
  // The surface serves a measured role only when the caller names BOTH the
  // artifact and the environment; otherwise every role stays a hypothesis.
  const assignments = await roleAssignments({ binary, store, taskClass, artifact: artifactProfileId, env: envKey });
  const state = projectCloudState({ ...rest, roles: assignments.roles, roleSource: assignments.source });
  return {
    ...state,
    dossier: {
      status: assignments.dossier.status,
      reason: assignments.dossier.reason,
      revision: assignments.dossier.revision,
    },
  };
}

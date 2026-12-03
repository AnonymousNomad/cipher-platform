// THE CLOUD ROUTE HANDLERS - the only callers of the cloud projection.
//
// The route table itself lives in contract.mjs so the projection can report
// whether the mission route is READY without importing this module (and
// without a circular import).

import path from 'node:path';
import { CLOUD_ROUTES, matchCloudRoute } from './contract.mjs';
import { projectCloudState } from './projection.mjs';
import * as specialist from '../delegation/specialist-adapter.mjs';
import { createHarnessService } from '../harness/service.mjs';
import { EvidenceWriter } from '../harness/evidence.mjs';
import { modelRegistryView } from '../harness/model-adapters.mjs';
import { CIPHER_HOME } from '../config.mjs';

export { CLOUD_ROUTES, matchCloudRoute };
export { CLOUD_ROUTE_SCHEMA } from './contract.mjs';

// ONLY THE LANES WE OWN appear on the cloud surface. The ownership set
// lives in the route layer, because the route layer is what knows what a
// route is. A second copy of that list in a surface would be a drift
// waiting to happen.
export async function ownedRoutes() {
  try {
    return await specialist.ownedRoutes();
  } catch {
    return [];
  }
}

// THE COUNTERPART RESOLVER. A delegation receipt names the counterpart
// from the route layer, never from a string written into the receipt.
async function resolveOwnedRoute({ tier, specialist: specialistId }) {
  if (specialistId) {
    const state = await specialist.routeState(specialistId);
    return state && state.available ? state : null;
  }
  const owned = await specialist.ownedRoutes({ platform_tier: tier || null });
  return owned.find((route) => route.available) || null;
}

// THE CLOUD SERVICE. One seam instance for the cloud tier of this
// process. The receipts are appended to the product's own state, so the
// surface still shows them after a reload.
const receiptPath = process.env.CIPHER_CLOUD_RECEIPTS
  || path.join(CIPHER_HOME, 'state', 'cloud', 'receipts.jsonl');
export const cloudService = createHarnessService({
  receipts: new EvidenceWriter(receiptPath),
  resolveRoute: resolveOwnedRoute,
});

export const cloudRouteHandlers = {
  'cloud-state': async () => projectCloudState({
    routes: await ownedRoutes(),
    receipts: cloudService.receipts.read(),
    mission: cloudService.lastMission,
  }),
  'cloud-mission': async ({ body }) => {
    const request = body || {};
    const objective = String(request.objective || '').trim();
    if (!objective) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
    const acceptance = Array.isArray(request.acceptance_criteria)
      ? request.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean)
      : [];
    if (!acceptance.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
    const model = String(request.model || '').trim();
    if (!model) return { ok: false, error: 'MODEL_REQUIRED' };
    // THE CLOUD ROUTE RUNS CLOUD-TIER MODELS, AND ONLY CLOUD-TIER MODELS.
    // A local model id on this route would be a silent tier swap.
    const record = modelRegistryView().find((entry) => entry.id === model);
    if (!record) return { ok: false, error: 'MODEL_NOT_REGISTERED', detail: model };
    if (record.tier !== 'cloud') return { ok: false, error: 'CLOUD_TIER_MODEL_REQUIRED', detail: model };
    const result = await cloudService.runMission({
      objective,
      acceptance_criteria: acceptance,
      model,
      tier: 'cloud',
      execution: 'remote',
      delegations: Array.isArray(request.delegations) ? request.delegations : [],
    });
    return {
      ok: result.ok === true,
      run: result.run || null,
      receipts: result.receipts || [],
      mission: result.mission || null,
      honesty: result.honesty || null,
      error: result.ok === true ? null : (result.error || 'MISSION_FAILED'),
    };
  },
};

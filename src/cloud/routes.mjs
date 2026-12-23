// THE CLOUD ROUTE HANDLERS - the only callers of the cloud projection.
//
// The route table itself lives in contract.mjs so the projection can report
// whether the mission route is READY without importing this module (and
// without a circular import).
//
// THE GATE ORDER FOR ANY REAL CLOUD CALL: the slot must exist, the operator
// must have enabled it, a credential must be present, and the model must
// appear in that provider's own discovered catalogue. A model that was never
// discovered is refused, because a hardcoded hosted id is a drift waiting to
// be discovered - and the drift is already measured on this machine.

import path from 'node:path';
import { CLOUD_ROUTES, matchCloudRoute } from './contract.mjs';
import { projectCloudState, projectCloudStateWithDossier } from './projection.mjs';
import * as specialist from '../delegation/specialist-adapter.mjs';
import { createHarnessService, SERVICE_TOOLS } from '../harness/service.mjs';
import { COMPUTER_TOOLS } from '../harness/computer-tools.mjs';
import { createIdempotencyLedger } from '../harness/idempotency.mjs';
import { createIdentityChain } from '../harness/identity-chain.mjs';
import { createLongitudinalStore } from '../harness/longitudinal.mjs';
import { EvidenceWriter } from '../harness/evidence.mjs';
import { modelRegistryView } from '../harness/model-adapters.mjs';
import { CIPHER_HOME } from '../config.mjs';
import * as workstation from '../workstation/index.mjs';
import { slotById, credentialState } from './providers.mjs';
import { readProviderState, setCeiling, setProviderEnabled, readRateTable } from './state.mjs';
import { createCloudTransport } from './transport.mjs';
import { createMeter } from './meter.mjs';
import { createCloudModelProvider } from './provider.mjs';
import { createLocalCounterpart } from '../harness/counterpart.mjs';
import * as pending from '../pending.mjs';
import { turnState } from '../engine/turn-state.mjs';

export { CLOUD_ROUTES, matchCloudRoute };
export { CLOUD_ROUTE_SCHEMA } from './contract.mjs';

export const CLOUD_DISCOVERY_RECEIPT_SCHEMA = 'cipher-cloud-discovery-receipt/1';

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

// THE COUNTERPART RESOLVER IS THE ROUTE LAYER'S OWN (specialist.resolveOwnedRoute).
// It used to be a private copy here; a second copy of a route decision is a
// drift waiting to be discovered, and only one of the copies would be the truth.

// THE CLOUD SERVICE. One seam instance for the cloud tier of this
// process. The receipts are appended to the product's own state, so the
// surface still shows them after a reload.
const receiptPath = process.env.CIPHER_CLOUD_RECEIPTS
  || path.join(CIPHER_HOME, 'state', 'cloud', 'receipts.jsonl');
const providerStatePath = process.env.CIPHER_CLOUD_PROVIDER_STATE
  || path.join(CIPHER_HOME, 'state', 'cloud', 'providers.json');
const ratesPath = process.env.CIPHER_CLOUD_RATES
  || path.join(CIPHER_HOME, 'state', 'cloud', 'rates.json');
const longitudinalPath = path.join(CIPHER_HOME, 'state', 'longitudinal', 'observations.jsonl');

const longitudinalStore = createLongitudinalStore({
  file: longitudinalPath,
  identity: { state: 'CLOUD_IDENTITY_UNBOUND', reason: 'CLOUD_IDENTITY_UNBOUND' },
});

export const cloudService = createHarnessService({
  // THE PRODUCT BUS FOR THE COMPUTER TOOLS. A cloud model may drive the desktop
  // through the same bus the local model uses - so the assignment gate, the
  // Authority gate and the receipt ledger all still apply. The OWN-COMPUTER
  // read projection is deliberately NOT bound here: the seam refuses any
  // non-local execution once an own computer is bound, and that law stands.
  bus: {
    invoke: (name, args) => workstation.invoke(name, args),
    invokeOperatorApproved: (name, args) => workstation.invokeOperatorApproved(name, args),
  },
  receipts: new EvidenceWriter(receiptPath),
  longitudinal: longitudinalStore,
  resolveRoute: specialist.resolveOwnedRoute,
  // THE SAME OPERATOR DECIDES A CLOUD MISSION'S WRITE. The record names the cloud
  // tier, so the execute route runs THIS seam and not the local one.
  pending,
  // THE DURABLE CLAIM, as on the local seam: at most once per durable record,
  // across processes.
  idempotency: createIdempotencyLedger({ dir: path.join(CIPHER_HOME, 'state', 'idempotency') }),
  // Where a mission's journal lives. It is bound only when a run asks to resume.
  missionJournalDir: path.join(CIPHER_HOME, 'state', 'missions'),
  // The same one continuous identity, versioned and receipted.
  identityChain: createIdentityChain({ file: path.join(CIPHER_HOME, 'state', 'identity', 'chain.jsonl') }),
  // A CLOUD MISSION MAY HAND A BOUNDED SUBTASK TO THE LOCAL TIER, and that
  // subtask runs the local provider on the certified engine. The factory
  // refuses every other tier; the seam then keeps the fixture lane only for a
  // route that declares it is not a real model.
  counterpart: createLocalCounterpart(),
});

// THE TRANSPORT FACTORY IS A MEASUREMENT SEAM. The product path always builds
// a real transport; a contract substitutes one to prove the route's refusals
// without touching the network. It is deliberately a named, documented seam
// rather than a hidden branch.
export const cloudRouteInternals = {
  createTransport: (options) => createCloudTransport(options),
};

function latestDiscovery(providerId) {
  const found = cloudService.receipts.read().filter((record) => record && record.kind === 'discovery' && record.provider === providerId);
  return found.length ? found[found.length - 1] : null;
}

// THE GATE. Every real cloud call passes through it, in this order.
function gateSlot(slotId) {
  const slot = slotById(slotId);
  if (!slot) return { ok: false, error: 'UNKNOWN_PROVIDER_SLOT', detail: String(slotId || '') };
  const state = readProviderState(providerStatePath);
  const slotState = state.slots[slot.id];
  if (!slotState || slotState.enabled !== true) return { ok: false, error: 'PROVIDER_DISABLED', detail: slot.id };
  const credential = credentialState(slot);
  if (!credential.present) return { ok: false, error: 'PROVIDER_CREDENTIAL_ABSENT', detail: slot.key_env };
  return { ok: true, slot, slotState };
}

export const cloudRouteHandlers = {
  // The roles on this surface come from the dossier when one is configured.
  // A refused store empties them; nothing is served around a refusal.
  'cloud-state': async () => projectCloudStateWithDossier({
    routes: await ownedRoutes(),
    receipts: cloudService.receipts.read(),
    mission: cloudService.lastMission,
    stateFile: providerStatePath,
    taskClass: process.env.CIPHER_DOSSIER_TASK_CLASS || null,
  }),

  // THE OPERATOR'S OWN HAND. This route is OPERATOR-authenticated by the
  // server, so the actor is the operator and is never read from the body: a
  // caller cannot nominate itself. No harness tool carries the
  // provider-change capability class, so no model can reach this at all.
  'cloud-provider-set': async ({ body }) => {
    const request = body || {};
    const slot = String(request.slot || '').trim();
    if (!slot) return { ok: false, error: 'SLOT_REQUIRED' };
    if (!slotById(slot)) return { ok: false, error: 'UNKNOWN_PROVIDER_SLOT', detail: slot };
    let result = null;
    if (request.ceiling !== undefined && request.ceiling !== null) {
      result = setCeiling({ file: providerStatePath, slot, ceiling: request.ceiling, actor: 'operator' });
      if (!result.ok) return result;
    }
    if (request.enabled !== undefined) {
      result = setProviderEnabled({ file: providerStatePath, slot, enabled: request.enabled === true, actor: 'operator' });
      if (!result.ok) return result;
    }
    if (!result) return { ok: false, error: 'NOTHING_TO_CHANGE' };
    return { ok: true, state: result.state };
  },

  'cloud-discover': async ({ body }) => {
    const request = body || {};
    const slotId = String(request.slot || '').trim();
    if (!slotId) return { ok: false, error: 'SLOT_REQUIRED' };
    const gate = gateSlot(slotId);
    if (!gate.ok) return gate;
    const transport = cloudRouteInternals.createTransport({ slot: gate.slot });
    const result = await transport.discover();
    if (!result.ok) return result;
    const receipt = {
      schema: CLOUD_DISCOVERY_RECEIPT_SCHEMA,
      kind: 'discovery',
      id: 'discovery-' + gate.slot.id + '-' + String(result.at || ''),
      at: result.at,
      provider: gate.slot.id,
      models: result.models,
      count: result.count,
      state: result.state,
      egress: result.egress,
      status: result.status,
    };
    cloudService.receipts.write(receipt);
    return { ok: true, receipt };
  },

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
    const delegations = Array.isArray(request.delegations) ? request.delegations : [];
    const providerId = String(request.provider || '').trim();

    // A NAMED PROVIDER IS A REAL CLOUD CALL. It passes the gate and runs a
    // real model, so the receipt carries what the provider actually did.
    if (providerId) {
      const gate = gateSlot(providerId);
      if (!gate.ok) return gate;
      const discovered = latestDiscovery(gate.slot.id);
      if (!discovered) return { ok: false, error: 'MODEL_NOT_DISCOVERED', detail: 'NO_DISCOVERY_RECEIPT' };
      if (!discovered.models.includes(model)) return { ok: false, error: 'MODEL_NOT_DISCOVERED', detail: model };
      const transport = cloudRouteInternals.createTransport({ slot: gate.slot });
      const meter = createMeter({
        model,
        unit: gate.slot.billing_unit,
        ceiling: gate.slotState.ceiling,
        rates: readRateTable(ratesPath),
      });
      // THE CLOUD MODEL IS OFFERED THE COMPUTER TOOLS AS WELL. A cloud model may
      // drive the desktop through the product's own bus, under the same gates as
      // the local model - the seam refuses the call if the bus is not bound.
      const provider = createCloudModelProvider({ slot: gate.slot, model, transport, meter, tools: SERVICE_TOOLS.concat(COMPUTER_TOOLS) });
      // A CLOUD MISSION IS A LIVE TURN. It opens the same truth-layer turn as a
      // local call, so the engine pulse beats and the face shows it working
      // while the hosted model answers.
      const turnId = turnState.open({ source: 'cloud' });
      turnState.setPhase('prefill', turnId);
      turnState.markActivity(turnId, 'conversation');
      let outcome = 'fault';
      let result;
      try {
        result = await cloudService.runMission({
          objective,
          acceptance_criteria: acceptance,
          // THE DISCOVERED ID IS THE HOSTED ID. It was read from the provider's
          // own catalogue, so it is no longer UNVERIFIED.
          model: { id: model, tier: 'cloud', execution: 'remote', role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_DISCOVERED', hosted_api_id: model },
          tier: 'cloud',
          execution: 'remote',
          provider,
          delegations,
        });
        outcome = result.ok === true ? 'ok' : 'fault';
        const total = Number(result?.honesty?.usage?.total);
        if (Number.isFinite(total) && total > 0) turnState.addTokens(turnId, total);
      } finally {
        turnState.close(turnId, { outcome });
      }
      return {
        ok: result.ok === true,
        run: result.run || null,
        receipts: result.receipts || [],
        mission: result.mission || null,
        honesty: result.honesty || null,
        longitudinal: result.longitudinal,
        error: result.ok === true ? null : (result.error || 'MISSION_FAILED'),
      };
    }

    // THE CLOUD ROUTE RUNS CLOUD-TIER MODELS, AND ONLY CLOUD-TIER MODELS.
    // A local model id on this route would be a silent tier swap.
    const record = modelRegistryView().find((entry) => entry.id === model);
    if (!record) return { ok: false, error: 'MODEL_NOT_REGISTERED', detail: model };
    if (record.tier !== 'cloud') return { ok: false, error: 'CLOUD_TIER_MODEL_REQUIRED', detail: model };
    const turnId = turnState.open({ source: 'cloud' });
    turnState.setPhase('prefill', turnId);
    turnState.markActivity(turnId, 'conversation');
    let outcome = 'fault';
    let result;
    try {
      result = await cloudService.runMission({
        objective,
        acceptance_criteria: acceptance,
        model,
        tier: 'cloud',
        execution: 'remote',
        delegations,
      });
      outcome = result.ok === true ? 'ok' : 'fault';
      const total = Number(result?.honesty?.usage?.total);
      if (Number.isFinite(total) && total > 0) turnState.addTokens(turnId, total);
    } finally {
      turnState.close(turnId, { outcome });
    }
    return {
      ok: result.ok === true,
      run: result.run || null,
      receipts: result.receipts || [],
      mission: result.mission || null,
      honesty: result.honesty || null,
      longitudinal: result.longitudinal,
      error: result.ok === true ? null : (result.error || 'MISSION_FAILED'),
    };
  },
};

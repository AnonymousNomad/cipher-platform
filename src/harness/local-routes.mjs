// THE LOCAL ROUTE HANDLERS - the only callers of the local mission.
//
// WHY THIS FILE EXISTS
// --------------------
// The seam had a real local provider and no way to start a local mission
// with it: every local mission a surface could start ran the deterministic
// fixture. This module is the local tier's entry point, and it is a table
// and a handler for the same reason the cloud one is - a route that is not
// in the table does not exist, and a route in the table with no handler says
// so instead of pretending.
//
// WHAT IT CANNOT DO. There is no operator state on this tier. The route
// takes no slot, no ceiling and no enable flag, because the local tier has
// none: the engine must be the certified one and the model must be the one
// that engine loaded, and the provider refuses anything else. A body that
// carries those fields changes nothing.
//
// THE PROVIDER FACTORY IS A MEASUREMENT SEAM, exactly like the cloud route's
// transport factory: the product path always builds the real provider, and a
// contract substitutes the ENGINE behind it so the refusals can be proved
// without starting a service or reading a token.

import path from 'node:path';
import * as specialist from '../delegation/specialist-adapter.mjs';
import { createHarnessService, SERVICE_TOOLS } from './service.mjs';
import { createIdempotencyLedger } from './idempotency.mjs';
import { createIdentityChain } from './identity-chain.mjs';
import { createLongitudinalStore } from './longitudinal.mjs';
import { readDossier, dossierConfig } from './dossier.mjs';
import { EvidenceWriter } from './evidence.mjs';
import { modelRegistryView } from './model-adapters.mjs';
import { createLocalModelProvider } from './local-provider.mjs';
import { createLocalCounterpart } from './counterpart.mjs';
import { createProductionOwnComputer } from './production-own-computer.mjs';
import { CIPHER_HOME } from '../config.mjs';
import * as pending from '../pending.mjs';
import { turnState } from '../engine/turn-state.mjs';

export const LOCAL_ROUTE_SCHEMA = 'cipher-local-routes/1';

export const LOCAL_ROUTES = [
  {
    id: 'local-mission',
    path: '/api/local/mission',
    method: 'POST',
    auth: 'OPERATOR',
    description: 'Run one bounded mission on the local tier through the shared harness seam, on the certified engine.',
  },
];

export function matchLocalRoute(pathname, method) {
  if (!pathname || !method) return null;
  const wanted = String(method).toUpperCase();
  return LOCAL_ROUTES.find((route) => route.path === pathname && route.method === wanted) || null;
}

// THE LOCAL SERVICE. Its own receipt log, so a local mission is never mixed
// into the cloud tier's journal.
const receiptPath = process.env.CIPHER_LOCAL_RECEIPTS
  || path.join(CIPHER_HOME, 'state', 'local', 'receipts.jsonl');
const longitudinalPath = path.join(CIPHER_HOME, 'state', 'longitudinal', 'observations.jsonl');

export const localRouteInternals = {
  createProvider: (options) => createLocalModelProvider(options),
  // THE OWN COMPUTER IS BUILT THROUGH THE ONE SHARED FACTORY, so the scope
  // decision exists in exactly one place. The seam binds it ONCE, here: a project
  // commissioned after this process started is not in scope until a restart,
  // while ownership is still checked live on every call.
  createOwnComputer: () => createProductionOwnComputer(),
  // Measurement seams for the L3 identity binder; no substrate is executed
  // unless the dossier is configured, and tests may replace this reader.
  readDossier: (options) => readDossier(options),
  dossierConfig: () => dossierConfig(),
};

const longitudinalStore = createLongitudinalStore({
  file: longitudinalPath,
  identity: async () => {
    const config = localRouteInternals.dossierConfig();
    return localRouteInternals.readDossier({ binary: config.binary, store: config.store });
  },
});

export const localService = createHarnessService({
  receipts: new EvidenceWriter(receiptPath),
  longitudinal: longitudinalStore,
  resolveRoute: specialist.resolveOwnedRoute,
  // THE OPERATOR'S OWN APPROVAL LEDGER. An ASK-class call opens a record the
  // operator decides; without this the seam refuses by name instead of queueing
  // something nobody could ever execute.
  pending,
  // THE DURABLE CLAIM. An approval executes at most once per durable record
  // across processes; without this the seam keeps only its in-process guarantee.
  idempotency: createIdempotencyLedger({ dir: path.join(CIPHER_HOME, 'state', 'idempotency') }),
  // Where a mission's journal lives. It is bound only when a run asks to resume.
  missionJournalDir: path.join(CIPHER_HOME, 'state', 'missions'),
  // ONE CONTINUOUS IDENTITY, versioned and receipted. Nothing is written until a
  // change is appended, so binding it does not touch the operator's home.
  identityChain: createIdentityChain({ file: path.join(CIPHER_HOME, 'state', 'identity', 'chain.jsonl') }),
  // THE PRODUCTION OWN COMPUTER. Null when no project is configured, and the
  // seam is then exactly what it was. It is deliberately NOT bound on the cloud
  // seam: the seam refuses any non-local execution once an own computer is
  // bound, so binding one there would refuse every cloud mission.
  ownComputer: localRouteInternals.createOwnComputer(),
  // A LOCAL MISSION MAY HAND A BOUNDED SUBTASK TO ANOTHER LOCAL ROUTE, and
  // that subtask runs the local provider. A delegation to any other tier is
  // refused by the factory; the seam then keeps the fixture lane only for a
  // route that declares it is not a real model.
  counterpart: createLocalCounterpart({ createProvider: (options) => localRouteInternals.createProvider(options) }),
});

export const localRouteHandlers = {
  'local-mission': async ({ body }) => {
    const request = body || {};
    const objective = String(request.objective || '').trim();
    if (!objective) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
    const acceptance = Array.isArray(request.acceptance_criteria)
      ? request.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean)
      : [];
    if (!acceptance.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
    const model = String(request.model || '').trim();
    if (!model) return { ok: false, error: 'MODEL_REQUIRED' };
    // THE LOCAL ROUTE RUNS LOCAL-TIER MODELS, AND ONLY LOCAL-TIER MODELS. A
    // cloud model id here would be a silent tier swap.
    const record = modelRegistryView().find((entry) => entry.id === model);
    if (!record) return { ok: false, error: 'MODEL_NOT_REGISTERED', detail: model };
    if (record.tier !== 'local') return { ok: false, error: 'LOCAL_TIER_MODEL_REQUIRED', detail: model };
    const delegations = Array.isArray(request.delegations) ? request.delegations : [];
    const provider = localRouteInternals.createProvider({ model, tools: SERVICE_TOOLS });
    // A LOCAL MISSION IS A LIVE TURN, like a cloud mission: it opens the same
    // truth-layer turn so the pulse beats and the face shows the live phase and
    // measured token count while the local engine answers. Closed in a finally,
    // so a refusal is a fault turn and never a turn left open.
    const turnId = turnState.open({ source: 'local' });
    turnState.setPhase('prefill', turnId);
    turnState.markActivity(turnId, 'conversation');
    let outcome = 'fault';
    let result;
    try {
      result = await localService.runMission({
        objective,
        acceptance_criteria: acceptance,
        model: { id: model, tier: 'local', execution: 'local', role: 'local_candidate', qualification_scope: 'LOCAL_TIER_CERTIFIED_ENGINE' },
        tier: 'local',
        execution: 'local',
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
  },
};

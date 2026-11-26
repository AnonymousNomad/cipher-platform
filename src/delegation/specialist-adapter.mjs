// THE SPECIALIST ROUTE LAYER - one contract, several kinds of specialist.
//
// WHY THIS EXISTS
// ---------------
// The broker used to talk to exactly one adapter: the external `opencode` CLI.
// That made the CLI the delegation lane, and L3 measured what that costs: the
// inference is EGRESS to a third party, the CLI spawned processes that outlived
// their tasks, and concurrent sessions starved the machine.
//
// Cipher Claw is the in-house replacement, but it must not delete the external
// route in the same move. The external adapter is a working reference and a
// fallback for the operator; the Claw is the route Cipher OWNS. Both are
// specialists, so they share ONE contract here:
//
//   kindFor(specialist)          'cipher-claw' | 'opencode' | null
//   modelFor(specialist)         the model identity the journal records
//   providerFor(model)           the declared inference egress, or null (local)
//   routeAvailability(model)     PUBLISHED | UNPUBLISHED | UNKNOWN | UNMAPPED
//   routeState(specialist)       the broker's per-route view
//   status()                     the adapter summary the console shows
//   admission({activeSessions})  may another specialist start right now?
//   spawnTask({task,onEvent})    start one task, emit the SAME event contract
//   cancel(id, run)              stop it
//
// THE TWO LAWS
// ------------
//  1. A ROUTE IS PUBLISHED ONLY IF THE MODEL CAN ACTUALLY RUN IT. The external
//     adapter learned this the hard way: it reported a specialist available
//     while its model route had been retired from the registry. The Claw's
//     availability is therefore "tier qualified AND the certified engine is
//     reachable", never "a file exists".
//  2. PROVENANCE IS NEVER BLURRED. A Claw task and an external CLI task keep
//     different ids and different kinds. The journal must be able to answer
//     "did this leave the machine?" from the record alone.

import * as external from './opencode-adapter.mjs';
import * as claw from './claw-adapter.mjs';
import * as dsh from './dsh-adapter.mjs';

export const SPECIALIST_ADAPTER_SCHEMA = 'cipher-specialist-adapter/1';

// The broker's own external worker ids. Kept here so the route layer - not the
// broker - decides which adapter owns an id.
const EXTERNAL_IDS = ['glm-zcode', 'deepseek', 'minimax'];

function clawModelFor(model) {
  const m = String(model || '').trim();
  if (!m) return null;
  const found = Object.values(claw.CLAW_TIERS).find((t) => t.model === m);
  return found || null;
}

export function kindFor(specialist) {
  const id = String(specialist || '').toLowerCase();
  if (claw.isClawSpecialist(id)) return claw.CLAW_ADAPTER_ID;
  if (dsh.isDshSpecialist(id)) return dsh.DSH_ADAPTER_ID;
  if (EXTERNAL_IDS.includes(id)) return 'opencode';
  return null;
}

export function modelFor(specialist) {
  const id = String(specialist || '').toLowerCase();
  if (claw.isClawSpecialist(id)) return claw.modelFor(id);
  if (dsh.isDshSpecialist(id)) return dsh.modelFor(id);
  return external.modelFor(id);
}

/**
 * WHERE THE INFERENCE ACTUALLY GOES.
 *
 * `null` is a REAL answer here: it means the model runs on this machine, so
 * there is no provider and no egress. It is not "unknown".
 */
export function providerFor(model) {
  if (clawModelFor(model)) return null;
  const dshProvider = dsh.providerFor(model);
  if (dshProvider) return dshProvider;
  return external.providerFor(model);
}

export function routeAvailability(model) {
  if (clawModelFor(model)) return claw.routeAvailability(model);
  if (dsh.providerFor(model)) return dsh.routeAvailability(model);
  return external.routeAvailability(model);
}

// A local health probe on every summary() call would be wasteful, and a stale
// answer is worse than a bounded one. Five seconds is short enough to notice a
// stopped engine and long enough that a burst of reads costs one probe.
const HEALTH_TTL_MS = 5000;
let _health = null;
let _healthAt = 0;

async function clawHealth() {
  if (_health && Date.now() - _healthAt < HEALTH_TTL_MS) return _health;
  try {
    _health = await claw.status();
  } catch (e) {
    _health = { available: false, engine: 'UNREACHABLE', reason: String(e?.message || e) };
  }
  _healthAt = Date.now();
  return _health;
}

/**
 * The broker's per-route view for ONE specialist.
 *
 * This is what `summary().adapter.routes` publishes and what
 * `selectImplementationSpecialist` reads. A route that cannot run is PRESENT
 * and explicit; it is never silently dropped.
 */
export async function routeState(specialist = null) {
  const id = specialist ? String(specialist).toLowerCase() : null;
  if (id && claw.isClawSpecialist(id)) {
    const tier = claw.tierFor(id);
    const h = await clawHealth();
    const model = tier?.model || null;
    const qualified = tier?.qualified === true;
    const available = Boolean(qualified && model && h.available);
    return {
      specialist: id,
      kind: claw.CLAW_ADAPTER_ID,
      model,
      tier: tier?.id || null,
      state: !model ? 'UNMAPPED' : qualified ? (available ? 'PUBLISHED' : 'UNPUBLISHED') : 'UNPUBLISHED',
      known: true,
      available,
      // A route can RUN and still not be an IMPLEMENTATION specialist. The
      // distinction is the whole reason the resident is not the default.
      implementation: tier?.implementation === true,
      implementation_reason: tier?.implementation === false ? (tier.implementation_reason || null) : null,
      provider: null,
      inference: 'LOCAL_ENGINE_NO_EGRESS',
      egress: tier?.egress || 'NONE',
      tools: 'WORKSPACE_SCOPED_OPERATOR_APPROVED',
      independent_session: true,
      resume_existing_session: false,
      reason: !model
        ? 'NO_MODEL_FOR_SPECIALIST'
        : !qualified
          ? (tier?.reason || 'CLAW_TIER_NOT_QUALIFIED')
          : available
            ? 'CLAW_TIER_QUALIFIED_AND_ENGINE_REACHABLE'
            : `ENGINE_UNREACHABLE:${h.engine || 'UNKNOWN'}`,
    };
  }
  // DS-41 (the DSH wing) gets its own per-route view, with its OWN egress.
  // Falling through to the opencode branch here is what made the broker answer
  // "PENDING_NO_INDEPENDENT_ADAPTER" for a route that was actually published.
  if (id && dsh.isDshSpecialist(id)) {
    const model = dsh.modelFor(id);
    const availability = dsh.routeAvailability(model);
    const available = availability.state === 'PUBLISHED';
    return {
      specialist: id,
      kind: dsh.DSH_ADAPTER_ID,
      model,
      tier: 'dsh',
      state: !model ? 'UNMAPPED' : availability.state,
      known: availability.known !== false,
      available,
      implementation: true,
      implementation_reason: null,
      provider: dsh.providerFor(model),
      inference: 'EXTERNAL_PROVIDER_EGRESS',
      egress: 'DECLARED_PER_ROUTE',
      tools: 'LANE_SCOPED_OPERATOR_APPROVED',
      independent_session: false,
      resume_existing_session: true,
      session: dsh.sessionFor(id),
      reason: available
        ? 'DSH_ROUTE_PUBLISHED_AND_SESSION_BOUND'
        : (availability.reason || availability.state),
    };
  }
  const st = external.status();
  const model = id ? external.modelFor(id) : null;
  const availability = model ? external.routeAvailability(model) : { state: 'UNMAPPED', known: true };
  return {
    specialist: id,
    kind: 'opencode',
    model,
    ...st,
    state: availability.state,
    known: availability.known,
    available: Boolean(st.available && (!id || model) && availability.state === 'PUBLISHED'),
    implementation: Boolean(model),
    implementation_reason: model ? null : 'NO_MODEL_FOR_SPECIALIST',
    provider: model ? external.providerFor(model) : null,
    inference: 'EXTERNAL_PROVIDER_EGRESS',
    reason: !st.available
      ? st.reason
      : id && !model
        ? `NO_BUDGETED_MODEL_FOR_SPECIALIST:${id}`
        : availability.state !== 'PUBLISHED'
          ? (availability.reason || availability.state)
          : 'NEW_SESSION_ADAPTER_AVAILABLE',
  };
}

/**
 * The route table, in selection order.
 *
 * THE CLAW COMES FIRST. It is the route Cipher owns: local inference, local
 * tools, no egress. The external CLI stays available as an explicit fallback
 * and is never preferred by a deterministic selector.
 */
export async function routes() {
  return Promise.all([
    ...claw.clawSpecialistIds().map((id) => routeState(id)),
    ...EXTERNAL_IDS.map((id) => routeState(id)),
    ...dsh.dshSpecialistIds().map((id) => routeState(id)),
  ]);
}

export async function status() {
  const externalStatus = external.status();
  const dshStatus = dsh.status();
  const h = await clawHealth();
  return {
    schema: SPECIALIST_ADAPTER_SCHEMA,
    available: Boolean(h.available || externalStatus.available || dshStatus.available),
    claw: {
      available: h.available,
      engine: h.engine,
      tiers: h.tiers,
      qualified_tiers: h.qualified_tiers,
      tools: h.tools,
      note: h.note,
    },
    opencode: {
      available: externalStatus.available,
      executable: externalStatus.executable,
      interface: externalStatus.interface,
      independent_session: externalStatus.independent_session,
      resume_existing_session: externalStatus.resume_existing_session,
      published_routes: externalStatus.published_routes,
      reason: externalStatus.reason,
    },
    dsh: {
      available: dshStatus.available,
      executable: dshStatus.executable,
      cli: dshStatus.cli,
      overlay: dshStatus.overlay,
      interface: dshStatus.interface,
      independent_session: dshStatus.independent_session,
      resume_existing_session: dshStatus.resume_existing_session,
      specialists: dshStatus.specialists,
      published_routes: dshStatus.published_routes,
      reason: dshStatus.reason,
    },
    // The adapter-level answer is about the WHOLE lane, so a receipt cannot
    // say "the adapter is available" while its only live route is local and
    // the reader assumes the external CLI.
    reason: h.available
      ? 'CIPHER_CLAW_ROUTE_AVAILABLE'
      : externalStatus.available
        ? 'EXTERNAL_CLI_ROUTE_AVAILABLE'
        : 'NO_SPECIALIST_ROUTE_AVAILABLE',
  };
}

/**
 * May another specialist start right now?
 *
 * One specialist at a time is deliberate: a single 6 GB card serves one model,
 * and L3 measured nine concurrent CLI processes starving the machine. The same
 * rule now protects the local engine, which would otherwise thrash between two
 * agents editing different workspaces.
 */
export function admission({ activeSessions = 0 } = {}) {
  return external.admission({ activeSessions });
}

export function spawnTask({ task, onEvent }) {
  const kind = kindFor(task?.specialist?.id);
  if (kind === claw.CLAW_ADAPTER_ID) return claw.spawnTask({ task, onEvent });
  return external.spawnTask({ task, onEvent });
}

/**
 * Stop one task.
 *
 * `run` is the broker's own record. The Claw has no pid, so cancelling by pid
 * alone would silently do nothing - which is exactly the defect that lets a
 * "cancelled" task keep running and later report COMPLETE.
 */
export function cancel(id, run = {}) {
  if (run?.kind === claw.CLAW_ADAPTER_ID || claw.isClawSpecialist(run?.specialist)) {
    const out = claw.cancel(id);
    run?.controller?.abort?.(new Error('cipher claw cancelled'));
    return out;
  }
  if (run?.pid) return external.cancel(run.pid);
  return { ok: false, error: 'SPECIALIST_NOT_RUNNING' };
}

export function activeRuns() {
  return claw.activeRuns();
}

export { claw, external, dsh };

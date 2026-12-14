// cloud-adapter.mjs -- the CIPHER / CLOUD specialist route.
//
// WHY THIS EXISTS
// ---------------
// The cloud tier needs to be a SPECIALIST, exactly like the Claw and the
// external CLI: one contract (specialist-adapter.mjs), one journal shape, one
// admission rule. It is not a second product and it is not a foreign runtime.
//
// THE IDENTITY LAW - READ THIS BEFORE CHANGING THE MODEL ID
// ---------------------------------------------------------
// The route's model identity is `fixture/cloud-tier`: the identity that
// actually runs here. It is NOT `minimax-m3.1-flash` and NOT `kimi-k3.1-pro`.
//
// Those two are hosted CANDIDATES in the model registry. Their hosted
// identifiers are UNVERIFIED, no credential path exists, and neither has run
// on this machine. Publishing a route that NAMED one of them would tell the
// journal that a hosted model produced a result it never produced - that is
// the provenance blur this route layer exists to prevent (Law 2).
//
// So the route says exactly what it is: a deterministic in-process provider,
// no egress, no hosted identifier, no credits, not a model result. The hosted
// candidates stay in the registry, where the model card shows their real
// state, and they become routes only when a credential path exists and a
// route's availability can say PUBLISHED because the model can actually run.

import crypto from 'node:crypto';

export const CLOUD_ADAPTER_ID = 'cipher-cloud';
export const CLOUD_FIXTURE_MODEL = 'fixture/cloud-tier';
export const CLOUD_SPECIALIST = 'cipher-cloud-fixture';

const active = new Map();

export function isCloudSpecialist(id) {
  return String(id || '').toLowerCase() === CLOUD_SPECIALIST;
}

export function cloudSpecialistIds() {
  return [CLOUD_SPECIALIST];
}

export function modelFor(specialist) {
  return isCloudSpecialist(specialist) ? CLOUD_FIXTURE_MODEL : null;
}

export function providerFor(model) {
  if (model !== CLOUD_FIXTURE_MODEL) return null;
  return {
    provider: 'FIXTURE',
    route: 'fixture/cloud-tier',
    transport: 'IN_PROCESS',
    gateway: null,
    egress: 'NONE',
    note: 'the provider is a deterministic in-process fixture; no hosted identifier is used, no request leaves this machine and no credits are spent',
  };
}

export function routeAvailability(model) {
  if (model !== CLOUD_FIXTURE_MODEL) return { state: 'UNMAPPED', known: true, reason: 'CLOUD_ROUTE_UNMAPPED' };
  return { state: 'PUBLISHED', known: true };
}

export function routeState(specialist = null) {
  const model = modelFor(specialist);
  return {
    specialist: specialist ? String(specialist).toLowerCase() : null,
    kind: CLOUD_ADAPTER_ID,
    model,
    tier: 'cloud',
    platform_tier: 'cloud',
    execution: 'remote',
    state: model ? 'PUBLISHED' : 'UNMAPPED',
    known: true,
    available: Boolean(model),
    implementation: false,
    implementation_reason: 'CLOUD_TIER_IS_NOT_AN_IMPLEMENTATION_SPECIALIST',
    provider: providerFor(model),
    inference: 'DETERMINISTIC_FIXTURE_NO_EGRESS',
    egress: 'NONE',
    real_model: false,
    model_result: 'NOT_A_MODEL_RESULT',
    hosted_api_id: 'UNVERIFIED',
    tools: 'HARNESS_POLICY_MATRIX',
    independent_session: true,
    resume_existing_session: false,
    reason: model ? 'CLOUD_ROUTE_FIXTURE_PROVIDER' : 'CLOUD_ROUTE_UNMAPPED',
  };
}

export function status() {
  const specialist = routeState(CLOUD_SPECIALIST);
  return {
    available: specialist.available,
    kind: CLOUD_ADAPTER_ID,
    independent_session: true,
    resume_existing_session: false,
    model: CLOUD_FIXTURE_MODEL,
    real_model: false,
    hosted_api_id: 'UNVERIFIED',
    reason: specialist.reason,
  };
}

// The route resolver asks the route layer for the lanes we own. It is a
// lazy import so the harness seam and the route layer never form a static
// cycle.
async function ownedRouteResolver({ tier, specialist }) {
  const layer = await import('./specialist-adapter.mjs');
  if (specialist) {
    const state = await layer.routeState(specialist);
    return state && state.available ? state : null;
  }
  const owned = await layer.ownedRoutes({ platform_tier: tier || null });
  return owned.find((route) => route.available) || null;
}

export function spawnTask({ task, onEvent }) {
  const model = modelFor(task?.specialist?.id);
  if (!model) {
    onEvent?.({ type: 'error', error: 'NO_CLOUD_MODEL_FOR_SPECIALIST', specialist: task?.specialist?.id || null });
    return { child: null, pid: null, model: null, kind: CLOUD_ADAPTER_ID };
  }
  const controller = new AbortController();
  const sessionId = 'cipher-cloud-' + crypto.randomUUID();
  active.set(task.id, { controller, sessionId });
  // THE CLOUD MISSION RUNS IN-PROCESS, THROUGH THE HARNESS SEAM.
  // There is no child process to leak and no provider to contact: the same
  // kernel, the same matrix and the same evidence format as a local run.
  (async () => {
    try {
      const { createHarnessService } = await import('../harness/service.mjs');
      const service = createHarnessService({ resolveRoute: ownedRouteResolver });
      const result = await service.runMission({
        objective: task.objective,
        acceptance_criteria: task.acceptance_criteria,
        model: { id: model, tier: 'cloud', execution: 'remote', qualification_scope: 'INSTRUMENT_FIXTURE_NOT_A_MODEL', hosted_api_id: 'UNVERIFIED' },
        tier: 'cloud',
        execution: 'remote',
        // BOUNDED SUBTASK REQUESTS TRAVEL WITH THE MISSION, so a cloud
        // mission can hand a bounded piece of work to a local route and
        // the journal can name the counterpart.
        delegations: Array.isArray(task.delegations) ? task.delegations : [],
      });
      if (controller.signal.aborted) {
        onEvent?.({ type: 'error', error: 'CLOUD_MISSION_CANCELLED', specialist: task?.specialist?.id || null });
        return;
      }
      onEvent?.({ type: 'ack', session_id: sessionId, model });
      onEvent?.({ type: 'text', text: result.run && result.run.text ? result.run.text : 'the cloud mission produced no text', model });
      onEvent?.({ type: 'usage', tokens: { prompt_tokens: 0, completion_tokens: 0 }, cost: 0 });
      onEvent?.({
        type: 'done',
        exit_code: result.ok ? 0 : 1,
        model,
        session_id: sessionId,
        evidence: result.run || null,
        delegation_receipt: Array.isArray(result.receipts) && result.receipts.length ? result.receipts[0] : null,
      });
    } catch (error) {
      onEvent?.({ type: 'error', error: 'CLOUD_MISSION_FAILED', specialist: task?.specialist?.id || null, detail: String(error && error.message ? error.message : error) });
    } finally {
      active.delete(task.id);
    }
  })();
  return { child: null, pid: null, model, kind: CLOUD_ADAPTER_ID, controller, session_id: sessionId };
}

export function cancel(id, run = null) {
  const handle = run && run.controller ? run : active.get(id);
  if (!handle || !handle.controller) return { ok: false, error: 'CLOUD_TASK_NOT_RUNNING' };
  handle.controller.abort(new Error('cipher cloud cancelled'));
  active.delete(id);
  return { ok: true, id, kind: CLOUD_ADAPTER_ID };
}

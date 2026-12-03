// MISSION DISPATCH - the deterministic orchestration layer for a development
// mission.
//
// WHY THIS EXISTS
// ---------------
// The Resident prompt says, in binding terms:
//
//   "If the operator assigns a multi-file project build in a workspace, do not
//    implement it with fs_write or terminal_execute yourself. Use
//    delegate_create with a fresh approved specialist, project_root=<workspace>,
//    and acceptance_criteria; then use delegate_wait; then verify with
//    test_execute or the appropriate local tool."
//
// The Resident, however, NARRATES the plan instead of emitting that tool call:
// measured across four goal attempts, ZERO tool calls and zero braces. A
// development mission therefore never entered the delegation lane at all.
//
// The fix is NOT a better prompt and NOT a second delegation framework. It is
// to make the ORCHESTRATION LAYER do what the prompt asks the Resident to do:
// the goal loop dispatches the mission through the EXISTING broker
// (src/delegation/broker.mjs) and then verifies the result with the EXISTING
// tools. The Resident remains the router and the conversation.
//
// THE SPECIALIST DISTINCTION (measured, 2026-11-18)
// ----------------------------------------------------
//   * The OpenCode adapter runs a NEW process with a NEW session inside the
//     mission workspace. It WRITES files, RUNS tests, and returns the session
//     id, the usage and the cost. PROVEN: route
//     `opencode/deepseek-v4.1-flash-free` wrote hello.js and
//     test/hello.test.js, reported `npm test` exit 0, and cost [0,0,0,0,0,0].
//   * The local helper is `execution: FRESH_CONTEXT_NO_TOOLS`,
//     `filesystem: NONE`. It is a planning/review helper. It is NOT an
//     implementation specialist and is never selected here.
//
// AUTHORITY (this module never widens it)
// ----------------------------------------
//   * The caller must present an OPERATOR-AUTHENTICATED request.
//   * The objective is bound to an approved project root; the broker's own
//     `projectRootState` refuses a root outside CipherHome, the mission root
//     and the registered project list.
//   * The acceptance criteria and the authorised commands are carried through
//     UNCHANGED. The specialist cannot add criteria or commands.
//   * The delegated task's permissions are the broker's defaults:
//     filesystem WORKSPACE_ONLY, network NONE, tools OPERATOR_APPROVED_ONLY,
//     spending NO_PAID_PROVIDER_WITHOUT_APPROVED_BUDGET.
//   * Verification intent stays SEPARATE from degraded-storage authorisation:
//     this module never grants the storage override. A goal that wants to run
//     its tests on degraded media still has to say so explicitly.

import * as delegation from './broker.mjs';
// The route layer owns the answer to "which adapter runs this specialist".
import * as adapter from './specialist-adapter.mjs';

export const MISSION_SCHEMA = 'cipher-mission-dispatch/1';

/**
 * Pick the implementation specialist, deterministically.
 *
 * A specialist is eligible only when it is an authorised catalog entry, it has
 * an independent-session adapter (a real implementation specialist, not a
 * tool-free helper), and its model route is PUBLISHED right now. If none
 * qualifies, this FAILS CLOSED and names the missing dependency.
 */
export async function selectImplementationSpecialist({ preferred = null } = {}) {
  const summary = await delegation.summary();
  const routes = summary?.adapter?.routes || [];
  const bySpecialist = new Map(routes.map((r) => [String(r.specialist || '').toLowerCase(), r]));

  const candidates = [];
  if (preferred) {
    const r = bySpecialist.get(String(preferred).toLowerCase());
    if (r) candidates.push(r);
  }
  for (const r of routes) {
    const id = String(r.specialist || '').toLowerCase();
    if (id && !candidates.some((c) => String(c.specialist).toLowerCase() === id)) candidates.push(r);
  }

  const rejected = [];
  for (const r of candidates) {
    const id = String(r.specialist || '').toLowerCase();
    const model = r.model || adapter.modelFor(id);
    if (!model) { rejected.push({ specialist: id, reason: 'NO_BUDGETED_MODEL' }); continue; }
    // A route that has a model and can run is not automatically an implementation
    // specialist. The resident's model is PUBLISHED (its tier is qualified and the
    // engine is reachable) yet implementation:false - measured to write unbalanced
    // code it cannot repair. Dispatching a development mission to it sends it to
    // the planner, so reject it on that fact before any PUBLISHED selection.
    if (r.implementation === false) {
      // THE REJECTION MUST NAME THE ROUTE THAT WAS REJECTED. The resident
      // keeps its established token; every other route reports its OWN
      // reason, so a cloud route is never recorded in the evidence as a
      // resident.
      const isResident = r.kind === 'cipher-claw' && r.tier === 'resident';
      const reason = isResident
        ? 'RESIDENT_NOT_IMPLEMENTATION_SPECIALIST'
        : (r.implementation_reason || 'NOT_AN_IMPLEMENTATION_SPECIALIST');
      rejected.push({ specialist: id, reason });
      continue;
    }
    const avail = adapter.routeAvailability(model);
    if (avail.state === 'PUBLISHED') {
      return { ok: true, specialist: id, model, route: r, rejected };
    }
    rejected.push({ specialist: id, model, reason: avail.reason || avail.state });
  }

  return {
    ok: false,
    error: 'NO_AUTHORIZED_IMPLEMENTATION_SPECIALIST',
    detail: rejected.length
      ? `no authorised specialist has a published model route: ${rejected.map((x) => `${x.specialist}=${x.reason}`).join(', ')}`
      : 'no authorised specialist has an independent-session adapter',
    rejected,
  };
}

/**
 * Dispatch a development mission through the existing broker and wait for it.
 *
 * Returns a receipt that names the delegate identity, the process/session id,
 * the model/provider route and the artifacts - so the result is attributable
 * and reproducible.
 */
export function implementationRoutePermission(selected = {}) {
  const route = selected.route || {};
  const kind = String(route.kind || route.adapter || route.provider || '').toLowerCase();
  const specialist = String(route.specialist || selected.specialist || '').toLowerCase();
  const model = String(selected.model || '').toLowerCase();
  const local = route.local === true || ['local', 'local-fixture', 'covert', 'covert-engine', 'resident'].includes(kind)
    || model.startsWith('covert/');
  const dshConfigured = kind === 'dsh' || specialist === 'ds-41'
    || String(route.provider || '').toLowerCase() === 'amd-token-plan2';
  return {
    permitted: local || dshConfigured,
    endpoint_class: local ? 'local' : dshConfigured ? 'dsh-configured' : 'unpermitted-external',
    reason: local || dshConfigured ? null : 'only local or existing DSH-configured endpoints are permitted',
  };
}

export async function dispatchDevelopmentMission({
  objective,
  projectRoot = null,
  acceptance = [],
  commands = [],
  constraints = [],
  specialist = null,
  operatorAuthenticated = false,
  timeoutMs = 10 * 60 * 1000,
  recovery = null,
  select = selectImplementationSpecialist,
  create = delegation.create,
  wait = delegation.wait,
} = {}) {
  if (!operatorAuthenticated) {
    return {
      ok: false,
      error: 'OPERATOR_AUTHENTICATION_REQUIRED',
      detail: 'a development mission is dispatched only for an authenticated operator request',
    };
  }
  const body = String(objective || '').trim();
  if (!body) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
  const criteria = (Array.isArray(acceptance) ? acceptance : []).map(String).filter(Boolean);
  if (!criteria.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
  if (criteria.length > 20) return { ok: false, error: 'TOO_MANY_ACCEPTANCE_CRITERIA' };

  const selected = await select({ preferred: specialist });
  if (!selected.ok) {
    // FAIL CLOSED and report the missing dependency. Nothing is spawned.
    return { ok: false, error: selected.error, detail: selected.detail, rejected: selected.rejected };
  }

  const routePermission = implementationRoutePermission(selected);
  if (!routePermission.permitted) {
    return {
      ok: false,
      error: 'BLOCKED_ENDPOINT_NOT_PERMITTED',
      detail: routePermission.reason,
      specialist: selected.specialist,
      model: selected.model,
      endpoint_class: routePermission.endpoint_class,
    };
  }

  // The authorised commands are carried through UNCHANGED, as constraints on the
  // specialist. The specialist is told what it may run; it cannot add commands.
  // THE RECOVERY CONTEXT travels with the objective, UNCHANGED. Without it a
  // fresh specialist repeats the failure it cannot see.
  const recoveryBlock = (Array.isArray(recovery) && recovery.length)
    ? [
      '',
      'PREVIOUS ATTEMPTS FAILED. Their VERIFIED failures are below. Fix the actual cause.',
      ...recovery.flatMap((r) => [
        `  attempt ${r.attempt}:`,
        ...(r.failed || []).map((f) => `    - ${f.criterion} -> ${f.status}: ${f.detail}`),
      ]),
    ].join('\n')
    : '';

  const carriedConstraints = [
    ...(Array.isArray(constraints) ? constraints.map(String).filter(Boolean) : []),
    ...(Array.isArray(commands) && commands.length
      ? [`AUTHORISED COMMANDS (these are the only commands you may run): ${commands.map(String).join(' ; ')}`]
      : []),
    'Modify only files inside the mission workspace.',
    'Do not weaken, skip or edit a test to make it pass.',
    'Run the authorised test command and report its real exit code.',
  ].slice(0, 20);

  const created = await create({
    objective: body + recoveryBlock,
    specialist: selected.specialist,
    project_root: projectRoot,
    acceptance_criteria: criteria,
    constraints: carriedConstraints,
  });
  if (!created?.ok || !created?.task?.id) {
    return {
      ok: false,
      error: created?.error || 'DELEGATION_CREATE_FAILED',
      detail: created?.detail || null,
      specialist: selected.specialist,
      model: selected.model,
    };
  }
  const task = created.task;

  const waited = await wait(task.id, { timeoutMs, pollMs: 1500 });
  const final = waited?.id ? waited : (waited?.task ?? task);

  return {
    ok: true,
    schema: MISSION_SCHEMA,
    delegate: {
      task_id: final?.id ?? task.id,
      specialist: final?.specialist?.id ?? selected.specialist,
      model_route: final?.model ?? selected.model,
      provider: String(selected.model || '').split('/')[0] || null,
      session_id: final?.session_id ?? null,
      pid: final?.pid ?? null,
      workspace: final?.workspace ?? task.workspace,
      workspace_scope: final?.workspace_scope ?? task.workspace_scope,
      permissions: final?.permissions ?? task.permissions,
      acceptance_criteria: final?.acceptance_criteria ?? criteria,
    },
    status: final?.status ?? null,
    dispatch_status: final?.dispatch_status ?? null,
    wait_status: waited?.wait_status ?? null,
    result_text: String(final?.result_text ?? final?.result ?? '').slice(0, 8000),
    artifacts: final?.artifacts ?? task.artifacts ?? null,
    usage: final?.usage ?? task.usage ?? null,
    cost: final?.cost ?? task.cost ?? null,
  };
}

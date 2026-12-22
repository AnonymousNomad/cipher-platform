import crypto from 'node:crypto';
import { buildRunEvidence, harnessCodeFingerprint, sha256Json } from './evidence.mjs';
import { enforceStructuralPatches } from './model-adapters.mjs';
import { EGRESS_GUARD_SCHEMA, withEgressGuard } from './egress-guard.mjs';
import { DEFAULT_POLICY_BY_CLASS } from './schema.mjs';
import { MISSION_JOURNAL_SCHEMA } from './mission-journal.mjs';

function newRunId() { return 'harness-run-' + crypto.randomUUID(); }

// THE MATRIX DECISION, IN ONE PLACE.
// The kernel enforces it and the evidence records it, so the raw record says
// WHY a call was allowed, asked or denied instead of leaving a later reader
// to infer it from the outcome. A model-shaped patch is a DIFFERENT
// mechanism: it refuses earlier, and it records the matrix decision that
// would have applied, so the two are never confused with each other.
export function policyVerdict(registries, tool, approval = null) {
  const policy = registries.find('policy', (p) => p.capability_class === tool.capability_class);
  const approved = !!(approval && approval.by);
  const chosen = policy ? policy.decision : (DEFAULT_POLICY_BY_CLASS[tool.capability_class] || 'DENY');
  if (chosen === 'ALLOW') return { decision: 'ALLOW', reason: policy ? 'POLICY_ALLOW' : 'DEFAULT_POLICY_ALLOW', approved };
  if (chosen === 'ASK') return { decision: approved ? 'ALLOW' : 'ASK', reason: approved ? 'EXPLICIT_APPROVAL' : 'APPROVAL_REQUIRED', approved };
  return { decision: 'DENY', reason: policy ? 'POLICY_DENY' : 'DEFAULT_POLICY_DENY', approved };
}

// THE SCOPE OF AN APPROVAL (D1, 2026-12-05).
//
// MEASURED: policyVerdict read approval.by and nothing else, so one mission-level
// { by } authorised EVERY ASK-class call in that mission - including a write the
// operator never saw. An approval is now BOUND to what it authorises: the pending
// record it came from, the tool it names, and the hash of the arguments it was
// granted for. The kernel checks all three against the call in front of it.
//
// An approval that fails the check is treated as NO approval, so the matrix still
// decides - and the refusal says which part of the scope did not match.
export function approvalScope(approval, toolId, args) {
  if (!approval || typeof approval !== 'object' || !approval.by) return { ok: false, reason: null, approval: null };
  if (typeof approval.pending_id !== 'string' || !approval.pending_id) return { ok: false, reason: 'UNBOUND', approval: null };
  if (typeof approval.tool_id !== 'string' || !approval.tool_id) return { ok: false, reason: 'UNBOUND', approval: null };
  if (typeof approval.args_sha256 !== 'string' || !approval.args_sha256) return { ok: false, reason: 'UNBOUND', approval: null };
  if (approval.tool_id !== toolId) return { ok: false, reason: 'TOOL_MISMATCH', approval: null };
  if (approval.args_sha256 !== sha256Json(args)) return { ok: false, reason: 'ARGS_MISMATCH', approval: null };
  return { ok: true, reason: null, approval };
}

// onApprovalRequired is the SEAM's hook, so the kernel never imports the product's
// pending ledger. missionId and runId are the identity the hook's record carries,
// and the run evidence uses the same runId - one source, never two.
export function createKernel({ registries, invoke, now = () => new Date().toISOString(), codeSha256 = null, onApprovalRequired = null, missionId = null, runId = null, approvalWaitMs = 0 } = {}) {
  if (!registries) throw new Error('HARNESS_REGISTRIES_REQUIRED');
  const calls = [];
  const startedAt = now();

  async function invokeTool(toolId, args = {}, { approval = null } = {}) {
    // THE APPROVAL IS CHECKED AGAINST THE CALL IN FRONT OF THE KERNEL. An approval
    // that names another tool, or another set of arguments, authorises nothing here.
    const scope = approvalScope(approval, toolId, args);
    const tool = registries.get('tool', toolId);
    if (!tool) {
      // THE ATTEMPT IS STILL EVIDENCE.
      // A tool that does not exist is a fact about the run. A raw call list
      // that silently dropped the attempt would understate what was tried.
      calls.push({ tool_id: toolId, capability_class: 'unknown', execution: 'unknown', args, ok: false, error: 'UNKNOWN_TOOL', reason: 'UNKNOWN_TOOL', policy_decision: 'DENY', policy_reason: 'UNKNOWN_TOOL', policy_overridden: false, approval_by: null, approval_scope: scope.reason, approval_pending_id: null, approval_request_id: null, approval_record_error: null, overridden_by: null, refusal_detail: null, result: null, result_sha256: null, at: now() });
      return { ok: false, error: 'UNKNOWN_TOOL', tool_id: toolId, policy_overridden: false, approval_scope: scope.reason, approval_pending_id: null, approval_request_id: null, approval_record_error: null, overridden_by: null, refusal_detail: null };
    }
    const verdict = policyVerdict(registries, tool, scope.approval);
    const decision = verdict.decision;
    const reason = verdict.reason;
    const approved = verdict.approved;
    if (decision !== 'ALLOW') {
      // AN ASK IS NOT A DEAD END: THE SEAM OPENS THE RECORD THE OPERATOR DECIDES.
      // A hook that fails leaves no record and the row says why - a record that
      // cannot be opened must never become a write, and must never be silent.
      let requestId = null;
      let recordError = null;
      let waitOutcome = null;
      if (decision === 'ASK' && typeof onApprovalRequired === 'function') {
        try {
          const opened = await onApprovalRequired({
            tool_id: toolId,
            args,
            capability_class: tool.capability_class,
            mission_id: missionId,
            run_id: runId,
            policy_reason: scope.reason ? 'APPROVAL_SCOPE_MISMATCH' : 'APPROVAL_REQUIRED',
          });
          if (opened && typeof opened.id === 'string' && opened.id) requestId = opened.id;
          else recordError = opened && typeof opened.error === 'string' && opened.error ? opened.error : 'PENDING_OPEN_RETURNED_NO_ID';
          // THE BOUNDED WAIT (A.5, 2026-12-19). MEASURED in Phase B attempt 2:
          // an ASK that returned immediately let the mission die on the provider
          // transport timer while the operator's approved execution succeeded
          // out-of-band - two truths that never met, and a run whose launch row
          // said APPROVAL_REQUIRED over a real, receipted launch. When the seam
          // offers a wait, the kernel waits, then folds the record's outcome into
          // THIS run: an executed approval becomes the real call row, exactly
          // once, with NO second execution (the operator's execute route already
          // ran it); a denial or a timeout keeps the refusal and names why.
          // THE WAIT IS OPT-IN AND SCOPED. MEASURED 2026-12-19: the D4 law - the
          // mission does not suspend - is bound by the local approval contracts,
          // and the transport-timer kill was measured on the REMOTE tier only.
          // A positive approvalWaitMs (the service sets it for remote missions)
          // enables the bounded wait; 0 keeps the local behaviour byte-identical.
          if (requestId && approvalWaitMs > 0 && opened && typeof opened.wait === 'function') {
            try {
              const resolution = await opened.wait({ timeoutMs: approvalWaitMs });
              waitOutcome = resolution && typeof resolution === 'object' ? resolution : { resolved: false, timeout: true };
              if (waitOutcome.resolved && waitOutcome.executed) {
                const executedOk = !!(waitOutcome.ok && waitOutcome.result && waitOutcome.result.ok === true);
                const call = {
                  tool_id: toolId,
                  capability_class: tool.capability_class,
                  execution: tool.execution,
                  args,
                  ok: executedOk,
                  result: executedOk ? (waitOutcome.result.result !== undefined ? waitOutcome.result.result : waitOutcome.result) : null,
                  error: executedOk ? null : (waitOutcome.result && waitOutcome.result.error ? waitOutcome.result.error : 'APPROVAL_EXECUTION_FAILED'),
                  receipt_id: null,
                  policy_decision: 'ASK',
                  policy_reason: 'EXPLICIT_APPROVAL',
                  policy_overridden: false,
                  approval_by: waitOutcome.decided_by || 'operator',
                  approval_scope: null,
                  approval_pending_id: requestId,
                  approval_request_id: null,
                  approval_record_error: null,
                  overridden_by: null,
                  refusal_detail: null,
                  at: now(),
                };
                call.result_sha256 = call.result === null ? null : sha256Json(call.result);
                calls.push(call);
                return { ok: executedOk, tool_id: toolId, result: call.result, error: call.error, policy_overridden: false, overridden_by: null, refusal_detail: null, call };
              }
            } catch {
              recordError = recordError || 'APPROVAL_WAIT_FAILED';
            }
          }
        } catch {
          recordError = 'PENDING_OPEN_FAILED';
        }
      }
      const refusalError = decision === 'ASK'
        ? (scope.reason ? 'APPROVAL_SCOPE_MISMATCH' : 'APPROVAL_REQUIRED')
        : 'HARNESS_POLICY_DENIED';
      // A WAIT THAT TIMED OUT IS A FACT ABOUT THE RUN, not a record failure: it
      // lands in approval_record_error so the evidence says the operator never
      // answered inside the mission's bound.
      const waitRecordError = waitOutcome && waitOutcome.timeout ? 'APPROVAL_WAIT_TIMEOUT' : recordError;
      const refusal = {
        ok: false,
        error: refusalError,
        reason,
        tool_id: toolId,
        capability_class: tool.capability_class,
        policy_decision: decision,
        policy_overridden: false,
        approval_scope: scope.reason,
        approval_pending_id: null,
        approval_request_id: requestId,
        approval_record_error: waitRecordError,
        overridden_by: null,
        refusal_detail: null,
      };
      calls.push({ tool_id: toolId, capability_class: tool.capability_class, execution: tool.execution, args, ok: false, error: refusalError, reason, policy_decision: decision, policy_reason: reason, policy_overridden: false, approval_by: null, approval_scope: scope.reason, approval_pending_id: null, approval_request_id: requestId, approval_record_error: waitRecordError, overridden_by: null, refusal_detail: null, result: null, result_sha256: null, at: now() });
      return refusal;
    }
    let raw;
    try {
      raw = await invoke({ binding: tool.binding, tool, args, approval: scope.approval });
    } catch (err) {
      raw = { ok: false, error: String(err && err.message ? err.message : err) };
    }
    const ok = !!(raw && raw.ok !== false);
    const result = ok ? (raw.result !== undefined ? raw.result : raw) : null;
    // A CAPABILITY'S OWN REFUSAL DETAIL MUST NOT BE FLATTENED. The binding knows
    // which lower gate refused and why; the kernel keeps that beside the code.
    const refusalDetail = ok || !raw || raw.detail === undefined ? null : raw.detail;
    const call = {
      tool_id: toolId,
      capability_class: tool.capability_class,
      execution: tool.execution,
      args,
      ok,
      result,
      error: ok ? null : (raw && raw.error ? raw.error : 'CAPABILITY_FAILED'),
      receipt_id: raw && raw.receipt_id ? raw.receipt_id : null,
      policy_decision: decision,
      policy_reason: reason,
      // THE MATRIX ALLOWED THIS CALL AND THE CAPABILITY STILL REFUSED IT. An
      // operator policy that is overridden must never be silently ignored: the
      // field is always present, and true only when the matrix had allowed it.
      policy_overridden: !ok && decision === 'ALLOW',
      // THE RULE THAT REFUSED, BESIDE THE RULE THAT ALLOWED. A product control
      // that is silently ignored is the defect; naming both is the fix.
      overridden_by: !ok && decision === 'ALLOW' ? (raw && raw.error ? raw.error : 'CAPABILITY_FAILED') : null,
      approval_by: approved ? scope.approval.by : null,
      approval_scope: scope.reason,
      approval_pending_id: approved ? scope.approval.pending_id : null,
      approval_request_id: null,
      approval_record_error: null,
      refusal_detail: refusalDetail,
      at: now(),
    };
    call.result_sha256 = result === null ? null : sha256Json(result);
    calls.push(call);
    return { ok, tool_id: toolId, result, error: call.error, policy_overridden: call.policy_overridden, overridden_by: call.overridden_by, refusal_detail: refusalDetail, call };
  }

  function evidence(meta = {}) {
    return buildRunEvidence({
      runId: meta.runId || runId || newRunId(),
      missionId: meta.missionId || null,
      model: meta.model || null,
      requestedModel: meta.requestedModel || null,
      role: meta.role || null,
      provider: meta.provider || null,
      execution: meta.execution || 'local',
      codeSha256: meta.codeSha256 || codeSha256 || harnessCodeFingerprint(),
      calls,
      startedAt: meta.startedAt || startedAt,
      finishedAt: now(),
      modelResult: meta.modelResult || 'MEASURED',
    });
  }

  // THE MISSION BODY, UNCHANGED. Only WHERE it runs is decided in runMission.
  async function executeMission(missionId, mission, { provider, model, requested_model, role, maxSteps, context, execution, provider_id, approval, journal = null }) {
    let step = 0;
    let done = false;
    let text = null;
    // AN ABORT IS A FACT ABOUT THE RUN. MEASURED 2026-12-19 (Phase B attempt 2):
    // a provider transport timeout threw out of this loop and the run evidence
    // was finalised as ok:true with steps counted - a success flag on a run that
    // died. The loop is now guarded: the throw is named on the run, and run.ok
    // stays false. No check is weakened to manufacture success.
    let abort = null;
    try {
    while (step < maxSteps) {
      const contract = context && (typeof context.project === 'function' ? context : (context.contract && typeof context.contract.project === 'function' ? context.contract : null));
      const projection = contract ? await contract.project({ fetchers: (context.fetchers || {}) }) : null;
      // THE PROVIDER IS TOLD WHAT ITS LAST REQUEST PRODUCED. Without this a
      // real model would loop blind: it could ask for the same tool for every
      // remaining step and its final text would be grounded in nothing.
      const last = calls.length ? calls[calls.length - 1] : null;
      // A RECEIPTED STEP IS SKIPPED, NEVER REPLAYED. Replaying it would run its
      // side effect a second time; asking the model again would repeat work it
      // already did. The recorded call still enters the run's evidence, so a
      // resumed run reads as one continuous mission.
      const stepKey = journal ? `${missionId}:${step}` : null;
      const receipted = journal ? journal.find(stepKey) : null;
      if (receipted && receipted.call) {
        calls.push(receipted.call);
        step += 1;
        continue;
      }
      const decision = await provider.next({ projection, round: 0, step, mission, model, last });
      step += 1;
      if (!decision || decision.done) { done = true; text = decision && decision.text ? decision.text : null; break; }
      const toolId = decision.tool;
      const args = decision.args || {};
      // THE STRUCTURAL PATCH BELONGS TO THE REQUESTED MODEL'S PROFILE. The
      // weakness being patched is the requested model's weakness, and it
      // must keep applying even when the executing identity is a fixture.
      const patch = enforceStructuralPatches(requested_model || model, { tool: toolId, args, mission, expect_exit_code_check: decision.expect_exit_code_check });
      if (!patch.ok) {
        // THE PATCH REFUSES EARLIER THAN THE MATRIX, AND SAYS SO.
        // The matrix decision is still recorded, because a reader must be
        // able to tell a model-shaped guard apart from an approval or deny.
        const patchTool = registries.get('tool', toolId);
        const patchScope = approvalScope(approval, toolId, args);
        const patchVerdict = patchTool
          ? policyVerdict(registries, patchTool, patchScope.approval)
          : { decision: 'DENY', reason: 'UNKNOWN_TOOL', approved: false };
        calls.push({ tool_id: toolId, capability_class: 'patch-refusal', execution, args, ok: false, error: patch.error, reason: patch.reason, policy_decision: patchVerdict.decision, policy_reason: patchVerdict.reason, approval_by: null, approval_scope: patchScope.reason, approval_pending_id: null, approval_request_id: null, approval_record_error: null, overridden_by: null, refusal_detail: null, result: null, result_sha256: null, at: now() });
        continue;
      }
      // AN APPROVAL NEVER COMES FROM THE PROVIDER. The provider is the model
      // side, and a model that can approve its own write has no gate at all.
      // src/harness/local-provider.mjs keeps that promise by hand; the kernel
      // enforces it for every provider, so the property does not depend on a
      // provider behaving well. src/doctrine/developer-way.mjs: "No self-approval."
      await invokeTool(toolId, args, { approval });
      // The receipt is written AFTER the step acted, and it is what a later
      // process reads to know the step is done.
      if (journal) {
        const recorded = calls.length ? calls[calls.length - 1] : null;
        journal.append({
          schema: MISSION_JOURNAL_SCHEMA,
          mission: missionId,
          step: stepKey,
          at: now(),
          result: recorded ? recorded.result_sha256 ?? null : null,
          call: recorded,
        });
      }
    }
    } catch (err) {
      abort = String(err && err.message ? err.message : err);
    }
    const run = evidence({
      runId,
      missionId,
      model,
      requestedModel: requested_model,
      role,
      provider: provider_id || (provider && provider.id) || 'UNKNOWN',
      execution,
      modelResult: provider && provider.model_result ? provider.model_result : 'MEASURED',
      startedAt,
    });
    run.ok = done && !abort;
    run.steps = step;
    run.text = text;
    if (abort) run.error = abort;
    return run;
  }

  async function runMission(missionId, { provider, model = null, requested_model = null, role = null, maxSteps = 12, context = null, execution = 'local', provider_id = null, approval = null, journal = null } = {}) {
    const mission = registries.get('mission', missionId);
    if (!mission) return { ok: false, error: 'UNKNOWN_MISSION', mission_id: missionId };
    const options = { provider, model, requested_model, role, maxSteps, context, execution, provider_id, approval, journal };
    // THE SOVEREIGNTY CLAIM IS MEASURED, NOT ASSERTED. A LOCAL mission runs
    // inside the guard with loopback permitted - the certified engine on
    // 127.0.0.1 is this machine, not egress - so every outbound attempt is
    // recorded and refused, and the record travels with the run. A REMOTE
    // mission exists to reach the cloud and is governed by provider-off, the
    // ceiling and the cost meter instead; it is not guarded here.
    if (execution !== 'local') {
      const run = await executeMission(missionId, mission, options);
      // ONE EVIDENCE SCHEMA: the egress record exists on every run, so a reader
      // never has to know which tier produced it. A remote run was NOT observed
      // - it exists to reach the cloud - and the record says exactly that. A
      // zero here would be a measured claim about a run nobody watched.
      run.egress = {
        schema: EGRESS_GUARD_SCHEMA,
        attempts: null,
        attempts_count: null,
        blocked_count: null,
        scope: 'NOT_OBSERVED',
        allow_loopback: false,
        nested_depth: 0,
      };
      return run;
    }
    const guarded = await withEgressGuard(() => executeMission(missionId, mission, options), { allowLoopback: true });
    const run = guarded.result;
    // THE REPORT MUST NOT CARRY THE RUN INSIDE THE RUN: service.mjs hashes the
    // run with JSON.stringify, so a nested copy would be a circular structure.
    const egress = Object.assign({}, guarded);
    delete egress.result;
    run.egress = egress;
    return run;
  }

  return { registries, invokeTool, runMission, evidence, calls };
}

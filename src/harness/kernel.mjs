import crypto from 'node:crypto';
import { buildRunEvidence, harnessCodeFingerprint, sha256Json } from './evidence.mjs';
import { enforceStructuralPatches } from './model-adapters.mjs';
import { DEFAULT_POLICY_BY_CLASS } from './schema.mjs';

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

export function createKernel({ registries, invoke, now = () => new Date().toISOString(), codeSha256 = null } = {}) {
  if (!registries) throw new Error('HARNESS_REGISTRIES_REQUIRED');
  const calls = [];
  const startedAt = now();

  async function invokeTool(toolId, args = {}, { approval = null } = {}) {
    const tool = registries.get('tool', toolId);
    if (!tool) {
      // THE ATTEMPT IS STILL EVIDENCE.
      // A tool that does not exist is a fact about the run. A raw call list
      // that silently dropped the attempt would understate what was tried.
      calls.push({ tool_id: toolId, capability_class: 'unknown', execution: 'unknown', args, ok: false, error: 'UNKNOWN_TOOL', reason: 'UNKNOWN_TOOL', policy_decision: 'DENY', policy_reason: 'UNKNOWN_TOOL', approval_by: null, result: null, result_sha256: null, at: now() });
      return { ok: false, error: 'UNKNOWN_TOOL', tool_id: toolId };
    }
    const verdict = policyVerdict(registries, tool, approval);
    const decision = verdict.decision;
    const reason = verdict.reason;
    const approved = verdict.approved;
    if (decision !== 'ALLOW') {
      const refusal = {
        ok: false,
        error: decision === 'ASK' ? 'APPROVAL_REQUIRED' : 'HARNESS_POLICY_DENIED',
        reason,
        tool_id: toolId,
        capability_class: tool.capability_class,
        policy_decision: decision,
      };
      calls.push({ tool_id: toolId, capability_class: tool.capability_class, execution: tool.execution, args, ok: false, error: refusal.error, reason, policy_decision: decision, policy_reason: reason, approval_by: null, result: null, result_sha256: null, at: now() });
      return refusal;
    }
    let raw;
    try {
      raw = await invoke({ binding: tool.binding, tool, args, approval });
    } catch (err) {
      raw = { ok: false, error: String(err && err.message ? err.message : err) };
    }
    const ok = !!(raw && raw.ok !== false);
    const result = ok ? (raw.result !== undefined ? raw.result : raw) : null;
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
      approval_by: approved ? approval.by : null,
      at: now(),
    };
    call.result_sha256 = result === null ? null : sha256Json(result);
    calls.push(call);
    return { ok, tool_id: toolId, result, error: call.error, call };
  }

  function evidence(meta = {}) {
    return buildRunEvidence({
      runId: meta.runId || newRunId(),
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

  async function runMission(missionId, { provider, model = null, requested_model = null, role = null, maxSteps = 12, context = null, execution = 'local', provider_id = null, approval = null } = {}) {
    const mission = registries.get('mission', missionId);
    if (!mission) return { ok: false, error: 'UNKNOWN_MISSION', mission_id: missionId };
    let step = 0;
    let done = false;
    let text = null;
    while (step < maxSteps) {
      const contract = context && (typeof context.project === 'function' ? context : (context.contract && typeof context.contract.project === 'function' ? context.contract : null));
      const projection = contract ? await contract.project({ fetchers: (context.fetchers || {}) }) : null;
      const decision = await provider.next({ projection, round: 0, step, mission, model });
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
        const patchVerdict = patchTool
          ? policyVerdict(registries, patchTool, decision.approval || approval)
          : { decision: 'DENY', reason: 'UNKNOWN_TOOL', approved: false };
        calls.push({ tool_id: toolId, capability_class: 'patch-refusal', execution, args, ok: false, error: patch.error, reason: patch.reason, policy_decision: patchVerdict.decision, policy_reason: patchVerdict.reason, approval_by: null, result: null, result_sha256: null, at: now() });
        continue;
      }
      await invokeTool(toolId, args, { approval: decision.approval || approval });
    }
    const run = evidence({
      missionId,
      model,
      requestedModel: requested_model,
      role,
      provider: provider_id || (provider && provider.id) || 'UNKNOWN',
      execution,
      modelResult: provider && provider.model_result ? provider.model_result : 'MEASURED',
      startedAt,
    });
    run.ok = done;
    run.steps = step;
    run.text = text;
    return run;
  }

  return { registries, invokeTool, runMission, evidence, calls };
}

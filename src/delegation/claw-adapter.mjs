// CIPHER CLAW ADAPTER - the specialist that runs on Cipher's OWN models.
//
// This replaces the external `opencode` CLI as the implementation specialist.
// The differences that matter, and WHY:
//
//   * THE MODEL IS LOCAL. The inference request goes to the certified resident
//     on loopback. There is NO egress, so `network: NONE` is finally the whole
//     truth and not a qualified claim.
//   * THE TOOLS ARE OURS. The same capability bus the Resident uses, with the
//     task's own authority: workspace-scoped paths, no network, no paid
//     provider, no mutation of another worker's tree.
//   * NOTHING LEAKS. The external CLI spawned processes that outlived their
//     tasks; nine alive at once starved the machine. The Claw has no child
//     processes beyond the one command a tool actually runs.
//
// The tiers are the model ladder. Only the resident is qualified today; the
// deep and code tiers arrive with their models.

import * as covertClient from '../engine/covert-client.mjs';
import { invoke as invokeCapability, invokeOperatorApproved } from '../workstation/index.mjs';
import { runClaw, CLAW_TOOLS } from './claw-loop.mjs';

export const CLAW_ADAPTER_ID = 'cipher-claw';

// THE SPECIALIST IDS THE CLAW ANSWERS TO.
//
// These are the model ladder's own names, so the journal, the receipts and
// the operator's console all speak the same language as the ladder decision:
//   cipher       - the resident tier (certified, on this machine)
//   cipher-deep  - GLM-4-9B-0414          (not qualified yet)
//   cipher-code  - DeepSeek-Coder-V2-Lite (not qualified yet)
//
// They deliberately do NOT collide with the external CLI's worker ids
// (glm-zcode / deepseek / minimax): a task that runs on the Claw and a task
// that runs on the external CLI must never be confused in the journal.
export const CLAW_SPECIALISTS = {
  cipher: 'resident',
  'cipher-deep': 'deep',
  'cipher-code': 'code',
};

export function isClawSpecialist(specialist) {
  return Object.hasOwn(CLAW_SPECIALISTS, String(specialist || '').toLowerCase());
}

export function clawSpecialistIds() {
  return Object.keys(CLAW_SPECIALISTS);
}

// The tiers the Claw may drive, and whether they are qualified YET.
export const CLAW_TIERS = {
  resident: {
    id: 'resident',
    label: 'Cipher Resident (certified, local)',
    model: 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
    qualified: true,
    // THE RESIDENT DOES NOT IMPLEMENT. MEASURED (2026-11-18): it wrote an
    // unbalanced brace into a real file and could not fix its own code even
    // when handed the SyntaxError twice. It plans, narrates, reads and
    // verifies; implementation belongs to a code tier.
    implementation: false,
    implementation_reason: 'MEASURED: the resident writes unbalanced code and cannot repair it, so it is not an implementation specialist',
    egress: 'NONE - the model runs on this machine',
  },
  deep: {
    id: 'deep',
    label: 'Cipher Deep (GLM-4-9B-0414)',
    model: null,
    qualified: false,
    implementation: true,
    reason: 'the deep tier is not qualified yet: it needs a byte-exact Jinja renderer before the architecture gate may open',
    egress: 'NONE',
  },
  code: {
    id: 'code',
    label: 'Cipher Code (DeepSeek-Coder-V2-Lite)',
    model: null,
    qualified: false,
    implementation: true,
    reason: 'the code tier is not qualified yet',
    egress: 'NONE',
  },
};

export function qualifiedTiers() {
  return Object.values(CLAW_TIERS).filter((t) => t.qualified);
}

// THE ROUTE VIEW, in the same shape the external adapter publishes, so the
// broker and the receipts do not need a second vocabulary.
//
// A Claw route is PUBLISHED when the tier is qualified AND the certified
// engine is reachable. It is never "published" merely because a file exists
// on disk: the model must actually be servable.
export function modelFor(specialist) {
  const tierId = CLAW_SPECIALISTS[String(specialist || '').toLowerCase()];
  if (!tierId) return null;
  return CLAW_TIERS[tierId].model;
}

export function tierFor(specialist) {
  const tierId = CLAW_SPECIALISTS[String(specialist || '').toLowerCase()];
  return tierId ? CLAW_TIERS[tierId] : null;
}

export function routeAvailability(model) {
  const tier = Object.values(CLAW_TIERS).find((t) => t.model === model);
  if (!tier) return { state: 'UNMAPPED', known: true, reason: 'CLAW_MODEL_UNMAPPED' };
  if (!tier.qualified) return { state: 'UNPUBLISHED', known: true, reason: tier.reason || 'CLAW_TIER_NOT_QUALIFIED' };
  return { state: 'PUBLISHED', known: true };
}

export function providerFor() {
  // The Claw's inference is ON THIS MACHINE. There is no provider, no
  // egress, and no spend - which is the whole point of the Claw.
  return null;
}

export async function specialistAvailable(specialist) {
  const tier = tierFor(specialist);
  if (!tier) return { available: false, reason: 'NOT_A_CLAW_SPECIALIST', model: null };
  if (!tier.qualified) {
    return { available: false, reason: tier.reason || 'CLAW_TIER_NOT_QUALIFIED', model: tier.model, tier: tier.id };
  }
  const h = await covertClient.health();
  const reachable = Boolean(h?.ok || h?.reachable === true || h?.body);
  return {
    available: reachable,
    reason: reachable ? 'CLAW_TIER_QUALIFIED_AND_ENGINE_REACHABLE' : (h?.reason || 'ENGINE_UNREACHABLE'),
    model: tier.model,
    tier: tier.id,
  };
}

export async function status() {
  const h = await covertClient.health();
  const tiers = qualifiedTiers();
  return {
    available: !!h?.ok || h?.reachable === true || !!h?.body,
    engine: h?.ok ? 'reachable' : (h?.reason || 'UNREACHABLE'),
    tiers: Object.fromEntries(Object.entries(CLAW_TIERS).map(([k, t]) => [k, {
      label: t.label, qualified: t.qualified, model: t.model, egress: t.egress, reason: t.reason || null,
    }])),
    qualified_tiers: tiers.map((t) => t.id),
    tools: CLAW_TOOLS,
    note: 'the Claw runs the model ON THIS MACHINE through the certified engine; there is no external CLI and no egress',
  };
}

/**
 * Run one Claw task.
 *
 * The model is the local certified resident. The tools are the platform's own
 * capability bus, called with the task's workspace as the only writable root.
 */
export async function runClawTask({
  objective,
  workspace,
  acceptance = [],
  constraints = [],
  tier = 'resident',
  maxSteps = 10,
  maxToolCalls = 30,
  timeoutMs = 10 * 60 * 1000,
  storageApproval = false,
  signal = null,
  onEvent = null,
} = {}) {
  const t = CLAW_TIERS[tier];
  if (!t) return { ok: false, error: 'UNKNOWN_TIER', detail: tier };
  if (!t.qualified) return { ok: false, error: 'TIER_NOT_QUALIFIED', detail: t.reason || null };

  const model = async ({ messages, signal: callSignal }) => {
    const r = await covertClient.chat({ messages, maxTokens: 900, timeoutMs: 180000, signal: callSignal || signal || undefined });
    if (!r || r.available === false) {
      throw new Error(String(r?.reason || r?.error || 'ENGINE_UNAVAILABLE'));
    }
    // The engine's envelope puts the answer in `reply`; the raw OpenAI-shaped
    // body is under `raw`. Reading the wrong one made the resident look like
    // it could not act, when it was returning a perfect tool call.
    const body = r.raw || r.body || r;
    const text = String(
      r.reply
      ?? body?.choices?.[0]?.message?.content
      ?? body?.choices?.[0]?.text
      ?? '',
    );
    return { text, usage: body?.usage ?? null, reasoning: r.thinking ?? null };
  };

  const runTool = async (name, args) => {
    // A CANCELLED TASK RUNS NOTHING MORE. The check is here as well as in the
    // loop because a tool may be the last thing before the operator stops the
    // task, and a mutation after a cancel is exactly what must never happen.
    if (signal?.aborted) return { ok: false, error: 'CANCELLED', detail: 'the task was cancelled before this tool ran' };
    // THE TASK'S AUTHORITY, AND NOTHING MORE. The roots are the task
    // workspace, so a tool cannot write outside it even if the model asks.
    //
    // THE PROJECT SCOPE IS THE RUNTIME'S TO SUPPLY. The task IS the project,
    // so the workspace is bound to the tools that operate on a project. The
    // model was calling `test_execute {}` and getting
    // PROJECT_SCOPE_UNRESOLVED - it had no way to know the argument name.
    // The runtime carries that boilerplate so the model only carries the
    // decisions.
    const PROJECT_SCOPED = new Set(['test_execute', 'build_execute', 'git_status', 'git_diff']);
    const CWD_SCOPED = new Set(['terminal_execute']);
    const scoped = { ...args };
    if (PROJECT_SCOPED.has(name) && !scoped.repo) scoped.repo = workspace;
    if (CWD_SCOPED.has(name) && !scoped.cwd) scoped.cwd = workspace;
    // The storage-risk authorisation is the TASK's, and it is separate from
    // the request to verify code. Without it, a heavy run on a DEGRADED volume
    // is refused by the admission gate - correctly.
    const out = storageApproval
      ? await invokeOperatorApproved(name, { ...scoped, roots: [workspace] })
      : await invokeCapability(name, { ...scoped, roots: [workspace] });
    const ok = out?.ok !== false && !out?.error;
    return {
      ok,
      result: out?.result ?? out ?? null,
      error: out?.error || null,
      detail: out?.detail || null,
    };
  };

  const out = await runClaw({
    objective, workspace, acceptance, constraints,
    tools: CLAW_TOOLS,
    model, runTool,
    maxSteps, maxToolCalls, timeoutMs,
    // A TASK WITH ACCEPTANCE CRITERIA MUST BE VERIFIED. The criteria are
    // about the result on disk, so a change without a verification command
    // cannot satisfy them.
    requireVerification: acceptance.length > 0,
    signal,
    onEvent,
  });

  // THE VERDICT IS OURS, NOT THE MODEL'S.
  //
  // MEASURED (2026-11-18): the resident drove the loop correctly - it read
  // the file, wrote an implementation, ran the test - and then DECLARED the
  // task finished over a workspace whose test had FAILED. The declaration was
  // accepted by the loop, which is right (the loop does not judge the work),
  // but it must never be mistaken for a pass. The acceptance criteria are
  // evaluated here, against the filesystem, so the result carries the truth.
  const toolNames = (out.trace || []).filter((t) => t.kind === 'tool').map((t) => t.tool);
  let checks = [];
  try {
    const { checkCriterion } = await import('../goals.mjs');
    checks = (acceptance || []).map((c) => checkCriterion(c, {
      workspace,
      reply: String(out.summary || ''),
      toolCalls: toolNames,
    }));
  } catch (e) {
    checks = [];
  }
  const allVerified = checks.length > 0 && checks.every((c) => c.status === 'VERIFIED');
  const anyFailed = checks.some((c) => c.status === 'FAILED');
  const verdict = allVerified ? 'VERIFIED' : anyFailed ? 'FAILED' : 'UNVERIFIED';

  return {
    ...out,
    // `ok` means the work is VERIFIED, not that the model said so.
    ok: out.stopReason === 'completed' && allVerified,
    // `loopOk` is the RUN's own integrity: it completed, nothing is left
    // failing, and the last change was verified by a command that ran.
    loopOk: out.ok === true,
    declaredDone: out.stopReason === 'completed',
    verdict,
    checks,
    adapter: CLAW_ADAPTER_ID,
    tier: t.id,
    model: t.model,
    egress: t.egress,
  };
}

// ---------------------------------------------------------------------------
// THE BROKER SURFACE
//
// The broker dispatches a specialist through one contract: spawnTask() emits
// `ack`, `text`, `usage`, `error` and `done`. The Claw honours the SAME
// contract, so the journal, the receipts and the operator console do not
// change shape - only the provenance does.
//
// There is NO child process. The Claw is an in-process loop, so there is
// nothing to leak, nothing to outlive its task, and nothing to kill by pid.
// ---------------------------------------------------------------------------

const running = new Map(); // task id -> { controller }

export function spawnTask({ task, onEvent }) {
  const specialistId = String(task?.specialist?.id || '').toLowerCase();
  const tier = tierFor(specialistId);
  if (!tier) {
    onEvent?.({ type: 'error', error: 'NOT_A_CLAW_SPECIALIST', specialist: specialistId });
    return { child: null, pid: null, model: null };
  }
  if (!tier.qualified) {
    onEvent?.({ type: 'error', error: 'CLAW_TIER_NOT_QUALIFIED', specialist: specialistId, detail: tier.reason || null });
    return { child: null, pid: null, model: tier.model };
  }

  const taskId = String(task?.id || '');
  const sessionId = `claw-${taskId.replace(/^child-/, '')}`;
  const controller = new AbortController();
  running.set(taskId, { controller });

  onEvent?.({ type: 'ack', session_id: sessionId });

  // The run continues in the background; the broker learns about it through
  // the event contract, exactly as it does for an external process.
  void (async () => {
    let tokens = 0;
    try {
      const out = await runClawTask({
        objective: task.objective,
        workspace: task.workspace,
        acceptance: task.acceptance_criteria || [],
        constraints: task.constraints || [],
        tier: tier.id,
        storageApproval: task.permissions?.storage_approval === true,
        maxSteps: 14,
        maxToolCalls: 40,
        timeoutMs: 20 * 60 * 1000,
        signal: controller.signal,
        onEvent: (ev) => {
          if (ev.type === 'text' && ev.text) onEvent?.({ type: 'text', session_id: sessionId, text: ev.text });
          if (ev.type === 'error') onEvent?.({ type: 'error', session_id: sessionId, error: ev.error, detail: ev.detail || null });
        },
      });
      tokens = Number(out?.usage?.tokens || 0) || 0;
      // The result text is the Claw's own account of what it did, with the
      // trace. It is specialist-authored and is never a Cipher achievement.
      const text = [
        out?.summary ? String(out.summary) : '',
        '',
        '--- CIPHER CLAW TRACE ---',
        ...(out?.trace || []).map((t) => `step ${t.step} ${t.kind}${t.tool ? ' ' + t.tool : ''}${t.ok === false ? ' FAILED' : ''}${t.error ? ' ' + t.error : ''}`),
        `stopReason=${out?.stopReason} verdict=${out?.verdict} verified=${out?.loopOk === true}`,
      ].join('\n').trim();
      onEvent?.({ type: 'usage', session_id: sessionId, tokens: tokens || null, cost: 0, reason: 'LOCAL_INFERENCE_NO_SPEND' });
      onEvent?.({
        type: 'done',
        session_id: sessionId,
        // The exit code is the RUN's integrity, and the run's integrity
        // requires a VERIFIED change. A declaration over a red or an
        // unverified workspace is not a success, and a cancelled run is
        // never a success at all.
        exit_code: out?.loopOk === true ? 0 : 1,
        signal: out?.stopReason === 'cancelled' ? 'CANCELLED' : null,
        stderr: out?.loopOk === true
          ? ''
          : out?.stopReason === 'cancelled'
            ? 'CLAW_CANCELLED'
            : `CLAW_NOT_VERIFIED stopReason=${out?.stopReason} verdict=${out?.verdict}`,
      });
    } catch (e) {
      const aborted = controller.signal.aborted;
      onEvent?.({ type: 'error', session_id: sessionId, error: aborted ? 'CLAW_CANCELLED' : 'CLAW_RUN_FAILED', detail: String(e?.message || e).slice(0, 300) });
      onEvent?.({ type: 'done', session_id: sessionId, exit_code: 1, signal: aborted ? 'CANCELLED' : null, stderr: aborted ? 'CLAW_CANCELLED' : String(e?.message || e).slice(0, 300) });
    } finally {
      running.delete(taskId);
    }
  })();

  return { child: null, pid: null, model: tier.model, session_id: sessionId, controller, kind: 'cipher-claw' };
}

export function cancel(taskId) {
  const entry = running.get(String(taskId || ''));
  if (!entry) return { ok: false, error: 'CLAW_NOT_RUNNING' };
  entry.controller.abort(new Error('cipher claw cancelled'));
  running.delete(String(taskId || ''));
  return { ok: true, cancelled: true };
}

export function activeRuns() {
  return running.size;
}


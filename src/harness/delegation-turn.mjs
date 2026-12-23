// D0/D1 DELEGATION REVIEW. D0 is the default and changes nothing.
// D1 uses ONLY the declared no-egress fixture. No hosted model is invoked,
// no credential is read, and no raw transcript is persisted in receipts.

import { consultAdvisor, ADVISOR_TRIGGERS } from './advisor.mjs';
import { createHarnessService, createFixtureProvider, SERVICE_DEFAULT_PLAN } from './service.mjs';
import * as specialist from '../delegation/specialist-adapter.mjs';
import { allChatTurns } from '../session.mjs';
import { providerName, providerSupervisorState } from '../engine/provider.mjs';
import { sanitizeTraceValue } from '../execution-trace.mjs';
import { createCloudDelegationReviewer, selectCloudReviewTarget } from './cloud-delegation-reviewer.mjs';

export const DELEGATION_TURN_SCHEMA = 'cipher-delegation-turn/1';

function modeFor(ctx) {
  const raw = ctx.delegationMode ?? process.env.CIPHER_DELEGATION_MODE ?? 'OFF';
  const mode = String(raw).trim().toUpperCase();
  if (mode === 'D0' || mode === 'OFF' || mode === '0') return 'OFF';
  if (mode === 'D1' || mode === 'ASK' || mode === '1') return 'ASK';
  return mode;
}

function mainModelFor(ctx) {
  return ctx.mainModel || providerSupervisorState()?.model || providerName();
}

function metadata(value) {
  return JSON.stringify(sanitizeTraceValue(value, { maxDepth: 10, maxCollection: 10000 }));
}

function conversationFor(raw, ctx, out = null, triggerDetails = null) {
  const items = [];
  // ALL durable turns, not the resident's bounded prompt history and not the
  // latest-100 reader. Each item keeps its source id, kind, text and order.
  for (const turn of allChatTurns()) {
    const id = String(turn.id || turn.ts || 'legacy-' + items.length);
    if (turn.operator) items.push({ id: id + '-user', kind: 'user', text: String(turn.operator) });
    if (turn.reply) items.push({ id: id + '-assistant', kind: 'assistant', text: String(turn.reply) });
  }
  if (raw) items.push({ id: 'current-user', kind: 'user', text: String(raw) });
  if (triggerDetails) items.push({ id: 'trigger-' + items.length, kind: 'control', text: metadata(triggerDetails) });
  if (out) {
    for (const [index, call] of (out.data?.tool_calls || []).entries()) {
      items.push({ id: 'tool-' + index, kind: 'tool_output', text: metadata(call) });
    }
    for (const [index, refusal] of (out.data?.guard_refusals || []).entries()) {
      items.push({ id: 'error-' + index, kind: 'error', text: metadata(refusal) });
    }
    const failure = out.failure || out.data?.failure;
    if (failure) items.push({ id: 'turn-failure', kind: 'error', text: metadata(failure) });
  }
  for (const event of ctx.executionTrace?.events || []) {
    items.push({ id: event.id || 'control-' + items.length, kind: 'control', text: metadata({ kind: event.kind, data: event.data }) });
  }
  if (out?.reply) items.push({ id: 'current-assistant', kind: 'assistant', text: String(out.reply) });
  return items;
}

/** The actual cloud-tier fixture, through the existing harness mission seam. */
export function createFixtureDelegationReviewer({ service = null } = {}) {
  const bound = service || createHarnessService({ resolveRoute: specialist.resolveOwnedRoute });
  return async function review() {
    const base = createFixtureProvider(SERVICE_DEFAULT_PLAN);
    const provider = {
      ...base,
      async next(args) {
        const result = await base.next(args);
        if (result.done) result.text = 'FIXTURE_VERDICT';
        return result;
      },
    };
    const result = await bound.runMission({
      // Deliberately generic: the objective never carries the conversation.
      objective: 'Review the whole conversation and return the declared fixture verdict.',
      acceptance_criteria: ['Preserve conversation order without persisting transcript text.'],
      model: {
        id: 'fixture/cloud-tier', tier: 'cloud', execution: 'remote',
        qualification_scope: 'INSTRUMENT_FIXTURE_NOT_A_MODEL', hosted_api_id: 'UNVERIFIED',
      },
      tier: 'cloud',
      execution: 'remote',
      provider,
    });
    if (!result.ok) throw new Error(result.error || 'FIXTURE_REVIEW_FAILED');
    return {
      verdict: result.run.text,
      notes: { run_id: result.run.run_id ?? null, fixture: true },
      delegation: result,
    };
  };
}

// D1 ASKS A REVIEWER FOR A VERDICT. Order of preference:
//   1. an injected reviewer (ctx.delegationReviewer - tests and callers);
//   2. a real cloud slot that is enabled, credentialed and has a discovered
//      model: the migrated cloud configuration. The slot/model may be named
//      by ctx.delegationSlot/delegationModel or CIPHER_DELEGATION_SLOT /
//      CIPHER_DELEGATION_MODEL;
//   3. when no cloud target was named: the D88 no-egress fixture;
//   4. when a cloud target WAS named but is not ready: a refusing reviewer,
//      never a silent fixture review.
function defaultDelegationReviewer(ctx) {
  if (typeof ctx.delegationReviewer === 'function') {
    return { reviewer: ctx.delegationReviewer, reviewerKind: ctx.delegationReviewer.reviewerKind || 'injected' };
  }
  const slotId = ctx.delegationSlot ?? process.env.CIPHER_DELEGATION_SLOT ?? null;
  const model = ctx.delegationModel ?? process.env.CIPHER_DELEGATION_MODEL ?? null;
  const explicit = Boolean(slotId || model);
  let target = null;
  try { target = selectCloudReviewTarget({ slotId, model }); } catch { target = null; }
  if (target && target.ok) {
    return {
      reviewer: createCloudDelegationReviewer({ slotId: target.slot.id, model: target.model }),
      reviewerKind: 'cloud:' + target.slot.id,
    };
  }
  if (explicit) {
    const reason = target && target.reason ? target.reason : 'CLOUD_DELEGATION_TARGET_UNAVAILABLE';
    const refused = async () => { throw new Error(reason); };
    refused.reviewerKind = 'cloud-refused';
    return { reviewer: refused, reviewerKind: 'cloud-refused' };
  }
  return { reviewer: createFixtureDelegationReviewer(), reviewerKind: 'fixture' };
}

/** Run one resident turn with D0/D1 review policy around it. */
export async function runWithDelegation({ raw = '', ctx = {}, run } = {}) {
  if (typeof run !== 'function') throw new Error('DELEGATION_RESIDENT_RUN_REQUIRED');
  const mode = modeFor(ctx);
  if (mode === 'OFF') return run(ctx);
  // A PLAIN CONVERSATION TURN IS NOT A DELEGATION CHECKPOINT. The router marks
  // each turn with `delegationRelevant` (a named capability, a tool need or a
  // mission); the reviewer is not called for an ordinary prose answer. Direct
  // callers that do not set the flag keep the original behaviour.
  if (ctx.delegationRelevant === false) return run(ctx);
  const mainBefore = mainModelFor(ctx);
  if (mode !== 'ASK') {
    const failure = { kind: 'DELEGATION_MODE_UNKNOWN', mode };
    return {
      intent: 'model', state: 'concerned', reply: 'Delegation mode was refused: ' + mode + '.',
      failure, data: { failure },
      delegation: { schema: DELEGATION_TURN_SCHEMA, mode, reviews: [], main_model_unchanged: mainModelFor(ctx) === mainBefore },
    };
  }

  const reviews = [];
  const seen = new Set();
  const { reviewer, reviewerKind } = defaultDelegationReviewer(ctx);
  const review = async (trigger, out = null, details = null) => {
    if (trigger !== ADVISOR_TRIGGERS.BEFORE_CHANGING_APPROACH && seen.has(trigger)) return;
    seen.add(trigger);
    const result = await consultAdvisor({
      trigger,
      conversation: conversationFor(raw, ctx, out, details),
      mainModel: mainBefore,
      reviewer,
      effort: ctx.delegationEffort ?? null,
      context: ctx.delegationContext ?? null,
    });
    reviews.push(result);
  };

  await review(ADVISOR_TRIGGERS.BEFORE_ACTING);
  let out;
  try {
    out = await run({
      ...ctx,
      onDelegationTrigger: async (trigger, details) => review(trigger, null, details),
    });
  } catch (error) {
    await review(ADVISOR_TRIGGERS.STUCK, null, { error: String(error?.message ?? error) });
    throw error;
  }
  if (out?.failure || out?.data?.failure) await review(ADVISOR_TRIGGERS.STUCK, out);
  if (!out?.failure && !out?.data?.failure) await review(ADVISOR_TRIGGERS.WORK_BELIEVED_DONE, out);
  return {
    ...out,
    delegation: {
      schema: DELEGATION_TURN_SCHEMA,
      mode,
      main_model: mainBefore,
      main_model_unchanged: mainModelFor(ctx) === mainBefore,
      reviewer: reviewerKind,
      reviews,
    },
  };
}

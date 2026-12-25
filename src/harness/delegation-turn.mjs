// D0/D1 DELEGATION REVIEW. D0 is the default and changes nothing.
// D1/ASK asks a reviewer for a verdict at the advisor triggers. The reviewer is:
//   1. an injected ctx.delegationReviewer (tests and callers);
//   2. a real cloud slot the operator named EXPLICITLY
//      (ctx.delegationSlot/delegationModel or CIPHER_DELEGATION_SLOT /
//      CIPHER_DELEGATION_MODEL) that passes the cloud gate (enabled, credentialed,
//      model discovered). The whole durable conversation is sent to it, and the
//      receipt objective stays generic. No raw transcript is persisted in receipts;
//   3. the deterministic no-egress fixture ONLY when the explicit test switch
//      CIPHER_DELEGATION_FIXTURE=1 (or ctx.delegationFixture) is set. Its verdict
//      is tagged fixture / NO_MODEL in the record, never a model review;
//   4. otherwise a REFUSAL BY NAME: no silent first-ready-slot selection, no
//      silent fixture verdict, and never a pass.

import { consultAdvisor, ADVISOR_TRIGGERS } from './advisor.mjs';
import { createHarnessService, createFixtureProvider, SERVICE_DEFAULT_PLAN } from './service.mjs';
import * as specialist from '../delegation/specialist-adapter.mjs';
import { allChatTurns } from '../session.mjs';
import { providerName, providerSupervisorState } from '../engine/provider.mjs';
import { sanitizeTraceValue } from '../execution-trace.mjs';
import { createCloudDelegationReviewer, selectCloudReviewTarget } from './cloud-delegation-reviewer.mjs';
import { resolveDelegation } from './delegation-settings.mjs';

export const DELEGATION_TURN_SCHEMA = 'cipher-delegation-turn/1';

// THE MODE IS RESOLVED BY delegation-settings.mjs: an explicit ctx value, then
// an explicit environment variable, then the durable setting, then OFF.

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
      // TAGGED FIXTURE / NO-MODEL. This is a deterministic instrument answer,
      // not a review by a model, and the record says so.
      fixture: true,
      model: 'NO_MODEL',
      notes: { run_id: result.run.run_id ?? null, fixture: true, model: 'NO_MODEL' },
      delegation: result,
    };
  };
}

// D1 ASKS A REVIEWER FOR A VERDICT. Order of preference:
//   1. an injected reviewer (ctx.delegationReviewer - tests and callers);
//   2. an EXPLICITLY NAMED cloud slot/model (ctx.delegationSlot/delegationModel
//      or CIPHER_DELEGATION_SLOT / CIPHER_DELEGATION_MODEL) that is enabled,
//      credentialed and has a discovered model. There is NO auto-selection of
//      the first ready slot: a ready slot the operator did not name is not a
//      reviewer choice;
//   3. when nothing was named: the D88 no-egress fixture ONLY under the
//      explicit test switch (ctx.delegationFixture or CIPHER_DELEGATION_FIXTURE=1);
//   4. otherwise, and when a named cloud target is not ready: a refusing
//      reviewer that names the reason, never a silent fixture review.
// THE SAME-ENGINE, FRESH-CONTEXT REVIEWER (ranked change #6). When the operator
// turned the advisor on and named no cloud slot, the review runs on the LOCAL
// engine in a FRESH context: the main model is never switched (advisor law 1),
// no cloud egress is spent, and the reviewer still sees the whole conversation.
export function createLocalDelegationReviewer({ chat = null } = {}) {
  if (typeof chat !== 'function') {
    const refused = async () => { throw new Error('DELEGATION_LOCAL_REVIEWER_NO_ENGINE'); };
    refused.reviewerKind = 'no-engine';
    return refused;
  }
  const reviewer = async function review(request) {
    const items = Array.isArray(request && request.conversation) ? request.conversation : [];
    const lines = items.map((item) => '[' + String(item.kind || 'item') + '] ' + String(item.text == null ? '' : item.text));
    const messages = [
      { role: 'system', content: 'You are an independent reviewer. You are given a whole conversation and one trigger. Answer with ONE line starting VERDICT: and then at most three sentences of notes. Do not call tools. Do not rewrite the work.' },
      { role: 'user', content: 'TRIGGER: ' + String(request && request.trigger) + String.fromCharCode(10, 10) + 'CONVERSATION:' + String.fromCharCode(10) + lines.join(String.fromCharCode(10)) + String.fromCharCode(10, 10) + 'Give your verdict.' },
    ];
    const reply = await chat({ messages });
    if (!reply || reply.available !== true) throw new Error(String((reply && reply.reason) || 'LOCAL_REVIEW_NO_ANSWER'));
    const text = String(reply.reply || '').trim();
    if (!text) throw new Error('LOCAL_REVIEW_EMPTY');
    const match = text.match(/VERDICT:\s*(.+)/i);
    const verdict = match ? match[1].trim() : text.slice(0, 200);
    return {
      verdict,
      notes: { source: 'same-engine-fresh-context', trigger: String(request && request.trigger) },
      model: 'local-same-engine',
    };
  };
  reviewer.reviewerKind = 'local-same-engine';
  return reviewer;
}

export function defaultDelegationReviewer(ctx) {
  if (typeof ctx.delegationReviewer === 'function') {
    return { reviewer: ctx.delegationReviewer, reviewerKind: ctx.delegationReviewer.reviewerKind || 'injected' };
  }
  const slotId = ctx.delegationSlot ?? process.env.CIPHER_DELEGATION_SLOT ?? null;
  const model = ctx.delegationModel ?? process.env.CIPHER_DELEGATION_MODEL ?? null;
  const explicit = Boolean(slotId || model);
  if (explicit) {
    let target = null;
    try { target = selectCloudReviewTarget({ slotId, model }); } catch { target = null; }
    if (target && target.ok) {
      return {
        reviewer: createCloudDelegationReviewer({ slotId: target.slot.id, model: target.model }),
        reviewerKind: 'cloud:' + target.slot.id,
      };
    }
    const reason = target && target.reason ? target.reason : 'CLOUD_DELEGATION_TARGET_UNAVAILABLE';
    const refused = async () => { throw new Error(reason); };
    refused.reviewerKind = 'cloud-refused';
    return { reviewer: refused, reviewerKind: 'cloud-refused' };
  }
  const fixtureAllowed = ctx.delegationFixture === true || process.env.CIPHER_DELEGATION_FIXTURE === '1';
  if (fixtureAllowed) {
    return { reviewer: createFixtureDelegationReviewer(), reviewerKind: 'fixture' };
  }
  // NOTHING NAMED: the same engine in a fresh context (ranked change #6). The
  // operator's switch is what turns the advisor on; this spends no cloud egress
  // and never switches the main model. A caller with no engine still gets the
  // named refusal, never a silent review.
  if (typeof ctx.chat === 'function') {
    return { reviewer: createLocalDelegationReviewer({ chat: ctx.chat }), reviewerKind: 'local-same-engine' };
  }
  const refused = async () => { throw new Error('DELEGATION_REVIEWER_NOT_CONFIGURED'); };
  refused.reviewerKind = 'no-reviewer';
  return { reviewer: refused, reviewerKind: 'no-reviewer' };
}

/** Run one resident turn with D0/D1 review policy around it. */
export async function runWithDelegation({ raw = '', ctx = {}, run } = {}) {
  if (typeof run !== 'function') throw new Error('DELEGATION_RESIDENT_RUN_REQUIRED');
  const resolved = resolveDelegation({ ctx });
  const mode = resolved.mode;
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
  // The advisor the durable setting names (or the ctx/env override) is the one
  // that answers. Nothing is auto-selected when none is named.
  const { reviewer, reviewerKind } = defaultDelegationReviewer({
    ...ctx,
    delegationSlot: ctx.delegationSlot ?? resolved.slot,
    delegationModel: ctx.delegationModel ?? resolved.model,
  });
  const regular = resolved.review_mode === 'regular';
  const review = async (trigger, out = null, details = null) => {
    if (trigger !== ADVISOR_TRIGGERS.BEFORE_CHANGING_APPROACH && seen.has(trigger)) return;
    seen.add(trigger);
    const result = await consultAdvisor({
      trigger,
      conversation: conversationFor(raw, ctx, out, details),
      mainModel: mainBefore,
      reviewer,
      effort: resolved.effort,
      context: resolved.context,
      timeoutMs: resolved.timeout_ms,
    });
    reviews.push(result);
    // RANKED CHANGE #6: the verdict is not only recorded - it is RETURNED, so
    // the resident can feed it back into the main model context (D224 gap).
    if (!result || result.ok !== true || !result.verdict) return null;
    return 'verdict: ' + String(result.verdict);
  };

  // REGULAR: the harness consults at the checkpoints. WHEN_ASKED: only the main
  // model's own request (onDelegationTrigger) reaches the advisor.
  if (regular) await review(ADVISOR_TRIGGERS.BEFORE_ACTING);
  let out;
  try {
    out = await run({
      ...ctx,
      onDelegationTrigger: async (trigger, details) => review(trigger, null, details),
    });
  } catch (error) {
    if (regular) await review(ADVISOR_TRIGGERS.STUCK, null, { error: String(error?.message ?? error) });
    throw error;
  }
  if (regular) {
    if (out?.failure || out?.data?.failure) await review(ADVISOR_TRIGGERS.STUCK, out);
    else await review(ADVISOR_TRIGGERS.WORK_BELIEVED_DONE, out);
  }
  return {
    ...out,
    delegation: {
      schema: DELEGATION_TURN_SCHEMA,
      mode,
      main_model: mainBefore,
      main_model_unchanged: mainModelFor(ctx) === mainBefore,
      reviewer: reviewerKind,
      review_mode: resolved.review_mode,
      timeout_ms: resolved.timeout_ms,
      scope: resolved.scope,
      settings_source: resolved.source,
      reviews,
    },
  };
}

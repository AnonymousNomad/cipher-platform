// THE ADVISOR.
//
// A second model reviews the WHOLE conversation at four moments: before acting,
// when stuck, before changing approach, and when the work is believed done.
//
// Three laws:
//
//   1. THE MAIN MODEL IS NEVER SWITCHED. The advisor exists so the cache
//      survives: a review that swaps the working model would cost a full
//      re-prefill on every consultation, which is the thing this avoids.
//   2. THE ADVISOR SEES THE WHOLE CONVERSATION. A projection is not a review.
//      If the reviewer cannot see everything, it is a second opinion about a
//      summary.
//   3. THE ADVISOR HAS ITS OWN EFFORT AND ITS OWN CONTEXT. Borrowing the main
//      model's settings would make the review a mirror of the work it reviews.
//
// This module never calls a model itself: the reviewer is injected, so the
// caller decides which model answers and the review stays testable.

export const ADVISOR_SCHEMA = 'cipher-harness-advisor/1';

export const ADVISOR_TRIGGERS = Object.freeze({
  BEFORE_ACTING: 'before_acting',
  STUCK: 'stuck',
  BEFORE_CHANGING_APPROACH: 'before_changing_approach',
  WORK_BELIEVED_DONE: 'work_believed_done',
});

const VALID = new Set(Object.values(ADVISOR_TRIGGERS));

/**
 * Consult the advisor.
 *
 * `reviewer` receives the whole conversation and must return
 * `{ verdict, notes }`. A reviewer that throws, or returns nothing, produces a
 * REFUSAL - never a silent pass. Work that asked for a review does not proceed
 * as though it received one.
 */
export async function consultAdvisor({
  trigger,
  conversation,
  mainModel = null,
  reviewer = null,
  effort = null,
  context = null,
  now = () => new Date().toISOString(),
} = {}) {
  if (!VALID.has(trigger)) {
    return { schema: ADVISOR_SCHEMA, ok: false, reason: 'ADVISOR_TRIGGER_UNKNOWN', trigger: trigger ?? null, verdict: null, receipt: null };
  }
  if (typeof reviewer !== 'function') {
    return { schema: ADVISOR_SCHEMA, ok: false, reason: 'ADVISOR_REVIEWER_REQUIRED', trigger, verdict: null, receipt: null };
  }
  // A review of nothing is not a review. An empty conversation is refused
  // rather than reviewed, so a caller cannot get a verdict by forgetting to
  // pass the conversation it wanted reviewed.
  if (!Array.isArray(conversation) || conversation.length === 0) {
    return { schema: ADVISOR_SCHEMA, ok: false, reason: 'ADVISOR_CONVERSATION_REQUIRED', trigger, verdict: null, receipt: null };
  }

  // The advisor's own settings. They are never defaulted from the main model.
  const request = {
    schema: ADVISOR_SCHEMA,
    trigger,
    main_model: mainModel,
    reviewer: { effort, context },
    // THE WHOLE CONVERSATION, in order, unprojected.
    conversation: conversation.map((item) => ({ ...item })),
    conversation_items: conversation.length,
  };

  let answer = null;
  let error = null;
  try {
    answer = await reviewer(request);
  } catch (err) {
    error = String(err && err.message ? err.message : err);
  }

  if (error || !answer || typeof answer.verdict !== 'string' || !answer.verdict) {
    return {
      schema: ADVISOR_SCHEMA,
      ok: false,
      reason: error ? 'ADVISOR_REVIEW_FAILED' : 'ADVISOR_VERDICT_MISSING',
      error,
      trigger,
      verdict: null,
      // The main model is reported unchanged even on a refusal.
      main_model: mainModel,
      receipt: null,
    };
  }

  return {
    schema: ADVISOR_SCHEMA,
    ok: true,
    reason: null,
    trigger,
    verdict: answer.verdict,
    notes: answer.notes ?? null,
    // THE MAIN MODEL IS UNCHANGED. This is the property the whole mechanism
    // exists to protect.
    main_model: mainModel,
    reviewer: { effort, context },
    conversation_items: conversation.length,
    delegation: answer.delegation ?? null,
    receipt: {
      kind: 'ADVISOR_REVIEW',
      at: now(),
      trigger,
      main_model: mainModel,
      reviewer_effort: effort,
      reviewer_context: context,
      verdict: answer.verdict,
      conversation_items: conversation.length,
      delegation: answer.delegation ?? null,
    },
  };
}

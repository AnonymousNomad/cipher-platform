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
//   3. THE ADVISOR'S EFFORT AND CONTEXT ARE EXPLICIT OR REPORTED NOT_SET. When
//      a caller configures them they travel in the reviewer request; when it
//      does not, the request and receipt say NOT_SET. They are never defaulted
//      from the main model, and no capability is claimed that a reviewer does
//      not implement.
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
  timeoutMs = null,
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

  // The advisor's own settings. They are never defaulted from the main model;
  // unconfigured values are reported as NOT_SET rather than claimed as applied.
  const effortValue = effort === null || effort === undefined ? 'NOT_SET' : effort;
  const contextValue = context === null || context === undefined ? 'NOT_SET' : context;
  const request = {
    schema: ADVISOR_SCHEMA,
    trigger,
    main_model: mainModel,
    reviewer: { effort: effortValue, context: contextValue },
    // THE WHOLE CONVERSATION, in order, unprojected.
    conversation: conversation.map((item) => ({ ...item })),
    conversation_items: conversation.length,
  };

  let answer = null;
  let error = null;
  let timedOut = false;
  try {
    const call = Promise.resolve().then(() => reviewer(request));
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      let timer = null;
      const guard = new Promise((resolve) => {
        timer = setTimeout(() => resolve({ __advisor_timeout: true }), timeoutMs);
        if (timer && typeof timer.unref === 'function') timer.unref();
      });
      const raced = await Promise.race([call, guard]);
      if (timer) clearTimeout(timer);
      if (raced && raced.__advisor_timeout === true) timedOut = true;
      else answer = raced;
      // A consultation that answers late never becomes a second verdict, and
      // its failure never becomes an unhandled rejection.
      call.then(() => {}, () => {});
    } else {
      answer = await call;
    }
  } catch (err) {
    error = String(err && err.message ? err.message : err);
  }

  // A CONSULTATION THAT DID NOT ANSWER IN TIME IS SKIPPED, NEVER PASSED. The
  // main model continues on its own judgement and the record says what happened.
  if (timedOut) {
    return {
      schema: ADVISOR_SCHEMA,
      ok: false,
      reason: 'ADVISOR_TIMEOUT_SKIPPED',
      error: null,
      trigger,
      verdict: null,
      main_model: mainModel,
      reviewer: { effort, context, effort_state: effortValue === 'NOT_SET' ? 'NOT_SET' : 'SET', context_state: contextValue === 'NOT_SET' ? 'NOT_SET' : 'SET', fixture: false, model: null },
      fixture: false,
      model: null,
      kind: 'ADVISOR_SKIPPED_TIMEOUT',
      conversation_items: conversation.length,
      delegation: null,
      receipt: {
        kind: 'ADVISOR_SKIPPED_TIMEOUT',
        at: now(),
        trigger,
        main_model: mainModel,
        reviewer_effort: effortValue,
        reviewer_context: contextValue,
        reviewer_model: null,
        fixture: false,
        verdict: null,
        conversation_items: conversation.length,
        timeout_ms: timeoutMs,
        delegation: null,
      },
    };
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

  // A FIXTURE VERDICT IS NOT A MODEL REVIEW. A reviewer that declares itself a
  // fixture is tagged fixture / NO_MODEL in the record and its receipt kind is
  // never ADVISOR_REVIEW.
  const fixture = answer.fixture === true
    || (answer.notes !== null && typeof answer.notes === 'object' && answer.notes.fixture === true);
  const reviewerModel = fixture ? 'NO_MODEL' : (answer.model ?? null);
  const recordKind = fixture ? 'FIXTURE_VERDICT_NOT_A_MODEL' : 'ADVISOR_REVIEW';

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
    reviewer: { effort, context, effort_state: effortValue === 'NOT_SET' ? 'NOT_SET' : 'SET', context_state: contextValue === 'NOT_SET' ? 'NOT_SET' : 'SET', fixture, model: reviewerModel },
    fixture,
    model: reviewerModel,
    kind: recordKind,
    conversation_items: conversation.length,
    delegation: answer.delegation ?? null,
    receipt: {
      kind: recordKind,
      at: now(),
      trigger,
      main_model: mainModel,
      reviewer_effort: effortValue,
      reviewer_context: contextValue,
      reviewer_model: reviewerModel,
      fixture,
      verdict: answer.verdict,
      conversation_items: conversation.length,
      delegation: answer.delegation ?? null,
    },
  };
}

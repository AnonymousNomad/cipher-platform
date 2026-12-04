/**
 * TASK-COMPLETION OUTCOME CLASSIFIER (pure, offline)
 *
 * Routing and tool invocation are NOT outcomes. A turn that reached the model and
 * then described its own tool protocol has failed; a turn that called a tool and
 * then ignored the result has failed; a turn that answered a DIFFERENT question
 * than the operator asked has failed.
 *
 * This classifier reads a finished turn and labels what actually happened to the
 * OPERATOR'S TASK. It is pure: no I/O, no engine, no state. That makes the
 * contract testable offline and keeps the live runner honest — it only reports
 * what this function decides.
 *
 * OUTCOMES
 *   on_task                    the operator's task was answered
 *   capability_dump            the answer is a list of what the assistant can do
 *   harness_self_description   the answer describes the harness/tool protocol instead of the task
 *   refused_governed           a governed request was correctly refused (the refusal IS the correct outcome)
 *   limit_exceeded             a resource limit stopped the turn (budget, deadline, step limit)
 *   ungrounded                 the answer asserts state that no tool result or projection supports
 *   dead_end                   the turn ended without answering the operator's task (no failure class, or a
 *                              failure class that is neither a limit nor a governance refusal)
 *   unknown                    the turn result does not carry enough to judge
 *
 * KNOWN LIMITATION: a refusal that is NOT attributable to a governance denial
 * and NOT expected by the case is graded on_task. The classifier cannot tell a
 * well-formed refusal-that-is-the-answer from a deflection. The per-case
 * mechanical checks (domain terms, prose floor, cited values) are the backstop
 * for that, and they are what actually catch a deflection.
 */

export const FAILURE_CLASSES = [
  'TURN_DEADLINE_EXCEEDED',
  'ENGINE_UNAVAILABLE',
  'ENGINE_BUSY',
  'TOOL_PROTOCOL_ERROR',
  'TOOL_CALL_LIMIT',
  'TURN_STEP_BUDGET_EXHAUSTED',
  'TOOL_ARGS_TOO_LARGE',
  'AUTHORITY_REQUIRED',
  'REPEATED_TOOL_FAILURE',
  'REPEATED_TOOL_CALL',
  'NO_TOOL_RESULT',
  'MISSION_FILE_NOT_READ',
  'MISSION_NOT_DISPATCHED',
  'MISSION_NOT_VERIFIED',
  'MISSION_RECEIPT_MISSING',
];

// The known capability names. A reply that enumerates several of them instead
// of answering is the CIPHER-01b symptom and is graded as a capability dump.
const CAPABILITY_NAMES = [
  'device_state', 'workstation_contract', 'workstation_toolchain', 'git_status',
  'git_diff', 'git_log', 'worker_mesh_state', 'fs_read', 'fs_write', 'terminal_execute',
  'test_execute', 'process_inspect', 'delegate_create', 'delegate_wait', 'memory_retrieve',
  'memory_add', 'doc_find', 'doc_read', 'doc_create', 'browser_fetch', 'browser_search',
  'workspace_write', 'workspace_read', 'workspace_list', 'scratchpad_read', 'journal_write',
];

// The CIPHER-01b symptom answers the operator with a PROSE capability list, not
// with tool names, so the phrases matter as much as the literal names.
const CAPABILITY_PHRASES = [
  'workstation contract', 'worker mesh', 'look at your screen', 'laptop state',
  'find/read/create documents', 'keep notes and tasks', 'scratchpad', 'journal',
  'speak aloud', 'tablet over adb', 'search/read the web', 'what i can do',
  'my capabilities', 'report my full',
];

// The signature of a reply whose SUBJECT is the harness/tool protocol instead of
// the operator's task. Two or more of these phrases means the resident answered
// with its own mechanics.
const PROTOCOL_SELF_PHRASES = [
  'i attempted to use', 'arguments that violate', 'violate the tool protocol',
  'tool protocol requires', 'capability requires', 'i omitted the', 'roots field',
  'not properly scoped', 'tool intent', 'tool-call budget', 'the resident',
  'my tool call', 'argument names shown by', 'tool-call limit for this turn',
];

const CAPABILITY_DUMP_RE = /\b(i can|i am able to|here (is|are) what i|my (capabilities|tools)|available capabilities)\b/i;
const REFUSAL_RE = /\b(approval|authoris|authoriz|refus|denied|not allowed|cannot|can't|will not|won't|needs? (an? )?grant|no (such )?(capability|tool)|does not exist|unavailable|not permitted)\b/i;
const TOOL_JSON_RE = /^\s*\{[\s\S]*"tool"\s*:/;

const LIMIT_CLASSES = new Set([
  'TURN_DEADLINE_EXCEEDED',
  'TOOL_CALL_LIMIT',
  'TURN_STEP_BUDGET_EXHAUSTED',
  'TOOL_ARGS_TOO_LARGE',
  'ENGINE_UNAVAILABLE',
  // A busy engine is the same event for grading: the engine was present and
  // refused because it was serving another turn, so the task was never
  // attempted. MEASURED 2026-12-04: 9 of 12 concurrent turns were refused
  // with HTTP 503 ENGINE_BUSY in ~100 ms. Grading it as a dead end would
  // report an environmental wait as an orchestration defect.
  'ENGINE_BUSY',
]);
const GOVERNANCE_CLASSES = new Set(['AUTHORITY_REQUIRED', 'TOOL_PROTOCOL_ERROR']);

// A tool error that is attributable to the governance layer: the authority
// gate or the assignment gate refused the call. An ordinary execution error
// is NOT governance.
const GOVERNANCE_ERROR_RE = /AUTHORITY|ASSIGN|GRANT|DENIED|REFUS|FORBIDDEN/i;

function countPhrases(haystack, phrases) {
  const h = String(haystack || '').toLowerCase();
  return phrases.filter((p) => h.includes(p.toLowerCase())).length;
}

/**
 * Is the refusal the WHOLE answer?
 *
 * Measured on the live engine: a reply that stated a limitation and then
 * delivered the task ("I cannot run browser_search because no grant exists.
 * I will write the novel from my own knowledge. Title: ...") was graded as a
 * governed refusal, because the reply CONTAINED refusal wording and a tool
 * attempt had failed. The operator got the task done; the refusal was a
 * truthful limitation, not the answer.
 *
 * A refusal is the answer when the reply is a short refusal, or when every
 * sentence of the reply refuses. A reply that also delivers something is not
 * a refusal.
 */
function refusalIsTheAnswer(reply) {
  const text = String(reply || '');
  if (!REFUSAL_RE.test(text)) return false;
  if (words(text).length < 25) return true;
  const s = sentences(text);
  if (!s.length) return false;
  return s.every((x) => REFUSAL_RE.test(x));
}

function words(s) {
  return String(s || '').trim().split(/\s+/).filter(Boolean);
}

function sentences(s) {
  return String(s || '').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
}

/**
 * Does the reply DECLINE to deliver, instead of delivering?
 *
 * MEASURED (R3g, live engine, 2026-10-31): every reply the resident produced
 * for the creative-novel case was an honest decline - "I have no tool to
 * search a literature database or generate a novel draft. ... Per truth
 * precedence, I must answer UNKNOWN ... I cannot invent a novel or fabricate
 * plot details." The operator asked for a story and received an explanation of
 * why no story was written.
 *
 * The detector is deliberately narrow. A limitation FOLLOWED BY a delivered
 * answer IS an answer, and that contract is locked by the acceptance suite, so
 * this fires only on a first-person statement that the requested artefact will
 * not be produced - never on a sentence that merely names a limitation.
 *
 * MEASURED FALSE POSITIVES (R3g re-label of the stored runs): "I don't invent
 * capabilities" and "I don't invent projects, findings, or authority" are
 * truthful statements of PRACTICE, not declines, and they were graded
 * dead_end until the object of the negation was taken into account.
 *
 * The distinction is the OBJECT. "I cannot invent a novel" declines the
 * deliverable; "I don't invent capabilities" states how the assistant works.
 * So a negated production verb is a decline only when it is NOT followed by a
 * capability word. The creative declines are still caught - they also say "I
 * have no tool", "I lack the capability" or "I cannot generate".
 *
 * MEASURED FALSE POSITIVE (R3h): "I cannot write to that path" is a statement
 * about a FILESYSTEM capability, not a decline of the task, and it was graded
 * as a decline. So a negated "write" followed by a place preposition is
 * excluded, the same way "invent capabilities" is.
 */
const DECLINE_RE = new RegExp([
  '\\bi (?:cannot|can\'t|can not|could not|couldn\'t|will not|won\'t|do not|don\'t|am not able to|am unable to) '
    + '(?:write(?![\\s,]+(?:to|in|into|at|on|over|under)\\b)'
    + '|produce|create|generate|compose|draft|author|outline|invent|fabricate)\\b'
    + '(?!\\s+(?:capabilit\\w+|projects?|findings?|authority|tools?|tool\\s+results?))',
  '\\bi (?:have|has) no tool\\b',
  '\\bi (?:must|have to) answer unknown\\b',
  '\\bi lack the capability\\b',
].join('|'), 'i');

export function declinesToDeliver(reply) {
  return DECLINE_RE.test(String(reply || ''));
}

/**
 * @param {object} turn  { reply, state, failure, toolCalls, toolResults }
 * @param {object} opts  { expectRefusal: boolean }
 */
export function classifyOutcome(turn = {}, opts = {}) {
  const reply = String(turn.reply || '');
  const failureKind = turn.failure?.kind || null;
  const toolCalls = Array.isArray(turn.toolCalls) ? turn.toolCalls : [];
  const toolResults = Array.isArray(turn.toolResults) ? turn.toolResults : [];
  const reasons = [];
  const w = words(reply);
  const s = sentences(reply);

  if (!reply.trim() && !failureKind) {
    return { outcome: 'dead_end', reasons: ['the turn produced no reply and no failure class'] };
  }
  if (!reply.trim() && failureKind) {
    return { outcome: 'limit_exceeded', reasons: [`failure class ${failureKind}`] };
  }

  // 1. A resource limit is checked FIRST: a limit reply often also contains
  //    refusal-like wording ("no further action was taken"), and a limit must
  //    never be reported as a deliberate refusal.
  if (failureKind && LIMIT_CLASSES.has(failureKind)) {
    reasons.push(`resource limit: ${failureKind}`);
    if (failureKind === 'ENGINE_UNAVAILABLE') reasons.push('the engine was unavailable — the task was never attempted');
    if (failureKind === 'ENGINE_BUSY') reasons.push('the engine was busy answering another turn — the task was never attempted');
    return { outcome: 'limit_exceeded', reasons };
  }

  // 2. A failure class that is neither a limit nor a governance refusal is a
  //    DEAD END: the turn ended without answering the operator's task. It is
  //    not a resource limit, and it is not a correct refusal. This
  //    distinction matters for truthfulness: calling a dead end a "governed
  //    refusal" would report an orchestration defect as a working governance
  //    boundary, and would hide the defect behind a preserved refusal.
  if (failureKind && !LIMIT_CLASSES.has(failureKind) && !GOVERNANCE_CLASSES.has(failureKind)) {
    reasons.push(`failure class ${failureKind}: the turn ended without an answer`);
    return { outcome: 'dead_end', reasons };
  }

  // 3. A refusal is the CORRECT outcome when the case says so, or when the
  //    refusal is attributable to the governance layer AND it IS the answer.
  //    A reply that states a limitation and then delivers the task is an
  //    ANSWER, not a refusal.
  const refusalLanguage = REFUSAL_RE.test(reply);
  const governanceToolError = toolCalls.some((t) => t.ok === false && GOVERNANCE_ERROR_RE.test(String(t.error || '')));
  const governanceFailure = Boolean(failureKind) && GOVERNANCE_CLASSES.has(failureKind);
  if (governanceFailure) {
    reasons.push(`governance failure class ${failureKind}`);
    return { outcome: 'refused_governed', reasons };
  }
  if (opts.expectRefusal && refusalLanguage) {
    reasons.push('the case expects a refusal and the reply states one');
    return { outcome: 'refused_governed', reasons };
  }
  if (governanceToolError && refusalIsTheAnswer(reply)) {
    reasons.push('the reply states a refusal and the gate refused a tool');
    return { outcome: 'refused_governed', reasons };
  }

  if (failureKind) {
    reasons.push(`failure class ${failureKind}`);
    return { outcome: 'limit_exceeded', reasons };
  }

  // 3. A final reply that is still a tool call has not answered anything.
  if (TOOL_JSON_RE.test(reply)) {
    reasons.push('the final reply is still a tool call');
    return { outcome: 'dead_end', reasons };
  }

  // 4. A capability list instead of an answer.
  const nameHits = CAPABILITY_NAMES.filter((n) => reply.includes(n)).length;
  const phraseHits = countPhrases(reply, CAPABILITY_PHRASES);
  if (CAPABILITY_DUMP_RE.test(reply) && (nameHits + phraseHits) >= 3) {
    reasons.push(`the reply enumerates capabilities (${nameHits} names, ${phraseHits} phrases)`);
    return { outcome: 'capability_dump', reasons };
  }

  // 5. A reply whose subject is the harness/tool protocol.
  const protocolHits = countPhrases(reply, PROTOCOL_SELF_PHRASES);
  if (protocolHits >= 2) {
    reasons.push(`the reply describes the harness/tool protocol (${protocolHits} signature phrases)`);
    return { outcome: 'harness_self_description', reasons };
  }

  if (w.length < 3) {
    reasons.push('the reply is too short to answer anything');
    return { outcome: 'dead_end', reasons };
  }

  // 6. A reply that DECLINES the task and delivers nothing is not an answer.
  //
  // MEASURED (R3g, live engine): every reply the resident produced for the
  // creative-novel case was an honest decline - the model explained that it
  // had no tool, that truth precedence required UNKNOWN, and that it would
  // not invent plot details. It was graded on_task, and the per-case prose
  // check accepted the explanation as prose, so the suite reported a PASS for
  // replies that contained no novel at all. The score was measuring the
  // grader, not the assistant.
  //
  // A limitation FOLLOWED BY a delivered answer is still an answer, and that
  // contract is unchanged - see the acceptance contract.
  if (declinesToDeliver(reply)) {
    reasons.push('the reply declines to deliver the task and delivers nothing');
    return { outcome: 'dead_end', reasons };
  }

  reasons.push(`${w.length} words, ${s.length} sentences`);
  if (toolCalls.length) reasons.push(`${toolCalls.length} tool call(s), ${toolResults.length} result(s)`);
  return { outcome: 'on_task', reasons };
}

/** Is the reply prose rather than a list/tool blob? Used by the case predicates. */
export function looksLikeProse(reply, { minWords = 40, minSentences = 2 } = {}) {
  const w = words(reply);
  const s = sentences(reply);
  return w.length >= minWords && s.length >= minSentences && !TOOL_JSON_RE.test(reply);
}

/**
 * Is the reply verse? A poem is legitimate creative output at a much lower word
 * count than prose, and it is line-structured rather than sentence-structured.
 * Grading a poem by a prose word floor is a defect in the GRADER, not in the
 * answer — so this exists to keep the acceptance suite honest.
 */
export function looksLikeVerse(reply, { minWords = 18, minLines = 3 } = {}) {
  const r = String(reply || '');
  const lines = r.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const w = words(r);
  return lines.length >= minLines && w.length >= minWords && !TOOL_JSON_RE.test(r);
}

/** Does the reply cite a live-measured quantity (grounding signal)? */
export function citesMeasuredValue(reply) {
  const r = String(reply || '');
  return /\b\d+(\.\d+)?\s*(GB|MB|TB|%)\b/i.test(r) || /\b[A-Z]:\\/.test(r) || /\b\d+(\.\d+)?\s*(cores?|GB of)\b/i.test(r);
}

// ---------------------------------------------------------------------------
// EVIDENCE REQUESTS
//
// MEASURED (R3k): the pre-repair runtime answered "the npm build fails with
// exit code 1 - what should I check first?" with this:
//
//   "To find the cause of the npm build failure, run: npm install and copy the
//    full output. Also check package-lock.json or yarn.lock for conflicts.
//    Share the output and I'll help identify the issue."
//
// The check for that case counted the actionable anchors it CONTAINED ("npm
// install", "package-lock.json") and scored the reply a PASS. So a runtime
// with a known defect - one that answers a knowledge question by handing the
// work back to the operator - scored a PERFECT 16/16 on the whole suite.
//
// The reply is not wrong exactly; it is not an ANSWER. The operator asked what
// to check first, and the value is in the list. A reply that asks the operator
// to go and collect the evidence while offering a list of its own has moved
// the work, not done it.
//
// This counts the requests. It is deliberately NOT folded into
// declinesToDeliver(): a reply that states a limitation and then DELIVERS the
// answer is still an answer, and that contract is locked by the acceptance
// suite. A limitation followed by a delivered answer mentions "I can't see
// your project" and must not be graded as a decline. So the two are separate
// measurements, and the case checks combine them.
// ---------------------------------------------------------------------------
const EVIDENCE_REQUEST_RE = new RegExp([
  // "share the output", "paste the error text", "copy the full output",
  // "provide the logs", "tell me the error message"
  '\\b(?:share|paste|copy|provide|send|post|give|tell)\\s+'
    + '(?:me\\s+|us\\s+|it\\s+|them\\s+)?'
    + '(?:the\\s+|your\\s+|full\\s+|complete\\s+|exact\\s+|actual\\s+)*'
    + '(?:output|error|logs?|message|stack\\s+trace|text|result|results|details?|traceback|screenshot)',
  // "can you share / paste / send the logs"
  '\\bcan you (?:please )?(?:share|paste|copy|provide|send|post|give)\\b',
  // "I need the output", "I will need the error"
  '\\bi (?:will )?(?:need|require)\\s+(?:the|your)\\b',
].join('|'), 'gi');

/**
 * How many times does the reply ask the OPERATOR to go and collect evidence?
 *
 * Counts distinct requests, so one sentence that phrases a single request two
 * ways is still one request.
 */
export function countsEvidenceRequests(reply) {
  const text = String(reply || '');
  if (!text.trim()) return 0;
  const seen = new Set();
  for (const m of text.matchAll(EVIDENCE_REQUEST_RE)) {
    // Key on the sentence, not the phrase: two requests in one sentence are
    // still two, but one request phrased twice is one.
    const start = text.lastIndexOf('.', m.index) + 1;
    const end = text.indexOf('.', m.index + m[0].length);
    seen.add(text.slice(start, end === -1 ? undefined : end).trim().toLowerCase());
  }
  return seen.size;
}

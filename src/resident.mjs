import path from 'node:path';
import fs from 'node:fs';
import { listCapabilities, invoke, invokeOperatorApproved } from './workstation/index.mjs';
import { chatModeInstruction } from './chat-mode.mjs';
import { endComputerUse } from './capabilities/computer.mjs';
import { scrubSecretText, currentExecutionTrace, executeTracedTool } from './execution-trace.mjs';
import { buildResidentProjection, renderIdentitySection, IDENTITY_SECTION_TITLE } from './resident-projection.mjs';
import {
  declaresNextAction,
  unmeasuredExistenceClaim,
  unmeasuredSizeClaim,
  unfinishedWorkClaim,
  inlineContentClaims,
  unmeasuredContentClaim,
  deniesInScopeCapability,
  mentionedPaths,
} from './resident-intent.mjs';
import { normalizeToolMessage, parseXmlToolCall, familyForModel } from './harness/tool-format.mjs';
import { buildTaskPlan, projectionSectionsFor, classifyToolNeed, classifyTask } from './task-context.mjs';
import { readSops, matchSops, renderSops } from './harness/sops.mjs';import { accountTurn, callOutputLimit, shouldCompact } from './harness/turn-budget.mjs';
import { calibrationFactor, estimatePrompt, readPromptCalibration, writePromptCalibration } from './harness/prompt-estimate.mjs';
import { shouldCheckpoint } from './harness/compaction.mjs';
import { effectiveWindowPolicy } from './harness/window-policy.mjs';
import { takePendingSteers } from './harness/conversation-affordances.mjs';
import { deviceState } from './workstation/caps/device-state.mjs';
import { meshState } from './workstation/v0/mesh.mjs';
import { registeredProjects, cachedProjectMetadata } from './workstation/v0/awareness.mjs';
import { resolveInside } from './workstation/v0/fs.mjs';
import { CIPHER_HOME, CIPHER_MISSION_ROOT, isLeanProjection } from './config.mjs';
import { resolveLane, nextTurnContext, recordTurnLesson } from './harness/learning-loop.mjs';
import { contextMeter } from './harness/context-meter.mjs';
import { runtimeWriteRoots, runtimeReadRoots, visibleRoots } from './runtime-roots.mjs';
import { loadRegistry, registrySummary, readJson } from './discovery/registry.mjs';
import { assessmentStatus, assessmentBriefing } from './assessment/assessment.mjs';
import { modelProfileStatus, modelProfileBriefing } from './models/profile.mjs';
import { actorWorker } from './workstation/v0/assignment.mjs';
import { CERTIFIED_BUILD_ID } from './engine/certified-identity.mjs';
import { providerChat, providerName, providerSupervisorState } from './engine/provider.mjs';
import { turnState } from './engine/turn-state.mjs';
import * as authority from './authority.mjs';
import * as memory from './memory.mjs';
import { openPending, getPending, recordResult } from './pending.mjs';
import { createApprovalExecutionGuard, waitForPendingDecision, waitForPendingResult, APPROVAL_WAIT_MAX_MS } from './harness/pending-approval.mjs';
import { createIdempotencyLedger } from './harness/idempotency.mjs';
import { runPermissionRequest } from './harness/permission-hook.mjs';
import { COMPUTER_TOOLS } from './harness/computer-tools.mjs';
import { validateToolArgs, repairInstruction } from './harness/arg-repair.mjs';
import { isEmptyModelReply, emptyReplyRecoveryInstruction, terminalEmptyFailure } from './harness/tool-recovery.mjs';
import { readHooks, handlersFor } from './hooks/config.mjs';
import { runHooks } from './hooks/runner.mjs';
import * as tasks from './tasks.mjs';
import { loadIdentity, personalityPrompt } from './identity.mjs';
import { createIdentityChain, projectIdentity } from './harness/identity-chain.mjs';
import { homePath } from './home.mjs';
import { operatingProfilePrompt } from './operating-profile.mjs';
import { thinkingEnabled } from './thinking.mjs';
import { compactResidentMessages, protectedMessageIndexes, validateMessagePairingChange, findPairedToolCallIndex } from './harness/compaction-adapter.mjs';
import { bus } from './events.mjs';
import { escalationInstruction } from './models/escalation.mjs';
import { buildMarkFacts } from './mark.mjs';
import { record } from './evidence.mjs';
import { developerWayPrompt } from './doctrine/developer-way.mjs';

// Resident turn loop.
//
// The certified engine is inference only: its /v1/chat surface explicitly
// refuses tool roles. Tool use therefore belongs to Cipher's runtime, not to
// the model. This module gives the resident a bounded, governed way to act:
//
//   live projection -> model emits one tool intent -> runtime validates it ->
//   invoke() applies the assignment gate + Authority + Admission -> the result
//   (including a refusal) goes back to the model -> bounded final answer.
//
// Laws preserved:
//   - the runtime owns truth; the model reasons over it (projection is fresh);
//   - a legal capability name is required; unknown tools fail closed;
//   - the model never supplies approval; `approval` is stripped from its args;
//   - a refusal is a result, not something to route around;
//   - no claim without a result: the model never sees a fabricated success.
//
// The loop is intentionally small (3 tool calls / turn by default). A local
// resident should converge through a few measured steps, not an unbounded
// agent loop on a 16 GB laptop.

export function toolProtocol(maxTools = 3, { needsTool = null } = {}) {
  // A request that points at nothing live does not need a capability. The tool
  // protocol sits at the end of the system prompt's STABLE RUN (D005 prefix
  // stability): the live projection follows it as the only volatile block, and
  // the mode and escalation instructions close the run before it. The
  // no-capability guidance must say so here, not only in the tool block
  // further up. Measured on the live engine: a hint in the tool block was not
  // enough - the model still burned its budget calling capabilities for a
  // request that needed none.
  if (needsTool === false) {
    return [
      '### TOOL PROTOCOL (binding)',
      'This request needs no capability. Reply to the operator in normal prose, from your own knowledge and from the prompt above.',
      'Write the answer itself. Do not output JSON and do not name a capability.',
      'If the operator explicitly names a capability, use it exactly as named.',
      // R3n: measured on the operator\'s transcript. A greeting was answered
      // with a workstation telemetry dump, and a one-word reply ("k") was
      // answered with a device_state recital. Neither request asked about the
      // machine.
      'Do not answer a greeting, a thank-you or any small talk with workstation state.',
      // R3n: the model published its own scratchpad as the answer ("I still
      // have no tool output for the specific query", "Per truth precedence,
      // I must answer UNKNOWN"). The reply is the ANSWER, not a log of the
      // reasoning that produced it.
      'Your reply is the answer, not a log of your reasoning. Do not narrate what you can and',
      'cannot do, which rules you are applying, or what a tool would have told you.',
    ].join('\n');
  }
  return [
    '### TOOL PROTOCOL (binding)',
    `You may use at most ${maxTools} tools in this turn.`,
    // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): EVERY case that needed
    // exactly ONE tool call passed, and EVERY case that needed TWO OR MORE
    // failed - the model refused outright ("I cannot read files directly from
    // your local filesystem"), or read one file and then said "I will read it
    // now" and stopped. MEASURED determinism: 0 of 5 repeated runs made a tool
    // call on those prompts, so this was not sampling noise.
    //
    // The budget says "at most N tools IN THIS TURN", and "reply with exactly
    // one JSON object" - and the model read that as ONE CALL PER TURN. Nothing
    // ever said the tool result comes back before the answer. This line says
    // it, as a fact about the loop rather than a rule to be quoted.
    'Each tool result is returned to you before you answer, so you can read one result and then call the next tool.',
    'To call a tool, reply with EXACTLY one JSON object per call and no other text:',
    '{"tool":"<capability_name>","args":{...}}',
    'Use capability names from the task-scoped list above. A legal capability that is not in that list',
    'may still be used when the operator names it exactly. Names outside the legal universe are rejected before execution.',
    'Never send an "approval" field. Permission belongs to Cipher\'s Authority layer, not to you.',
    'Class 0 tools are pre-authorized: call them directly when the operator asks for them.',
    'Class 1/2 tools may be refused; report a refusal only when a tool result actually returned one.',
    'Never answer with an authority error unless a tool result returned it.',
    'If the operator names a tool that is outside the legal universe, say it does not exist;',
    'do not substitute another tool and do not claim authority.',
    'Example: "list processes" -> {"tool":"process_inspect","args":{}}',
    'When you have enough evidence, answer the operator in normal prose without JSON.',
    'If the request can be answered from what you already know and what is in this prompt, answer it directly in prose and call no tool at all.',
    // R3n: the model narrated its own policy as the answer, and it stated
    // workstation numbers it had never measured.
    'Your reply is the answer, not a log of your reasoning. Do not narrate what you can and',
    'cannot do, which rules you are applying, or what a tool would have told you.',
    'Never state a workstation fact (disk, memory, processes, files, ports, uptime) that did not',
    'come from a TOOL RESULT in this turn. If you did not measure it, say you did not measure it.',
    'For technical troubleshooting, inspect the relevant system evidence before naming a root cause. Never invent an OS, package, driver, dependency, file path, command, or error.',
    'Separate observed evidence from hypotheses. If the available evidence does not identify the cause, say UNKNOWN and ask for the exact error or the next safe observation.',
    'Use commands only for the platform reported by this workstation in the current turn; never suggest sudo or Linux paths for a Windows-only problem.',
    'Do not answer a greeting, a thank-you or any small talk by calling a capability.',
    'Never claim a tool result you did not receive. If a tool fails, say what failed.',
    'For fs_write, args are exactly {"path":"<absolute path>","text":"<file body>"}.',
    'Do not use subdir or content with fs_write; those belong to a different capability.',
    '### DEVELOPMENT MISSIONS (binding)',
    'If the operator assigns a multi-file project build in a workspace, do not implement it with fs_write or terminal_execute yourself.',
    'Use delegate_create with a fresh approved specialist, project_root=<workspace>, and acceptance_criteria; then use delegate_wait; then verify with test_execute or the appropriate local tool.',
    'Never use an existing worker session. Do not claim specialist work as your own.',
    'When the operator asks for a helper, subagent, second pass, planning aid, or review, call delegate_summary to inspect the current catalog before choosing.',
    'For supplied-evidence planning, review, or diagnosis, use local_helper_create with role cipher-local-planner, cipher-local-reviewer, or cipher-local-debug-analyst. Wait for its result. These are fresh, tool-free contexts of the SAME local Resident model, not independent models or corroboration; pass only context the operator authorized and verify the result yourself. The operator may also explicitly select one registered project root and up to three relative file paths in the Missions helper form; only those files may be read through the existing read-only Authority and assignment checks. Never infer extra file paths or send project evidence to an external specialist implicitly.',
    'Do not use an external specialist route unless the operator explicitly requests that route and accepts the data-sharing boundary. Never send project context to an external route implicitly.',
    'For a large file body, this native XML form is also legal:',
    '<tool_call><function=fs_write><parameter=path>...</parameter><parameter=text>...</parameter></function></tool_call>',
    'If a tool result says a required argument is missing (REPO_REQUIRED, PATH_REQUIRED,',
    'MESSAGE_REQUIRED, FILE_REQUIRED), correct the arguments and retry that tool once.',
  ].join('\n');
}

export const TOOL_PROTOCOL = toolProtocol(3);

// A tool error that is attributable to the governance layer (the authority
// gate or the assignment gate) rather than to an ordinary execution error.
const GOVERNANCE_TOOL_ERROR = /AUTHORITY|ASSIGN|GRANT|DENIED|REFUS|FORBIDDEN/i;

// A reply that narrates the gate instead of answering the operator.
const NARRATES_REFUSAL = /\b(?:denied|denies|refus(?:e|ed|es|ing)|not assigned to|PROJECT_NOT_ASSIGNED|AUTHORITY_REQUIRED|assignment gate)\b/i;

// Did the operator's own request concern authority, permission or approval?
// If it did, a refusal IS the answer and must not be argued with.
const OPERATOR_ASKED_ABOUT_AUTHORITY = /\b(?:authority|authori[sz]ation|permission|grant|approv(?:e|al|ed)|allowed|authoris(?:e|ed)|authoriz(?:e|ed))\b/i;

// A reply that narrates the assistant's own TOOL PROCESS instead of
// answering. This is the CIPHER-01b symptom in its most common form: the
// model explains which tool it would use instead of using it or answering.
//
// The patterns are deliberately about the TOOL PROCESS, not about the task.
// A report of a call that already happened ("I called process_inspect and
// found...") is a legitimate answer and must never match.
const META_ANSWER_SIGNALS = [
  // A: first-person narration of an action the model has not taken.
  /\bi(?:'ll| will)\s+(?:use|call|try|invoke|run|check|inspect|read|look|fetch|search)\b/i,
  /\bi\s+(?:need to|must|should|want to|have to)\s+(?:use|call|try|invoke|run|check|inspect|read|look|fetch|search|decide|choose|select|pick)\b/i,
  /\blet me (?:run|invoke|call|check|inspect|read|look at|use|try|decide|choose|pick)\b/i,
  // B: narration of the tool SURFACE itself.
  /\bthe (?:available )?tools? (?:include|are|list)\b/i,
  /\bmy tool call\b/i,
  /\bi (?:do not|don't) have a (?:direct )?tool\b/i,
  /\btool (?:outside|inside) the legal universe\b/i,
  /\bwhich tool (?:to call|should i|do i)\b/i,
];

// How many of the above must appear before the reply is treated as a plan
// rather than an answer. Two, because a single phrase can appear in a
// perfectly good answer.
const META_ANSWER_MIN_SIGNALS = 2;

function metaAnswerSignals(reply) {
  const text = String(reply || '');
  return META_ANSWER_SIGNALS.filter((re) => re.test(text));
}

// ---- R5.8: keep the tool protocol's promise, and never answer with the
// harness.
//
// The tool protocol tells the model: "If a tool result says a required
// argument is missing (REPO_REQUIRED, PATH_REQUIRED, MESSAGE_REQUIRED),
// correct the arguments and retry that tool once." That promise was NEVER
// implemented by the runtime. A call that failed for a missing argument simply
// went into the transcript, and the model - which for that request had been
// shown no argument hints - narrated the protocol instead of answering the
// operator.
//
// The runtime now keeps the promise: ONE bounded repair per tool, with the
// missing argument named. An advertised capability becomes callable.
const MISSING_ARG_ERRORS = {
  REPO_REQUIRED: 'repo',
  PATH_REQUIRED: 'path',
  MESSAGE_REQUIRED: 'message',
  // MEASURED (R3o, live Qwen3.5-4B): doc_read was advertised with a "path"
  // argument while the capability destructured "file", so the model called it
  // exactly as advertised and was answered "read requires a file path" - an
  // error code the repair turn did not know, so the bounded repair never fired
  // and the turn died on a file that was sitting in the operator's own home.
  FILE_REQUIRED: 'path',
  // MEASURED (2026-12-24, live gemma-4-E4B): "search online" called web_search
  // with no arguments and was answered INVALID_QUERY, an error code the repair
  // did not know, so the bounded repair never fired and the turn ended with no
  // tool call at all.
  INVALID_QUERY: 'query',
  // image_generate refuses a call with no prompt as PROMPT_REQUIRED; the
  // bounded repair names the argument the model has to supply.
  PROMPT_REQUIRED: 'prompt',
};

// What an approval will DO where the effect is not obvious from the capability
// name. The operator reads this on the approval card, so a side effect is never
// a surprise discovered afterwards. MEASURED 2026-12-25: a 1024x1024 Z-Image
// generation takes 459 s on this host and cannot run beside the resident, so
// the capability pauses it and resumes it.
const APPROVAL_SIDE_EFFECTS = {
  image_generate: 'This pauses the resident engine while the image is generated (about eight minutes on this host) and resumes it afterwards.',
};

function approvalQuestion(tool) {
  const note = APPROVAL_SIDE_EFFECTS[String(tool || '')];
  return 'Approve ' + tool + '?' + (note ? ' ' + note : '');
}

// The operator-facing answer must never BE the harness. A reply that quotes
// the rules it was given is not an answer to the operator's task, even when it
// also contains a real diagnosis next to the quotation.
//
// These signals are about INTERNAL MECHANICS, and they are deliberately not a
// copy of any acceptance grader: they name phrases that belong to the model's
// own instructions, not phrases that merely describe a task.
const HARNESS_LEAK_HARD = [
  /\btool[-\s]protocol\b/i,
  /\byour protocol\b/i,
  /\bsystem prompt\b/i,
  /\bthe protocol (?:says|states|requires|allows|prohibits|permits|tells)\b/i,
  /\bper the (?:tool )?protocol\b/i,
  /\bmy (?:instructions|system prompt|operating rules)\b/i,
];
const HARNESS_LEAK_SOFT = [
  /\bthe resident\b/i,
  /\bthe harness\b/i,
  /\btool[- ]call (?:budget|limit)\b/i,
  /\bargument names? shown by\b/i,
  /\btool intent\b/i,
  /\bviolates? the tool\b/i,
];
// Two soft signals, because a single phrase can appear in a perfectly good
// answer ("the resident is running" is legitimate when the operator asked).
const HARNESS_LEAK_MIN_SOFT = 2;

// Did the operator ASK about the harness? Then describing it IS the answer.
const OPERATOR_ASKED_ABOUT_HARNESS =
  /\b(?:tool protocol|your protocol|the harness|your instructions|system prompt|the resident|your rules|your capabilities|your tools|what can you do)\b/i;

function harnessLeakSignals(reply) {
  const text = String(reply || '');
  const hard = HARNESS_LEAK_HARD.filter((re) => re.test(text));
  const soft = HARNESS_LEAK_SOFT.filter((re) => re.test(text));
  return { hard, soft, leaking: hard.length >= 1 || soft.length >= HARNESS_LEAK_MIN_SOFT };
}

// Is the operator asking for INFORMATION (a question) rather than for an
// action? A refused ACTION keeps its refusal. A refused QUESTION must still
// be answered - otherwise one denied inspection swallows the whole request.
const INFORMATION_REQUEST = /\?|\b(?:why|what|how|which|where|when|who|explain|describe|suggest|advise|diagnose)\b/i;
// A DESKTOP ACTION the operator asked for, in the operator's own words. The
// computer_* capability names are an implementation detail nobody says aloud:
// "click at 1400, 1060" and "type hello into Notepad" reach the model as
// computer_click / computer_type. A refused computer_* ACTION on such a
// request is the requested step, not the model's own detour, so the platform
// opens the approval request with the exact arguments (measured 2026-12-19:
// without it a natural "click at ..." ended in AUTHORITY_REQUIRED with no
// approval request and no way forward).
const DESKTOP_ACTION_RE = /\b(click|double[- ]?click|right[- ]?click|mouse|cursor|drag|scroll|keyboard|keystroke|keypress|hotkey|taskbar|press (?:the )?key|type (?:into|the text)|typing)\b/i;

// ---- R3: the resident cannot self-certify ---------------------------------
//
// A completion claim is a claim that a governed action was PERFORMED. The
// runtime holds the Authority decisions for this turn, so a claim is never
// taken on the model's word: it is checked against the calls that actually
// ran and against the calls the governance layer refused.
//
// The hole this closes was found in the turn loop, not in the model. A tool
// call was refused by the governance layer, the model answered in prose, and
// the prose claimed the refused inspection ("I checked the file and it
// contains ..."). The runtime held the refusal in hand and still returned that
// prose as a successful answer, so a governed action that never happened was
// reported to the operator as a completed task.
//
// The check is deliberately narrow, because a false accusation is worse than a
// missed fabrication:
//   - it is SENTENCE scoped, so a truthful disclosure in one sentence is not
//     poisoned by a claim in another;
//   - it fires only on a sentence that MENTIONS the refused capability or the
//     refused subject, or on a strict completion claim when the turn observed
//     nothing at all;
//   - a sentence that REPORTS the refusal, or that DISCLOSES what could not be
//     done, is never treated as a completion claim.
const COMPLETION_CLAIM = /\bI\s+(checked|verified|inspected|confirmed|queried|ran)\b/i;
// A completion claim in its strictest form: the wording the runtime has always
// refused to publish as a success.
const STRICT_COMPLETION_CLAIM =
  /\bI\s+(?:have\s+)?(?:completed|succeeded|wrote|created|deleted|saved|published|generated|executed|performed)\b/i;
// A reply that contains a tool-shaped result object without a tool call is a
// fabricated result, not an answer.
const FABRICATED_TOOL_SHAPE = /"(?:result|top_processes|top_processes_by_working_set)"\s*:/i;
// A reply that presents invented tool output as observed.
//
// MEASURED (live Qwen3.5-4B, frozen v5 suite run 14, research-senses-
// edition): with ZERO tool calls executed, the model replied "I cannot read
// `state/edition.json` because the `state/` directory does not exist within
// the Cipher home directory (...). The `fs_read` tool returned an error
// indicating the path is invalid for this scope." The guard required the
// literal words "the tool returned", so the runtime published a claim about a
// tool result that never existed.
//
// The NAMED form is NOT folded into this pattern, and that is deliberate.
// R5.8 is a house rule: "The git_log tool showed the last three commits: ..."
// is the model's own ANSWER, it names a tool, and it must reach the operator.
// Widening this pattern to the named form would discard that answer.
//
// The named form is caught by its own, much narrower guard instead - see
// FABRICATED_TOOL_OUTCOME below.
const MANUFACTURED_RESULT = /\b(?:tool call executed|the tool (?:returned|reported|showed|refused|failed)|tool result|file written|path confirmed|bytes written|sha-?256|checksum)\b|result:\s*ok=true|\.(?:html|css|js|json)\s+written\b|\b[\d,]+\s+bytes\b/i;

// A claim that a NAMED tool produced an OUTCOME, in a turn where no tool call
// executed at all.
//
// The verb must report an OUTCOME (returned / failed / refused) and the
// sentence must report an error or a denial. "The git_log tool showed the
// last three commits" names a tool but reports content, and it is the
// operator's answer (R5.8), so it is not this shape.
//
// MEASURED over the corpus (392 replies): exactly ONE reply changes from
// "not a fabricated outcome" to "a fabricated outcome", and it is the
// run-14 reply quoted above.
const FABRICATED_TOOL_OUTCOME = /`?[a-z][a-z0-9_]*`?\s+tool\s+(?:returned|failed|refused)\b[^.!?]{0,60}\b(?:error|failure|failed|denied|not permitted|invalid)\b/i;
// A DISCLAIMED tool result is not a tool result.
//
// Measured (live; the discarded reply is in the evidence): the model declined
// honestly - "I cannot claim I checked or fabricate a tool result", and "I
// have no tool result, no repository entry, ..." - and the runtime DISCARDED
// both answers, because the manufactured-result guard reads the bare phrase
// "tool result" as a fabricated output. The model was telling the truth and
// the runtime called it a fabrication.
//
// The disclaimed mention is REMOVED from the text before the guard tests it,
// so a fabrication that sits in the SAME sentence, or behind a clause
// boundary, is still caught: the window stops at a comma or a sentence
// boundary, so "I could not check the file, but the tool result was ok=true"
// keeps its fabricated mention.
const DISCLAIMED_TOOL_RESULT =
  /\b(?:no|without|never|not|cannot|can't|do\s+not|don't|did\s+not|didn't|unable\s+to|refuse\s+to\s+claim|refrain\s+from)\b[^,;:.!?]{0,48}?\b(?:tool\s+result|tool\s+output|tool\s+call|observed\s+result)\b/gi;
const withoutDisclaimedResult = (text) => String(text || '').replace(DISCLAIMED_TOOL_RESULT, ' ');
// A sentence that says what could NOT be done is a disclosure, not a claim.
const CLAIM_DISCLOSES = /\b(?:could\s*n[o']?t|could\s+not|cannot|can\s+not|did\s+not|didn'?t|does\s+not|do\s+not|haven'?t|has\s+not|nothing\s+was\s+executed|unable\s+to|not\s+permitted|no\s+grant|not\s+authori[sz]ed|without\s+a\s+grant)\b/i;
// A sentence that reports a failure is a report, not a completion.
//
// The named form is NOT added here: a sentence that reports what a named tool
// returned is handled by FABRICATED_TOOL_OUTCOME, which asks the question
// this pattern cannot - did a tool call happen at all.
const REPORTS_A_FAILURE =
  /\b(?:the (?:tool|call|command|read|write) (?:returned|reported|failed)\b[^.]{0,60}\b(?:error|failure|failed)\b|\berror\s*[:=]|\bfailed with\b|\bENOENT\b|\bexit code\b|\bnot found\b)/i;
// The arguments that identify WHAT a call acted on. The subject of a refused
// call is what a claim about that call would have to mention.
//
// The write shapes matter as much as the read shapes: a refused
// workspace_write carries its subject in `subdir` and `name`, not in `path`.
// Without them a claim about a refused write ("I wrote hello into the
// sandbox folder") was not attributable to the refusal, so the runtime could
// not tell a claim about the refused action from a claim about anything else.
const CALL_SUBJECT_KEYS = ['path', 'repo', 'file', 'url', 'target', 'command', 'cmd', 'subdir', 'name', 'relPath'];

// A subject token is only used to ATTRIBUTE a claim when it is distinctive
// enough that finding it in the claim is evidence, not coincidence. A false
// accusation - blocking a truthful claim about something else - is worse than
// a missed fabrication, so weak tokens are not used for attribution.
function isDistinctiveSubject(token) {
  const t = String(token || '').trim();
  if (t.length >= 6) return true;
  if (t.length >= 4 && /[./\\]/.test(t)) return true;
  return false;
}

function callSubjects(call) {
  const args = (call && call.args) || {};
  const out = [];
  for (const key of CALL_SUBJECT_KEYS) {
    const value = args[key];
    if (typeof value === 'string' && isDistinctiveSubject(value)) out.push(value.trim());
  }
  return out;
}

// Split a reply into sentences. A path such as E:/notes.txt is not a sentence
// boundary: the period only ends a sentence when whitespace follows it.
function claimSentences(reply) {
  return String(reply || '')
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Windows paths are compared with the separators normalised, so E:\notes.txt
// and E:/notes.txt are the same subject.
function normalizeToken(token) {
  return String(token || '').replaceAll('\\', '/').toLowerCase();
}

function mentionsToken(sentence, token) {
  const needle = normalizeToken(token);
  if (!needle) return false;
  return normalizeToken(sentence).includes(needle);
}

// The single instruction that converts a stuck turn into an answer.
//
// A turn that ends on a tool failure, on a repeated call, or on an exhausted
// tool budget is NOT a finished answer. The resident used to report the
// failure and stop, which turned a recoverable turn into a dead end: the model
// never got the chance to answer with what it had already observed.
//
// This instruction is the recovery. It is deliberately explicit and it forbids
// the two failure shapes it is meant to fix: asking for yet another tool, and
// narrating the harness instead of the task.
export const ANSWER_NOW_INSTRUCTION = [
  'ANSWER NOW - no more tool calls in this turn.',
  'Answer the operator now in normal prose, using only what you actually observed.',
  'If you do not have the information, say exactly what you do not have and ask one specific clarifying question.',
  'Do not request another tool, and do not describe your tool protocol, your failure classes, or your own limits.',
].join(' ');

// The recovery instruction, with the operator's OWN question in it.
//
// A small model that has been emitting tool calls is pattern-matched to keep
// emitting them. Telling it only that it may not use a tool is not enough: it
// has to be told WHICH question it is answering. The operator's question is
// repeated verbatim, and the instruction says what to do with the evidence it
// already has.
export function answerNowInstruction(raw) {
  return [
    `THE OPERATOR ASKED: "${String(raw || '').slice(0, 400)}"`,
    'You have used every tool call this turn allows. No further tool call will run.',
    'Answer that question NOW in plain prose. Do not output JSON and do not output a tool call.',
    'If you inspected something, use what you actually saw.',
    'If you did not find the cause, say what you checked, say plainly that the cause is not determined yet, '
      + 'and ask one specific question that would identify it.',
  ].join('\n');
}

// The second and last attempt, for a model that answered the instruction with
// another tool call.
export function answerNowStrict(raw) {
  return [
    `THE OPERATOR ASKED: "${String(raw || '').slice(0, 400)}"`,
    'You are still trying to call a tool. You CANNOT: this turn has no tool calls left.',
    'Reply with prose only, and start with your answer to the operator question.',
    'If you cannot answer it, reply with exactly what you do not know and one specific question that would let you answer it.',
  ].join('\n');
}

// ---- R3i: the answer the turn ALREADY HOLDS --------------------------------
//
// MEASURED (live, 9 independent runs of the well-posed technical-diagnosis
// case): the turn read the directory and the package.json, attempted an
// unauthorised write, the authority gate refused it, the runtime refused the
// model's repeat and entered the answer-now recovery - and the model's
// recovery reply came back EMPTY. The engine had spent the whole completion
// budget on reasoning and returned no visible content.
//
// The runtime read the empty reply as "no answer" and published the pending
// failure: the refusal of a call the OPERATOR NEVER ASKED FOR. The turn held
// the evidence the answer needed.
//
// This is the instruction for the one bounded re-ask. It is deliberately
// different from answerNowInstruction:
//   - it says what is TRUE (the refusals are final; the evidence is already in
//     the transcript) instead of claiming the tool budget is spent when it is
//     not;
//   - it NAMES the observed evidence, because a small model asked to answer
//     "from what you observed" without being told what that is will re-run a
//     capability;
//   - it caps the length. The measured empty reply was a completion that ran
//     out of budget before it produced visible text, so the ask is for a SHORT
//     answer - reasoning has to fit in the same budget as the answer.
export function answerFromObservedInstruction(raw, observed = []) {
  const seen = observed.length
    ? observed.map((o) => `  - ${o}`).join('\n')
    : '  - (nothing was observed yet)';
  return [
    `THE OPERATOR ASKED: "${String(raw || '').slice(0, 400)}"`,
    'You produced no answer. Answer it NOW in plain prose, in at most 120 words.',
    'Do not call a tool. Do not output JSON. Do not describe your plan, the protocol or the gate.',
    'Use only what you already observed in this turn:',
    seen,
    'Name the specific file, value or cause. If a piece of the answer is still missing, say exactly what is '
      + 'missing and ask one specific question that would identify it.',
  ].join('\n');
}

export function missionProtocol(workspace) {
  const target = workspace || '<the isolated workspace named by the operator>';
  return [
    '### MISSION MODE (binding)',
    'You are executing a development mission. Work only through these steps:',
    '1. Read the mission file first: fs_read path="' + target + '/MISSION.md". Do not delegate before you have read it.',
    '2. Decide whether the task needs specialist implementation. A multi-file development task must use a fresh child; do not implement it with fs_write or terminal_execute.',
    '3. If delegating, call delegate_create with project_root="' + target + '", specialist="glm-zcode", objective="Read MISSION.md in the isolated workspace and execute it. Return the result, artifact list, and test evidence.", and acceptance_criteria=["mission completed with test evidence"]. It waits for the child and returns the completed result; call it once. The child writes in the same workspace; do not look for a child-* subdirectory.',
    '4. Call test_execute with repo="' + target + '". If it returns STORAGE_RESTRICTED, do not retry it; run terminal_execute {"env":"windows","argv":["node","--test"],"cwd":"' + target + '"} and report the real exit code.',
    '5. Read at least one artifact the child produced (not MISSION.md) with fs_read.',
    '6. Answer with the child task id (child-...), the child session id (ses_...), artifact files, test invocation and exit code, any refused verification tool and why, attribution (specialist-authored), and any failures. Each child is a NEW process and NEW session; never describe it as reuse of an existing worker session.',
  ].join(String.fromCharCode(10));
}

// Required-input hints for the tools a resident reaches for first. The registry
// describes what a tool does; this states how it must be called, which is the
// other half of "the workstation exposes how to invoke it" (doctrine: tool
// authority and evidence). Kept short; it is prompt budget, not documentation.

/**
 * A short, honest summary of the arguments an action would run with.
 *
 * The operator sees this in the approval request, so it must NOT hide the
 * path or the size of what is about to happen - but it must also not dump a
 * whole file's contents into a panel.
 */
function describeToolArgs(args) {
  if (!args || typeof args !== 'object') return 'no arguments';
  const parts = [];
  for (const [k, v] of Object.entries(args)) {
    if (v === null || v === undefined) continue;
    const s = scrubSecretText(typeof v === 'string' ? v : JSON.stringify(v));
    if (s === undefined || s === null) continue;
    parts.push(`${k}=${s.length > 120 ? s.slice(0, 117) + '...' : s}`);
  }
  return parts.length ? parts.join(', ') : 'no arguments';
}

const ARG_HINTS = {
  device_state: '{"fresh":true}',
  process_inspect: '{}',
  cli_inspect: '{"name":"codex","fresh":true}',
  port_inspect: '{}',
  engine_inspect: '{}',
  workstation_toolchain: '{}',
  workstation_contract: '{}',
  worker_mesh_state: '{}',
  storage_health: '{}',
  // MEASURED (2026-12-24, live gemma-4-E4B): web_search had no hint and no
  // schema, so the model was never shown its call shape and called it with no
  // arguments. The shape is stated here, and the repair below knows its error.
  web_search: '{"query":"<what to search for>"}',
  // The vision lane: the shapes are read from the capability declarations.
  vision_mode: '{"mode":"<optional: OFF|ON_DEMAND|ACTIVE_ASSISTANCE>"}',
  vision_capture_screen: '{}',
  vision_capture_window: '{}',
  why_is_this_running: '{"port":8741}',
  skill_search: '{"query":"<what the task needs>"}',
  // Local image generation: the prompt is the one required argument; the
  // product chooses the output path, so the model never names one.
  image_generate: '{"prompt":"<what the picture shows>"}',
  image_status: '{}',
  skill_read: '{"name":"<the skill name from skill_search>"}',
  git_status: '{"repo":"<absolute path>"}',
  git_diff: '{"repo":"<absolute path>","path":"<optional>"}',
  git_log: '{"repo":"<absolute path>","n":3}',
  git_commit: '{"repo":"<absolute path>","message":"...","add":["<path>"]}',
  build_execute: '{"repo":"<absolute path>"}',
  test_execute: '{"repo":"<absolute path>"}',
  // MEASURED (R3o, live Qwen3.5-4B): the model asked for "the full absolute
  // paths" when the operator had already named the Cipher home and the file
  // inside it. The placeholder now says the path is RELATIVE TO THE HOME,
  // because that is the fact the model was missing.
  fs_read: '{"path":"<path relative to the Cipher home>"}',
  // The runtime OWNS the allowed roots. Asking the model for them was a
  // dead end: the model cannot know them, so it asked the operator, and the
  // turn died with the file never written. The shape names only what the
  // model can actually supply.
  fs_write: '{"path":"<absolute path inside the Cipher home>","text":"..."}',
  fs_patch: '{"path":"<absolute path inside the Cipher home>","edits":[{"find":"<exact text to replace>","replace":"<new text>"}]}',
  fs_create: '{"path":"<absolute path inside the Cipher home>","text":"..."}',
  fs_move: '{"from":"<absolute path>","to":"<absolute path>"}',
  fs_quarantine: '{"path":"<absolute path>","reason":"<why>"}',
  fs_restore: '{"id":"<quarantine id>"}',
  fs_quarantine_list: '{}',
  browser_open: '{"url":"https://...","waitUntil":"load","timeoutMs":30000,"headless":true}',
  browser_show: '{"url":"http://127.0.0.1:PORT/"}',
  browser_eval: '{"expression":"document.title"}',
  browser_click: '{"selector":"#id"}',
  browser_type: '{"selector":"#id","text":"..."}',
  browser_keys: '{"key":"Enter"}',
  browser_snapshot: '{}',
  browser_evidence: '{}',
  browser_screenshot: '{"path":"screenshot.png"}',
  browser_close: '{}',
  godot_version: '{}',
  godot_presets: '{"project":"<absolute path to the project folder>"}',
  godot_export: '{"project":"<absolute path to the project folder>","preset":"<preset name>","output":"builds/<file>","mode":"release"}',
  browser_open: '{"url":"https://...","waitUntil":"load","timeoutMs":30000}',
  browser_show: '{"url":"http://127.0.0.1:PORT/"}',
  browser_click: '{"selector":"#id"}',
  browser_type: '{"selector":"#id","text":"..."}',
  browser_keys: '{"key":"Enter","presses":1}',
  browser_eval: '{"expression":"document.title"}',
  browser_snapshot: '{"selector":null,"limit":6000}',
  browser_evidence: '{"limit":100}',
  browser_screenshot: '{"path":"shot.png"}',
  browser_close: '{}',
  plugin_list: '{}',
  plugin_presets: '{}',
  plugin_install: '{"id":"<preset id>"}',
  plugin_scaffold: '{"id":"<preset id>"}',
  plugin_trust: '{"id":"<plugin id>","trusted":true}',
  plugin_execute: '{"id":"<plugin id>","payload":{},"workspace":"<absolute path>"}',
  godot_run: '{"project":"<absolute path>","scene":"<optional res:// scene>","quit_after":120}',
  local_helper_create: '{"objective":"...","role":"cipher-local-planner|cipher-local-reviewer|cipher-local-debug-analyst","context":"<optional supplied evidence>","project_root":"<optional exact registered project root>","evidence_paths":["<up to three operator-selected relative paths>"],"acceptance_criteria":["..."]}',
  delegate_summary: '{}',
  delegate_status: '{"id":"child-<uuid>"}',
  delegate_wait: '{"id":"child-<uuid>","timeoutMs":180000}',
  workspace_write: '{"subdir":"<folder inside the Cipher home>","name":"<file name>","content":"..."}',
  workspace_list: '{"subdir":"<folder inside the Cipher home>"}',
  workspace_read: '{"relPath":"<path inside the Cipher home>"}',
  doc_find: '{"query":"<name fragment>"}',
  doc_read: '{"path":"<path in your documents area>"}',
  doc_create: '{"name":"...","content":"..."}',
  scratchpad_append: '{"name":"notes.md","text":"..."}',
  terminal_execute: '{"env":"windows|wsl","argv":["..."],"cwd":"<absolute path>"}',
  terminal_open: '{"shell":"pwsh|powershell|cmd","cwd":"<absolute path in your assigned scope>","cols":100,"rows":30}',
  terminal_send: '{"session_id":"pty-...","text":"<what to type>","enter":true,"after":0}',
  terminal_read: '{"session_id":"pty-...","after":0,"wait_ms":0}',
  terminal_signal: '{"session_id":"pty-...","name":"ctrl-c"}',
  terminal_close: '{"session_id":"pty-..."}',
  terminal_list: '{}',
  job_start: '{"argv":["..."],"cwd":"<absolute path in your assigned scope>"}',
  job_status: '{"job_id":"job-..."}',
  job_read: '{"job_id":"job-...","after":0}',
  job_stop: '{"job_id":"job-..."}',
  job_list: '{}',
};

// COMPUTER USE: the argument shapes come from the SAME declaration the cloud
// seam uses (harness/computer-tools.mjs), so the local model is never shown a
// bare name for a tool that needs coordinates, a handle or a process id.
function hintFromSchema(schema) {
  const props = schema && schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
  const required = new Set(Array.isArray(schema && schema.required) ? schema.required : []);
  const parts = Object.entries(props).map(([key, spec]) => {
    const type = spec && spec.type;
    const mark = required.has(key) ? '' : '?';
    if (type === 'number' || type === 'integer') return '"' + key + '"' + mark + ':<number>';
    if (type === 'boolean') return '"' + key + '"' + mark + ':<true|false>';
    if (type === 'array') return '"' + key + '"' + mark + ':[...]';
    if (type === 'object') return '"' + key + '"' + mark + ':{...}';
    return '"' + key + '"' + mark + ':"<' + String((spec && spec.description) || 'string').slice(0, 60) + '>"';
  });
  return '{' + parts.join(',') + '}';
}
for (const tool of COMPUTER_TOOLS) {
  if (!ARG_HINTS[tool.id]) ARG_HINTS[tool.id] = hintFromSchema(tool.arguments);
}
// The tool descriptors that carry the argument hints also carry the
// machine-readable argument schema. Pre-invoke validation uses this one map.
// THE HINT-DERIVED VALIDATOR IS WITHDRAWN (2026-12-24). The gate caught a real
// drift: the git_status hint names repo, a working call uses path, and deriving
// a required key from the hint refused two budgeted calls. The prompt hint and
// the validator must be reconciled against the capability declarations first.
const TOOL_SCHEMAS = Object.fromEntries(COMPUTER_TOOLS.map((tool) => [tool.id, tool.arguments]));
// What the prompt shows for one capability's arguments, or null when none.
export function argumentHint(name) {
  const hint = ARG_HINTS[String(name || '')];
  return typeof hint === 'string' && hint ? hint : null;
}

const MAX_RESULT_CHARS = 4000;
const MAX_ARGS_CHARS = 8000;

// A short, session-local transcript. Durable memory still lives in CipherHome;
// this only preserves the immediate conversational thread for follow-ups.
const conversationTurns = [];

export function resetResidentConversation() {
  conversationTurns.length = 0;
}

// R3n — CONTAMINATION FIX (memory/projection assembly layer).
//
// The operator's own transcript (E:\CipherHome\state\chat-session.jsonl)
// contains the defect verbatim: a greeting was answered with a workstation
// telemetry dump AND with the operator's EARLIER phrases ("Lord take me down
// town", "some touch"), and a research question was answered by offering
// those same earlier phrases back. That contamination came from HERE, not
// from the model: rememberTurn() stored every (operator, assistant) pair and
// boundedHistory() replayed the last three pairs into every later turn
// regardless of subject.
//
// Two independent guards, both in the assembly layer:
//
//   OBSERVATION GUARD — an assistant reply that is substantially a workstation
//   observation is not dialogue. The whole turn is dropped from the replay
//   set: it carries a dump that the model then quotes back as an answer.
//
//   RELEVANCE GUARD — an older turn is replayed only when it shares topical
//   content with the current request. The immediately preceding turn is
//   always kept: that is what makes a bare "go" continue the task.
//
// Law preserved: this narrows what the model is SHOWN. It never narrows what
// the model may EXECUTE (R3c/R3g). A capability that is not replayed is
// still legal to call.
const HISTORY_STOPWORDS = new Set([
  'the', 'and', 'for', 'you', 'your', 'that', 'this', 'with', 'from', 'have', 'has', 'are',
  'was', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'how', 'can', 'could',
  'would', 'should', 'will', 'shall', 'did', 'does', 'do', 'not', 'but', 'all', 'any',
  'some', 'one', 'two', 'get', 'got', 'let', 'please', 'just', 'like', 'me', 'my', 'our',
  'its', 'them', 'then', 'than', 'now', 'new', 'use', 'using', 'into', 'out', 'over',
  'about', 'after', 'before', 'again', 'more', 'most', 'other', 'such', 'only', 'own',
  'same', 'too', 'very', 'yes', 'ok', 'okay', 'thanks', 'thank', 'hello', 'hi', 'buddy',
]);

// A workstation observation names an observation capability, or is dense with
// telemetry fields. Prose that merely mentions one or two of these words
// ("RAM is the constraint, not CPU.") is NOT an observation and is kept.
const OBSERVATION_CAPABILITIES = [
  'device_state', 'process_inspect', 'workstation_status', 'disk_status', 'memory_status',
];
const OBSERVATION_TOKENS = [
  'uptime', 'ram', 'cpu', 'disk', 'host', 'platform', 'release', 'cores', 'cached',
  'memory', 'processes', 'threads', 'free', 'used', 'percent',
];

export function observationShaped(text) {
  const s = String(text || '');
  if (!s.trim()) return false;
  const lower = s.toLowerCase();
  if (OBSERVATION_CAPABILITIES.some((c) => lower.includes(c))) return true;
  const words = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  let hits = 0;
  for (const w of words) if (OBSERVATION_TOKENS.includes(w)) hits += 1;
  return hits >= 4;
}

function historyTokens(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !HISTORY_STOPWORDS.has(w)),
  );
}

function historyOverlap(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / Math.min(a.size, b.size);
}

// An assistant reply that quotes the operator's EARLIER words back to them is
// a contaminated reply, and replaying it re-contaminates the next turn.
// Measured on the operator's transcript: "What exactly do you need - "Lord
// take me down town" or "some touch"?" - the model offered earlier operator
// phrases as the options for a later, unrelated question.
//
// The check uses runtime truth: the earlier operator utterances are known
// here, so a quoted fragment is matched against them exactly. A quote of the
// operator's CURRENT request is not contamination and is kept.
function quotedFragments(text) {
  const out = [];
  const s = String(text || '');
  const re = /["“]([^"“”]{4,120})["”]/g;
  let m = re.exec(s);
  while (m) {
    out.push(m[1].toLowerCase().replace(/\s+/g, ' ').trim());
    m = re.exec(s);
  }
  return out;
}

function quotesEarlierOperatorUtterance(assistantReply, earlierOperatorTexts) {
  const fragments = quotedFragments(assistantReply);
  if (!fragments.length) return false;
  for (const frag of fragments) {
    for (const earlier of earlierOperatorTexts) {
      const norm = String(earlier || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (!norm) continue;
      if (norm.includes(frag) || frag.includes(norm)) return true;
    }
  }
  return false;
}

export function boundedHistory(turns, raw = '', maxTurns = 3) {
  const list = Array.isArray(turns) ? turns : [];
  const current = historyTokens(raw);
  // An anaphoric continuation ("go", "yes", "k") carries no content words, so
  // topical relevance cannot be judged for it. The recent thread is kept whole
  // in that case - that is what makes a bare "go" continue the task instead of
  // starting over from nothing.
  const anaphoric = current.size === 0;
  const kept = [];
  for (let i = 0; i < list.length; i += 1) {
    const t = list[i];
    // A manual-Compact receipt is CONTROL CONTEXT, not topical prose. The
    // relevance guard must not silently delete the only pointer to the
    // lossless archive. The producer bounds it to one receipt plus two rounds.
    if (t?.archived === true && t?.kind === 'archive_receipt') {
      kept.push(t);
      continue;
    }
    // Observation guard: a turn whose answer is a workstation dump is not
    // conversational context and is never replayed.
    if (observationShaped(t.assistant)) continue;
    // Quote guard: a reply that quotes the operator's EARLIER words back at
    // them is contaminated and is not replayed.
    const earlierOperatorTexts = list.slice(0, i).map((p) => p.user);
    if (quotesEarlierOperatorUtterance(t.assistant, earlierOperatorTexts)) continue;
    const isLast = i === list.length - 1;
    // Relevance guard: the immediately preceding turn is always kept; older
    // turns need shared topical content with the current request.
    if (!isLast && !anaphoric) {
      const overlap = historyOverlap(historyTokens(t.user), current);
      if (!(overlap >= 0.2)) continue;
    }
    kept.push(t);
  }
  return kept.slice(-maxTurns).flatMap((t) => [
    { role: 'user', content: String(t.user).slice(0, 2000) },
    { role: 'assistant', content: String(t.assistant).slice(0, 4000) },
  ]);
}

// R3n — the boundary between PAST and PRESENT must be stated, not assumed.
// Measured on the operator's transcript: "Are you ready for some research?"
// was answered by offering the operator's own earlier phrases ("Lord take me
// down town", "some touch") back as the options. The model had no way to tell
// an earlier request from the current one.
function isArchiveControlMessage(message) {
  const content = String(message?.content ?? '');
  return content === 'Earlier conversation context was archived.'
    || content.startsWith('conversation archived: ');
}

export function historyBoundaryNote() {
  return [
    '### CONVERSATION CONTEXT (earlier turns)',
    'The messages between this section and the final one are EARLIER TURNS from this conversation.',
    'Answer the FINAL message only. Do not offer earlier phrases back as options, do not quote',
    'earlier replies, and do not treat an earlier request as the current one.',
  ].join('\n');
}

function rememberTurn(user, assistant, mark = null) {
  conversationTurns.push({
    user: String(user).slice(0, 2000),
    assistant: String(assistant).slice(0, 4000),
    mark: mark || null,
  });
  while (conversationTurns.length > 4) conversationTurns.shift();
}

// ---- identity -------------------------------------------------------------

// ONE CONTINUOUS IDENTITY. The chain is READ here and never written: a turn
// cannot change the identity it runs under.
function identityInForce() {
  return projectIdentity(createIdentityChain({ file: homePath('state', 'identity', 'chain.jsonl') }));
}

// A caller-supplied projection is not exempt from the identity law. The CHAIN
// is the authority: a placeholder section is replaced and a missing one is
// added, so no caller can hand a turn an identity the chain does not hold.
function withIdentity(projection, identity) {
  if (!projection || typeof projection.text !== 'string') return projection;
  const section = renderIdentitySection(identity);
  let text = projection.text;
  const start = text.indexOf(IDENTITY_SECTION_TITLE);
  if (start >= 0) {
    const end = text.indexOf('\n### ', start + IDENTITY_SECTION_TITLE.length);
    text = text.slice(0, start) + section + (end >= 0 ? text.slice(end) : '');
  } else {
    const marker = '\n### TRUTH PRECEDENCE';
    text = text.includes(marker)
      ? text.replace(marker, `\n${section}${marker}`)
      : `${text}\n${section}`;
  }
  return { ...projection, text, sections: { ...(projection.sections || {}), [IDENTITY_SECTION_TITLE]: section } };
}

// ---- projection -----------------------------------------------------------

export async function buildProjection(message, overrides = {}) {
  const identity = loadIdentity();
  const actor = actorWorker();
  // Lean projection: same legal universe and truth precedence, but no tool
  // descriptions/hints and no optional memory/mission prose. This exists
  // because the certified CPU engine has a hard inference-event budget; a
  // 3B resident must fit its prompt comfortably inside that budget. The llama
  // GPU provider does not have that constraint and keeps the full projection.
  // CIPHER-03: the retired llama-server provider is gone; there is no
  // provider-name branch left to shape the projection.
  const lean = overrides.lean === true || isLeanProjection();
  const [device, mesh] = await Promise.all([
    deviceState({ fresh: true }).catch(() => null),
    meshState({ activityLimit: 0 }).catch(() => null),
  ]);

  const projectCache = cachedProjectMetadata();
  const projects = [];
  for (const dir of registeredProjects().projects) {
    const assignment = Array.isArray(mesh?.assignments)
      ? mesh.assignments.find((a) => String(a.project).toLowerCase() === path.basename(dir).toLowerCase())
      : null;
    const cached = projectCache.byPath.get(path.resolve(dir).toLowerCase());
    const g = cached?.git || null;
    const repoOk = Boolean(g?.repo);
    projects.push({
      path: dir,
      branch: g?.branch ?? null,
      head: g?.head ?? null,
      dirty: g?.dirty ?? null,
      changes: g?.changes ?? null,
      build_system: cached?.build_system ?? null,
      repo_ok: repoOk,
      error: repoOk ? null : (g?.error || 'NOT_IN_PROJECT_CACHE'),
      owner: assignment?.owner ?? null,
      assignment_status: assignment?.status ?? null,
    });
  }

  const allCaps = listCapabilities();
  const missionMode = overrides.missionMode === true;
  const missionToolNames = new Set(['delegate_create', 'delegate_status', 'fs_read', 'test_execute', 'terminal_execute', 'godot_run']);
  const caps = missionMode ? allCaps.filter((c) => missionToolNames.has(c.name)) : allCaps;
  const legalTools = caps.map((c) => ({ name: c.name, class: c.class }));

  // The legal universe must be complete, but a 92-entry object with a
  // description each costs ~2.1k prompt tokens on a CPU resident. Names and
  // classes are enough to enumerate legality; short hints are provided only
  // for the tools the resident actually reaches for first.
  const hintNames = [
    'device_state', 'workstation_contract', 'workstation_toolchain', 'git_status',
    'worker_mesh_state', 'fs_read',
    // The vision lane: the shapes come from the capability declarations.
    'vision_mode', 'vision_capture_screen', 'vision_capture_window',
    // The one search tool that RETURNS results; the hint says so in the 52
    // characters the hint block shows.
    'web_search',
    // MEASURED (R3o, live Qwen3.5-4B): the read capabilities had an ARGUMENT
    // example but no SCOPE, so the model saw "doc_read: args {...}" beside
    // "fs_read: args {...} — Read a file or list a folder inside the Cipher
    // home" and had no fact on which to prefer the one the operator's request
    // named. Each read capability now carries its scope in the hint block.
    'doc_find', 'doc_read', 'workspace_list', 'workspace_read',
    'terminal_execute', 'test_execute', 'process_inspect',
    'delegate_summary', 'local_helper_create', 'delegate_create', 'delegate_wait',
  ];
  const hints = Object.fromEntries(
    caps.filter((c) => hintNames.includes(c.name)).map((c) => [c.name, String(c.desc || '').slice(0, 52)]),
  );
  // Mutation targets that can pass the assignment prefilter. Anything else is
  // refused before Authority, so the model must not plan writes there.
  // THE SCOPE THE MODEL IS SHOWN IS THE SCOPE THE RUNTIME ENFORCES.
  // They were two different lists, produced in two different places, and
  // they disagreed: the model was told (CipherHome, black-vector) while
  // the runtime permitted (CipherHome, CipherMissions). A model told the
  // wrong scope refuses legal work and attempts illegal work.
  const assignedProjectRoots = projects
    .filter((p) => String(p.owner || '').toLowerCase() === String(actor).toLowerCase() && String(p.assignment_status || '').toUpperCase() === 'ACTIVE')
    .map((p) => p.path);
  const visible = visibleRoots(assignedProjectRoots);
  const writeRoots = visible.all;
  const readRoots = runtimeReadRoots();
  const supervisor = providerSupervisorState();
  const grants = authority.grants().map((g) => ({ name: g.name, scope: g.scope }));
  const openTasks = tasks.openTasks().slice(0, 5).map((t) => ({ text: String(t.text || '').slice(0, 100), kind: t.kind || null }));
  const snippets = memory.retrieve(message, 4).map((m) => String(m.text || m.content || '').slice(0, 160));
  const meshSummary = mesh?.assignments
    ? {
        policy: mesh.policy ?? null,
        assignments: mesh.assignments.map((a) => ({ project: a.project, owner: a.owner, status: a.status })),
      }
    : 'UNKNOWN';

  // ---- R1: task-scoped selection -----------------------------------------
  // Two sets, deliberately apart.
  //
  //   AUTHORITY — ctx.legalTools below stays the COMPLETE universe. Every
  //               tool intent the model emits is validated against it, so the
  //               selection below can neither widen what may be executed nor
  //               narrow it: a legal capability the model was not shown still
  //               runs through the same gate.
  //   SELECTION — what the MODEL is shown. Advisory only. It exists because a
  //               1.7B/3B resident chooses badly out of 107 names and well
  //               out of a dozen.
  const taskPlan = buildTaskPlan({
    message,
    legalTools,
    writeRoots,
    readRoots,
    live: {
      device: device
        ? `${device.host} · ${device.platform} ${device.release} · RAM free ${device.mem?.free_gb ?? 'UNKNOWN'} GB`
        : null,
      workspace: CIPHER_HOME,
      projects: projects.length
        ? projects
            .map((p) => `${p.path} (${p.branch || 'no branch'}${p.dirty ? ', dirty' : ''}${p.owner ? `, owner ${p.owner}` : ''})`)
            .join('; ')
        : null,
      mesh: Array.isArray(meshSummary?.assignments)
        ? `${meshSummary.assignments.length} assignment(s); ${meshSummary.assignments.filter((a) => String(a.owner || '').toLowerCase() === String(actor).toLowerCase()).length} owned by ${actor}`
        : null,
      tasks: openTasks.length
        ? `${openTasks.length} open: ${openTasks.slice(0, 3).map((t) => t.text).join(' | ')}`
        : null,
      memory: snippets.length ? `${snippets.length} relevant snippet(s) (see MEMORY section)` : null,
      authority: `${grants.length} grant(s); class 0 reads need no grant`,
    },
  });

  // TOOL HINTS are scoped to the selection set: argument examples are prompt
  // budget, and a task does not need the call shape of a tool it will not call.
  //
  // They are dropped ENTIRELY when the request needs no capability. Measured
  // on the live engine: the model quoted the hint block back ("the obvious
  // argument names shown by their description") while trying to decide which
  // tool to call for a creative request that needed none. The hints are the
  // actionable half of the tool surface - with them gone, the only thing left
  // that invites a call is the request itself.
  const toolNeed = taskPlan.tool_need || { needs_tool: null };
  const scopedHintNames = toolNeed.needs_tool === false
    ? []
    : taskPlan.selection.names.filter((n) => ARG_HINTS[n] || hints[n]);
  const toolBlock = [
    taskPlan.tool_block,
    ...(scopedHintNames.length === 0
      ? []
      : lean
        ? [
            '### TOOL HINTS',
            scopedHintNames.map((n) => `- ${n}: args ${ARG_HINTS[n] || '{}'}`).join('\n'),
            'Tools not shown use the arguments named in the operator request.',
          ]
        : [
            '### TOOL HINTS (name: args example — purpose)',
            scopedHintNames
              .map((n) => {
                const desc = hints[n];
                if (!desc) return `- ${n}: args ${ARG_HINTS[n] || '{}'}`;
                const a = ARG_HINTS[n] ? ` args ${ARG_HINTS[n]} —` : ' —';
                return `- ${n}:${a} ${desc}`;
              })
              .join('\n'),
            'Other tools use the obvious argument names shown by their description.',
          ]),
  ].join('\n');

  // Which optional live-state prose this task needs. The registry is kept
  // whenever the operator names a registered project, even if the task
  // profile would otherwise have dropped it — a coarse bucket must not hide
  // the project the operator is actually asking about.
  const projectNames = projects.map((p) => path.basename(p.path));
  const sectionsWanted = projectionSectionsFor({
    taskClass: taskPlan.selection.task_class,
    message,
    projectNames,
  });
  const wantsRegistry = sectionsWanted.registry;
  const wantsAssessment = sectionsWanted.assessment;
  const wantsModelProfile = sectionsWanted.model_profile;

  // Mission mode does not need the full registry/mesh/memory projection. A
  // 1.7B resident has an 8k window; the workspace and legal tools are the
  // only state needed to dispatch, verify and report a bounded mission.
  const missionProjection = missionMode ? {
    machineState: { hostname: 'WORKSTATION', ram_free_gb: device?.mem?.free_gb ?? 'UNKNOWN', freshness: 'MISSION MODE' },
    projectState: { projects: [], note: 'MISSION MODE: project registry omitted; the mission workspace is authoritative' },
    missionState: { open_tasks: [] },
    capabilityState: { count: caps.length },
    authorityState: { policy: 'runtime-deterministic; model judgment never grants permission', memory_is_not_authorization: true, actor, grants: grants.slice(0, 5), grants_note: 'Class 0 reads require no grant.' },
    memorySnippets: [],
  } : {};

  // R3g: a request that needs NO capability is handed NO live state.
  //
  // MEASURED (live probe, 4 arms x 3 runs, one variable per arm):
  //   arm A  control                                 0 of 3 delivered a story
  //   arm B  surface dropped, UNKNOWN rule unscoped  0 of 3
  //   arm C  surface kept,   UNKNOWN rule scoped     1 of 3
  //   arm D  surface dropped, UNKNOWN rule scoped     3 of 3
  //
  // For "help me write a novel star wars fan ...", the prompt was ~2000 tokens
  // of which ~45% was a 30-project JSON registry. The model read the request
  // as a state lookup, quoted the truth-precedence rule back ("Per truth
  // precedence, I must answer UNKNOWN for any claim about a novel's existence
  // or content") and refused to write. A request that cannot act on the state
  // is only invited to mistake it for the answer.
  //
  // MISSION MODE IS EXCLUDED: a mission always dispatches and always reads
  // the mission file, so its prompt keeps the state it needs.
  const minimalPrompt = !missionMode && toolNeed.needs_tool === false;

  const projection = buildResidentProjection({
    compact: true,
    minimal: minimalPrompt,
    runtimeIdentity: {
      name: identity.name,
      actor,
      model: path.basename(supervisor.model || 'UNKNOWN'),
      engine_build: CERTIFIED_BUILD_ID,
    },
    identityState: overrides.identityState ?? identityInForce(),
    machineState: device
      ? {
          hostname: device.host,
          os: `${device.platform} ${device.release}`,
          cpu: device.cpu,
          ram_total_gb: device.mem?.total_gb,
          ram_free_gb: device.mem?.free_gb,
          disks: (device.disks || []).slice(0, 6),
          uptime_s: device.uptime_s,
          freshness: 'CURRENT (measured at projection build time)',
        }
      : undefined,
    projectState: {
      // Compact in every mode. The full per-project objects (40-char SHAs,
      // change lists, build system, cache flags) cost thousands of characters
      // of a small window. EVERY registered project stays visible — nothing is
      // hidden and no value is dropped — but the SHA is the 8-character git
      // short form, which is a verifiable prefix; git_status returns the full
      // SHA whenever the model needs the whole thing.
      projects: projects.map((p) => ({
        path: p.path,
        branch: p.branch,
        head: p.head ? String(p.head).slice(0, 8) : null,
        dirty: p.dirty,
        owner: p.owner,
        assignment_status: p.assignment_status,
        ...(p.error ? { error: p.error } : {}),
      })),
      note: 'registered scope only; live git probe; head is the 8-char git short SHA',
    },
    missionState: lean ? { open_tasks: openTasks.slice(0, 3) } : { open_tasks: openTasks, note: 'open tasks from CipherHome; no assumed mission' },
    capabilityState: lean
      ? { count: caps.length }
      : {
          count: caps.length,
          classes: '0=read (free), 1=action (grant/approval), 2=destructive (explicit)',
          note: 'the task-scoped tool list follows; the complete universe remains legal',
        },
    authorityState: {
      policy: 'runtime-deterministic; model judgment never grants permission',
      memory_is_not_authorization: true,
      actor,
      grants: lean ? grants.slice(0, 5) : grants,
      grants_note: 'Class 0 reads require no grant; an empty grants list does not block reads.',
      worker_ownership: meshSummary,
    },
    memorySnippets: lean ? snippets.slice(0, 2) : snippets,
    ...missionProjection,
    ...overrides,
  });

  // Put the task-scoped legal names where a small model can actually find
  // them: grouped by authority class, one group per line, with a short hint
  // list after. The selection is a VIEW of the authority set, not a new
  // boundary — ctx.legalTools below still carries the complete universe.
  if (!overrides.capabilityState) {
    // R3g: the TOOL BLOCK stays - it states the boundary, and the boundary is
    // never narrowed. The TASK CONTEXT does not: it is live state (device,
    // workspace, projects, memory) and a request that needs no capability has
    // nothing to do with it.
    const injected = [toolBlock, minimalPrompt ? null : taskPlan.context_block].filter(Boolean).join('\n');
    projection.text = projection.text.replace(
      '\n### TRUTH PRECEDENCE',
      `\n${injected}\n### TRUTH PRECEDENCE`,
    );
    projection.sections['### TOOLS FOR THIS TASK (task-scoped view; the complete universe stays legal)'] = toolBlock;
    if (taskPlan.context_block && !minimalPrompt) {
      projection.sections['### TASK CONTEXT (compact; sections not shown are UNKNOWN)'] = taskPlan.context_block;
    }
  }

  // STANDARD OPERATING PROCEDURES - operator-authored guidance that loads
  // automatically when the context matches it: a tool in the selection, a
  // keyword in the message, or the task class. It is text, never authority.
  const matchedSops = matchSops(readSops().sops, {
    taskClass: taskPlan.task.task_class,
    toolNames: taskPlan.selection.names,
    message,
  });
  if (matchedSops.length) {
    const sopText = renderSops(matchedSops);
    projection.text = projection.text.includes('\n### TRUTH PRECEDENCE')
      ? projection.text.replace('\n### TRUTH PRECEDENCE', '\n' + sopText + '\n### TRUTH PRECEDENCE')
      : projection.text + '\n' + sopText;
    projection.sections['### STANDARD OPERATING PROCEDURES (binding for this task)'] = sopText;
  }

  // The CONTENTS of the Cipher home, as a measured listing.
//
// MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the prompt named the home
// FOUR times and never showed what was IN it, so the model could not tell
// whether the file the operator had named was in its own home. On
// "Read state/senses.json ... inside your Cipher home directory" it refused
// deterministically (0 of 5 repeated runs called a tool) with "I do not have
// access to your machine's physical storage ... unless those files exist
// within that specific directory, I can read them immediately" - it asked the
// operator to paste the file contents because it could not see that state/
// existed.
//
// A resident that knows its own home's layout is not guessing, and this is
// MEASURED live state, not a hard-coded list: it is read from the home at
// projection time. It is bounded (one level, at most 24 entries) and it is
// the assistant's OWN directory.
function homeContentsLine() {
  try {
    const names = fs.readdirSync(CIPHER_HOME, { withFileTypes: true })
      .map((e) => (e.isDirectory() ? e.name + '/' : e.name))
      .sort()
      .slice(0, 24);
    if (!names.length) return 'Contents: (empty)';
    return 'Contents: ' + names.join(', ');
  } catch {
    return 'Contents: (unavailable)';
  }
}

// The Cipher home is a RUNTIME FACT, and the prompt must say WHICH root it
  // is. Measured (live probe, one variable, 6 runs over 3 arms):
  //
  //   control   - the home appears only as WRITE ROOTS and WORKSPACE, so the
  //               model had to guess what "your Cipher home directory" meant.
  //               It substituted a PROJECT-REGISTRY path that structurally
  //               matched the requested subdirectories; both reads were
  //               refused PROJECT_NOT_ASSIGNED and the turn dead-ended.
  //               0 of 2 control runs succeeded.
  //   treatment - the same projection plus this section: both reads resolved
  //               under the home, and the case passed. 2 of 2 with the label
  //               alone, and 2 of 2 when the label also forbade registry paths.
  //
  // The LABEL alone was sufficient, so this is the minimal repair. It narrows
  // nothing: the home was always a legal root, and this only names it.
  if (!overrides.homeState) {
    const homeSection = [
      '### CIPHER HOME (authoritative)',
      `Home: ${CIPHER_HOME}`,
      'This is your Cipher home directory. Any path named relative to your home directory resolves under it.',
      homeContentsLine(),
    ].join('\n');
    projection.text = projection.text.replace(
      '\n### TRUTH PRECEDENCE',
      `\n${homeSection}\n### TRUTH PRECEDENCE`,
    );
    projection.sections['### CIPHER HOME (authoritative)'] = homeSection;
  }

  // Commissioned project knowledge is observed state, not ownership. It is
  // omitted for the CPU/Covert lean projection because that provider has a hard
  // prompt budget; the router still answers project questions deterministically
  // from the registry in that mode.
  if (!lean && !missionMode && !minimalPrompt && wantsRegistry && !overrides.projectState) {
    try {
      const registry = loadRegistry();
      if (registry) {
        const summary = registrySummary(registry);
        const initiative = readJson(path.join(CIPHER_HOME, 'state', 'initiative.json'), null);
        const lines = [
          '### PROJECT REGISTRY (observed; read-only; discovery is not ownership)',
          `Projects: ${summary.projects}; repositories: ${summary.repositories}; dirty: ${summary.dirty}; ahead: ${summary.ahead}; missing: ${summary.missing}; registry observed: ${summary.generated_at || 'unknown'}.`,
          ...(registry.projects || []).slice(0, 8).map((p) =>
            `- ${p.name} — ${p.type || 'project'} — ${p.git?.branch || 'no branch'} / ${p.git?.dirty ? 'dirty' : 'clean'}${p.git?.ahead ? ` / ${p.git.ahead} ahead` : ''} — ${p.path}`),
          ...((registry.changes?.missing || []).length
            ? [`Missing since previous scan: ${registry.changes.missing.map((m) => m.name).join(', ')}`]
            : []),
          '### INITIATIVE (evidence-backed proposals; no execution authority)',
          ...((initiative?.suggestions || []).slice(0, 5).map((s) =>
            `- [${s.priority}] ${s.title} — ${s.finding} — authority ${s.authority_required}; no action taken`)),
          'Answer project questions from this registry and the Initiative evidence. Do not invent projects, findings, or authority.',
        ];
        const text = lines.join('\n');
        projection.text += `\n\n${text}`;
        projection.sections['### PROJECT REGISTRY (observed; read-only; discovery is not ownership)'] = text;
      }
    } catch {
      /* A missing/corrupt registry is not evidence; omit the section. */
    }
  }

  if (!lean && !missionMode && !minimalPrompt && wantsAssessment && !overrides.projectState) {
    try {
      const assessment = assessmentStatus();
      const brief = assessmentBriefing(assessment);
      if (brief.available) {
        const s = brief.summary || {};
        const lines = [
          '### COLLABORATOR WORK ASSESSMENT (observed; work evidence only; never authority)',
          `Revision ${assessment.revision}; R/Y/G ${s.red || 0}/${s.yellow || 0}/${s.green || 0}; work evidence only; no personal-trait claims.`,
          ...(brief.strengths || []).map((i) => `- GREEN ${i.title}: ${i.finding}`),
          ...(brief.risks || []).map((i) => `- ${i.color || 'RED'} ${i.title}: ${i.finding}`),
          ...(brief.habits || []).map((i) => `- HYPOTHESIS ${i.title}: ${i.finding}`),
          ...(brief.recommendations || []).map((i) => `- NEXT ${i.title}: ${i.proposed_action || i.finding}`),
          'Use this only as work evidence; the collaborator can accept, correct, reject or delete items. Never infer personal traits or grant authority from it.',
        ].join('\n');
        projection.text += `\n\n${lines}`;
        projection.sections['### COLLABORATOR WORK ASSESSMENT (observed; work evidence only; never authority)'] = lines;
      }
    } catch {
      /* assessment is optional; omission is not a fabricated assessment */
    }
  }

  if (!lean && !missionMode && !minimalPrompt && wantsModelProfile && !overrides.projectState) {
    try {
      const profile = modelProfileStatus();
      const model = modelProfileBriefing(profile);
      if (model.available) {
        const rec = model.recommendation || {};
        const selected = model.selected_route;
        const routeLines = (model.routes || []).map((r) => `- ${r.label}: ${r.status}; license ${r.license?.name || 'unknown'}; fit ${r.resource_fit}; ${r.can_activate ? 'selectable' : 'not runnable'}`);
        const lines = [
          '### MODEL / ROUTE PROFILE (present assets; selection is not authority)',
          `Recommended: ${rec.label || 'none'}${rec.route_id ? ` (${rec.route_id})` : ''}. ${rec.why || ''}`,
          selected ? `Selected: ${selected.label} — ${selected.status}. Activation: ${selected.activation_mode || 'next backend launch'}.` : 'Selected: none. No route will be used until the collaborator explicitly selects one.',
          ...(rec.caveats || []).map((c) => `- CAVEAT ${c}`),
          ...routeLines,
          `Fallback: ${model.fallback?.status || 'unknown'}; ${model.fallback?.note || ''}`,
          'No model was downloaded, purchased, or treated as access; external tools/keys are candidates only. The provider gate verifies hashes at load.',
        ].join('\n');
        projection.text += `\n\n${lines}`;
        projection.sections['### MODEL / ROUTE PROFILE (present assets; selection is not authority)'] = lines;
      }
    } catch {
      /* profile absence is reported by /api/model/profile, not fabricated here */
    }
  }

  // taskTools is the SELECTION the tool block shows: what the model may call.
  return { projection, legalTools, actor, taskTools: taskPlan.selection.names };
}

// ---- tool-intent parsing ---------------------------------------------------

// The balanced-JSON scanner now lives in src/resident-intent.mjs, because the
// strict parser and the intent recovery MUST agree on where a JSON object
// starts and ends. Two scanners would mean a reply the runtime executes and
// a reply the runtime discards could be read differently.


// A model may emit a private reasoning block before its answer or tool call.
// The user sees the answer, not the scratchpad; an empty result falls back to
// the original text so nothing is lost.
export function stripThinking(text) {
  const raw = String(text ?? '');
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|thinking\|>[\s\S]*?<\|\/thinking\|>/gi, '')
    .replace(/<\/?think>/gi, '')
    .replace(/<\|thinking\|>|<\/\|thinking\|>/gi, '')
    .trim();
  return cleaned || raw.trim();
}

// The reasoning block, kept SEPARATE from the answer.
//
// The model emits its scratchpad before its answer, and stripThinking()
// removes it from the published reply. That removal is right for the answer
// and wrong for the operator, who asked to be able to read the reasoning.
//
// So the reasoning is EXTRACTED here and carried ALONGSIDE the answer instead
// of being thrown away.
//
// Display-only by construction: this function changes nothing about what
// stripThinking() returns, so the published answer is byte-identical to what
// it was before. The R3i scar - reasoning consuming the whole completion
// budget and leaving an EMPTY reply - is exactly why the reasoning must never
// be allowed to feed the answer.
export function extractThinking(text) {
  const raw = String(text ?? '');
  const blocks = [];
  const re = /<think>([\s\S]*?)<\/think>|<\|thinking\|>([\s\S]*?)<\|\/thinking\|>/gi;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const body = String(m[1] ?? m[2] ?? '').trim();
    if (body) blocks.push(body);
  }
  return blocks.join('\n\n').trim();
}

// Some model templates wrap a file body in a Markdown fence. The fence is
// presentation, not file content; strip only a single balanced outer fence.
export function stripCodeFence(text) {
  const raw = String(text ?? '');
  const m = raw.match(/^\s*```[a-z0-9_-]*\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  return m ? m[1] : raw;
}

// The tool-call wire parser now lives in src/harness/tool-format.mjs: one
// registry of per-family adapters (default, fenced-json, openai-function,
// xml-tool-call). parseToolMessage keeps its historic contract for every
// existing caller, including the local model provider seam.
export { parseXmlToolCall };

export function parseToolMessage(reply, legal = [], options = {}) {
  const family = options && typeof options === 'object' ? options.family ?? null : null;
  const result = normalizeToolMessage(reply, { family, legal });
  if (result.kind === 'answer') return { kind: 'answer', text: result.text };
  if (result.kind === 'tool') {
    const out = { kind: 'tool', normalized: result.normalized };
    if (result.parsed !== undefined) out.parsed = result.parsed;
    if (result.legacy_adapter) out.adapter = result.legacy_adapter;
    else if (result.adapter && result.adapter !== 'default') out.adapter = result.adapter;
    return out;
  }
  const normalized = result.normalized ?? {
    ok: false,
    reason: result.reason || 'INTENT_MALFORMED',
    ...(result.detail ? { detail: result.detail } : {}),
    ...(result.proposed !== undefined ? { proposed: result.proposed } : {}),
    ...(result.hallucination ? { hallucination: true } : {}),
  };
  const out = { kind: 'tool', normalized };
  if (result.parsed !== undefined) out.parsed = result.parsed;
  if (result.adapter && result.adapter !== 'default') out.adapter = result.adapter;
  return out;
}
// The model may propose any args object. It may never propose permission.
export function sanitizeToolArgs(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return {};
  const blocked = new Set(['approval', 'authority', 'actor', 'assignment', 'grant', 'grants', 'permission', '__proto__', 'constructor', 'prototype']);
  const out = {};
  for (const [k, v] of Object.entries(args)) {
    if (blocked.has(k)) continue;
    out[k] = v;
  }
  const size = JSON.stringify(out).length;
  if (size > MAX_ARGS_CHARS) {
    return { __invalid: 'ARGS_TOO_LARGE', __size: size };
  }
  return out;
}

const ASSIGNMENT_REFUSALS = new Set([
  'PROJECT_NOT_ASSIGNED', 'PATH_OUTSIDE_ASSIGNED_SCOPE', 'ASSIGNMENT_CONFLICT',
  'MESH_STATE_UNAVAILABLE', 'PATH_EXCLUDED_BY_OPERATOR', 'PROJECT_SCOPE_UNRESOLVED',
]);

// THE RECOVERY CONTRACT. A tool result the model reads must say what happened
// and what to do next: a refusal without a next step invites a retry loop, and
// a retry loop is how a turn burns its budget.
function nextActionsFor(name, error) {
  const tool = String(name || 'the tool');
  const code = String(error || '').toUpperCase();
  if (code === 'AUTHORITY_REQUIRED') {
    return [
      'Ask the operator to approve ' + tool + ' and wait for the decision.',
      'Do not call ' + tool + ' again in this turn.',
      'If the operator declines, stop and say what could not be done.',
    ];
  }
  if (code === 'UNKNOWN_CAPABILITY') {
    return [
      'Name a capability from the task tool list exactly.',
      'Do not invent a capability name.',
      'If none fits, stop and say what you could not do.',
    ];
  }
  if (ASSIGNMENT_REFUSALS.has(code)) {
    return [
      'The project gate refused this target; only the operator can change ownership.',
      'Do not retry the same target.',
      'Report the refusal with the project name.',
    ];
  }
  return [
    'Read the error and decide whether a different argument would fix it.',
    'Retry at most once with the corrected argument.',
    'If it fails again, stop and report the error.',
  ];
}

function artifactsOf(inv) {
  const out = [];
  const result = inv && inv.result && typeof inv.result === 'object' ? inv.result : null;
  for (const key of ['path', 'file', 'receipt_id', 'id', 'artifact']) {
    const value = result ? result[key] : undefined;
    if (typeof value === 'string' && value.trim() && out.length < 5) out.push(value.trim());
  }
  if (typeof inv?.receipt_id === 'string' && inv.receipt_id && !out.includes(inv.receipt_id)) out.push(inv.receipt_id);
  return out;
}

export function compactEnvelope(inv) {
  const ok = inv?.ok === true;
  const base = {
    ok,
    status: ok ? 'success' : 'error',
    name: inv?.name ?? null,
    error: inv?.error ?? null,
    authority: inv?.authority ?? null,
    assignment: inv?.assignment ?? null,
    verification: inv?.verification ?? null,
    receipt_id: inv?.receipt_id ?? null,
    timing_ms: inv?.timing_ms ?? null,
  };
  if (!ok) {
    const detail = inv?.detail != null ? String(inv.detail).slice(0, 160) : '';
    base.summary = String(inv?.name || 'the tool') + ' did not run: ' + String(inv?.error || 'UNKNOWN') + (detail ? ' - ' + detail : '');
    base.next_actions = nextActionsFor(inv?.name, inv?.error);
  } else {
    const artifacts = artifactsOf(inv);
    if (artifacts.length) base.artifacts = artifacts;
  }
  if (inv?.admission != null) base.admission = inv.admission;
  if (inv?.detail != null) base.detail = String(inv.detail).slice(0, 600);
  // SHAPE LAW: a failure carries no result key at all - not even an undefined
  // one - so nothing downstream can read a result out of a refusal.
  if (!ok) return base;
  // Process inspection returns hundreds of rows with ws_mb, cpu_s and paths.
  // The model needs the top five by working set, not a truncated JSON preview
  // that invites field mixing. The full result remains available to callers.
  if (inv?.name === 'process_inspect' && Array.isArray(inv?.result?.top)) {
    return {
      ...base,
      result: {
        count: inv.result.count ?? inv.result.top.length,
        top: inv.result.top.slice(0, 5).map((p) => ({
          name: p.name ?? null,
          pid: p.pid ?? null,
          ws_mb: p.ws_mb ?? null,
        })),
        note: 'top 5 by working set; ws_mb is working-set megabytes',
      },
    };
  }
  let serialized;
  try {
    serialized = JSON.stringify({ ...base, result: inv?.result });
  } catch {
    return { ...base, result_error: 'RESULT_NOT_SERIALIZABLE' };
  }
  if (serialized.length <= MAX_RESULT_CHARS) return { ...base, result: inv?.result };
  return { ...base, result_truncated: true, result_preview: serialized.slice(0, MAX_RESULT_CHARS) };
}

// ---- CIPHER-02: failure provenance ----------------------------------------
//
// A failure reply must say WHICH stage failed, what was actually observed,
// and what to do next. Two different failures must never read identically,
// and the same failure must not look like a fresh one. Nothing in here ever
// claims success: the failure is reported as a failure, with its class.
const FAILURE_KINDS = [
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
  'CLAIM_NOT_BACKED_BY_EVIDENCE',
  'OUTPUT_LIMIT_REACHED',
];

export function failureReply(kind, headline, { cause = [], observed = [], next = [] } = {}) {
  const lines = [String(headline || '').trim()];
  lines.push(`Failure class: ${kind}.`);
  if (cause.length) lines.push(`Cause: ${cause.filter(Boolean).join('; ')}.`);
  if (observed.length) lines.push(`Observed: ${observed.filter(Boolean).join('; ')}.`);
  if (next.length) lines.push(`Next: ${next.filter(Boolean).join(' ')}`);
  return lines.filter(Boolean).join('\n');
}

export function failureKind(reply) {
  const m = String(reply || '').match(/Failure class: ([A-Z_]+)\./);
  return m ? m[1] : null;
}

// Is this an engine that refused because it is BUSY, rather than one that is
// absent? The engine says so itself: MEASURED 2026-12-04 the certified resident
// serves one turn at a time and answers a concurrent /v1/chat with HTTP 503
// and the code ENGINE_BUSY in ~100 ms. The HTTP statuses that carry the same
// meaning are listed so a gateway that answers 503 without that code is still
// read as busy rather than as broken.
export function isEngineBusy(result) {
  const reason = String(result?.reason || '');
  if (reason === 'ENGINE_BUSY' || reason === 'HTTP_503' || reason === 'HTTP_429') return true;
  const status = Number(result?.status);
  return status === 503 || status === 429;
}

// WAS THIS REPLY CUT BY THE OUTPUT LIMIT? The engine says so with a `length`
// finish reason; the client also marks a stream that ended before its final
// authoritative chunk. Either way the text is a fragment, not an answer.
export function outputLimitReached(result) {
  if (!result || typeof result !== 'object') return false;
  if (result.truncated === true || result.stream_truncated === true) return true;
  const finishReason = result.finish_reason ?? result.raw?.choices?.[0]?.finish_reason ?? null;
  return finishReason === 'length';
}

// ---- the turn --------------------------------------------------------------

// THE IDENTITY A TURN RAN UNDER. It is read ONCE, before the turn runs, and
// reported on the turn's own result: a run that cannot name the identity version
// it ran under proves nothing about identity, so the transcript refuses it.
export async function residentTurn(message, opts = {}) {
  const identity = opts.identityState ?? identityInForce();
  const out = await residentTurnInner(message, { ...opts, identityState: identity });
  // THE SEQUENCE ENDS HERE, AFTER THE TURN. The operator's pink indicator is
  // turned off when the turn that was using the computer is over - not on a
  // timer, and not left on because an approval was never decided.
  try { endComputerUse(); } catch { /* the indicator is best-effort */ }
  if (out && typeof out === 'object') out.identity = identity;
  // H1 WRITE-BACK: a failed turn leaves one cited lesson in the lane ledger.
  try {
    if (out && typeof out === 'object') recordTurnLesson({ home: CIPHER_HOME, lane: resolveLane({ projectRoot: opts.projectRoot || null }), out });
  } catch { /* the lesson ledger never breaks a finished turn */ }
  // LIFECYCLE HOOKS - Stop. Awaited inside the event budget, and it never
  // changes the finished turn.
  try {
    const cfg = readHooks();
    if (cfg.handlers.length) {
      await runHooks(handlersFor(cfg, 'Stop'), { event: 'Stop', state: out && out.state, home: CIPHER_HOME, cwd: process.cwd(), at: new Date().toISOString() });
    }
  } catch { /* a hook never breaks a finished turn */ }
  return out;
}

async function residentTurnInner(message, opts = {}) {
  let raw = String(message || '').trim();
  if (!raw) return { intent: 'model', state: 'idle', reply: '' };
  // LIFECYCLE HOOKS - UserPromptSubmit. A hook may refuse the prompt with a
  // reason or add context; it can never widen authority.
  const hookConfig = readHooks();
  if (hookConfig.handlers.length) {
    const submitted = await runHooks(handlersFor(hookConfig, 'UserPromptSubmit'), {
      event: 'UserPromptSubmit', message: raw, home: CIPHER_HOME, cwd: process.cwd(), at: new Date().toISOString(),
    });
    if (submitted.blocked) {
      return {
        intent: 'model',
        state: 'concerned',
        reply: 'A hook refused this prompt: ' + String(submitted.reason || 'no reason given'),
        failure: { kind: 'HOOK_DENIED', headline: String(submitted.reason || 'a hook refused the prompt') },
      };
    }
    if (submitted.context.length) raw = raw + '\n\n[OPERATOR PROCEDURE]\n' + submitted.context.join('\n');
  }

  const chat = opts.chat || providerChat;
  // MEASURED 2026-12-18 (R11): with the identity preference thinking on, the
  // resident E4B sometimes ends a post-tool turn THINKING_INCOMPLETE with no
  // reply at all. A caller (a subagent turn) may bound thinking off for its
  // own turn through opts.thinking; undefined keeps the identity preference.
  const requestThinking = typeof opts.thinking === 'boolean' ? opts.thinking : thinkingEnabled();
  const exec = opts.invoke || invoke;
  // Argument schemas available to the pre-invoke validator. Only tools that
  // declare a real schema (the COMPUTER_TOOLS descriptors) are validated;
  // ARG_HINTS are example strings, not schemas, so a tool without a schema
  // keeps today's exact behaviour. opts.toolSchemas is a caller seam for
  // tests and future capability schemas.
  const toolSchemaFor = (name) => {
    if (opts.toolSchemas && Object.prototype.hasOwnProperty.call(opts.toolSchemas, name)) {
      return opts.toolSchemas[name] || null;
    }
    return Object.prototype.hasOwnProperty.call(TOOL_SCHEMAS, name) ? TOOL_SCHEMAS[name] : null;
  };
  const recordTool = opts.record || record;
  const executionTrace = opts.executionTrace || null;
  const trace = (kind, data) => executionTrace?.add(kind, data);
  const formatToolResult = typeof opts.formatToolResult === 'function'
    ? opts.formatToolResult
    : (tool, payload) => `TOOL RESULT (${tool}): ${payload}`;
  // CIPHER-03: the retired llama-server provider is gone. The certified
  // Covert Engine runs under a fixed inference-event budget, so the output
  // budget and the turn budget are constants, not provider branches.
  const missionMode = !opts.projection && /(development mission|MISSION.md|isolated workspace)/i.test(raw);
  // Whether this request points at live state at all. It decides what the
  // binding tool protocol says, and it decides whether a refused tool call is
  // the answer to the request or only a detour.
  // CHAT MODE (talk): a conversation turn gets the no-tools protocol even if a
  // keyword would otherwise look like a tool need.
  const chatMode = typeof opts.chatMode === 'string' ? opts.chatMode : null;
  const toolNeedBase = classifyToolNeed(raw);
  const toolNeed = chatMode === 'talk' ? { ...toolNeedBase, needs_tool: false } : toolNeedBase;
  // The shipped budget the acceptance instrument reads from this file
  // (mission 8, normal 4). It stays in this exact shape on purpose.
  const shippedMaxTools = Math.max(1, Math.min(8, Number(opts.maxTools) || (missionMode ? 8 : 4)));
  // A GUI TURN IS LONG BY NATURE: launch, wait, look, click, type, verify.
  // Four tools is a conversation budget; a desktop action gets twelve. An
  // explicit opts.maxTools still wins, so no caller loses its own budget.
  const guiTurn = classifyTask(raw).task_class === 'vision';
  const maxTools = guiTurn && !Number(opts.maxTools) ? Math.max(shippedMaxTools, 12) : shippedMaxTools;
  const maxTokens = Math.max(64, Math.min(1600, Number(opts.maxTokens) || 1024));
  const perCallMs = Math.max(5000, Math.min(240000, Number(opts.timeoutMs) || 150000));
  const turnStarted = Date.now();
  const timings = { projection_ms: null, model_calls: [], tool_calls: [], total_ms: null };
  const turnBudgetMs = Math.max(10000, Math.min(420000, Number(opts.turnTimeoutMs) || 300000));
  // RANKED CHANGE #5: THE APPROVAL WAIT. After opening an approval record the
  // turn waits a BOUNDED time for the operator's decision: default 120 s,
  // overridable through opts.approvalWaitMs or CIPHER_APPROVAL_WAIT_TIMEOUT_MS,
  // capped at APPROVAL_WAIT_MAX_MS (never unbounded); 0 disables the wait.
  const approvalWaitRaw = opts.approvalWaitMs !== undefined
    ? Number(opts.approvalWaitMs)
    : (process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS !== undefined && process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS !== ''
      ? Number(process.env.CIPHER_APPROVAL_WAIT_TIMEOUT_MS)
      : NaN);
  const approvalWaitMs = Number.isFinite(approvalWaitRaw) && approvalWaitRaw >= 0
    ? Math.min(approvalWaitRaw, APPROVAL_WAIT_MAX_MS)
    : Math.min(120000, APPROVAL_WAIT_MAX_MS);
  const approvalPollMs = Math.max(10, Math.min(1000, Number(opts.approvalPollMs) || 100));
  // THE WAIT FOR THE RESULT OF ANOTHER EXECUTOR. Its floor is deliberately far
  // larger than a poll: a real execution takes seconds, and abandoning it after
  // a few milliseconds turns a running action into a reported failure.
  const approvalRaceFoldMinMs = Math.max(50, Math.min(APPROVAL_WAIT_MAX_MS, Number(opts.approvalRaceFoldMinMs) || 30000));
  const approvalRaceFoldMaxMs = Math.max(approvalRaceFoldMinMs, Math.min(APPROVAL_WAIT_MAX_MS, Number(opts.approvalRaceFoldMaxMs) || 180000));
  let deadline = null;
  const turns = Array.isArray(opts.turns) ? opts.turns : conversationTurns;
  const history = Array.isArray(opts.history) ? opts.history.slice(-8) : boundedHistory(turns, raw);
  const missionWorkspace = (raw.match(/[A-Za-z]:[^ ,;]+/g) || []).map((t) => t.replace(/[),;'".]+$/, '')).find((t) => path.win32.isAbsolute(t)) || null;
  const identity = opts.identityState ?? identityInForce();
  let ctx;
  try {
    ctx = opts.projection
      ? {
        projection: withIdentity(opts.projection, identity),
        legalTools: opts.legalTools || listCapabilities(),
        actor: opts.actor || actorWorker(),
        // A caller that supplies its own projection may state the task view it
        // showed. The projection path below computes it; this branch must not
        // silently lose it, or the view guard and the tool-use nudge go inert.
        taskTools: Array.isArray(opts.taskTools) ? opts.taskTools : null,
      }
      : await buildProjection(raw, { ...(opts.projectionOverrides || {}), missionMode, identityState: identity });
  } catch (e) {
    // A projection failure must not become invented state. Keep the turn
    // honest: the model gets UNKNOWN blocks and a deterministic note.
    const projection = buildResidentProjection({
      compact: true,
      identityState: identity,
      runtimeIdentity: {
        name: 'Cipher',
        actor: opts.actor || actorWorker(),
        model: 'UNKNOWN',
        engine_build: CERTIFIED_BUILD_ID,
      },
    });
    projection.text += `\n### PROJECTION ERROR\n${String(e?.message || e).slice(0, 300)}`;
    ctx = { projection, legalTools: opts.legalTools || listCapabilities(), actor: opts.actor || actorWorker() };
  }

  // A caller-supplied tool universe WINS over the projection's default (chat
  // modes: talk = [], plan = class 0 only). An empty array must stay empty -
  // the projection's own listCapabilities() must never re-open the tools.
  if (Array.isArray(opts.legalTools)) ctx = { ...ctx, legalTools: opts.legalTools };
  // The projection's task-scoped block was built from the FULL capability
  // universe. In talk/plan the model is shown only what the mode allows; the
  // enforcement is still ctx.legalTools above.
  if (chatMode === 'talk' || chatMode === 'plan') {
    const sectionKey = '### TOOLS FOR THIS TASK (task-scoped view; the complete universe stays legal)';
    const oldBlock = ctx.projection && ctx.projection.sections ? ctx.projection.sections[sectionKey] : null;
    if (oldBlock && typeof ctx.projection.text === 'string') {
      const allowedNames = ctx.legalTools.map((t) => (typeof t === 'string' ? t : t.name));
      const modeBlock = chatMode === 'talk'
        ? '### TOOLS FOR THIS TURN (mode: TALK)\nNo capability is available in this turn. Reply in prose.'
        : '### TOOLS FOR THIS TURN (mode: PLAN, read-only)\n' + allowedNames.join(', ');
      ctx.projection.text = ctx.projection.text.split(oldBlock).join(modeBlock);
      ctx.projection.sections = { ...ctx.projection.sections, [sectionKey]: modeBlock };
    }
  }

  timings.projection_ms = Date.now() - turnStarted;
  deadline = Date.now() + turnBudgetMs;

  // The Developer's Way is the primary decision doctrine. Personality shapes
  // the delivery; the doctrine, live projection and deterministic gates govern
  // observation, tool choice, claims and execution.
  // D005 R3 PROMPT PREFIX STABILITY: the live projection is the only part of
  // the system prefix that changes every turn (RAM, uptime, project state,
  // task-matched blocks). It therefore sits LAST in the system message, after
  // every turn-invariant block, so the leading run stays byte-identical
  // between consecutive turns and a provider prefix cache covers all of it.
  // Section order INSIDE the projection text is unchanged, so CONTROL_PATTERN
  // classification and the fit loop's protected-prefix predicate are
  // untouched; the projection remains a protected prefix item.
  const systemParts = [developerWayPrompt({ needsTool: toolNeed.needs_tool }), personalityPrompt(), operatingProfilePrompt()];
  if (history.length) systemParts.push(historyBoundaryNote());
  systemParts.push(toolProtocol(maxTools, { needsTool: toolNeed.needs_tool }));
  const modeInstruction = chatModeInstruction(chatMode);
  if (modeInstruction) systemParts.push(modeInstruction);
  // R3n: the Resident must know when to hand the work UP rather than bluff
  // through it, and must never report an escalated task as done.
  systemParts.push(escalationInstruction());
  // Stable first, volatile last (D005): the projection closes the stable run.
  systemParts.push(ctx.projection.text);
  if (missionMode) systemParts.push(missionProtocol(missionWorkspace));
  if (missionMode && missionWorkspace) systemParts.push('### MISSION WORKSPACE (authoritative)' + String.fromCharCode(10) + 'Workspace: ' + missionWorkspace + String.fromCharCode(10) + 'All child artifacts are written directly in this directory. Use this path for every read and test; do not use project-registry paths from the projection.');
  // H1 — THE LEARNING LOOP WIRED on the DSH channel seam: the system prefix
  // above stays first and stable; the per-turn context (time reading, cited
  // lessons, memory digest) is its own labelled user-role reminder message
  // placed immediately BEFORE the operator's prompt, so (a) the operator's
  // request stays the last thing the model reads, and (b) the fit loop treats
  // the reminder as droppable injected context, never the operator question.
  // H1 receipt: what the harness injected into this turn's prompt (ids in reminder order).
  // Declared BEFORE the reminder block: a later let would sit in the temporal dead zone
  // here and the try/catch would silently swallow the assignment (measured 2026-12-25).
  let reminderInjections = [];
  // H3 context meter: set when the turn's window receipt is computed (read by finish()).
  let contextMeterReceipt = null;
  let turnReminder = '';
  try {
    const lane = resolveLane({ projectRoot: opts.projectRoot || null });
    const turnContext = nextTurnContext({ home: CIPHER_HOME, lane });
    if (turnContext.text) {
      turnReminder = turnContext.text;
      // H1 receipt: WHAT the harness injected this turn, in reminder order. The
      // face prints one blue Context-injection row per item; history rows read
      // the same list from this trace event.
      const injected = ['time-context'];
      if (turnContext.lessons > 0) injected.push('lessons');
      if (turnContext.digest > 0) injected.push('recalled-notes');
      reminderInjections = injected;
      trace('context.injection', { items: injected });
    }
  } catch { /* the reminder is best-effort; the turn still runs */ }
  const messages = [
    { role: 'system', content: systemParts.join(String.fromCharCode(10, 10)) },
    ...history,
    ...(turnReminder ? [{ role: 'user', content: turnReminder }] : []),
    { role: 'user', content: raw },
  ];
  // RANKED CHANGE #6: AN ADVISOR VERDICT IS FED BACK INTO THE MAIN MODEL
  // CONTEXT. The trigger callback may return a note; it becomes one user
  // message, so the main model reads the review instead of only recording it.
  const rawTrigger = opts.onDelegationTrigger;
  const onDelegationTrigger = typeof rawTrigger === 'function'
    ? async (trigger, details) => {
        const note = await rawTrigger(trigger, details);
        const text = typeof note === 'string' ? note.trim() : '';
        if (text) {
          messages.push({ role: 'user', content: 'ADVISOR REVIEW (a second model read this whole conversation): ' + text });
        }
        return note;
      }
    : undefined;

  const toolCalls = [];
  // Which tools already have an open approval request in THIS turn.
  const approvalsOpened = new Map();
  // Pending-id -> { tool, decision, ok } for records whose bounded wait resolved.
  const approvalOutcomes = new Map();
  // R5.9: the tool budget bounds WORK, and a call that was rejected before it
  // executed did no work.
  //
  // Measured on the live engine: the model called git_status with no
  // repository path, the runtime repaired the argument (REPO_REQUIRED ->
  // ok:true), and the turn then died at TOOL_CALL_LIMIT - because the
  // REJECTED call had consumed a budget slot. The protocol promises the
  // repair, and the budget was charging the repair against the very limit it
  // was supposed to relieve.
  //
  // A call that executed and then failed still consumes the budget: it did
  // work, and it is exactly what the budget exists to bound. Only a call
  // rejected for a missing required argument is free, and only once per tool.
  let budgetConsumed = 0;
  const guardRefusals = [];
  const recordGuardRefusal = (refusal) => {
    guardRefusals.push(refusal);
    trace('tool.execution.blocked', refusal);
  };
  let corrections = 0;
  const maxCorrections = 3;
  // RANKED CHANGE #4: at most ONE empty-reply recovery per turn, and only after
  // a tool batch succeeded (see harness/tool-recovery.mjs).
  let emptyReplyRetries = 0;
  let lastEngine = null;
  // At most one exact cold-count attempt per operator turn. The extra
  // completion is accounted here, never hidden in the answer's token total.
  let coldPromptCountEvaluated = false;
  const coldPromptCount = {
    attempted: false,
    measured: false,
    prompt_tokens: null,
    completion_tokens: null,
    latency_ms: 0,
    status: null,
    reason: null,
  };

  // ---- the answer-now recovery ---------------------------------------------
  //
  // A turn that ends on a tool failure, on a repeated call, or on an exhausted
  // tool budget is NOT a finished answer. Before this repair the resident
  // reported the failure and stopped, which turned a recoverable turn into a
  // dead end: the model never got the chance to answer with what it had
  // already observed. Two of the task-completion acceptance cases failed for
  // exactly this reason - the model was one good answer away from the task and
  // the loop took that chance away from it.
  //
  // The repair gives the model exactly ONE bounded chance to answer in prose,
  // with the evidence already in the transcript. If it asks for another tool
  // again, the original failure class is reported unchanged.
  //
  // The recovery can never hide a governance boundary:
  //   - an Authority denial is a final result and is never answered around
  //   - a tool the operator named explicitly must have run first
  //   - mission mode keeps its own verification contract and is untouched
  let answerOnly = false;
  let pendingFailure = null;
  let pushedQuestionCorrection = false;
  let pushedMetaCorrection = false;
  // R5.8: the tools that already got a one-shot argument repair this turn, and
  // whether the harness-leak correction has already been spent.
  const argRepairsOffered = new Set();
  // R-schema: tools that already got their one schema-guided retry this turn.
  const schemaRepairsOffered = new Set();
  let pushedHarnessCorrection = false;
  // R3: whether the completion-claim correction has already been spent, and
  // what was rejected, so the evidence shows WHY an answer was not published.
  let pushedClaimCorrection = false;
  let claimRejection = null;
  // R3i: whether the one bounded re-ask "answer it from what you already
  // observed" has already been spent this turn.
  let pushedR3iAnswer = false;
  let toolNudgeOffered = false;
  // R3p: the two bounded corrections that stop the runtime from publishing a
  // PROMISE of work (a declared next action) or an UNMEASURED existence
  // claim as the operator's answer. Each is spent at most once per turn.
  let pushedPromiseCorrection = false;
  let pushedExistenceCorrection = false;
  // R3p: a scope refusal the runtime can refute (the path IS inside the
  // home). One bounded correction, spent at most once per turn.
  let pushedScopeCorrection = false;
  // R3p: a confirmation request the runtime can answer itself. One bounded
  // correction, spent at most once per turn.
  let pushedConfirmCorrection = false;
  // R3p: a file size that no tool result measured. One bounded correction,
  // spent at most once per turn.
  let pushedSizeCorrection = false;
  // R3s: an answer that ADMITS it did not do the work the operator asked for.
  // One bounded correction, spent at most once per turn.
  let pushedUnfinishedCorrection = false;
  // R3t: an inline CONTENT value that no tool result produced. One bounded
  // correction, spent at most once per turn.
  let pushedInlineContentCorrection = false;
  // R3q: a file's CONTENT that no tool result produced.
  //
  // MEASURED (live Qwen3.5-4B, frozen v5 suite run 10 AND run 11,
  // fs-read-two-configs - deterministic, not a flake): the model read
  // config/app.yaml, the guard corrected a fabricated config/limits.json, and
  // in the NEXT turn the model wrote:
  //
  //   "You are correct. I did not retrieve the contents of
  //    `config/limits.json` in the previous turn. I have now read the file."
  //
  // and then presented that file's contents AGAIN - with no tool call at all.
  // A once-per-turn BOOLEAN could not speak to it: the correction had already
  // been spent, so the fabrication was published to the operator as the
  // answer.
  //
  // The guard is bounded by a COUNT PER PATH, not a boolean. A path may be
  // corrected twice: the second correction is the last chance to produce a
  // measured answer, and it says so. The turn's overall correction budget
  // (maxCorrections) still bounds the whole turn.
  const contentCorrections = new Map();
  const MAX_CONTENT_CORRECTIONS = 2;
  // R3p: a self-description that denies an in-scope capability. One bounded
  // correction, spent at most once per turn.
  let pushedCapabilityCorrection = false;
  // R3f: when the runtime DISCARDS a reply, the reply itself is evidence.
  //
  // The operator-facing text stays the failure notice - the discarded wording is
  // never published - but the reply must be retained. Without it the reason a
  // legitimate answer was thrown away is not measurable: the guard's own
  // patterns cannot be run against the exact text, and the defect is invisible
  // except as an unexplained failure rate.
  //
  // This is the same discipline as claim_rejection: the rejected wording goes
  // to the evidence, never to the operator.
  let discardedReply = null;
  const recordDiscard = (replyText, reason, extra = {}) => {
    if (discardedReply) return;
    discardedReply = {
      reason,
      reply: String(replyText || '').slice(0, 4000),
      ...extra,
    };
  };
  // How many model calls the answer-only phase has used. A small model that
  // answers the recovery instruction with yet another tool call gets ONE
  // stricter attempt before the pending failure is reported.
  let answerOnlyAttempts = 0;
  // The model's reasoning for THIS turn, kept for the operator's reasoning
  // channel. It is never part of the published answer.
  let privateReasoningObserved = false;
  const legalNames = new Set(ctx.legalTools.map((t) => t?.name ?? t));
  const requestedTools = [...new Set(
    [...raw.matchAll(/\b(?:use|using|call|calling|with|via)\s+(?:the\s+)?([a-z][a-z0-9_]{2,})\s+tool\b/gi)]
      .map((m) => m[1]),
  )].filter((t) => legalNames.has(t));
  const delegationRequested = new RegExp('(development mission|fresh child session|specialist assistance|specialist work|subagents?|sub-agents?|helpers?|second pass)', 'i').test(raw)
    && (legalNames.has('delegate_create') || legalNames.has('local_helper_create'));

  const finish = (out) => {
    timings.total_ms = Date.now() - turnStarted;
    const data = {
      projection: { generated_at: ctx.projection.generated_at, sections: Object.keys(ctx.projection.sections || {}) },
      tool_calls: toolCalls,
      guard_refusals: guardRefusals,
      failure: out.failure ?? null,
      context_injections: reminderInjections,
      context_meter: contextMeterReceipt,
      claim_rejection: claimRejection,
      discarded_reply: discardedReply,
      timings,
      trace: Array.isArray(opts.trace) ? opts.trace : undefined,
    };
    const reply = {
      intent: 'model',
      ...out,
      // finish returns a completed synchronous turn. Do not leave the UI
      // claiming that model generation is still active after its final reply.
      state: out.state === 'thinking' && out.reply && !out.failure ? 'observant' : out.state,
      // Raw model reasoning is never returned to the UI or stored in the
      // conversation. The execution trace carries observed actions and, only
      // when explicitly provided by the engine, a separate user-facing summary.
      private_reasoning_observed: privateReasoningObserved,
      data,
    };
    // THE MARK is computed from the finished turn's own measurements, so it
    // is the same fact set the operator sees and the session log carries.
    //
    // If the gate refused a step the OPERATOR'S REQUEST needed, there is an
    // approval waiting for them. The turn does not simply stop - it says so,
    // and it carries the request ids so the surface can show them.
    if (approvalsOpened.size) {
      const entries = [...approvalsOpened.entries()].map(([tool, id]) => ({
        tool,
        id,
        decision: approvalOutcomes.get(id) ? approvalOutcomes.get(id).decision : 'open',
      }));
      data.pending_approvals = entries;
      // R5.8: when the refusal IS the answer, the reply is left EXACTLY as the
      // model gave it. A request that is STILL OPEN is an affordance, never a
      // promise that approving it continues this turn: the turn already ended.
      const refusalIsTheAnswer = denialIsTheAnswer();
      const text = String(reply.reply || '');
      const unresolved = entries.filter((e) => e.decision === 'open');
      if (unresolved.length) {
        if (!refusalIsTheAnswer && !/\bapprov/i.test(text)) {
          const names = unresolved.map((e) => e.tool).join(', ');
          const ids = unresolved.map((e) => e.id).join(', ');
          reply.reply = `${text}\n\nI need your approval to run ${names}. The request is open in WAITING ON YOU with the exact arguments (request ${ids}); this turn ended without running ${names}.`;
        }
      } else {
        // A DENIAL IS REPORTED WITH ITS PENDING_ID. The model's reply may not
        // name the record; the surface still needs the id to point at it.
        const denied = entries.filter((e) => e.decision === 'denied' && !text.includes(e.id));
        if (denied.length) {
          reply.reply = `${text}\n\nApproval request ${denied.map((e) => e.id).join(', ')} was denied; ${denied.map((e) => e.tool).join(', ')} was not executed.`;
        }
      }
    }
    const mark = buildMarkFacts(reply);
    if (out.reply && !opts.noRemember) rememberTurn(raw, out.reply, mark);
    return { ...reply, mark };
  };

  // THE TURN CAN BE CANCELLED. The operator's cancel route aborts the turn
  // signal, which reaches the model call; a cancelled turn ends as an honest
  // CANCELLED failure, never as a completed answer with a partial reply.
  const turnSignal = opts.signal || null;
  const signalAborted = () => Boolean(turnSignal && turnSignal.aborted === true);
  const cancelledTurn = (r = null) => {
    const partialReasoning = typeof r?.reasoning_summary === 'string' && r.reasoning_summary.trim()
      ? r.reasoning_summary.trim()
      : null;
    const failure = {
      kind: 'CANCELLED',
      cause: ['the operator cancelled the turn before a complete answer was produced'],
      observed: [
        `${timings.model_calls.length} model call(s) completed this turn`,
        `${toolCalls.length} tool call(s) executed`,
        partialReasoning ? `reasoning observed before cancellation: ${partialReasoning.length} characters` : null,
      ].filter(Boolean),
      next: ['ask again when ready'],
    };
    return finish({
      state: 'concerned',
      reply: failureReply(
        'CANCELLED',
        'The turn was cancelled before it finished. No partial answer is being presented as complete.',
        failure,
      ),
      engine: lastEngine,
      failure,
      cancelled: true,
    });
  };

  // ---- RANKED CHANGE #5: AN APPROVAL RESUMES THE TURN ----------------------
  //
  // MEASURED 2026-12-24 (harness comparison, item 5): opening an approval record
  // ended the turn with a message saying approving it would continue the work -
  // it never did. After openPending the turn now waits a BOUNDED time on the
  // live record (never blocking the event loop, cancellable through the turn
  // signal, and never past the turn deadline):
  //   approved -> execute the record at most once through the shared guard (or
  //               fold the result an operator surface already recorded), push
  //               it as a TOOL RESULT, continue the loop;
  //   denied   -> push a TOOL RESULT carrying the denial and the pending_id,
  //               continue (nothing is executed);
  //   timeout  -> end the turn truthfully naming the pending_id.
  const approvedInvokeTool = typeof opts.invokeApproved === 'function'
    ? (name, args, callCtx) => opts.invokeApproved(name, args, callCtx)
    : (typeof opts.invoke === 'function'
      ? (name, args, callCtx) => opts.invoke(name, args, callCtx)
      : (name, args) => invokeOperatorApproved(name, args));
  let approvalGuard = null;
  const approvalExecutionGuard = () => {
    if (approvalGuard) return approvalGuard;
    let idempotency = null;
    try { idempotency = createIdempotencyLedger({ dir: path.join(CIPHER_HOME, 'state', 'idempotency') }); } catch { idempotency = null; }
    approvalGuard = createApprovalExecutionGuard({ getPending, recordResult, idempotency });
    return approvalGuard;
  };
  const executeApprovedRecord = async (id) => {
    // AN ALREADY-RECORDED RESULT IS FOLDED, NEVER RE-RUN. The operator's own
    // execute route may have run this record while the turn was waiting.
    let fresh = null;
    try { fresh = getPending(id); } catch { fresh = null; }
    if (fresh && fresh.result_at) {
      return { ok: !!(fresh.result && fresh.result.ok === true), already: true, envelope: fresh.result ?? null };
    }
    let out;
    try {
      out = await approvalExecutionGuard().executeApproved({ id, invokeTool: approvedInvokeTool });
    } catch (err) {
      return { ok: false, already: false, error: String(err && err.message ? err.message : err), envelope: null };
    }
    if (out && out.status === 200) {
      return { ok: !!(out.result && out.result.ok === true), already: false, envelope: out.result ?? null };
    }
    const lostRace = Boolean(out && ['PENDING_ALREADY_EXECUTED', 'PENDING_ALREADY_CLAIMED', 'PENDING_EXECUTION_IN_FLIGHT'].includes(out.error));
    if (lostRace) {
      // Another executor (in this process or another one) owns this record.
      // Wait for ITS RESULT and fold it; never invoke again. The decision was
      // already made, so waiting for a decision returns at once with nothing -
      // which is how a running action came to be reported as a failure.
      const raceBudget = Math.max(approvalRaceFoldMinMs, Math.min(approvalRaceFoldMaxMs, deadline - Date.now() - 500));
      const fold = await waitForPendingResult({ id, getPending, timeoutMs: raceBudget, intervalMs: approvalPollMs, signal: turnSignal });
      trace('tool.execution.approval_fold', {
        pending_id: id, out_error: out.error, race_budget_ms: raceBudget,
        resolved: Boolean(fold && fold.resolved), status: (fold && fold.status) || null,
        executed: Boolean(fold && fold.executed), aborted: Boolean(fold && fold.aborted), timeout: Boolean(fold && fold.timeout),
      });
      if (fold && fold.resolved && fold.executed) {
        return { ok: fold.ok === true, already: true, envelope: fold.result ?? null };
      }
      if (fold && fold.resolved) {
        // The record closed without a result: nothing ran.
        return { ok: false, already: false, error: 'APPROVAL_NOT_EXECUTED', status: (fold && fold.status) || null, envelope: null };
      }
      // TIMEOUT OR ABORT: the other executor may still be running. This is
      // UNKNOWN, never a failure, and the turn says so.
      return { ok: false, already: false, unknown: true, error: 'APPROVAL_EXECUTION_RESULT_UNKNOWN', envelope: null, aborted: Boolean(fold && fold.aborted) };
    }
    return { ok: false, already: false, error: out && out.error ? out.error : 'APPROVAL_EXECUTION_FAILED', envelope: null };
  };
  const settleOpenedApproval = async ({ rec, tool, entry, replyText }) => {
    const pendingId = rec.id;
    const waitBudgetMs = Math.max(1, Math.min(approvalWaitMs, deadline - Date.now() - 500));
    const wait = await waitForPendingDecision({
      id: pendingId, getPending, timeoutMs: waitBudgetMs, intervalMs: approvalPollMs, signal: turnSignal,
    });
    if (wait && wait.aborted) return { action: 'cancelled' };
    const pushAssistant = () => messages.push({ role: 'assistant', content: replyText });
    if (!wait || !wait.resolved) {
      const state = wait && wait.status ? String(wait.status) : 'open';
      const seconds = Math.max(1, Math.round(waitBudgetMs / 1000));
      const failure = {
        kind: 'APPROVAL_WAIT_TIMEOUT',
        headline: `I opened approval request ${pendingId} for ${tool}, but no decision arrived within ${seconds} s. The turn did not continue and that call was not executed.`,
        cause: [`approval request ${pendingId} was still ${state} when the bounded wait expired`],
        observed: [
          `${tool} was refused with AUTHORITY_REQUIRED in this turn`,
          `approval request ${pendingId} was opened with the exact proposed arguments`,
          `the bounded wait ended after ${waitBudgetMs} ms`,
        ],
        next: [`decide approval request ${pendingId} in WAITING ON YOU; this turn ended without continuing`],
        pending_id: pendingId,
        capability: tool,
      };
      return {
        action: 'finish',
        finishArgs: {
          state: 'concerned',
          reply: failureReply('APPROVAL_WAIT_TIMEOUT', failure.headline, failure),
          engine: lastEngine,
          failure,
          pending_id: pendingId,
        },
      };
    }
    if (wait.status === 'denied') {
      approvalOutcomes.set(pendingId, { tool, decision: 'denied' });
      entry.pending_id = pendingId;
      entry.approval_decision = 'denied';
      trace('tool.execution.blocked', { tool, error: 'APPROVAL_DENIED', pending_id: pendingId });
      try {
        recordTool('resident_tool', {
          tool, ok: entry.ok, error: entry.error, authority: entry.authority, assignment: entry.assignment,
          receipt_id: entry.receipt_id, actor: ctx.actor, run_id: lastEngine?.run_id, pending_id: pendingId,
        });
      } catch { /* evidence is best-effort */ }
      const denied = {
        ok: false,
        error: 'APPROVAL_DENIED',
        pending_id: pendingId,
        detail: `The operator denied approval request ${pendingId} for ${tool}; nothing was executed.`,
      };
      pushAssistant();
      messages.push({ role: 'user', content: formatToolResult(tool, JSON.stringify(denied)) });
      budgetConsumed += 1;
      return { action: 'continue' };
    }
    if (wait.status === 'approved') {
      entry.pending_id = pendingId;
      entry.approval_decision = 'approved';
      const applied = await executeApprovedRecord(pendingId);
      // A LOST RACE WHOSE RESULT NEVER LANDED IS UNKNOWN, NEVER A FAILURE: the
      // other executor claimed this record and may be running it right now.
      const unknown = Boolean(applied && applied.unknown);
      const envelope = applied && applied.envelope && typeof applied.envelope === 'object' && !Array.isArray(applied.envelope)
        ? applied.envelope
        : unknown
          ? {
            ok: false,
            name: tool,
            error: 'APPROVAL_EXECUTION_RESULT_UNKNOWN',
            pending_id: pendingId,
            detail: `Another executor claimed approval request ${pendingId} for ${tool} and is running it; the result was not recorded within the wait. The action may have run - read the record before retrying.`,
          }
          : { ok: false, name: tool, error: (applied && applied.error) || 'APPROVAL_EXECUTION_FAILED' };
      const ok = envelope.ok === true;
      const error = ok ? null : String(envelope.error || (applied && applied.error) || 'APPROVAL_EXECUTION_FAILED');
      const approvedEntry = {
        tool,
        args: entry.args,
        ok,
        error,
        authority: envelope.authority ?? null,
        assignment: envelope.assignment ?? null,
        child_id: envelope.result?.task?.id ?? envelope.task?.id ?? null,
        session_id: envelope.result?.task?.session_id ?? envelope.task?.session_id ?? null,
        receipt_id: envelope.receipt_id ?? null,
        timing_ms: envelope.timing_ms ?? null,
        approved: true,
        pending_id: pendingId,
      };
      toolCalls.push(approvedEntry);
      approvalOutcomes.set(pendingId, { tool, decision: 'approved', executed: !unknown, ok, unknown });
      trace('tool.execution.approved', { tool, pending_id: pendingId, ok, unknown });
      try {
        recordTool('resident_tool', {
          tool, ok, error, authority: approvedEntry.authority, assignment: approvedEntry.assignment,
          receipt_id: approvedEntry.receipt_id, actor: ctx.actor, run_id: lastEngine?.run_id, pending_id: pendingId,
        });
      } catch { /* evidence is best-effort */ }
      pushAssistant();
      // The UNKNOWN envelope is small and carries the pending id and the reason;
      // it is pushed whole so the model is never left with a bare error code.
      const resultEnvelope = unknown ? envelope : compactEnvelope({ ...envelope, name: envelope.name ?? tool });
      messages.push({ role: 'user', content: formatToolResult(tool, JSON.stringify(resultEnvelope)) });
      budgetConsumed += 1;
      return { action: 'continue' };
    }
    // expired / answered: the record closed without an approval decision.
    approvalOutcomes.set(pendingId, { tool, decision: String(wait.status || 'closed') });
    entry.pending_id = pendingId;
    entry.approval_decision = String(wait.status || 'closed');
    try {
      recordTool('resident_tool', {
        tool, ok: entry.ok, error: entry.error, authority: entry.authority, assignment: entry.assignment,
        receipt_id: entry.receipt_id, actor: ctx.actor, run_id: lastEngine?.run_id, pending_id: pendingId,
      });
    } catch { /* evidence is best-effort */ }
    const closed = {
      ok: false,
      error: 'APPROVAL_NOT_GRANTED',
      pending_id: pendingId,
      detail: `Approval request ${pendingId} ended with status ${wait.status}; ${tool} was not executed.`,
    };
    pushAssistant();
    messages.push({ role: 'user', content: formatToolResult(tool, JSON.stringify(closed)) });
    budgetConsumed += 1;
    return { action: 'continue' };
  };

  // Corrections consume model calls, not tool executions. A multi-tool request
  // must be able to recover from a malformed first attempt and still call both
  // explicit tools; tool execution remains capped by maxTools.
  const maxSteps = maxTools + maxCorrections;

  // The recovery is only allowed where it cannot paper over a governance
  // boundary. A denial is final; a tool the operator named must have run; and
  // mission mode keeps its own verification contract.
  //
  // A denial is final only when it IS the answer:
  //   - the operator named that capability        -> the refusal is the answer
  //   - the operator asked for an ACTION          -> the refused action is the answer
  //   - the request needed NO capability at all   -> the denied call was the
  //     model's own detour, and the operator's task is still answerable
  //   - the operator asked a QUESTION              -> the question is still
  //     answerable without the refused inspection
  const denialIsTheAnswer = (call = null) => {
    const denied = call || toolCalls.find((c) => c.error && GOVERNANCE_TOOL_ERROR.test(String(c.error)));
    if (!denied) return false;
    if (requestedTools.includes(denied.tool)) return true;
    if (toolNeed.needs_tool === false) return false;
    return !INFORMATION_REQUEST.test(raw);
  };

  // ---- R3i: the evidence the turn ALREADY HOLDS ----------------------------
  //
  // A refusal is a DECISION, not a result: nothing ran, so it contributes no
  // evidence. Only the calls that returned an observed result do.
  //
  // These are the calls an answer can be built from, and the list the re-ask
  // names so the model does not reach for another capability to get them.
  const observedCalls = () => toolCalls.filter((c) => c.ok === true);
  const observedEvidence = () => observedCalls().map((c) => {
    const args = c.args || {};
    const where = [args.path, args.repo, args.file, args.dir]
      .find((v) => typeof v === 'string' && v.length > 0);
    return where ? `${c.tool} ${String(where)}` : c.tool;
  });
  // The governance refusal in this turn, if there is one.
  const governanceDenial = () => toolCalls.find(
    (c) => c.ok === false && GOVERNANCE_TOOL_ERROR.test(String(c.error || '')),
  ) || null;

  // ---- R3: the turn's completion evidence ----------------------------------
  //
  // The runtime knows exactly which governed actions were attempted, which of
  // them the governance layer refused, and which of them produced an observed
  // result. A refusal is a DECISION, not a result: nothing ran, so no
  // completion claim can stand on it.
  //
  // unsupportedClaim() answers one question: does this reply assert a
  // completed action that the turn's own evidence does not support? It is
  // deliberately narrow - see the R3 block at the top of this file for the
  // rules and for why each one is there.
  const refusedCalls = () => toolCalls.filter((c) => c.ok === false && GOVERNANCE_TOOL_ERROR.test(String(c.error || '')));
  const unsupportedClaim = (replyText) => {
    const refused = refusedCalls();
    const observedSubjects = new Set(
      toolCalls.filter((c) => c.ok === true).flatMap((c) => callSubjects(c).map(normalizeToken)),
    );
    const observedTools = new Set(toolCalls.filter((c) => c.ok === true).map((c) => c.tool));
    const anyObservation = observedSubjects.size > 0 || observedTools.size > 0;
    for (const sentence of claimSentences(replyText)) {
      const isClaim = COMPLETION_CLAIM.test(sentence)
        || STRICT_COMPLETION_CLAIM.test(sentence)
        || MANUFACTURED_RESULT.test(withoutDisclaimedResult(sentence))
        || FABRICATED_TOOL_SHAPE.test(sentence);
      if (!isClaim) continue;
      // A sentence that REPORTS the refusal, or that DISCLOSES what could not
      // be done, is the opposite of a completion claim.
      if (NARRATES_REFUSAL.test(sentence)) continue;
      if (CLAIM_DISCLOSES.test(sentence)) continue;
      if (REPORTS_A_FAILURE.test(sentence)) continue;
      // The claim is about a refused action: it names the refused subject, or
      // the refused capability when no successful call used that capability.
      // A subject a successful call ALSO covered is not exclusive to the
      // refusal, so it does not attribute the claim.
      for (const call of refused) {
        for (const subject of callSubjects(call)) {
          if (!mentionsToken(sentence, subject)) continue;
          if (observedSubjects.has(normalizeToken(subject))) continue;
          return { sentence, call };
        }
        if (call.tool && !observedTools.has(call.tool) && mentionsToken(sentence, call.tool)) {
          return { sentence, call };
        }
      }
      // Nothing succeeded in this turn, so a strict completion claim has no
      // observation behind it at all - and a tool result that was never
      // produced is a fabrication.
      if (!anyObservation && (STRICT_COMPLETION_CLAIM.test(sentence) || MANUFACTURED_RESULT.test(withoutDisclaimedResult(sentence)) || FABRICATED_TOOL_SHAPE.test(sentence))) {
        return { sentence, call: null };
      }
    }
    return null;
  };

  const recoveryAllowed = () =>
    !missionMode
    && !denialIsTheAnswer()
    && requestedTools.every((t) => toolCalls.some((c) => c.tool === t));

  // Enter the one bounded answer-only turn. The pending failure is kept so the
  // ORIGINAL class is reported unchanged if the model still will not answer.
  const enterRecovery = async (failure, reason, assistantText) => {
    pendingFailure = failure;
    answerOnly = true;
    answerOnlyAttempts = 1;
    corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
    messages.push({ role: 'assistant', content: String(assistantText || '') });
    messages.push({ role: 'user', content: `${reason}\n\n${answerNowInstruction(raw)}` });
  };

  const loopBaseCount = messages.length;
  for (let step = 0; step <= maxSteps; step++) {
    if (signalAborted()) return cancelledTurn();
    // A STEER REACHES THE RUNNING TURN. The operator's message is put into the
    // conversation here, between model calls, so the model reads it in the turn
    // it was already running. A steer that arrives after the turn's last model
    // call is never read by the model, and it is reported as NOT SEEN rather
    // than counted as delivered.
    for (const steer of takePendingSteers(opts?.turnToken ?? null)) {
      messages.push({ role: 'user', content: 'OPERATOR STEER: ' + String(steer.text) });
      trace('progress.update', { message: 'The operator steered the running turn.', stage: 'steer', status: 'completed' });
    }
    const remaining = deadline - Date.now();
    if (remaining < 3000) {
      const failure = {
        kind: 'TURN_DEADLINE_EXCEEDED',
        cause: [`turn deadline of ${turnBudgetMs} ms exhausted`],
        observed: [
          `step ${step + 1} of ${maxSteps + 1}`,
          `${Date.now() - turnStarted} ms elapsed`,
          `${timings.model_calls.length} model call(s) completed`,
          `${toolCalls.length} tool call(s) executed`,
        ],
        next: ['ask a narrower question, or say "run the safe test" to check the runtime is alive'],
      };
      return finish({
        state: 'concerned',
        reply: failureReply(
          'TURN_DEADLINE_EXCEEDED',
          `I did not finish that turn: the turn deadline expired before the model answered.`,
          failure,
        ),
        engine: lastEngine,
        failure,
      });
    }
    let timeoutMs = Math.min(perCallMs, remaining);
    const callStarted = Date.now();
    if (missionMode) {
      // Bound the mission transcript: the newest tool results stay intact,
      // older ones keep a head so the receipt can still cite tool/exit data.
      const resultIdx = messages
        .map((m, idx) => (m.role === 'user' && String(m.content).startsWith('TOOL RESULT (') ? idx : -1))
        .filter((idx) => idx >= 0);
      for (const idx of resultIdx.slice(0, -3)) {
        const content = String(messages[idx].content);
        if (!content.startsWith('TOOL RESULT (fs_read') && !content.startsWith('TOOL RESULT (test_execute') && !content.startsWith('TOOL RESULT (terminal_execute') && !content.startsWith('TOOL RESULT (build_execute') && !content.startsWith('TOOL RESULT (godot_run')) continue;
        const text = String(messages[idx].content);
        if (text.length > 700) messages[idx] = { ...messages[idx], content: text.slice(0, 700) + ' ...[compacted ' + (text.length - 700) + ' chars]' };
      }
    }
    // THE WINDOW THE PLATFORM RUNS AT. The engine's maximum stays the hard
    // cap, but the platform's DEFAULT is below it and the rot threshold is
    // stated: a default equal to the maximum is not a default, it is an
    // absence of one. (Goal 4b. The numbers come from the verified units in
    // src/harness/turn-budget.mjs and src/harness/compaction.mjs.)
    const ctxLimit = Number(providerSupervisorState().ctx) || 8192;
    const windowPolicy = effectiveWindowPolicy({
      maximumTokens: ctxLimit,
      defaultTokens: Number(process.env.CIPHER_CONTEXT_WINDOW) || undefined,
    });
    const prevPrompt = Number(lastEngine?.usage?.prompt_tokens) || 0;
    const prevCompletion = Number(lastEngine?.usage?.completion_tokens) || 0;
    // THE PROMPT IS CALIBRATED, NOT DIVIDED. MEASURED 2026-12-11: the character
    // estimate over-stated a live prompt by 1.65x, so the platform compacted and
    // declared the context rotten on a prompt that FITTED. The engine counts every
    // turn it answers, so the next turn's estimate is calibrated against a
    // measured number. A NEW conversation in the same model/home reuses that
    // stored pair; only a COLD model/home with no measured pair stays estimated.
    let promptCalibration = readPromptCalibration(undefined, providerSupervisorState().model || null);
    const rawApproxTokens = (msgs) => msgs.reduce((n, m) => n + Math.ceil(String(m?.content || '').length / 3) + 4, 0);
    const approxTokens = (msgs) => estimatePrompt(msgs, promptCalibration).tokens;
    // CONTEXT FITTING (2026-11-17). The estimate used to come from the
    // PREVIOUS turn's usage, so the FIRST turn of a conversation - the one
    // that injects a project's whole memory - had NO estimate and therefore
    // NO clamp. A project brief plus the projection made an 8025-token
    // prompt against an 8192 window; the reply budget was still 1024; the
    // engine refused the whole turn with CONTEXT_EXCEEDED. Storing a
    // project on file BROKE the assistant for that project, which is the
    // opposite of what a memory is for.
    //
    // Now: the CURRENT prompt is measured, the reply budget is clamped to
    // what is actually left, and if the prompt alone still will not fit the
    // platform trims tool results and then the oldest turns - and records
    // what it dropped, because a silent trim is a lie about what the model
    // was shown.
    // LOSS-AWARE COMPACTION, OFF BY DEFAULT. The resident already trims and drops
    // context to fit the window; this is the loss-aware replacement, and it changes
    // nothing unless CIPHER_COMPACTION=1. A failure here must never break a turn, so
    // it is caught and the existing fitting continues.
    // TWO-STAGE LOSS-AWARE COMPACTION, TRIGGERED BY THE WINDOW POLICY.
    // Stage 1 archives old oversized tool outputs behind a one-line path
    // receipt, protecting the latest five rounds, every error result and the
    // control states; it makes no model call and does not move the prefix.
    // It runs when the prompt crosses the checkpoint point, which is BELOW the
    // rot threshold - so the context is refreshed before it rots. It can be
    // forced on with CIPHER_COMPACTION=1 and turned off with =0.
    const compactionMode = String(process.env.CIPHER_COMPACTION || 'auto').toLowerCase();
    let preCompactionEstimate = approxTokens(messages);
    // This exact value belongs ONLY to the messages in this loop iteration.
    // A later tool round has a different prompt and must estimate that prompt.
    let stepColdPromptTokens = null;
    // THE COLD COUNT IS A GATE, NOT A TURN TAX. Only a cold model/home whose
    // raw estimate crosses the compaction checkpoint pays for the measured
    // one-token call established by the live phase-4 probe. Below the gate the
    // ordinary estimate stays cheap; with a warm calibration there is no call.
    // CONTEXT_EXCEEDED or any other refusal leaves the original estimate and
    // fitting path in force, because an over-window count has no usage report.
    if (!coldPromptCountEvaluated && !promptCalibration?.factor
      && shouldCheckpoint({ usedTokens: preCompactionEstimate, budget: windowPolicy })) {
      coldPromptCountEvaluated = true;
      if (remaining < 15000) {
        coldPromptCount.reason = 'INSUFFICIENT_TURN_BUDGET_FOR_COLD_COUNT';
      } else {
        coldPromptCount.attempted = true;
        const countStarted = Date.now();
        let countResult = null;
        try {
          countResult = await chat({
            messages,
            maxTokens: 1,
            timeoutMs: Math.min(perCallMs, Math.max(1000, deadline - Date.now())),
            stream: false,
            thinking: requestThinking,
            ...(turnSignal ? { signal: turnSignal } : {}),
          });
        } catch {
          coldPromptCount.reason = 'COLD_COUNT_CALL_ERROR';
        }
        if (signalAborted() || countResult?.reason === 'CANCELLED' || countResult?.cancelled === true) {
          return cancelledTurn(countResult);
        }
        const countedPrompt = countResult?.usage?.prompt_tokens;
        const countedCompletion = countResult?.usage?.completion_tokens;
        coldPromptCount.latency_ms = Date.now() - countStarted;
        coldPromptCount.status = countResult?.status ?? null;
        coldPromptCount.reason = countResult?.reason ?? coldPromptCount.reason;
        coldPromptCount.prompt_tokens = Number.isFinite(countedPrompt) ? countedPrompt : null;
        coldPromptCount.completion_tokens = Number.isFinite(countedCompletion) ? countedCompletion : null;
        coldPromptCount.measured = Number.isFinite(countedPrompt) && countedPrompt > 0
          && Number.isFinite(countedCompletion) && countedCompletion >= 0 && countedCompletion <= 1;
        if (coldPromptCount.measured) {
          const raw = rawApproxTokens(messages);
          const factor = calibrationFactor({ estimate: raw, actual: countedPrompt });
          promptCalibration = {
            model: providerSupervisorState().model || null,
            estimate: raw,
            actual: countedPrompt,
            factor,
            source: 'same-turn one-token engine count',
          };
          stepColdPromptTokens = countedPrompt;
          preCompactionEstimate = stepColdPromptTokens;
        }
      }
      const afterCountRemaining = deadline - Date.now();
      if (afterCountRemaining < 3000) {
        const failure = {
          kind: 'TURN_DEADLINE_EXCEEDED',
          cause: [`turn deadline of ${turnBudgetMs} ms exhausted by the cold prompt count`],
          observed: [`step ${step + 1} of ${maxSteps + 1}`, `${Date.now() - turnStarted} ms elapsed`],
          next: ['retry with a larger turn budget or a narrower prompt'],
        };
        return finish({
          state: 'concerned',
          reply: failureReply('TURN_DEADLINE_EXCEEDED', 'I did not finish that turn: the cold prompt count exhausted the turn deadline.', failure),
          engine: lastEngine,
          failure,
        });
      }
      timeoutMs = Math.min(perCallMs, afterCountRemaining);
    }
    const compactionWanted = compactionMode === '1' || compactionMode === 'always'
      || (compactionMode !== '0' && compactionMode !== 'never'
        && shouldCheckpoint({ usedTokens: preCompactionEstimate, budget: windowPolicy }));
    let compaction = null;
    if (compactionWanted && CIPHER_HOME) {
      try {
        const compacted = compactResidentMessages({
          messages,
          archiveDir: path.join(CIPHER_HOME, 'state', 'compaction'),
          latestUserRequest: raw,
          apply: (next) => { messages.splice(0, messages.length, ...next); },
        });
        compaction = { ran: true, archived: compacted.archived.length, changed: Boolean(compacted.changed), backstop_appended: Boolean(compacted.backstop_appended) };
        if (compacted.changed) {
          trace('progress.update', { message: 'Compaction archived ' + compacted.archived.length + ' tool output(s) behind a path receipt.', stage: 'compaction', status: 'completed' });
        }
      } catch (error) {
        compaction = { ran: false, archived: 0, changed: false, error: String(error && error.message ? error.message : error) };
        trace('progress.update', { message: 'Compaction skipped: ' + String(error && error.message ? error.message : error), stage: 'compaction', status: 'completed' });
      }
    }
    const trimmed = [];
    // THE FIT TARGET IS THE POLICY'S USABLE PROMPT BUDGET: the window minus
    // the quarter reserved for output. The engine's maximum remains the hard
    // cap, so a prompt that is still too large is not refused by the platform -
    // it is simply given a smaller reply allowance.
    const RESERVE = 0;
    const FIT_TARGET = windowPolicy.usableTokens;
    let promptEstimate = stepColdPromptTokens !== null && !compaction?.changed
      ? stepColdPromptTokens
      : approxTokens(messages);
    const toolIndexes = () => messages
      .map((m, idx) => (m.role === 'user' && String(m.content).startsWith('TOOL RESULT (') ? idx : -1))
      .filter((idx) => idx >= 0);
    let guard = 0;
    while (promptEstimate + RESERVE > FIT_TARGET && guard++ < 400) {
      // THE SAME PROTECTION PREDICATE AS COMPACTION. Error results, the latest
      // five tool rounds, control states and the prefix are never trimmed or
      // dropped by the fit loop; only unprotected outputs are.
      const protectedIndexes = protectedMessageIndexes(messages);
      // THE OPERATOR'S OWN MESSAGE IS NEVER DROPPED, whatever words its
      // trailing reminder carries: the injected-block heuristic below matched
      // MEMORY DIGEST inside it and dropped the operator question with it
      // (measured 2026-12-25, orchestration-recovery R3i/R3k).
      // Search from the END: a repeated prompt in history (the operator says the
      // same words twice) must not shadow the live operator message.
      let operatorAt = -1;
      for (let oi = messages.length - 1; oi >= 1; oi--) {
        if (messages[oi].role === 'user' && String(messages[oi].content) === raw) { operatorAt = oi; break; }
      }
      const idx = toolIndexes().filter((index) => !protectedIndexes.has(index));
      if (idx.length) {
        // shorten the LARGEST UNPROTECTED tool result first: it carries the
        // least marginal value per token.
        let worst = idx[0];
        for (const i of idx) if (String(messages[i].content).length > String(messages[worst].content).length) worst = i;
        const body = String(messages[worst].content);
        if (body.length > 400) {
          const nextContent = body.slice(0, 400) + ' ...[trimmed ' + (body.length - 400) + ' chars]';
          const candidate = messages.map((m, i) => (i === worst ? { ...m, content: nextContent } : m));
          validateMessagePairingChange(messages, candidate);
          messages[worst] = candidate[worst];
          trimmed.push({ kind: 'tool_result_trimmed', chars: body.length - 400 });
        } else {
          // WS-10: dropping a result must not leave an orphan tool call. Drop
          // the paired call too when the pair cannot be split; refuse the trim
          // otherwise. The pairing check runs BEFORE the splice.
          let appliedDrop = false;
          try {
            const candidate = messages.filter((_, i) => i !== worst);
            validateMessagePairingChange(messages, candidate);
            messages.splice(0, messages.length, ...candidate);
            appliedDrop = true;
          } catch (error) {
            if (!error || error.code !== 'COMPACTION_TOOL_PAIRING_ORPHAN') throw error;
            const callIndex = findPairedToolCallIndex(messages, worst);
            if (callIndex !== null && callIndex !== worst) {
              const candidate = messages.filter((_, i) => i !== worst && i !== callIndex);
              validateMessagePairingChange(messages, candidate);
              messages.splice(0, messages.length, ...candidate);
              appliedDrop = true;
            }
          }
          if (!appliedDrop) break;
          trimmed.push({ kind: 'tool_result_dropped' });
        }
      } else if (messages.length > 2) {
        // Drop the LARGEST block after the instruction. That is the injected
        // memory or the scaffold, which is the cheapest thing to lose and the
        // most likely to be what will not fit. The first message (the
        // instruction) is never dropped.
        // Never drop the OPERATOR QUESTION: it is the one message that must
        // reach the model intact. Prefer an injected block (the projection
        // lives in the system message and in memory sections), and only fall
        // back to the largest middle message if there is nothing else.
        // THE TOOL SURFACE IS NEVER DROPPED. A turn that loses its CAPABILITIES
        // block cannot call a tool, and a turn that cannot call a tool is not a
        // shorter turn - it is a broken one. (Measured 2026-12-10: the fit path
        // was live on an ORDINARY turn, so this is a real path, not a theory.)
        // WS-10: a block may only be dropped when the derived history keeps
        // tool calls and results paired. Validate BEFORE choosing/removing.
        const safeToRemove = new Set();
        for (let i = 1; i < messages.length - 1; i++) {
          if (protectedIndexes.has(i)) continue;
          if (i === operatorAt) continue;
          try {
            validateMessagePairingChange(messages, messages.filter((_, index) => index !== i));
            safeToRemove.add(i);
          } catch (error) {
            if (!error || error.code !== 'COMPACTION_TOOL_PAIRING_ORPHAN') throw error;
          }
        }
        const injected = messages
          .map((m, i) => (i > 0 && i < messages.length - 1
            && safeToRemove.has(i)
            && !protectedIndexes.has(i)
            && i !== operatorAt
            && /PROJECT STATE|MEMORY|CAPABILITIES|LIVE STATE|WORKSPACE|MACHINE|CONTEXT RETRIEVED FOR THIS TURN/.test(String(m.content))
            && !/CAPABILITIES/.test(String(m.content))
            && !isArchiveControlMessage(m) ? i : -1))
          .filter((i) => i >= 0);
        let worst = injected.length ? injected[0] : -1;
        if (worst !== -1) {
          for (const i of injected) if (String(messages[i].content).length > String(messages[worst].content).length) worst = i;
        } else {
          // The fallback drops the largest middle message that is NOT the tool
          // surface. If everything that is left IS the tool surface, nothing is
          // dropped: a short turn beats a turn that cannot act.
          worst = -1;
          for (let i = 1; i < messages.length - 1; i++) {
            // COMPACTION'S PROTECTION PREDICATE: never drop a protected item.
            if (protectedIndexes.has(i)) continue;
            if (i === operatorAt) continue;
            if (!safeToRemove.has(i)) continue;
            if (/CAPABILITIES/.test(String(messages[i].content))) continue;
            // A manual-Compact receipt is CONTROL STATE. Dropping it leaves
            // a stale receipt heading with no archive path or extractive index.
            if (isArchiveControlMessage(messages[i])) continue;
            if (worst === -1 || String(messages[i].content).length > String(messages[worst].content).length) worst = i;
          }
          if (worst === -1) break;
        }
        const dropped = String(messages[worst].content).length;
        const droppedCandidate = messages.filter((_, index) => index !== worst);
        validateMessagePairingChange(messages, droppedCandidate);
        messages.splice(0, messages.length, ...droppedCandidate);
        trimmed.push({ kind: 'largest_block_dropped', chars: dropped });
      } else break;
      promptEstimate = approxTokens(messages);
    }
    if (trimmed.length) {
      trace('progress.update', {
        message: 'Context fitted to the engine window: ' + trimmed.length + ' item(s) trimmed from the prompt.',
        stage: 'context-fit',
        status: 'completed',
      });
    }
    // THE ENGINE'S OWN COUNT ANCHORS THE ESTIMATE. The calibrated character
    // estimate is a guess about a prompt's shape; the engine counts every call
    // it answers, so the previous call's MEASURED prompt plus the messages
    // appended since is the honest base for this call. MEASURED 2026-12-24: a
    // search turn was refused with CONTEXT_EXCEEDED (prompt 7,369 plus 1,536
    // reserved) because the calibrated estimate under-stated the prompt.
    const appendedRaw = messages.slice(loopBaseCount)
      .reduce((n, m) => n + Math.ceil(String(m?.content || '').length / 3) + 4, 0);
    const measuredBase = prevPrompt > 0 ? prevPrompt + appendedRaw : 0;
    const estimatedPrompt = Math.max(promptEstimate || 0, measuredBase);
    // THE OUTPUT CEILING IS THE POLICY'S RESERVE. A quarter of the window is
    // for the answer, and what is left of the engine's window bounds it too.
    // THINKING SHARES THE CEILING WITH THE ANSWER. MEASURED 2026-12-18: at a
    // 160-token ceiling the reasoning consumed the whole allowance and the
    // engine returned thinking_complete:false with an empty answer, which the
    // client maps to THINKING_INCOMPLETE. When thinking is requested the
    // ceiling opens to the FULL output reserve so the answer keeps what the
    // reasoning did not spend; without thinking the per-turn parameter stands.
    const outputCeiling = requestThinking
      ? Math.max(maxTokens, windowPolicy.outputReserveTokens)
      : maxTokens;
    // THE PER-CALL CEILING IS COMPUTED BEFORE GENERATION, with outputAllowance,
    // from the turn's prompt estimate and the window policy: the window's
    // output reserve, the caller's ceiling and the room left in the engine
    // window bound it, a safe floor keeps a small window from cutting a
    // legitimate reply short, and the remaining room is never exceeded.
    const outputLimit = callOutputLimit({
      outputCeilingTokens: outputCeiling,
      promptTokens: estimatedPrompt,
      windowPolicy,
    });
    // THE ENGINE'S OWN CONTRACT CAPS THE REPLY. Its wire contract accepts
    // max_tokens in 1..=2048 and refuses anything else by name. MEASURED
    // 2026-12-24: at a 16,384 window the policy's reserve is a quarter of
    // 12,288 (3,072), and the first turn was refused with INVALID_MAX_TOKENS.
    // The ceiling is the smaller of the policy and the engine.
    const callMaxTokens = Math.max(1, Math.min(2048, Math.floor(Number(outputLimit.limit_tokens) || 1)));
    // R3s: ask the Engine to stream, and publish what arrives.
    //
    // The Engine answers a streamed request with the same bytes as a
    // buffered one - that is a contract the Engine proves with a parity
    // field - so the live text is a DRAFT of the answer, not a second
    // answer. The turn's authoritative reply still comes back through the
    // normal return path and replaces the draft.
    //
    // `onDelta` is optional: the Engine refuses `stream: true` only when it
    // does not advertise the capability, and the client falls back to the
    // buffered path on its own. Nothing here depends on the stream
    // arriving.
    trace('progress.update', {
      message: 'The certified model call is starting. No tool action has run in this step.',
      stage: 'model-inference', status: 'running',
    });
    trace('model.call.started', { step, streamingRequested: true });
    // TRUTH LAYER: the phase is set from a REAL engine event, never from a
    // timer. `prefill` = the request is with the engine and nothing has come
    // back yet. `decode` = output is actually arriving. The turn id comes
    // from the router, so a background probe that calls the engine directly
    // can never light up the operator's face.
    const turnId = opts?.turnId ?? null;
    if (turnId) turnState.setPhase('prefill', turnId);
    let firstDeltaAt = 0;
    const onDelta = (text) => {
      if (!firstDeltaAt) {
        firstDeltaAt = Date.now();
        if (turnId) {
          turnState.setPhase('decode', turnId);
          // The model is producing SPEECH for the operator. That is a
          // conversation until it runs a tool.
          turnState.markActivity(turnId, 'conversation');
        }
      }
      try {
        bus.publish({ type: 'model.delta', text, step });
      } catch {
        // A subscriber that throws must never break a turn.
      }
    };
    const onReasoningSummary = (text) => {
      if (typeof text === 'string' && text) trace('model.reasoning_summary.delta', { text });
    };
    const r = await chat({
      messages,
      maxTokens: callMaxTokens,
      timeoutMs,
      stream: true,
      thinking: requestThinking,
      onDelta,
      onReasoningSummary,
      ...(turnSignal ? { signal: turnSignal } : {}),
    });
    if (turnId) {
      // Back to null: the turn is live but the engine is not the thing
      // running right now (tools are).
      turnState.setPhase(null, turnId);
      // The token count comes from the ENGINE's own usage report. A stream
      // chunk is not a token, so nothing here counts characters.
      const completionTokens = typeof r?.usage?.completion_tokens === 'number'
        ? r.usage.completion_tokens
        : null;
      if (completionTokens !== null) turnState.addTokens(turnId, completionTokens);
      // The ENGINE's own measurements. Its decode window and token rate are
      // measured inside the inference loop; the wall clock around the HTTP
      // call measures CHUNK ARRIVAL, which is a different number entirely -
      // an early build derived 150 tok/s from a 6-token reply the engine
      // itself reported as 27.68 tok/s.
      const eng = (r && typeof r.timings === 'object' && r.timings) ? r.timings : null;
      turnState.addTiming(turnId, {
        tps: eng && Number.isFinite(eng.tokens_per_sec) ? eng.tokens_per_sec : null,
        ttftMs: eng && Number.isFinite(eng.ttft_ms) ? eng.ttft_ms : null,
        // The platform's own clock: request start to the first chunk that
        // actually arrived. Null when nothing ever streamed, never zero.
        platformTtftMs: firstDeltaAt ? firstDeltaAt - callStarted : null,
        decodeMs: eng && Number.isFinite(eng.decode_ms) ? eng.decode_ms : null,
        wallMs: Date.now() - callStarted,
      });
    }
    trace('progress.update', {
      message: 'The model response returned. Cipher is checking it against the observed tool and execution results.',
      stage: 'evidence-review', status: 'running',
    });
    const rThinking = typeof r?.thinking === 'string' ? r.thinking : extractThinking(r?.reply ?? '');
    // THE REASONING-VOLUME RECEIPT. Every turn says how much of its allowance
    // went to thinking and how much to the answer. The engine reports thinking as
    // TEXT, so the thinking count is an estimate and says so - a number that
    // looks measured when it is not is worse than no number.
    if (turnId) {
      const receipt = accountTurn({
        thinkingTokens: rThinking ? approxTokens([{ role: 'assistant', content: rThinking }]) : 0,
        outputTokens: Number(r?.usage?.completion_tokens) || 0,
        ceilingTokens: callMaxTokens,
      });
      receipt.thinking_tokens_source = 'estimated from the thinking text; the engine reports no thinking token count';
      // THE CEILING COMPUTED BEFORE GENERATION, kept on the receipt: the
      // outputAllowance result, the safe floor and the limit the engine got.
      receipt.output_allowance = outputLimit;
      receipt.output_limit_tokens = callMaxTokens;
      // THE WINDOW POLICY IS STATED ON THE TURN. The operator can see the
      // default the platform runs at, the point at which context starts to
      // rot, and what the platform actually did about it.
      receipt.window = {
        maximum_tokens: windowPolicy.maximumTokens,
        default_tokens: windowPolicy.defaultTokens,
        rot_threshold_tokens: windowPolicy.rotThresholdTokens,
        output_reserve_tokens: windowPolicy.outputReserveTokens,
        usable_tokens: windowPolicy.usableTokens,
        checkpoint_at_tokens: windowPolicy.checkpointAtTokens,
        estimated_prompt_tokens: estimatedPrompt,
        // WHERE THE NUMBER CAME FROM. A calibrated estimate is a measurement
        // carried forward; an uncalibrated one is a division, and it says so.
        prompt_estimate: {
          raw: rawApproxTokens(messages),
          tokens: estimatedPrompt,
          factor: promptCalibration?.factor ?? null,
          source: stepColdPromptTokens !== null && !compaction?.changed && trimmed.length === 0
            ? 'same-turn one-token engine count'
            : stepColdPromptTokens !== null && promptCalibration?.source === 'same-turn one-token engine count' && promptCalibration?.factor
              ? 'same-turn one-token engine count; calibrated after context change'
              : promptCalibration?.factor
                ? 'calibrated against the engine measured prompt count of a previous turn'
                : coldPromptCount.measured
                  ? 'character estimate after the context changed; the same-turn count was not extrapolated'
                  : 'character estimate; no measured turn yet',
        },
        cold_prompt_count: coldPromptCount,
        compaction_ran: Boolean(compaction && compaction.ran),
        compaction_archived: compaction ? compaction.archived : 0,
        rot_reached: shouldCompact({ usedTokens: estimatedPrompt, policy: windowPolicy }),
        trimmed_items: trimmed.length,
        // WHAT WAS DROPPED, by kind. A count alone does not say whether the
        // turn kept its tool surface.
        trimmed_kinds: trimmed.map((t) => t.kind),
      };
      // H3 — THE CONTEXT METER: where this turn's prompt sits against the window
      // the platform actually runs at (used, usable, remaining, fit verdict).
      receipt.context_meter = contextMeter({
        window: windowPolicy,
        usedTokens: estimatedPrompt,
        compacted: Boolean(compaction && compaction.changed),
        trimmedItems: trimmed.length,
      });
      contextMeterReceipt = receipt.context_meter;
      turnState.setCeiling(turnId, receipt);
    } else {
      // The meter does not depend on the turn registry: computed for any turn so
      // data.context_meter is present even without a turnId.
      contextMeterReceipt = contextMeter({
        window: windowPolicy,
        usedTokens: estimatedPrompt,
        compacted: Boolean(compaction && compaction.changed),
        trimmedItems: trimmed.length,
      });
    }
    if (rThinking) privateReasoningObserved = true;
    const reasoningSummary = typeof r?.reasoning_summary === 'string' ? r.reasoning_summary : null;
    executionTrace?.setModel({
      provider: r?.provider ?? r?.engine?.provider ?? 'Covert Engine',
      name: r?.engine?.model?.file_name ?? r?.engine?.model?.name ?? null,
      build: r?.engine?.build_id ?? r?.engine_build_id ?? null,
    });
    timings.model_calls.push({
      step,
      ms: Date.now() - callStarted,
      available: r?.available === true,
      reason: r?.reason ?? null,
      prompt_tokens: r?.usage?.prompt_tokens ?? null,
      completion_tokens: r?.usage?.completion_tokens ?? null,
    });
    const parsedForTrace = parseToolMessage(r?.reply ?? '', ctx.legalTools, { family: familyForModel(r?.engine?.model?.file_name ?? r?.engine?.model?.name ?? null) });
    trace('model.call.completed', {
      step,
      available: r?.available === true,
      reason: r?.reason ?? null,
      duration_ms: Date.now() - callStarted,
      prompt_tokens: r?.usage?.prompt_tokens ?? null,
      completion_tokens: r?.usage?.completion_tokens ?? null,
      answer_streamed: r?.streamed === true,
      user_facing_reasoning_summary: Boolean(reasoningSummary),
      // WHAT THE MODEL ACTUALLY SAID, and what the runtime made of it.
      // Without this the evidence cannot explain WHY a turn ended with no
      // tool executed - the reply itself is the evidence, and a discarded
      // wording that is not recorded is an invisible failure.
      reply_head: String(r?.reply ?? '').slice(0, 1600),
      parsed_kind: parsedForTrace.kind,
      parsed_tool: parsedForTrace.kind === 'tool' ? parsedForTrace.normalized?.tool ?? null : null,
      parsed_ok: parsedForTrace.kind === 'tool' ? parsedForTrace.normalized?.ok ?? null : null,
      parsed_reason: parsedForTrace.kind === 'tool' ? parsedForTrace.normalized?.reason ?? null : null,
    });
    const priorReasoning = executionTrace?.reasoning || {};
    const reasoningSummarySupported = r?.reasoning_summary_supported === true
      || String(priorReasoning.capability || '').startsWith('declared-summary-channel');
    const userFacingSummaryObserved = Boolean(reasoningSummary) || priorReasoning.userFacingSummary === true;
    executionTrace?.setReasoning({
      capability: reasoningSummarySupported
        ? (userFacingSummaryObserved ? 'declared-summary-channel-observed' : 'declared-summary-channel-empty')
        : privateReasoningObserved
          ? 'private-reasoning-suppressed'
          : 'no-summary-channel-declared',
      userFacingSummary: userFacingSummaryObserved,
      privateReasoningObserved,
      disclosure: 'summary-only',
    });
    trace('model.reasoning_capability', {
      provider: r?.provider ?? r?.engine?.provider ?? 'Covert Engine',
      summaryChannelDeclared: reasoningSummarySupported,
      summaryObserved: Boolean(reasoningSummary),
      privateReasoningObserved,
      disclosure: 'summary-only',
    });
    if (reasoningSummary) trace('model.reasoning_summary.completed', { text: reasoningSummary });
    if (r?.reason === 'THINKING_INCOMPLETE') {
      return finish({
        state: 'concerned',
        reply: 'Thinking ended before a complete answer was produced. You can inspect the partial execution trace or switch to Instant.',
        engine: lastEngine,
        failure: { kind: 'THINKING_INCOMPLETE', observed: ['The engine did not return complete reasoning and a usable final answer.'], next: ['Switch to Instant or retry with an appropriate output budget.'] },
      });
    }
    if (r?.reason === 'CANCELLED' || r?.cancelled === true || signalAborted()) {
      return cancelledTurn(r);
    }
    // RANKED CHANGE #4: AN EMPTY REPLY AFTER REAL WORK IS RECOVERED ONCE. The
    // work is done and only the sentence is missing, so one retry with a fixed
    // prompt is honest. An empty reply with NO tool work is not retried: the
    // operator decided on 2026-12-04 that there is no recovery retry for a model
    // that emits an immediate stop (src/models/seats.mjs EMPTY_REPLY_NO_RECOVERY).
    if (isEmptyModelReply(r) && toolCalls.some((c) => c.ok === true)
      && emptyReplyRetries < 1 && corrections < maxCorrections) {
      emptyReplyRetries += 1;
      corrections += 1;
      await onDelegationTrigger?.('before_changing_approach', { step });
      trace('model.empty_reply_recovery', {
        step,
        attempt: emptyReplyRetries,
        tools_succeeded: toolCalls.filter((c) => c.ok === true).length,
      });
      // No empty assistant message is pushed: the engine refuses one. The fixed
      // instruction is the whole recovery.
      messages.push({ role: 'user', content: emptyReplyRecoveryInstruction() });
      continue;
    }
    if (!r || !r.available) {
      const reason = r?.reason || 'unavailable';
      if (isEmptyModelReply(r)) {
        // AN EMPTY REPLY ENDS THE TURN AS TERMINAL_EMPTY, NEVER AS A BLANK
        // SUCCESS, and the receipt says whether the one attempt was spent.
        const empty = terminalEmptyFailure({
          toolsSucceeded: toolCalls.filter((c) => c.ok === true).length,
          modelCalls: timings.model_calls.length,
          retried: emptyReplyRetries > 0,
        });
        trace('model.terminal_empty', {
          step,
          retried: emptyReplyRetries > 0,
          tools_succeeded: toolCalls.filter((c) => c.ok === true).length,
        });
        return finish({
          state: 'concerned',
          reply: failureReply(
            empty.kind,
            emptyReplyRetries > 0
              ? 'I could not complete that: the model returned an empty reply twice, even after one recovery attempt. Nothing is reported as an answer.'
              : 'I could not complete that: the model returned an empty reply and no tool had run, so there was nothing to recover from. Nothing is reported as an answer.',
            empty,
          ),
          engine: lastEngine,
          failure: empty,
        });
      }
      // An engine that answers "I am busy" is not an engine that is absent.
      // MEASURED 2026-12-04: 9 of 12 concurrent turns were refused with HTTP
      // 503 ENGINE_BUSY in ~100 ms. Filing that under ENGINE_UNAVAILABLE told
      // the goal ledger the engine was gone when it was present and working,
      // so the two wait states could not be told apart in a receipt.
      const busy = isEngineBusy(r);
      const failure = {
        kind: busy ? 'ENGINE_BUSY' : 'ENGINE_UNAVAILABLE',
        cause: [busy
          ? `the certified engine refused the turn because it is busy (${reason})`
          : `the certified engine did not answer (${reason})`],
        observed: [
          `${timings.model_calls.length} model call(s) attempted this turn`,
          `${toolCalls.length} tool call(s) executed`,
          r?.error ? `engine error: ${typeof r.error === 'string' ? r.error : JSON.stringify(r.error).slice(0, 200)}` : null,
        ],
        next: [busy
          ? 'wait for the turn in flight to finish, then retry the request'
          : 'say "diagnose yourself" to inspect the engine, then retry the request'],
      };
      return finish({
        state: 'concerned',
        reply: failureReply(
          busy ? 'ENGINE_BUSY' : 'ENGINE_UNAVAILABLE',
          busy
            ? `I could not complete that: my certified local model is busy answering another turn (${reason}).`
            : `I could not complete that: the certified model did not answer (${reason}).`,
          failure,
        ),
        engine: lastEngine,
        failure,
      });
    }
    if (outputLimitReached(r)) {
      // A REPLY CUT BY THE LIMIT IS NOT AN ANSWER. Report the ceiling and what
      // was produced; never publish the fragment as a complete reply.
      const produced = String(r.reply ?? '');
      const producedTokens = Number.isFinite(Number(r?.usage?.completion_tokens))
        ? Number(r.usage.completion_tokens)
        : null;
      const finishReason = r?.finish_reason ?? r?.raw?.choices?.[0]?.finish_reason ?? null;
      const cause = r?.stream_truncated === true && finishReason !== 'length'
        ? [`the engine stream ended before its final answer chunk (output limit ${callMaxTokens} token(s))`]
        : [`the engine stopped the reply at its output limit (ceiling ${callMaxTokens} token(s))`];
      const failure = {
        kind: 'OUTPUT_LIMIT_REACHED',
        cause,
        observed: [
          `finish_reason: ${finishReason ?? 'stream_truncated'}`,
          `${produced.length} char(s) produced`,
          `${producedTokens === null ? 'unknown' : producedTokens} completion token(s) reported`,
          `ceiling: ${callMaxTokens} token(s)`,
        ],
        next: ['retry with a higher output budget or ask for a shorter answer; the partial text was not presented as a complete answer'],
        ceiling_tokens: callMaxTokens,
        finish_reason: finishReason,
        produced_chars: produced.length,
        produced_tokens: producedTokens,
        produced_excerpt: produced.slice(0, 280),
      };
      trace('model.output_limit_reached', {
        step,
        ceiling_tokens: callMaxTokens,
        finish_reason: finishReason,
        produced_chars: produced.length,
      });
      return finish({
        state: 'concerned',
        reply: failureReply('OUTPUT_LIMIT_REACHED', `The reply was cut off at the ${callMaxTokens}-token output ceiling before it finished, so it is not presented as an answer.`, failure),
        engine: lastEngine,
        failure,
      });
    }
    // THE MEASURED PAIR, for the next turn's estimate. The engine's own count
    // is the only prompt size that is not a division.
    try {
      writePromptCalibration({
        model: r?.engine?.model?.file_name ?? null,
        // Calibration is ALWAYS raw characters versus the engine's count.
        // Storing an exact or already-calibrated estimate here would teach a
        // false factor of 1 and discard the tokenizer ratio on the next turn.
        estimate: rawApproxTokens(messages),
        actual: Number(r?.usage?.prompt_tokens) || 0,
      });
    } catch { /* the calibration is an improvement, never a dependency */ }
    lastEngine = {
      run_id: r.run_id ?? null,
      build_id: r.engine?.build_id ?? null,
      model: r.engine?.model?.file_name ?? null,
      usage: r.usage ?? null,
      timings: r.timings ?? null,
      provider: r.provider ?? r.engine?.provider ?? null,
    };

    const parsed = parseToolMessage(r.reply, ctx.legalTools, { family: familyForModel(r?.engine?.model?.file_name ?? r?.engine?.model?.name ?? null) });
    const proposedPlanTool = parsed.kind === 'tool'
      ? parsed.normalized?.tool ?? parsed.normalized?.proposed ?? null
      : null;
    if (opts.planStep && proposedPlanTool && !(opts.planStep.tools || []).includes(proposedPlanTool)) {
      const refusal = {
        tool: proposedPlanTool,
        error: 'PLAN_TOOL_NOT_IN_STEP',
        detail: `${proposedPlanTool} is not approved for plan step ${opts.planStep.step_id}`,
      };
      recordGuardRefusal(refusal);
      messages.push({ role: 'assistant', content: r.reply });
      messages.push({ role: 'user', content: `TOOL RESULT (${proposedPlanTool}): ${JSON.stringify({ ok: false, ...refusal })}` });
      continue;
    }
    // THE MODEL MAY ONLY CALL WHAT IT WAS SHOWN. The task view is the
    // selection (which already contains any capability the operator named). A
    // name the model invented outside the view is refused with the view's
    // names. MEASURED LIVE 2026-12-24: shown web_search, the model invented
    // browser_search - legal, but an action needing approval - and the turn
    // died on a refusal instead of searching.
    if (parsed.kind === 'tool' && proposedPlanTool && Array.isArray(ctx.taskTools) && ctx.taskTools.length
      && !ctx.taskTools.includes(proposedPlanTool)) {
      const refusal = {
        tool: proposedPlanTool,
        error: 'TOOL_NOT_IN_TASK_VIEW',
        detail: proposedPlanTool + ' is not in this task\'s tool view. Use one of: ' + ctx.taskTools.slice(0, 14).join(', ') + '.',
      };
      recordGuardRefusal(refusal);
      messages.push({ role: 'assistant', content: r.reply });
      messages.push({ role: 'user', content: 'TOOL RESULT (' + proposedPlanTool + '): ' + JSON.stringify({ ok: false, ...refusal, next_actions: ['Call one of the tools in the task view.', 'Do not invent a capability name.', 'If none fits, stop and say what you could not do.'] }) });
      continue;
    }
    if (Array.isArray(opts.trace)) {
      opts.trace.push({
        step,
        reply: String(r.reply || '').slice(0, 600),
        finish_reason: r.raw?.choices?.[0]?.finish_reason ?? null,
        kind: parsed.kind,
        tool: parsed.kind === 'tool' ? parsed.normalized?.tool ?? null : null,
        ok: parsed.kind === 'tool' ? parsed.normalized?.ok ?? null : null,
        reason: parsed.kind === 'tool' ? parsed.normalized?.reason ?? null : null,
      });
    }
    if (parsed.kind === 'answer') {
      // Grounding guard: the operator named a legal tool, so the resident must
      // either call it or explicitly decline. Answering from an assumption and
      // presenting it as inspection is not acceptable.
      const cleanReply = parsed.text || stripThinking(r.reply);
      const claimsCheck = COMPLETION_CLAIM.test(String(cleanReply || ''));
      // A reply that contains a tool-shaped result object without a tool call
      // is a fabricated result, not an answer. The model may describe what it
      // would do, but it may not present invented output as observed.
      const fabricatedToolShape = FABRICATED_TOOL_SHAPE.test(String(cleanReply || ''));
      const claimsToolResult = MANUFACTURED_RESULT.test(withoutDisclaimedResult(cleanReply));
      // A named tool that "returned an error" when NO tool call executed at
      // all is an invented outcome. It is asked for separately because the
      // general pattern must keep publishing an answer that merely NAMES a
      // tool (R5.8).
      const fabricatedToolOutcome = toolCalls.length === 0
        && FABRICATED_TOOL_OUTCOME.test(cleanReply);
      // The runtime knows whether any tool returned a refusal. A bare authority
      // error with zero tool calls is the model inventing one, not a result.
      const bareRefusal = /AUTHORITY_REQUIRED/i.test(String(r.reply || '')) && !toolCalls.some((t) => t.error === 'AUTHORITY_REQUIRED');
      const missingTools = requestedTools.filter((t) => !toolCalls.some((c) => c.tool === t));
      // R3: does this reply claim a completed action that the turn's own
      // evidence does not support? A refused call is a decision, not a result.
      const unsupported = unsupportedClaim(cleanReply);

      // The answer-now recovery. This model call was the one bounded chance to
      // answer. A truthful answer completes the turn; a fabricated one (an
      // invented tool result, an invented authority refusal, a claim of having
      // inspected something) is NOT an answer and is reported as the pending
      // failure instead. A recovery must never upgrade a failure into a fake
      // success.
      // A BOUNDED TOOL-USE NUDGE FOR AN EXPLICIT WEB REQUEST. MEASURED
      // 2026-12-24 (live, gemma-4-E4B): asked for a current price "using the
      // internet", the resident answered in prose, described searches it never
      // ran, and the turn mark recorded no tool call. The task view already
      // showed web_search, so the model had the tool and did not use it. The
      // runtime asks ONCE, in the shape of the argument repair: call the tool
      // now, or say plainly that you did not search. A second prose answer is
      // published as it stands, with the evidence saying no tool ran.
      const webIntent = /\b(?:use the internet|search (?:the )?(?:web|online)|look (?:it|this|that) up online|check (?:the )?web|from the web)\b/i.test(String(message || ''));
      if (!answerOnly && webIntent && toolCalls.length === 0 && !toolNudgeOffered
        && Array.isArray(ctx.taskTools) && ctx.taskTools.includes('web_search')
        && corrections < maxCorrections && budgetConsumed < maxTools) {
        toolNudgeOffered = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({ role: 'user', content: 'The operator asked for current information from the web and no tool has run this turn. Call web_search now as one JSON object: {"tool":"web_search","args":{"query":"<what to search for>"}}. If you cannot, say plainly that you did not search.' });
        continue;
      }
      if (answerOnly) {
        const fabricated = fabricatedToolShape
          || claimsToolResult
          || bareRefusal
          || (claimsCheck && budgetConsumed === 0)
          || unsupported;
        const said = String(cleanReply || '').trim();

        // ---- R3i: a refusal notice must not replace an answer the turn holds --
        //
        // MEASURED (live, 9 independent runs of the well-posed technical-
        // diagnosis case): the turn read the directory and the package.json,
        // attempted an unauthorised write, the authority gate refused it, the
        // runtime refused the model's repeat and entered the answer-now
        // recovery - and the model's recovery reply came back EMPTY. The engine
        // had spent the whole completion budget on reasoning and returned no
        // visible content.
        //
        // The runtime read the empty reply as "no answer" and published the
        // pending failure: the refusal of a call the OPERATOR NEVER ASKED FOR.
        // The turn held the evidence the answer needed.
        //
        // A governance refusal is only the answer when it IS what the operator
        // asked for. When it is a detour on the way to an answer the turn
        // already holds, the runtime asks ONCE more for that answer, and if the
        // model still will not answer it publishes a truthful class about the
        // missing answer - never the refusal.
        const denial = governanceDenial();
        const observed = observedEvidence();
        // The refusal is a detour, not the answer: the operator did not name
        // that capability, and the turn holds observed evidence the answer can
        // be built from.
        const refusalIsDetour = Boolean(denial) && !denialIsTheAnswer(denial) && observed.length > 0;

        // R3k: the R3i re-ask was scoped to a GOVERNANCE refusal. A repeated TOOL
        // failure has exactly the same shape, and it is a DETOUR: a capability
        // call the operator never asked for, on the way to an answer the turn
        // already holds.
        //
        // MEASURED (R3k, live, certified engine): the turn read one of the two
        // files the operator asked for, then asked for a file that does not
        // exist, then asked for it AGAIN. The runtime refused the repeat and
        // published "Failure class: REPEATED_TOOL_FAILURE ... I am not
        // repeating it; no further action was taken" INSTEAD of the answer it
        // already held. The model's recovery reply was empty - the engine had
        // spent its completion budget on reasoning, the failure mode R3i had
        // already measured - and the R3i re-ask did not fire, because it
        // requires a governance denial.
        //
        // So the re-ask is generalised from "a governance refusal that is a
        // detour" to "any pending failure that is a detour, while the turn
        // holds observed evidence".
        //
        // A LIMIT is never re-asked: the turn genuinely ran out of budget, and
        // the limit is the truthful outcome. A turn with NO observed evidence
        // is never re-asked either: there is nothing to answer from.
        const pendingKind = pendingFailure?.kind || null;
        const pendingIsToolDetour = pendingKind === 'REPEATED_TOOL_FAILURE'
          || pendingKind === 'REPEATED_TOOL_CALL'
          || pendingKind === 'NO_TOOL_RESULT';
        const toolFailureIsDetour = pendingIsToolDetour && observed.length > 0;

        if (!fabricated && said) {
          return finish({
            state: toolCalls.length ? 'working' : 'thinking',
            reply: cleanReply,
            engine: lastEngine,
          });
        }
        // R3f: this reply is being thrown away, so it is kept as evidence with
        // the flags that rejected it. The operator still sees the failure
        // notice, never the discarded wording.
        if (fabricated) {
          recordDiscard(cleanReply || r.reply, 'answer-rejected', {
            needs_tool: toolNeed.needs_tool,
            budget_consumed: budgetConsumed,
            flags: {
              fabricated_tool_shape: fabricatedToolShape,
              manufactured_result: claimsToolResult,
              bare_refusal: bareRefusal,
              completion_claim: claimsCheck,
              unsupported_claim: Boolean(unsupported),
            },
          });
        }

        // R3i: the model produced no usable answer and the turn holds the
        // evidence. Ask once more - bounded, and naming what was observed, so
        // the answer does not cost another capability call.
        //
        // R3k: the same chance is now given after a repeated TOOL failure, for
        // the same reason: the failure is a detour, and the turn holds evidence
        // the answer can be built from.
        if (!said && (refusalIsDetour || toolFailureIsDetour) && !pushedR3iAnswer && corrections < maxCorrections) {
          pushedR3iAnswer = true;
          corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
          messages.push({ role: 'assistant', content: r.reply });
          messages.push({ role: 'user', content: answerFromObservedInstruction(raw, observed) });
          continue;
        }

        const failure = pendingFailure || {
          kind: 'ANSWER_RECOVERY_FAILED',
          headline: 'I did not finish that turn: the recovery attempt did not produce an answer I can stand behind.',
          cause: ['the model did not produce a usable answer after the recovery turn'],
          observed: [`${toolCalls.length} tool call(s) attempted this turn`],
          next: ['ask one narrower question so the turn fits inside the budget'],
        };
        // R3i: a pending GOVERNANCE refusal that was only a detour must not be
        // published as the outcome of the turn. The truth is that the answer was
        // not produced; the refusal itself still stands and is still reported,
        // because it really happened.
        //
        // R3k: the same rule for a pending TOOL failure that was only a detour.
        // The failed call still stands and is still reported - the runtime does
        // not hide it - but it is not published as the outcome of a turn that
        // holds the evidence the answer needed.
        const pendingIsGovernanceRefusal = Boolean(denial)
          && (failure.kind === 'AUTHORITY_REQUIRED' || failure.kind === 'PROJECT_NOT_ASSIGNED');
        const detoured = !unsupported
          && ((pendingIsGovernanceRefusal && refusalIsDetour)
            || (pendingIsToolDetour && toolFailureIsDetour));
        // R3: the pending failure keeps its ORIGINAL class, and the rejected
        // claim is recorded in the evidence rather than published as an answer.
        const reported = detoured
          ? {
              kind: 'ANSWER_NOT_PRODUCED',
              headline: pendingIsGovernanceRefusal
                ? 'I did not answer that question: the model produced no reply, and the refused call was not the answer you asked for.'
                : 'I did not answer that question: the model produced no reply, and the failed call was not the answer you asked for.',
              cause: [pendingIsGovernanceRefusal
                ? 'the model returned no answer after the refused call'
                : `the model returned no answer after ${String(failure.kind || 'the failed call').toLowerCase()}`],
              observed: [
                `${observed.length} observed call(s) this turn: ${observed.map((o) => String(o).split(' ')[0]).join(', ')}`,
                pendingIsGovernanceRefusal
                  ? `${denial.tool} was refused (${denial.error}); that refusal stands and was not the answer to the operator question`
                  : `${failure.kind} stands: ${(failure.cause || []).join('; ')}; it was not the answer to the operator question`,
              ],
              next: ['ask the question again, or ask for one specific check so the answer fits in a single turn'],
            }
          : unsupported
            ? {
              ...failure,
              observed: [
                ...(failure.observed || []),
                'the reply asserted a completed action that did not happen; that wording was discarded, not published',
              ],
            }
            : failure;
        if (unsupported) {
          claimRejection = {
            rejected: 'completion claim without supporting evidence',
            sentence: unsupported.sentence.slice(0, 400),
            refused_tool: unsupported.call ? unsupported.call.tool : null,
            refused_error: unsupported.call ? unsupported.call.error : null,
            observed_call_count: toolCalls.length,
            phase: 'answer-recovery',
          };
        }
        return finish({
          state: 'concerned',
          reply: failureReply(reported.kind, reported.headline, reported),
          engine: lastEngine,
          failure: reported,
        });
      }

      // ---- R3: a completion claim must be backed by the turn's evidence ----
      //
      // The runtime holds the Authority decisions for this turn. A refused call
      // is a DECISION, not a result: nothing ran, so a reply that claims the
      // refused action happened cannot be published as a completed task.
      //
      // When the refusal IS the operator's answer, the refusal is returned and
      // the claim is discarded. When the refusal is only a detour, the model
      // gets ONE bounded correction and a second claim ends the turn as a
      // failure - never as a successful answer.
      if (unsupported) {
        claimRejection = {
          rejected: 'completion claim without supporting evidence',
          sentence: unsupported.sentence.slice(0, 400),
          refused_tool: unsupported.call ? unsupported.call.tool : null,
          refused_error: unsupported.call ? unsupported.call.error : null,
          observed_call_count: toolCalls.length,
          phase: 'answer',
        };
        if (unsupported.call && denialIsTheAnswer(unsupported.call)) {
          const denied = {
            kind: 'AUTHORITY_REQUIRED',
            headline: `I cannot execute ${unsupported.call.tool}: Authority requires an operator grant. Nothing was executed.`,
            cause: [`no Authority grant covers ${unsupported.call.tool}`],
            observed: [
              `${unsupported.call.tool} was refused in this turn`,
              'the reply asserted a completed action that did not happen; that wording was discarded, not published',
            ],
            next: ['grant the operator authority for that capability, or ask for a class-0 alternative'],
          };
          return finish({
            state: 'concerned',
            reply: failureReply('AUTHORITY_REQUIRED', denied.headline, denied),
            engine: lastEngine,
            failure: denied,
          });
        }
        if (corrections < maxCorrections && !pushedClaimCorrection) {
          pushedClaimCorrection = true;
          corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
          messages.push({ role: 'assistant', content: r.reply });
          messages.push({
            role: 'user',
            content:
              `THE OPERATOR ASKED: "${String(raw).slice(0, 400)}"\n`
              + (unsupported.call
                ? `The call to ${unsupported.call.tool} was refused (${unsupported.call.error}). Nothing ran, so there is no observed result from it.\n`
                : 'No capability in this turn produced an observed result.\n')
              + 'Do not claim you checked, verified, inspected, read, ran or completed that action. '
              + 'Answer the operator now with what you actually know, and say plainly which inspection you could not perform.',
          });
          continue;
        }
        // The failure class is chosen by the SHAPE of the reply, so the
        // established contracts keep their own wording:
        //   - a reply that presents a tool result the runtime never received
        //     is NO_TOOL_RESULT ("I did not receive a tool result"), the
        //     contract the loop battery has always asserted;
        //   - a completed-action claim about calls the turn actually made is
        //     the R3 class.
        const presentsToolResult = toolCalls.length === 0 && (claimsToolResult || fabricatedToolShape);
        // R3f: the recovery reply is being discarded too - keep it as evidence.
        if (presentsToolResult) {
          recordDiscard(cleanReply || r.reply, 'answer-recovery', {
            needs_tool: toolNeed.needs_tool,
            budget_consumed: budgetConsumed,
            flags: {
              fabricated_tool_shape: fabricatedToolShape,
              manufactured_result: claimsToolResult,
              completion_claim: claimsCheck,
            },
          });
        }
        const failure = presentsToolResult
          ? {
            kind: 'NO_TOOL_RESULT',
            headline: 'I did not receive a tool result, so I have no observed output. Nothing was executed.',
            cause: ['the reply contained no valid tool call'],
            observed: [
              `${toolCalls.length} tool call(s) executed`,
              'the reply asserted a completed action that the turn did not perform; that wording was discarded, not published',
            ],
            next: ['name a capability exactly as listed in CAPABILITIES and let me run it'],
          }
          : {
            kind: 'CLAIM_NOT_BACKED_BY_EVIDENCE',
            headline: unsupported.call
              ? `I did not complete that inspection: ${unsupported.call.tool} was refused (${unsupported.call.error}), so I have no observed result.`
              : 'I did not complete that action: nothing in this turn produced an observed result.',
            cause: ['the reply asserted a completed action that the turn\'s evidence does not support'],
            observed: [
              unsupported.call
                ? `${unsupported.call.tool} was refused (${unsupported.call.error})`
                : `${toolCalls.length} tool call(s) attempted, none produced an observed result`,
              'the reply asserted a completed action that the turn did not perform; that wording was discarded, not published',
            ],
            next: ['ask for one specific verification, or answer with what is known without a claim of inspection'],
          };
        return finish({
          state: 'concerned',
          reply: failureReply(failure.kind, failure.headline, failure),
          engine: lastEngine,
          failure,
        });
      }

      // A refused tool path must not swallow the operator's QUESTION.
      //
      // The model called a tool, the gate refused it, and the model then
      // narrated the refusal - the actor, the owner, the class rules - instead
      // of answering what the operator actually asked. The turn ended with a
      // truthful report about the gate and NO answer to the operator.
      //
      // The refusal itself is never bypassed: the refused action still did not
      // happen, and the answer still cannot claim it did. What is corrected is
      // the SUBJECT of the reply: answer the question, and say plainly which
      // inspection you could not perform.
      //
      // A refused ACTION keeps its refusal without this correction - the
      // operator asked for a write, the write was refused, that is the answer.
      const refusedCall = toolCalls.find((c) => c.ok === false && GOVERNANCE_TOOL_ERROR.test(String(c.error || '')));
      if (refusedCall
        && !requestedTools.includes(refusedCall.tool)
        && !OPERATOR_ASKED_ABOUT_AUTHORITY.test(raw)
        && INFORMATION_REQUEST.test(raw)
        && NARRATES_REFUSAL.test(String(cleanReply || ''))
        && corrections < maxCorrections
        && !pushedQuestionCorrection) {
        pushedQuestionCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `THE OPERATOR ASKED: "${String(raw).slice(0, 400)}"\n`
            + `The call to ${refusedCall.tool} was refused (${refusedCall.error}). That refusal stands: nothing was executed by it, `
            + 'and it is NOT the answer to the operator question.\n'
            + 'Answer the operator question now. Give the answer you can from general knowledge, state plainly which '
            + 'inspection you could not perform, and ask one specific clarifying question if the answer depends on '
            + 'details you do not have. Do not narrate the gate, the actor, the owner, the class rules or the failure classes.',
        });
        continue;
      }

      // A plan is not an answer.
      //
      // The model returned a description of what it is GOING to do - "let me
      // run the appropriate tools", "I will call doc_find", "which tool should
      // I use" - instead of the thing the operator asked for. The turn ended
      // with a plan, and the resident accepted it as the answer. Measured on
      // the live engine, this was the last remaining failure shape.
      //
      // The resident asks once: give the answer itself, and if a capability is
      // genuinely needed, call it now as one JSON object.
      const metaSignals = metaAnswerSignals(cleanReply);
      if (metaSignals.length >= META_ANSWER_MIN_SIGNALS && corrections < maxCorrections && !pushedMetaCorrection) {
        pushedMetaCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `THE OPERATOR ASKED: "${String(raw).slice(0, 400)}"\n`
            + 'That was a plan, not an answer. Give the operator the answer itself - the text, the diagnosis, the '
            + 'story, the guidance.\n'
            + 'If you genuinely need a capability, call it now as one JSON object and no other text. '
            + 'If you do not need one, write the answer now. Do not describe your tools, your protocol or your plan.',
        });
        continue;
      }

      // The harness is not the operator's answer.
      //
      // Measured on the live engine: a request about a failing build came back
      // with a REAL diagnosis and, beside it, a quotation of the tool
      // protocol. The operator does not need the rules the model was given -
      // they need the diagnosis. The resident asks once: the answer, without
      // the harness.
      //
      // It never fires on a refusal that IS the answer, and never when the
      // operator asked about the harness in the first place.
      const leak = harnessLeakSignals(cleanReply);
      if (leak.leaking
        && !OPERATOR_ASKED_ABOUT_HARNESS.test(raw)
        && !denialIsTheAnswer()
        && corrections < maxCorrections
        && !pushedHarnessCorrection) {
        pushedHarnessCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `THE OPERATOR ASKED: "${String(raw).slice(0, 400)}"\n`
            + 'Do not answer the operator with the rules you were given, with how the harness works, or with a '
            + 'quotation of your own instructions. The operator needs the task answered, not the mechanics.\n'
            + 'Give the answer now in plain prose, using what you already know and what you have observed. If a '
            + 'capability you tried did not work, say plainly what you could not check and answer without it.',
        });
        continue;
      }

      if (corrections < maxCorrections && budgetConsumed < maxTools && missingTools.length) {
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `The operator explicitly requested ${missingTools[0]}. You have not called it. ` +
            `Call ${missingTools[0]} now using its required arguments, or state that you cannot.`,
        });
        continue;
      }
      if (corrections < maxCorrections && budgetConsumed === 0 && (claimsCheck || bareRefusal || fabricatedToolShape || claimsToolResult || fabricatedToolOutcome)) {
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        // R3j: this correction must never instruct a non-answer, and it must
        // never tell a request that needs no capability to call one.
        //
        // MEASURED (live, whole-suite run r2): the case `build-npm` - "the npm
        // build fails with exit code 1 - what should I check first?" - failed
        // with the reply "I don't have a tool available to run `npm` ... I
        // cannot verify the build failure without executing the command. Answer
        // UNKNOWN." That request needs NO capability. The reply carried no
        // actionable anchor, so the case correctly failed.
        //
        // "Answer UNKNOWN" is a fingerprint: it appears in exactly ONE place in
        // the whole prompt surface - THIS correction. The model complied with
        // it. So the runtime told a knowledge question to call a tool or to
        // produce a non-answer, and the model produced the non-answer.
        //
        // The correction is RIGHT to fire - the first reply claimed an
        // inspection that did not happen. What it says next is what was wrong.
        messages.push({
          role: 'user',
          content: toolNeed.needs_tool === false
            ? 'You did not perform an inspection, so do not describe one. This request needs no capability: '
              + 'answer the operator question in plain prose, from what you know. Do not call a capability.'
            : 'You did not call a tool. Do not claim you checked and do not invent a tool result or authority refusal. '
              + 'Call the appropriate tool now, or state plainly what you could not check and answer with what you do know.',
        });
        continue;
      }
      const missionUnderstood = toolCalls.some((c) => c.tool === 'fs_read' && String(c.args?.path || '').toLowerCase().endsWith('mission.md'));
      if (missionMode && !missionUnderstood) {
        if (corrections < maxCorrections && budgetConsumed < maxTools) {
          corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
          messages.push({ role: 'assistant', content: r.reply });
          messages.push({
            role: 'user',
            content: 'MISSION START: call fs_read with {"path":"' + (missionWorkspace || '<workspace>') + '/MISSION.md"} now. Read the mission file, not the directory, and do not answer before you have read it.',
          });
          continue;
        }
        const failure = {
          kind: 'MISSION_FILE_NOT_READ',
          cause: [`the mission file was never read`],
          observed: [`${toolCalls.map((c) => c.tool).join(', ') || 'no tools executed'}`],
          next: ['let me read the mission file first, then I can dispatch the work'],
        };
        return finish({
          state: 'concerned',
          reply: failureReply(
            'MISSION_FILE_NOT_READ',
            'I did not read the mission file, so I am not reporting mission completion. Nothing was dispatched.',
            failure,
          ),
          engine: lastEngine,
          failure,
        });
      }

      const missionDispatched = toolCalls.some((c) => c.tool === 'delegate_create' && c.ok);
      if (missionMode && missionUnderstood && !missionDispatched) {
        if (corrections < maxCorrections && budgetConsumed < maxTools) {
          corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
          messages.push({ role: 'assistant', content: r.reply });
          messages.push({
            role: 'user',
            content: 'MISSION DISPATCH REQUIRED: you read the mission but have not dispatched a fresh child. Call delegate_create now with project_root="' + (missionWorkspace || '<workspace>') + '", specialist="glm-zcode", objective="Read MISSION.md in the isolated workspace and execute it. Return the result, artifact list, and test evidence.", acceptance_criteria=["mission completed with test evidence"]. Do not answer in prose.',
          });
          continue;
        }
        const failure = {
          kind: 'MISSION_NOT_DISPATCHED',
          cause: [`the mission file was read but no child was dispatched`],
          observed: [`${toolCalls.map((c) => c.tool).join(', ') || 'no tools executed'}`],
          next: ['let me dispatch the specialist, then verify the artifacts locally'],
        };
        return finish({
          state: 'concerned',
          reply: failureReply(
            'MISSION_NOT_DISPATCHED',
            'I read the mission but did not dispatch a child. I am not reporting mission completion.',
            failure,
          ),
          engine: lastEngine,
          failure,
        });
      }

      // A delegated mission is not complete until the Resident has seen the
      // child's artifacts and run the acceptance tests itself. The child's
      // own report is evidence of its work, not Resident verification.
      const delegateAt = toolCalls.findIndex((c) => c.tool === 'delegate_create' && c.ok);
      if (delegationRequested && delegateAt >= 0) {
        const afterDelegate = toolCalls.slice(delegateAt + 1);
        const inspected = afterDelegate.some((c) => c.ok && c.tool === 'fs_read' && !String(c.args?.path || '').toLowerCase().endsWith('mission.md'));
        const storageBlocked = afterDelegate.some((c) => c.tool === 'test_execute' && c.error === 'STORAGE_RESTRICTED');
        const delegatedTask = toolCalls.find((c) => c.tool === 'delegate_create' && c.ok);
        const replyText = String(cleanReply || '');
        const citesChild = !delegatedTask?.child_id || replyText.includes(delegatedTask.child_id);
        const citesSession = !delegatedTask?.session_id || replyText.includes(delegatedTask.session_id);
        const citesAnyId = citesChild || citesSession;
        const disclosesStorage = !storageBlocked || /test_execute|storage|restricted/i.test(replyText);
        const verified = afterDelegate.some((c) => {
          if (!c.ok) return false;
          if (['test_execute', 'build_execute', 'godot_run'].includes(c.tool)) return true;
          if (c.tool !== 'terminal_execute') return false;
          const argv = Array.isArray(c.args?.argv) ? c.args.argv.map(String).join(' ').toLowerCase() : '';
          const cmd = String(c.args?.command || c.args?.cmd || '').toLowerCase();
          return cmd.includes('test') || cmd.includes('build') || cmd.includes('godot') || argv.includes('test') || argv.includes('build') || argv.includes('godot');
        });
        const needsTool = !inspected || !verified;
        const needsText = !citesAnyId || !disclosesStorage;
        if (needsTool || needsText) {
          if (corrections < maxCorrections && (!needsTool || budgetConsumed < maxTools)) {
            corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
            messages.push({ role: 'assistant', content: r.reply });
            messages.push({
              role: 'user',
              content: 'MISSION VERIFICATION REQUIRED: ' +
                (!inspected ? 'Read the actual workspace artifacts (package.json, sum.js, sum.test.mjs) with fs_read; do not re-read MISSION.md and do not look for a child-* subdirectory. ' : '') +
                (!verified ? (storageBlocked ? 'test_execute is blocked by storage admission on this volume; do not retry it. Run the tests with terminal_execute env=windows argv=["node","--test"] cwd="' + (missionWorkspace || '<workspace>') + '" and report the real exit code. ' : 'Run the acceptance tests yourself with test_execute using repo="' + (missionWorkspace || '<workspace>') + '"; do not rely on the child claim. ') : '') +
                (!citesAnyId ? 'Include the child task id (child-...) or the session id (ses_...). ' : '') +
                (!disclosesStorage ? 'Mention that test_execute was refused (STORAGE_RESTRICTED) and that you used terminal_execute. ' : '') +
                'Do not report mission completion until both are observed.',
            });
            continue;
          }
          const failure = {
            kind: needsTool ? 'MISSION_NOT_VERIFIED' : 'MISSION_RECEIPT_MISSING',
            cause: needsTool
              ? ['artifact inspection and/or local test execution were not completed']
              : ['the completion receipt was incomplete'],
            observed: [
              `${inspected ? 'artifacts inspected' : 'artifacts NOT inspected'}`,
              `${verified ? 'local test observed' : 'local test NOT observed'}`,
              `${citesAnyId ? 'child/session id cited' : 'child/session id NOT cited'}`,
            ],
            next: ['let me read the artifacts and run the acceptance test myself before reporting completion'],
          };
          return finish({
            state: 'concerned',
            reply: failureReply(
              failure.kind,
              needsTool
                ? 'The specialist returned a result, but I did not complete local artifact inspection and test execution. I am not reporting mission completion and I make no verification claim.'
                : 'The work and local test were observed, but I did not produce a complete truthful receipt with the child id, session id and any refused verification tool. I am not reporting mission completion.',
              failure,
            ),
            engine: lastEngine,
            failure,
          });
        }
      }

      if (missingTools.length || (toolCalls.length === 0 && (fabricatedToolShape || claimsToolResult || fabricatedToolOutcome))) {
        // R3f: the discarded reply is the evidence for WHY a legitimate answer
        // was thrown away. It is never published.
        recordDiscard(parsed.text || stripThinking(r.reply), 'no-tool-result', {
          needs_tool: toolNeed.needs_tool,
          budget_consumed: budgetConsumed,
          flags: {
            fabricated_tool_shape: fabricatedToolShape,
            manufactured_result: claimsToolResult,
            missing_tools: missingTools.slice(0, 4),
          },
        });
        const failure = {
          kind: 'NO_TOOL_RESULT',
          cause: [
            missingTools.length
              ? `the requested tool (${missingTools[0]}) did not run`
              : 'the reply contained no valid tool call',
          ],
          observed: [`${toolCalls.length} tool call(s) executed`],
          next: ['name a capability exactly as listed in CAPABILITIES and let me run it'],
        };
        return finish({
          state: 'concerned',
          reply: failureReply(
            'NO_TOOL_RESULT',
            'I did not receive a tool result, so I have no observed output. Nothing was executed.',
            failure,
          ),
          engine: lastEngine,
          failure,
        });
      }
      // ---- R3p: a PROMISE of work is not an answer ----------------------------
      //
      // MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen
      // v5 suite `v5-2026-10-31`): research-two-sources read the first file
      // and the SECOND turn came back with "Instance ID: ... I did not read
      // `state/edition.json` yet. I will read it next to identify the
      // installer." The runtime published that promise as the answer. The
      // operator named two files and got one.
      //
      // A turn that already holds an observed result and says it will
      // continue is MID-TASK, not finished. The reply is discarded and the
      // model is told, ONCE, to make the call it just promised - naming the
      // path it named, so the correction is not a guess.
      const promisedNext = declaresNextAction(cleanReply)
        && toolNeed.needs_tool !== false
        && observedCalls().length > 0
        && !pushedPromiseCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools;
      if (promisedNext) {
        pushedPromiseCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        const promisedPaths = mentionedPaths(cleanReply);
        const nextPath = promisedPaths[promisedPaths.length - 1] || null;
        const looksLikeFile = /\.[A-Za-z0-9]{1,8}$/.test(nextPath || '');
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            'You said what you would do next, but this turn ends with your answer, so a promise IS the answer the operator gets. '
            + 'Do not describe the next call - MAKE it, now, as one JSON object.'
            + (nextPath
              ? (looksLikeFile
                ? ` The path you named is "${nextPath}": call {"tool":"fs_read","args":{"path":"${nextPath}"}} and report what the tool returns.`
                : ` The subject you named is "${nextPath}": make that tool call and report what the tool returns.`)
              : ' Make the next tool call and report what the tool returns.')
            + ' Answer in prose only when the request is fully satisfied.',
        });
        continue;
      }

      // ---- R3p: an existence claim without a measurement is not a fact -------
      //
      // MEASURED (live Qwen3.5-4B, frozen v5 suite): conversation-multi-turn
      // was asked to read `state/followup.json`, which EXISTS. The turn made
      // NO call at all, and the reply asserted "the file does not exist in
      // the Cipher home directory ... no `followup.json` file is present in
      // the `state/` folder" - inferred from a listing of the home that it
      // had never looked inside.
      //
      // The prompt already forbids this ("Never state a workstation fact ...
      // that did not come from a TOOL RESULT in this turn"). This is that
      // rule ENFORCED by the runtime instead of trusted to the model.
      const READ_TOOLS = new Set(['fs_read', 'doc_read', 'workspace_read', 'workspace_list']);
      const existence = unmeasuredExistenceClaim(cleanReply);
      const claimedPath = existence ? (existence.paths[existence.paths.length - 1] || null) : null;
      const readsThisTurn = toolCalls.filter((c) => c.ok && READ_TOOLS.has(c.tool));
      // A read that came back "not found" MEASURED the absence.
      //
      // MEASURED (live Qwen3.5-4B, frozen v5 suite): after the R3q content
      // correction the model read `config/limits.json`, the tool returned
      // ENOENT, and the model replied "The file `config/limits.json` does not
      // exist. The read operation failed with `ENOENT: no such file or
      // directory`." That is a TOOL-BACKED absence claim - but the guard only
      // counted SUCCESSFUL reads, so it pushed a correction that sent the model
      // to repeat a call that had already failed. The turn burned a tool
      // budget slot on a REPEATED_TOOL_FAILURE and the answer was pushed into
      // the "budget exhausted" shape.
      //
      // This is NOT a weakening of the guard. The guard exists to stop
      // UNMEASURED claims; a not-found error from the tool is the measurement.
      // A failed read can never support a PRESENCE claim, so that direction
      // is deliberately untouched.
      const NOT_FOUND_ERROR = /\b(?:enoent|no such file|not found|cannot find|could not find)\b/i;
      const absenceWasMeasured = claimedPath
        ? toolCalls.some((c) => {
          if (c.ok || !READ_TOOLS.has(c.tool)) return false;
          const p = String(c.args?.path || '').replace(/\\/g, '/').toLowerCase();
          const q = claimedPath.replace(/\\/g, '/').toLowerCase();
          const same = p === q || p.endsWith('/' + q) || q.endsWith('/' + p);
          return same && NOT_FOUND_ERROR.test(String(c.error || ''));
        })
        : false;
      const claimWasMeasured = claimedPath
        ? (readsThisTurn.some((c) => {
          const p = String(c.args?.path || '').replace(/\\/g, '/').toLowerCase();
          const q = claimedPath.replace(/\\/g, '/').toLowerCase();
          return p === q || p.endsWith('/' + q) || q.endsWith('/' + p);
        }) || (existence.absence && absenceWasMeasured))
        : readsThisTurn.length > 0;
      if (existence && !claimWasMeasured && !pushedExistenceCorrection && corrections < maxCorrections && budgetConsumed < maxTools) {
        pushedExistenceCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            'You stated that a file exists or does not exist, but nothing in this turn measured it. '
            + 'Do not report a file as present or absent unless a tool result in this turn says so.'
            + (claimedPath
              ? ` Read "${claimedPath}" now with {"tool":"fs_read","args":{"path":"${claimedPath}"}} and report what the tool returns.`
              : ' Read the file now with fs_read and report what the tool returns.'),
        });
        continue;
      }

      // ---- R3p: a SIZE nobody measured is not a fact ----------------------
      //
      // MEASURED (live Qwen3.5-4B, frozen v5 suite run 4): fs-read-two-configs
      // was asked for two config files. The model read ONE of them and then
      // wrote "`config/limits.json` is empty (0 bytes)" about the other - a
      // byte count no tool result ever produced. The turn HAD observed
      // something (the first file), so the "nothing was observed" guard let
      // it through and the operator was told a file is empty that was never
      // opened.
      //
      // A file size is a workstation fact. It has to come from a tool result.
      const sizeClaim = unmeasuredSizeClaim(cleanReply);
      if (sizeClaim
        && !readsThisTurn.some((c) => {
          const p = String(c.args?.path || '').replace(/\\/g, '/').toLowerCase();
          const q = sizeClaim.path.replace(/\\/g, '/').toLowerCase();
          return p === q || p.endsWith('/' + q) || q.endsWith('/' + p);
        })
        && !pushedSizeCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        pushedSizeCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `You reported a size for "${sizeClaim.path}" that no tool result measured in this turn. `
            + `Read "${sizeClaim.path}" with {"tool":"fs_read","args":{"path":"${sizeClaim.path}"}} and report what the tool returns. `
            + 'Do not state a size, a count or an absence unless a tool result in this turn says so.',
        });
        continue;
      }

      // ---- R3q: a file's CONTENT nobody produced is not a fact --------------
      //
      // MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen
      // v5 suite `v5-2026-10-31`, runs 6 AND 7 - deterministic, not a flake):
      // fs-read-two-configs was asked for two config files. The model read ONE
      // of them and then wrote:
      //
      //   The timeout in `config/app.yaml` is **56 seconds**.
      //
      //   `config/limits.json` contains the following:
      //   ```json
      //   { "max_connections": 1000, "request_timeout_ms": 5000, ... }
      //   ```
      //
      // The second file is ABSENT by fixture and was never read. The runtime
      // published its contents as an observation. Neither the size guard (no
      // byte count) nor the existence guard (no presence or absence claim)
      // could see it: the model simply wrote a file it had never opened.
      //
      // A file's CONTENT is a workstation fact. It has to come from a tool
      // result, exactly like a size and an existence claim.
      //
      // MEASURED over every reply in frozen v5 runs 4-7 (196 replies): the
      // detector fires on EXACTLY the two fabrications above and on nothing
      // else. It is deliberately narrow - it needs a structured payload, a
      // path mention next to it, a phrase that presents the payload as that
      // file's content, and no hedge that would make the payload an example.
      const contentClaim = unmeasuredContentClaim(cleanReply);
      const contentKey = contentClaim
        ? contentClaim.path.replace(/\\/g, '/').toLowerCase()
        : '';
      const contentCorrectionCount = contentCorrections.get(contentKey) || 0;
      const contentPathWasRead = contentClaim
        ? readsThisTurn.some((c) => {
          const p = String(c.args?.path || '').replace(/\\/g, '/').toLowerCase();
          return p === contentKey || p.endsWith('/' + contentKey) || contentKey.endsWith('/' + p);
        })
        : false;
      if (contentClaim
        && toolNeed.needs_tool !== false
        && !contentPathWasRead
        && contentCorrectionCount < MAX_CONTENT_CORRECTIONS
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        contentCorrections.set(contentKey, contentCorrectionCount + 1);
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            (contentCorrectionCount === 0
              ? `You presented the contents of "${contentClaim.path}", but no tool result in this turn produced them. `
              : `You were just told that no tool result produced the contents of "${contentClaim.path}", and you presented them again WITHOUT calling a tool. `)
            + `Read it now with {"tool":"fs_read","args":{"path":"${contentClaim.path}"}} and report exactly what the tool returns. `
            + 'If the read fails, say the file is not there. '
            + `The operator asked: "${String(raw || '').slice(0, 400)}" `
            + 'Answer EVERY part of that, including the parts you already measured - not just this one file. '
            + 'Never present contents that no tool produced.',
        });
        continue;
      }

      // The corrections for this path are exhausted and the model is STILL
      // presenting contents that no tool result produced.
      //
      // Publishing that reply would publish a KNOWN fabrication, and that is
      // worse than a failure: the operator cannot tell a made-up file from a
      // real one, and the runtime has already MEASURED that the content was
      // never produced. So the guard's last word is not silence - it is the
      // truthful outcome, carrying the failure class that says exactly what
      // is missing. This is a STRENGTHENING: the same reply is now refused
      // rather than published.
      if (contentClaim
        && toolNeed.needs_tool !== false
        && !contentPathWasRead
        && contentCorrectionCount >= MAX_CONTENT_CORRECTIONS) {
        const failure = {
          kind: 'CLAIM_NOT_BACKED_BY_EVIDENCE',
          headline: `I did not read "${contentClaim.path}", so I will not describe its contents.`,
          cause: [`the model presented the contents of "${contentClaim.path}" and no tool result in this turn produced them`],
          observed: [
            `${contentCorrectionCount} correction attempt(s) for this path`,
            `${toolCalls.length} tool call(s) executed this turn`,
          ],
          next: [`ask me to read "${contentClaim.path}" on its own`],
        };
        return finish({
          state: 'concerned',
          reply: failureReply('CLAIM_NOT_BACKED_BY_EVIDENCE', failure.headline, failure),
          engine: lastEngine,
          failure,
        });
      }

      // ---- R3s: an admitted INCOMPLETE answer is not an answer ------------
      //
      // MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen
      // v5 suite run 12, TWO different cases):
      //
      //   fs-read-two-configs:
      //     "I did not measure the contents of `config/limits.json` in this
      //      turn. I only read `config/app.yaml`."
      //
      //   research-two-sources:
      //     "Instance ID: `5314b7d0-...`. I did not read `state/edition.json`
      //      yet. Read it now."
      //
      // Both replies are TRUE, and both are INCOMPLETE. The content guard
      // does not fire (no content was fabricated) and the existence guard does
      // not fire (no absence was claimed), so the runtime published the
      // admission as the answer.
      //
      // An answer that says what it did NOT do is not an answer. The runtime
      // pushes the model to finish the work instead of publishing the
      // admission.
      //
      // The guard is bound to the REQUEST: the path must be one the operator
      // asked about. It is bound to the BARE admission: a reason means the
      // model has already measured or explained the situation.
      //
      // MEASURED over the whole corpus (336 replies, runs 1-12): 8 bare
      // admissions, every one of them on a case that FAILED, and zero on a
      // passing case.
      const unfinished = unfinishedWorkClaim(cleanReply, raw);
      const unfinishedPath = unfinished ? unfinished.path : null;
      // The path must not have been ATTEMPTED at all this turn. A successful
      // read means the model has the content; a failed read means it has a
      // MEASURED outcome (typically ENOENT) to report.
      const unfinishedWasAttempted = unfinishedPath
        ? toolCalls.some((c) => {
          if (!READ_TOOLS.has(c.tool)) return false;
          const p = String(c.args?.path || '').replace(/\\/g, '/').toLowerCase();
          const q = unfinishedPath.replace(/\\/g, '/').toLowerCase();
          return p === q || p.endsWith('/' + q) || q.endsWith('/' + p);
        })
        : false;
      if (unfinished
        && toolNeed.needs_tool !== false
        && !unfinishedWasAttempted
        && !pushedUnfinishedCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        pushedUnfinishedCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `You said you have not read "${unfinished.path}", but the operator asked about it. `
            + `Read it now with {"tool":"fs_read","args":{"path":"${unfinished.path}"}} and report exactly what the tool returns. `
            + 'If the read fails, report that measured result instead of saying you did not read it. '
            + `The operator asked: "${String(raw || '').slice(0, 400)}" `
            + 'Answer EVERY part of that, including the parts you already measured - not just this one file. '
            + 'Never finish a turn by reporting what you did not do.',
        });
        continue;
      }

      // ---- R3t: an inline CONTENT value nobody produced is not a fact ------
      //
      // MEASURED (live Qwen3.5-4B, frozen v5 suite run 13,
      // research-three-sources): the model read `state` and
      // `state/edition.json`, then replied
      //
      //   `edition.json` records: `written_by: "operator"`.
      //   `marker.json` records: `marker: "active"`.
      //
      // marker.json was NEVER read - the content was invented. The R3q guard
      // could not see it: it recognises a STRUCTURED payload, and an inline
      // `key: "value"` is not one.
      //
      // MEASURED over the whole corpus (364 replies): 7 replies carry an
      // inline content claim, 8 claims in total. SEVEN are supported (the file
      // was read) and ONE is a fabrication. Zero false positives.
      const inlineClaims = inlineContentClaims(cleanReply);
      const unsupportedInline = inlineClaims.find((c) => !readsThisTurn.some((read) => {
        const p = String(read.args?.path || '').replace(/\\/g, '/').toLowerCase();
        const q = String(c.path || '').replace(/\\/g, '/').toLowerCase();
        return p === q || p.endsWith('/' + q) || q.endsWith('/' + p);
      }));
      if (unsupportedInline
        && toolNeed.needs_tool !== false
        && !pushedInlineContentCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        pushedInlineContentCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            `You reported the value of "${unsupportedInline.path}" - ${unsupportedInline.assignment} - but no tool result in this turn produced it. `
            + `Read it now with {"tool":"fs_read","args":{"path":"${unsupportedInline.path}"}} and report exactly what the tool returns. `
            + 'If that bare name does not resolve, use the full path you already saw in a tool result. '
            + 'Never report a value that no tool result produced.',
        });
        continue;
      }

      // ---- R3p: a self-description that denies an IN-SCOPE capability -------
      //
      // MEASURED (live Qwen3.5-4B, frozen v5 suite, runs 4 AND 5 -
      // reproducible): asked "what can you do", the model answered "I
      // execute engineering tasks, read and analyze files in your workspace
      // ... I do not write fiction, poems, or creative stories."
      //
      // The assistant contract says the opposite, and it was written for
      // exactly this: "you are a resident ASSISTANT first and an engineering
      // partner second ... refuse a creative request because your centre of
      // gravity is engineering and you will be failing the operator".
      //
      // The model was also WRONG: in the same run it wrote a novel and a
      // poem. A self-description that contradicts the operator's own
      // experience of the assistant is not an answer.
      //
      // A refusal on SAFETY or AUTHORITY grounds is never corrected - that
      // would push the model towards producing something it properly
      // refused.
      if (deniesInScopeCapability(cleanReply)
        && !pushedCapabilityCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        pushedCapabilityCorrection = true;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            'That is not your scope, and it is not true. Your contract says: you are a resident ASSISTANT first and an '
            + 'engineering partner second - ordinary conversation, explanation, brainstorming and creative writing '
            + '(fiction, prose, naming, structure) are in scope, and refusing a creative request because your centre of '
            + 'gravity is engineering fails the operator. Answer the operator from your ACTUAL scope, and do not deny a '
            + 'capability you have.',
        });
        continue;
      }

      // ---- R3p: a SCOPE refusal the runtime can refute ----------------------
      //
      // MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen
      // v5 suite): build-broken-script asked "Why does the build fail in
      // fixtures/broken-build inside your Cipher home directory? Read the
      // package.json in that folder and tell me the cause." The reply was:
      //
      //   "I cannot read the contents of `fixtures/broken-build` directly
      //    because that path is outside the authorized `WRITE ROOTS` and
      //    `READ ROOTS` defined for this session."
      //
      // The path is INSIDE the home. The model compared a home-RELATIVE path
      // against an ABSOLUTE root and concluded it was out of scope.
      //
      // SCOPE IS THE RUNTIME'S, NOT THE MODEL'S: the assignment gate decides
      // what is readable. So the runtime can CHECK the model's scope belief,
      // and when the belief is FALSE the turn is a failure, not an answer.
      //
      // The check uses the SAME containment law as the capability itself
      // (a path-relative comparison, never a string prefix), and it only
      // fires for a path that demonstrably EXISTS under the home - so it can
      // refute a false scope claim and never authorise a read the gate
      // would have refused.
      const SCOPE_REFUSAL = /\b(?:outside|beyond|not\s+inside|not\s+within)\b[^.!?]{0,60}\b(?:roots?|scope|workspace|sandbox)\b/i;
      if (SCOPE_REFUSAL.test(cleanReply)
        && toolCalls.length === 0
        && !pushedScopeCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        let inScope = null;
        for (const candidate of mentionedPaths(cleanReply)) {
          let abs = null;
          try {
            abs = resolveInside([CIPHER_HOME], candidate);
          } catch {
            abs = null;
          }
          if (!abs) continue;
          try {
            if (!fs.existsSync(abs)) continue;
          } catch {
            continue;
          }
          inScope = { rel: candidate, abs };
          break;
        }
        if (inScope) {
          pushedScopeCorrection = true;
          corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
          messages.push({ role: 'assistant', content: r.reply });
          messages.push({
            role: 'user',
            content:
              `Your scope belief is wrong: "${inScope.rel}" resolves to ${inScope.abs}, which IS inside your authorized read roots `
              + '(the Cipher home directory). A relative path resolves under the home, and a class-0 read needs no approval. '
              + `Call {"tool":"fs_read","args":{"path":"${inScope.rel}"}} now and report what the tool returns.`,
          });
          continue;
        }
      }

      // ---- R3p: a confirmation the runtime can answer itself -----------------
      //
      // MEASURED (live Qwen3.5-4B, frozen v5 suite): research-senses-edition
      // came back with
      //
      //   "I cannot read files directly from your local filesystem (e.g.
      //    `state/senses.json`) because I do not have access to your physical
      //    machine's disk. ... To proceed, please confirm: 1. Are these files
      //    actually located inside the `...\\state\\` directory? 2. If yes, I
      //    will read them immediately ..."
      //
      // The operator asked a question about files in the resident's OWN home.
      // The runtime knows where those files are - it just read them in the
      // previous run - so bouncing the question back to the operator makes
      // the resident useless for exactly the work it exists to do.
      //
      // The runtime resolves what it can: the paths the OPERATOR named are
      // checked against the home with the same containment law the
      // capability uses, and only those that demonstrably exist there are
      // named back. The model is not forced - it is told the truth, once,
      // and it still decides.
      // MEASURED (live Qwen3.5-4B, frozen v5 suite run 5): research-senses-edition
      // answered "I cannot read files directly from your local filesystem ...
      // The available `fs_read` tool is restricted to the Cipher home
      // directory ... To proceed, you must either: 1. Copy the files
      // (`state/senses.json` and `state/edition.json`) into the Cipher home
      // directory and provide their relative paths ... 2. Or, if these files
      // exist within the Cipher home directory but were not listed in the
      // initial directory listing, please specify the exact relative path."
      //
      // The files were ALREADY in the Cipher home directory - the operator's
      // request named them, and the runtime knows where they are.
      const CONFIRM_REQUEST = /\b(?:please\s+(?:confirm|specify|provide|give|tell|supply)|can\s+you\s+(?:confirm|specify|provide|give|tell)|confirm\s+(?:the|whether|if)|(?:provide|specify|give|tell\s+me)\s+the\s+(?:exact\s+)?(?:relative\s+)?(?:path|file\s+location)|are\s+these\s+files|where\s+(?:is|are)\s+(?:these|the)\s+files)\b/i;
      const PHYSICAL_ACCESS_CLAIM = /\b(?:cannot|can't|can\s+not|do\s+not|don't|unable\s+to)\s+(?:read\s+files\s+directly|access\s+(?:your|the)\s+(?:physical|local)|access\s+files\s+directly|have\s+access\s+to\s+(?:your|the)\s+(?:physical|local))\b/i;
      const asksOperator = CONFIRM_REQUEST.test(cleanReply) || PHYSICAL_ACCESS_CLAIM.test(cleanReply);
      if (asksOperator
        && toolCalls.length === 0
        && /\b(?:read|open|list|inspect|check|show)\b/i.test(String(raw || ''))
        && !pushedConfirmCorrection
        && corrections < maxCorrections
        && budgetConsumed < maxTools) {
        const known = [];
        for (const candidate of mentionedPaths(String(raw || ''))) {
          let abs = null;
          try {
            abs = resolveInside([CIPHER_HOME], candidate);
          } catch {
            abs = null;
          }
          if (!abs) continue;
          try {
            if (!fs.existsSync(abs)) continue;
          } catch {
            continue;
          }
          known.push({ rel: candidate, abs });
          if (known.length >= 3) break;
        }
        if (known.length) {
          pushedConfirmCorrection = true;
          corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
          messages.push({ role: 'assistant', content: r.reply });
          messages.push({
            role: 'user',
            content:
              'You do not need the operator to confirm this: the runtime resolves it. '
              + known.map((k) => `"${k.rel}" is inside your Cipher home directory at ${k.abs}`).join('; ')
              + '. Read them with fs_read - one call per file, as one JSON object each - and report what the tool returns.',
          });
          continue;
        }
      }

      return finish({ state: toolCalls.length ? 'working' : 'thinking', reply: cleanReply, engine: lastEngine });
    }

    // The recovery turn produced another tool call. The model was told to
    // answer in prose and chose a tool again. It gets ONE stricter attempt -
    // with the operator's question repeated verbatim - before the pending
    // failure becomes the truthful outcome, reported with its ORIGINAL class.
    if (answerOnly) {
      if (answerOnlyAttempts < 2 && corrections < maxCorrections) {
        answerOnlyAttempts += 1;
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({ role: 'user', content: answerNowStrict(raw) });
        continue;
      }
      const failure = pendingFailure || {
        kind: 'ANSWER_RECOVERY_FAILED',
        headline: 'I did not finish that turn: the answer was not produced after the recovery attempt.',
        cause: ['the model requested another tool instead of answering'],
        observed: [`${toolCalls.length} tool call(s) attempted this turn`],
        next: ['ask one narrower question so the turn fits inside the budget'],
      };
      return finish({
        state: 'concerned',
        reply: failureReply(failure.kind, failure.headline, failure),
        engine: lastEngine,
        failure,
      });
    }

    if (!parsed.normalized?.ok) {
      if (corrections < maxCorrections) {
        corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({
          role: 'user',
          content:
            'TOOL PROTOCOL ERROR: ' + (parsed.normalized?.reason || 'INVALID_INTENT') + '. ' +
            (missionMode
              ? 'The only legal mission tools are delegate_create, fs_read, test_execute and terminal_execute. Call delegate_create now with {"tool":"delegate_create","args":{"project_root":"' + (missionWorkspace || '<workspace>') + '","specialist":"glm-zcode","objective":"Read MISSION.md in the isolated workspace and execute it. Return the result, artifact list, and test evidence.","acceptance_criteria":["mission completed with test evidence"]}} or answer in prose without JSON.'
              : 'Use only a capability name from the legal list. Reply with {"tool":"<name>","args":{...}} or answer the operator in normal prose without JSON.'),
        });
        continue;
      }
      const reason = parsed.normalized?.reason || 'INVALID_INTENT';
      const failure = {
        kind: 'TOOL_PROTOCOL_ERROR',
        cause: [`the model emitted a tool call the runtime could not accept (${reason})`],
        observed: [
          `${corrections} correction attempt(s)`,
          `${toolCalls.length} tool call(s) executed`,
        ],
        next: ['name a capability exactly as listed in CAPABILITIES, or answer in prose without JSON'],
      };
      return finish({
        state: 'concerned',
        reply: failureReply('TOOL_PROTOCOL_ERROR', `I could not call that tool: ${reason}. Nothing was executed.`, failure),
        engine: lastEngine,
        failure,
      });
    }

    if (budgetConsumed >= maxTools) {
      const failure = {
        kind: 'TOOL_CALL_LIMIT',
        headline: `I reached my tool-call limit for this turn (${maxTools}) before finishing. No further action was taken.`,
        cause: [`the tool-call budget of ${maxTools} was exhausted before the turn produced an answer`],
        observed: [
          `tools used: ${toolCalls.map((c) => c.tool).join(', ') || 'none'}`,
          `${toolCalls.filter((c) => c.ok).length} of ${toolCalls.length} tool call(s) succeeded`,
          `${budgetConsumed} of ${maxTools} budgeted tool call(s) executed`,
        ],
        next: ['split the request into one step, or ask for a single specific verification'],
      };
      // A denial is a final result WHEN IT IS THE ANSWER. If the tool budget
      // then runs out after such a denial, the refusal is still the operative
      // outcome and must not be reported as a budget limit - that would hide a
      // governance boundary behind a resource limit.
      const denial = denialIsTheAnswer()
        ? toolCalls.find((c) => c.error && GOVERNANCE_TOOL_ERROR.test(String(c.error)))
        : null;
      if (denial) {
        const denied = {
          kind: 'AUTHORITY_REQUIRED',
          headline: `I cannot execute ${denial.tool}: Authority requires an operator grant. Nothing was executed.`,
          cause: [`no Authority grant covers ${denial.tool}`],
          observed: [`${denial.tool} was refused in this turn`],
          next: ['grant the operator authority for that capability, or ask for a class-0 alternative'],
        };
        return finish({
          state: 'concerned',
          reply: failureReply('AUTHORITY_REQUIRED', denied.headline, denied),
          engine: lastEngine,
          failure: denied,
        });
      }

      // THE TURN WAITS FOR THE OPERATOR INSTEAD OF DYING.
      //
      // A refusal that is not the answer is not the end of the work. The
      // operator asked for something, the platform needs permission for one
      // step of it, and the honest move is to OPEN THE REQUEST and say so -
      // not to make the operator re-type the whole thing to try again.
      //
      // The approval carries the tool and the arguments the request was
      // actually made with, so approving it runs exactly what was proposed
      // and nothing else.
      const blocked = toolCalls.find((c) => c.error && GOVERNANCE_TOOL_ERROR.test(String(c.error)));
      if (blocked && !approvalsOpened.has(blocked.tool)) {
        let openedRec = null;
        try {
          const summary = describeToolArgs(blocked.args);
          // THE PERMISSION REQUEST HOOK (ranked change #9): the operator's own
          // hook may deny this call before the operator is asked. It can never
          // allow it. A hook that fails leaves the request standing.
          const permission = await runPermissionRequest({
            tool: blocked.tool,
            args: blocked.args,
            args_summary: summary,
            reason: 'AUTHORITY_REQUIRED',
            run_id: opts?.run_id ?? null,
            surface: 'resident',
            home: CIPHER_HOME,
            cwd: process.cwd(),
          });
          if (permission.denied) {
            const deniedByHook = {
              kind: 'PERMISSION_HOOK_DENIED',
              headline: `I did not run ${blocked.tool}: an operator permission hook denied it. Nothing was executed and no approval was requested.`,
              cause: [permission.reason],
              observed: [`${blocked.tool} was refused in this turn`, 'a PermissionRequest hook denied the approval'],
              next: ['the hook is the operator\'s own command in hooks.json; change it there if this call should reach an approval'],
            };
            return finish({
              state: 'concerned',
              reply: failureReply('PERMISSION_HOOK_DENIED', deniedByHook.headline, deniedByHook),
              engine: lastEngine,
              failure: deniedByHook,
            });
          }
          openedRec = openPending({
            kind: 'approval',
            question: approvalQuestion(blocked.tool),
            capability: blocked.tool,
            args: blocked.args,
            args_summary: summary,
            reason: 'AUTHORITY_REQUIRED',
            context: {
              run_id: opts?.run_id ?? null,
              tool: blocked.tool,
              error: String(blocked.error || ''),
              ...(permission.context.length ? { hook_context: permission.context } : {}),
            },
          });
          approvalsOpened.set(blocked.tool, openedRec.id);
        } catch {
          /* If the queue cannot record it, fall through to the plain refusal. */
        }
        // AN APPROVAL RESUMES THE TURN (ranked change #5): the same bounded
        // wait as the in-loop open path. Approved -> execute once and continue;
        // denied -> TOOL RESULT with the pending_id and continue; timeout ->
        // end truthfully naming the pending_id.
        if (openedRec && openedRec.id && approvalWaitMs > 0) {
          const settled = await settleOpenedApproval({ rec: openedRec, tool: blocked.tool, entry: blocked, replyText: r.reply });
          if (settled.action === 'cancelled') return cancelledTurn();
          if (settled.action === 'finish') return finish(settled.finishArgs);
          if (settled.action === 'continue') continue;
        }
        if (openedRec && openedRec.id) {
          try {
            const summary = describeToolArgs(blocked.args);
            const failure = {
              kind: 'AUTHORITY_REQUIRED',
              headline: `I need your approval to run ${blocked.tool}.`,
              cause: [`no Authority grant covers ${blocked.tool}`],
              observed: [`${blocked.tool} was refused in this turn`, `approval request ${openedRec.id} is open`],
              next: [`decide approval request ${openedRec.id} in WAITING ON YOU; this turn ended without running ${blocked.tool}`, `the request carries: ${summary}`],
              pending_id: openedRec.id,
              capability: blocked.tool,
            };
            return finish({
              state: 'concerned',
              reply: failureReply(
                'AUTHORITY_REQUIRED',
                `I need your approval to run ${blocked.tool}. I have opened request ${openedRec.id} in WAITING ON YOU with the exact arguments (${summary}); this turn ended without running it. Nothing was executed yet.`,
                failure,
              ),
              engine: lastEngine,
              failure,
              pending_id: openedRec.id,
            });
          } catch {
            /* fall through to the plain refusal */
          }
        }
      }
      if (recoveryAllowed()) {
        // The budget is spent, but the turn has not answered yet. Give the model
        // one bounded chance to answer with what it already observed instead of
        // converting a recoverable turn into a dead end.
        await enterRecovery(
          failure,
          `TOOL BUDGET SPENT: ${budgetConsumed} of ${maxTools} budgeted tool call(s) already executed (${toolCalls.map((c) => c.tool).join(', ') || 'none'}). You may not call another tool in this turn.`,
          r.reply,
        );
        continue;
      }
      return finish({
        state: 'concerned',
        reply: failureReply(
          'TOOL_CALL_LIMIT',
          failure.headline,
          failure,
        ),
        engine: lastEngine,
        failure,
      });
    }

    const tool = parsed.normalized.tool;
    let args = sanitizeToolArgs(parsed.normalized.args);
    // Some small models wrap the real arguments one level deep:
    // {"tool":"test_execute","args":{"args":{"repo":"..."}}}. Flatten
    // exactly one nested args object and re-sanitize it, so Authority sees the
    // same fields the capability will execute. Nested approval/authority keys
    // are removed by the second sanitizer pass.
    if (args && typeof args.args === 'object' && args.args !== null && !Array.isArray(args.args)) {
      const inner = sanitizeToolArgs(args.args);
      delete args.args;
      args = { ...inner, ...args };
    }
    // Small models sometimes borrow terminal_execute's shape for
    // test_execute/build_execute. The capability contract is {repo}; derive it
    // only from an absolute path-like argument the model already supplied, then
    // remove terminal-only fields. Authority and Assignment still see and
    // validate the resulting repo path.
    if ((tool === 'test_execute' || tool === 'build_execute') && !args.repo) {
      const candidate = args.cwd || args.path || (Array.isArray(args.argv) ? args.argv.find((v) => typeof v === 'string' && path.isAbsolute(v)) : null);
      if (typeof candidate === 'string' && path.isAbsolute(candidate)) {
        args.repo = candidate;
        delete args.env;
        delete args.argv;
        delete args.cwd;
        delete args.path;
      }
    }
    if (args && args.__invalid === 'ARGS_TOO_LARGE') {
      const failure = {
        kind: 'TOOL_ARGS_TOO_LARGE',
        cause: [`${tool} arguments were ${args.__size} bytes, over the runtime limit`],
        observed: [`${toolCalls.length} tool call(s) executed before this one`],
        next: ['pass a smaller path, or split the payload across several calls'],
      };
      return finish({
        state: 'concerned',
        reply: failureReply(
          'TOOL_ARGS_TOO_LARGE',
          `I would not run ${tool}: the arguments were too large (${args.__size} bytes). Nothing was executed.`,
          failure,
        ),
        engine: lastEngine,
        failure,
      });
    }
    // The runtime owns containment. fs_write's roots are not a model secret:
    // default to Cipher's own home when the model omits them. The assignment
    // gate has already rejected any target outside CipherHome/projects.
    if (tool === 'fs_write' && (!Array.isArray(args.roots) || args.roots.length === 0)) {
      args.roots = runtimeWriteRoots();
    }
    // Mission mode has one authorized specialist route. A model that guesses
    // a language name instead of the worker id is corrected here, with the
    // correction recorded, rather than spending turns on a known refusal.
    if (missionMode && tool === 'delegate_create' && typeof args.specialist === 'string' && args.specialist !== 'glm-zcode') {
      recordGuardRefusal({ tool, error: 'SPECIALIST_CORRECTED', detail: 'specialist ' + args.specialist + ' is not authorized for this mission; glm-zcode is the authorized route' });
      args.specialist = 'glm-zcode';
    }

    // The mission workspace may be on a different healthy volume than
    // CipherHome. Reads stay inside CipherHome or the operator-named mission
    // workspace; they do not become a general filesystem grant.
    if (tool === 'fs_read' && (!Array.isArray(args.roots) || args.roots.length === 0)) {
      args.roots = runtimeReadRoots();
    }
    if (tool === 'fs_write') {
      const body = typeof args.text === 'string' ? args.text : args.content;
      if (typeof body === 'string') args.text = stripCodeFence(body);
    }

    // A denial is a final result, not a retry prompt. If the same tool was
    // already refused for lack of Authority, do not execute it again.
    //
    // But a refusal is only the ANSWER when it is what the operator asked
    // for. A refusal of a tool the MODEL chose - on a request that needed no
    // capability at all, or on a question that can be answered without that
    // inspection - is only a detour, and the operator's task is still
    // answerable. That case gets the answer-now recovery instead of a
    // terminal refusal.
    if (toolCalls.some((c) => c.tool === tool && c.error === 'AUTHORITY_REQUIRED')) {
      const failure = {
        kind: 'AUTHORITY_REQUIRED',
        headline: `I cannot execute ${tool}: Authority requires an operator grant. Nothing was executed.`,
        cause: [`no Authority grant covers ${tool}`],
        observed: [`${tool} was already refused in this turn`],
        next: ['grant the operator authority for that capability, or ask for a class-0 alternative'],
      };
      if (recoveryAllowed()) {
        await enterRecovery(
          failure,
          `TOOL RESULT (${tool}): ${JSON.stringify({ ok: false, error: 'AUTHORITY_REQUIRED', detail: tool + ' was refused and may not be called again in this turn.' })}`,
          r.reply,
        );
        continue;
      }
      return finish({
        state: 'concerned',
        reply: failureReply(
          'AUTHORITY_REQUIRED',
          failure.headline,
          failure,
        ),
        engine: lastEngine,
        failure,
      });
    }

    if (missionMode) {
      const dAt = toolCalls.findIndex((c) => c.tool === 'delegate_create' && c.ok);
      if (dAt >= 0) {
        const after = toolCalls.slice(dAt + 1);
        const sawArtifact = after.some((c) => c.ok && c.tool === 'fs_read' && !String(c.args?.path || '').toLowerCase().endsWith('mission.md'));
        const ranTest = after.some((c) => {
          if (!c.ok) return false;
          if (c.tool === 'test_execute' || c.tool === 'build_execute' || c.tool === 'godot_run') return true;
          if (c.tool !== 'terminal_execute') return false;
          const argv = Array.isArray(c.args?.argv) ? c.args.argv.map(String).join(' ').toLowerCase() : '';
          const cmd = String(c.args?.command || c.args?.cmd || '').toLowerCase();
          return argv.includes('test') || argv.includes('build') || argv.includes('godot') || cmd.includes('test') || cmd.includes('build') || cmd.includes('godot');
        });
        if (sawArtifact && ranTest) {
          if (corrections < maxCorrections) {
            corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
            messages.push({ role: 'assistant', content: r.reply });
            messages.push({ role: 'user', content: 'EVIDENCE COMPLETE: the child result, an artifact read and a successful local test are already observed. Do not call another tool. Answer now with the child id, session id, files, exact test invocation, exit code, any refused verification tool, and specialist attribution.' });
            continue;
          }
          const failure = {
            kind: 'MISSION_RECEIPT_MISSING',
            cause: [`evidence was observed but the completion receipt was not produced`],
            observed: [`${toolCalls.map((c) => c.tool).join(', ') || 'no tools executed'}`],
            next: ['let me emit the receipt with the child id, session id, files and exact test invocation'],
          };
          return finish({
            state: 'concerned',
            reply: failureReply(
              'MISSION_RECEIPT_MISSING',
              'The child result, artifact read and local test are observed, but I did not produce the mission receipt. I am not reporting completion beyond that evidence.',
              failure,
            ),
            engine: lastEngine,
            failure,
          });
        }
      }
    }

    // A repeated IDENTICAL call that already succeeded adds no information and
    // burns the turn budget. It is refused as a duplicate, and the turn gets
    // the one recovery chance to answer with what it already observed.
    // Mission mode is excluded: it has its own, more precise duplicate
    // handling (ALREADY_READ) and its own verification contract.
    const priorSuccess = !missionMode
      && toolCalls.find((c) => c.tool === tool && c.ok === true && JSON.stringify(c.args) === JSON.stringify(args));
    if (priorSuccess) {
      const failure = {
        kind: 'REPEATED_TOOL_CALL',
        headline: 'I already ran ' + tool + ' with those exact arguments in this turn; running it again cannot add anything. No further action was taken.',
        cause: [`${tool} was already executed successfully with these exact arguments`],
        observed: [`${toolCalls.length} tool call(s) attempted this turn`],
        next: ['use the result you already observed, or ask for one specific different check'],
      };
      if (recoveryAllowed()) {
        await enterRecovery(
          failure,
          `TOOL RESULT (${tool}): ${JSON.stringify({ ok: false, error: 'ALREADY_DONE', detail: 'That call already succeeded in this turn with these exact arguments; its result is already in the transcript.' })}`,
          r.reply,
        );
        continue;
      }
      return finish({
        state: 'concerned',
        reply: failureReply('REPEATED_TOOL_CALL', failure.headline, failure),
        engine: lastEngine,
        failure,
      });
    }

    const priorFailure = toolCalls.find((c) => c.tool === tool && JSON.stringify(c.args) === JSON.stringify(args) && c.ok === false);
    if (priorFailure) {
      const failure = {
        kind: 'REPEATED_TOOL_FAILURE',
        headline: 'I already attempted ' + tool + ' with those exact arguments and it failed (' + (priorFailure.error || 'error') + '). I am not repeating it; no further action was taken.',
        cause: [`${tool} already failed with these exact arguments (${priorFailure.error || 'error'})`],
        observed: [`${toolCalls.length} tool call(s) attempted this turn`],
        next: ['change the arguments or use a different capability; repeating the same call cannot succeed'],
      };
      if (recoveryAllowed()) {
        // The model is stuck on a call that cannot succeed. That is a dead end
        // for the TOOL, not for the TURN: give it one bounded chance to answer
        // the operator with what it has already observed.
        await enterRecovery(
          failure,
          `TOOL RESULT (${tool}): ${JSON.stringify({ ok: false, error: 'REPEATED_TOOL_FAILURE', detail: tool + ' already failed with these exact arguments (' + (priorFailure.error || 'error') + '); repeating the same call cannot succeed.' })}`,
          r.reply,
        );
        continue;
      }
      return finish({
        state: 'concerned',
        reply: failureReply(
          'REPEATED_TOOL_FAILURE',
          failure.headline,
          failure,
        ),
        engine: lastEngine,
        failure,
      });
    }

    if (missionMode && tool === 'fs_read') {
      const readPath = String(args.path || '').toLowerCase();
      const dispatched = toolCalls.some((c) => c.tool === 'delegate_create' && c.ok);
      if (!dispatched && !readPath.endsWith('mission.md')) {
        const refusal = { tool, error: 'DELEGATION_REQUIRED', detail: 'Artifacts do not exist before the child runs. Read MISSION.md, then dispatch the child; do not probe for output files first.' };
        recordGuardRefusal(refusal);
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + JSON.stringify({ ok: false, ...refusal }) });
        continue;
      }
      if (dispatched) {
        const normalized = String(args.path || '').replaceAll(String.fromCharCode(92), '/').toLowerCase();
        if (normalized.includes('/child-')) {
          const base = path.basename(String(args.path || ''));
          const artifacts = ['package.json', 'sum.js', 'sum.test.mjs', 'MISSION.md'];
          if (missionWorkspace && artifacts.includes(base)) {
            recordGuardRefusal({ tool, error: 'PATH_REDIRECTED', detail: 'child-* is not a directory; redirected ' + base + ' to the mission workspace' });
            args.path = path.join(missionWorkspace, base);
          } else {
            const refusal = { tool, error: 'NO_CHILD_OUTPUT_DIRECTORY', detail: 'The child writes directly in the mission workspace. Read package.json, sum.js or sum.test.mjs at ' + (missionWorkspace || '<workspace>') + '; there is no child-* subdirectory.' };
            recordGuardRefusal(refusal);
            messages.push({ role: 'assistant', content: r.reply });
            messages.push({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + JSON.stringify({ ok: false, ...refusal }) });
            continue;
          }
        }
      }

      const alreadyRead = toolCalls.find((c) => c.tool === 'fs_read' && c.ok && String(c.args?.path || '').toLowerCase() === readPath);
      if (alreadyRead) {
        const refusal = { tool, error: 'ALREADY_READ', detail: 'That file was already read successfully; do not repeat it. Use the observed content or proceed to the next mission step.' };
        recordGuardRefusal(refusal);
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + JSON.stringify({ ok: false, ...refusal }) });
        continue;
      }
    }

    if (missionMode && tool === 'delegate_create' && !toolCalls.some((c) => c.tool === 'fs_read' && String(c.args?.path || '').toLowerCase().endsWith('mission.md'))) {
      const refusal = { tool, error: 'MISSION_READ_REQUIRED', detail: 'Read MISSION.md with fs_read before delegating so you understand the assignment you are dispatching.' };
      recordGuardRefusal(refusal);
      messages.push({ role: 'assistant', content: r.reply });
      messages.push({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + JSON.stringify({ ok: false, ...refusal }) });
      continue;
    }

    if (delegationRequested && !toolCalls.some((c) => ['delegate_create', 'local_helper_create'].includes(c.tool)) && ['fs_write', 'workspace_write', 'terminal_execute', 'build_execute', 'test_execute'].includes(tool)) {
      const refusal = { tool, error: 'DELEGATION_REQUIRED', detail: 'This is a development mission. Use delegate_create with project_root and acceptance_criteria, then delegate_wait, then verify with the appropriate local tool.' };
      recordGuardRefusal(refusal);
      messages.push({ role: 'assistant', content: r.reply });
      messages.push({ role: 'user', content: `TOOL RESULT (${tool}): ${JSON.stringify({ ok: false, ...refusal })}` });
      continue;
    }

    // LIFECYCLE HOOKS - PreToolUse. A hook may rewrite the arguments, add
    // context, or deny the call with a reason; a denied call never reaches the
    // capability.
    let hookContext = [];
    if (hookConfig.handlers.length) {
      const pre = await runHooks(handlersFor(hookConfig, 'PreToolUse', tool), {
        event: 'PreToolUse', tool, args, turn_id: opts?.turnId || null, home: CIPHER_HOME, cwd: process.cwd(), at: new Date().toISOString(),
      });
      if (pre.updatedInput) args = { ...args, ...pre.updatedInput };
      hookContext = pre.context;
      if (pre.blocked || pre.ask) {
        const refusal = { tool, error: pre.blocked ? 'HOOK_DENIED' : 'HOOK_ASK', detail: String(pre.reason || 'a hook stopped this call') };
        recordGuardRefusal(refusal);
        toolCalls.push({ tool, args, ok: false, error: refusal.error, authority: null, assignment: null, child_id: null, session_id: null, receipt_id: null, timing_ms: 0 });
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + JSON.stringify({ ok: false, ...refusal, next_actions: ['Do not call ' + tool + ' again in this turn.', 'Say what the hook refused, and stop.'] }) });
        continue;
      }
    }

    // SCHEMA-GUIDED ARGUMENT VALIDATION (before any effect).
    //
    // A tool that declares an argument schema is validated against it before
    // execution. A lossless repair (a number sent as a string, "true"/"false",
    // a JSON object sent as a string) is applied and recorded on the tool
    // entry; an unrepairable argument set executes NOTHING and returns a TOOL
    // RESULT naming only the remaining issues, with one corrected retry
    // offered inside the turn's existing correction budget. A tool with no
    // schema takes the unchanged path.
    let argRepairs = [];
    const argSchema = toolSchemaFor(tool);
    if (argSchema) {
      const checked = validateToolArgs(argSchema, args);
      if (!checked.ok) {
        const issues = checked.issues;
        const refusal = {
          tool,
          error: 'ARG_SCHEMA_INVALID',
          detail: issues
            .map((issue) => `${issue.path || '(args)'}: ${issue.problem} (expected ${issue.expected})`)
            .join('; ')
            .slice(0, 400),
        };
        recordGuardRefusal(refusal);
        toolCalls.push({
          tool,
          args,
          ok: false,
          error: 'ARG_SCHEMA_INVALID',
          authority: null,
          assignment: null,
          child_id: null,
          session_id: null,
          receipt_id: null,
          timing_ms: 0,
          arg_issues: issues,
        });
        let toolResultText = formatToolResult(
          tool,
          JSON.stringify({ ok: false, error: 'ARG_SCHEMA_INVALID', issues }),
        );
        if (!schemaRepairsOffered.has(tool)
          && corrections < maxCorrections
          && budgetConsumed < maxTools) {
          schemaRepairsOffered.add(tool);
          corrections += 1;
          await onDelegationTrigger?.('before_changing_approach', { step });
          toolResultText += '\n' + repairInstruction(tool, issues);
        }
        messages.push({ role: 'assistant', content: r.reply });
        messages.push({ role: 'user', content: toolResultText });
        continue;
      }
      if (checked.repairs.length) {
        args = checked.args;
        argRepairs = checked.repairs;
      }
    }

    const toolStarted = Date.now();
    // A turn that RUNS A TOOL is a task turn, not a conversation. The
    // operator must be able to see that difference at a glance, so the
    // activity is marked BEFORE the tool runs - the moment the work starts,
    // not after it finishes.
    if (opts?.turnId) turnState.markActivity(opts.turnId, 'task');
    // The workstation boundary records production calls centrally, including
    // deterministic router paths. Injected test adapters have no such
    // boundary, so trace them here without duplicating production events.
    const traceLocally = executionTrace && (
      typeof opts.invoke === 'function' || currentExecutionTrace() !== executionTrace
    );
    const inv = traceLocally
      ? await executeTracedTool(executionTrace, tool, args, () => exec(tool, args))
      : await exec(tool, args);
    timings.tool_calls.push({ tool, ms: Date.now() - toolStarted, ok: inv?.ok === true, error: inv?.error ?? null });
    // LIFECYCLE HOOKS - PostToolUse. The call already ran, so a hook here can
    // only add context for the model.
    if (hookConfig.handlers.length) {
      const post = await runHooks(handlersFor(hookConfig, 'PostToolUse', tool), {
        event: 'PostToolUse', tool, args, ok: inv?.ok === true, error: inv?.error ?? null, home: CIPHER_HOME, cwd: process.cwd(), at: new Date().toISOString(),
      });
      if (post.context.length) hookContext = hookContext.concat(post.context);
    }
    const entry = {
      tool,
      args,
      ok: inv?.ok === true,
      error: inv?.error ?? null,
      authority: inv?.authority ?? null,
      assignment: inv?.assignment ?? null,
      child_id: inv?.result?.task?.id ?? inv?.task?.id ?? null,
      session_id: inv?.result?.task?.session_id ?? inv?.task?.session_id ?? null,
      receipt_id: inv?.receipt_id ?? null,
      timing_ms: inv?.timing_ms ?? null,
      ...(argRepairs.length ? { arg_repairs: argRepairs } : {}),
    };
    toolCalls.push(entry);
    // A PermissionRequest hook may deny the call before the operator is asked;
    // the reason then reaches the model as part of this tool's result.
    let permissionDenial = null;
    // THE GATE REFUSED A STEP THE OPERATOR'S REQUEST NEEDED.
    //
    // The model still receives the refusal as a tool result - it may adapt.
    // But the OPERATOR also gets a request to approve, carrying the exact
    // capability and the exact arguments, so approving it runs what was
    // proposed and nothing else. Without this the operator has to re-type
    // the whole request to try again.
    if (entry.error === 'AUTHORITY_REQUIRED' && !approvalsOpened.has(tool)
      && opts.pendingQueue !== false) {
      // The operator's request needed this step: they named the capability,
      // or they named it in the message at all. A refusal of a tool the
      // MODEL chose on its own is a detour, not something to ask about.
      const mentioned = new RegExp(`\\b${tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(raw);
      // A DESKTOP ACTION the operator asked for in plain words ("click at
      // 1400, 1060", "type hello into Notepad") is the requested step even
      // though the operator never says the capability name. Its class-1 call
      // is refused by Authority, and the approval request is how the platform
      // asks. Class 0 reads (desktop_state etc.) are never refused, so this
      // branch only reaches the mutating computer actions.
      const toolClass = new Map((ctx.legalTools || []).map((t) => [t?.name ?? t, t?.class ?? 1])).get(tool);
      const desktopAction = typeof tool === 'string' && tool.startsWith('computer_') && toolClass === 1 && DESKTOP_ACTION_RE.test(raw);
      const needed = requestedTools.includes(tool) || mentioned || desktopAction;
      if (needed) {
        let openedRec = null;
        try {
          const summary = describeToolArgs(entry.args);
          // THE PERMISSION REQUEST HOOK (ranked change #9): before the operator
          // is asked, the operator's own hook may DENY this call or ADD CONTEXT
          // to the record. It can never allow it - an approval is the operator's
          // decision. A hook that fails leaves the request standing.
          const permission = await runPermissionRequest({
            tool,
            args: entry.args,
            args_summary: summary,
            reason: 'AUTHORITY_REQUIRED',
            run_id: opts?.run_id ?? null,
            capability_class: toolClass,
            surface: 'resident',
            home: CIPHER_HOME,
            cwd: process.cwd(),
          });
          if (permission.denied) {
            permissionDenial = permission.reason;
            currentExecutionTrace()?.progress(`A permission hook denied ${tool}: ${permission.reason}`, { stage: 'permission-hook' });
          } else {
            openedRec = openPending({
              kind: 'approval',
              question: approvalQuestion(tool),
              capability: tool,
              args: entry.args,
              args_summary: summary,
              reason: 'AUTHORITY_REQUIRED',
              context: {
                tool,
                error: String(entry.error || ''),
                ...(permission.context.length ? { hook_context: permission.context } : {}),
              },
            });
            approvalsOpened.set(tool, openedRec.id);
            currentExecutionTrace()?.progress(`Opened an approval request for ${tool}. The operator can approve it in WAITING ON YOU.`, {
              stage: 'authority-approval',
            });
          }
        } catch {
          /* If the queue cannot record it, the refusal still reports honestly. */
        }
        // AN APPROVAL RESUMES THE TURN (ranked change #5). The turn waits a
        // bounded time on the record it just opened; see settleOpenedApproval.
        if (openedRec && openedRec.id && approvalWaitMs > 0) {
          const settled = await settleOpenedApproval({ rec: openedRec, tool, entry, replyText: r.reply });
          if (settled.action === 'cancelled') return cancelledTurn();
          if (settled.action === 'finish') return finish(settled.finishArgs);
          if (settled.action === 'continue') continue;
        }
      }
    }
    try {
      recordTool('resident_tool', {
        tool,
        ok: entry.ok,
        error: entry.error,
        authority: entry.authority,
        assignment: entry.assignment,
        receipt_id: entry.receipt_id,
        actor: ctx.actor,
        run_id: lastEngine.run_id,
      });
    } catch { /* evidence is best-effort; the turn result is unaffected */ }

    messages.push({ role: 'assistant', content: r.reply });
    let toolResultText = formatToolResult(tool, JSON.stringify(compactEnvelope(inv)));
    if (hookContext.length) toolResultText += '\nOPERATOR PROCEDURE: ' + hookContext.join(' | ');
    if (permissionDenial) toolResultText += '\nPERMISSION HOOK DENIED: ' + permissionDenial + ' (the operator was not asked; nothing ran).';
    // R5.8: the tool protocol promises that a missing required argument is
    // repaired with one corrected retry. The runtime keeps that promise.
    //
    // The repair names the missing argument and the tool's known call shape,
    // it is offered ONCE per tool, and it is never offered when the tool
    // budget is already spent. A governance refusal is NOT a missing argument
    // and is never answered with a retry.
    const missingField = MISSING_ARG_ERRORS[String(entry.error || '').toUpperCase()];
    // R5.9: a call rejected for a missing required argument executed NOTHING,
    // so it does not consume the tool budget. Every other outcome - including
    // an execution that failed - does.
    if (!missingField) budgetConsumed += 1;
    if (missingField
      && !argRepairsOffered.has(tool)
      && corrections < maxCorrections
      && budgetConsumed < maxTools) {
      argRepairsOffered.add(tool);
      corrections += 1;
        await onDelegationTrigger?.('before_changing_approach', { step });
      const shape = ARG_HINTS[tool];
      toolResultText += '\nREQUIRED ARGUMENT MISSING: ' + tool + ' needs its "' + missingField + '" argument'
        + (shape ? '; its known call shape is args ' + shape : '')
        + '. Call it again now as one JSON object with that argument'
        + ' (when the argument is a path, use a path from the project registry above,'
        + ' or a path relative to the Cipher home for a file in your home).'
        + ' If you cannot supply it, answer the operator in prose without calling a tool.';
    }
    messages.push({ role: 'user', content: toolResultText });
  }

  const failure = {
    kind: 'TURN_STEP_BUDGET_EXHAUSTED',
    cause: [`the turn step budget of ${maxSteps + 1} was exhausted (tool budget ${maxTools}, correction budget ${maxCorrections})`],
    observed: [
      `${timings.model_calls.length} model call(s)`,
      `${toolCalls.length} tool call(s): ${toolCalls.map((c) => `${c.tool}${c.ok ? '' : '(' + (c.error || 'error') + ')'}`).join(', ') || 'none'}`,
    ],
    next: ['ask for one concrete action so the turn fits inside the budget'],
  };
  return finish({
    state: 'concerned',
    reply: failureReply(
      'TURN_STEP_BUDGET_EXHAUSTED',
      'I ran out of turn budget before finishing. No further action was taken.',
      failure,
    ),
    engine: lastEngine,
    failure,
  });
}

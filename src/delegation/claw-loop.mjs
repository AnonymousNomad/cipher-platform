// CIPHER CLAW - the in-house agent runtime.
//
// WHY THIS EXISTS
// ---------------
// The delegation lane currently shells out to the `opencode` CLI: an external
// agent, on a remote free model route, which we do not control. L3 proved what
// that costs:
//
//   * the inference is EGRESS to a third party (measured: HTTPS/443 to
//     Cloudflare-hosted endpoints), so `network: NONE` could never be the truth;
//   * the external CLI spawned processes that outlived their tasks - nine alive
//     at once, starving the machine until a healthy dispatch hung;
//   * the session acknowledgement stalled with concurrent specialists, and the
//     goals that depended on it timed out.
//
// Cipher Claw is the same job, done in-house: a bounded, tool-calling agent
// loop that runs on Cipher's OWN models, inside Cipher's OWN sandbox, through
// Cipher's OWN capability bus.
//
// THE CONTRACT
// ------------
// The tool-intent format is NOT new. `normalizeToolIntent` already defines it
// and it is already pinned by tests: exactly one JSON object per call,
// `{"tool":"<name>","args":{...}}`, and nothing else.
//
// THE LAWS
// --------
//  1. THE MODEL NEVER CHOOSE WHAT IS LEGAL. The legal universe is fixed for
//     the task before the first turn, and an intent outside it is REFUSED
//     before execution. An approximate tool is never guessed.
//  2. THE LOOP IS BOUNDED. Steps, tool calls and wall clock. It cannot run
//     forever, and it cannot be talked into running longer.
//  3. THE SPECIALIST GETS NO MORE THAN THE TASK. Every tool runs with the
//     task's own authority: workspace-scoped paths, no network, no paid
//     provider.
//  4. A RUN THAT DID NOT FINISH SAYS SO. The stop reason is part of the
//     result: `completed`, `budget_exhausted`, `timeout`, `no_tool_intent`,
//     `refused_tool`. "The model said it was done" is never a completion.
//
// THIS MODULE IS PURE. The model and the tool runner are injected, so the
// loop is testable without a model and without touching a filesystem.

import { normalizeToolIntent } from '../resident-projection.mjs';

export const CLAW_SCHEMA = 'cipher-claw/1';

// The tools a mission may use. Deliberately small: a specialist edits files
// and runs the project's own commands. It does not browse the web, it does
// not talk to other machines, and it cannot reach outside its workspace.
export const CLAW_TOOLS = [
  'fs_read',
  'fs_write',
  'fs_create',
  'fs_patch',
  'fs_search',
  'fs_find',
  'fs_hash',
  'git_status',
  'git_diff',
  'terminal_execute',
  'test_execute',
  'build_execute',
];

// The pseudo-tool that ends a run successfully. It is not a capability: it is
// the model's declaration that the work is finished, which the verifier then
// judges independently.
export const CLAW_FINISH = 'claw_finish';

// WHICH TOOLS MUTATE, AND WHICH VERIFY.
//
// MEASURED (2026-11-18): the resident wrote a file with an unbalanced brace
// and DECLARED THE TASK FINISHED without ever running the test. The
// premature-finish guard did not fire, because no command had failed - the
// model simply never ran one. A declaration over an UNVERIFIED workspace is
// not a result either.
//
// So the runtime carries one more law: A CHANGE MUST BE VERIFIED AFTER IT.
// The model does not have to remember to do it, and it cannot talk its way
// out of it.
const MUTATING_TOOLS = new Set(['fs_write', 'fs_create', 'fs_patch']);
const VERIFYING_TOOLS = new Set(['test_execute', 'build_execute', 'terminal_execute']);

// How many times the loop may ask a model that produced no tool call to try
// again before it gives up and reports honestly.
const MAX_NO_INTENT_CORRECTIONS = 2;

// THE ARGUMENT SCHEMA OF EVERY TOOL.
//
// MEASURED (2026-11-18): the schema table in the SYSTEM prompt made the
// resident WORSE - with the table present it called every tool with EMPTY
// args. The prompt must stay SHORT. The schema is therefore NOT taught up
// front; it is delivered ON DEMAND, in the tool's failure message, where the
// model actually needs it.
//
// A small model does not guess schemas. A Claw must carry the boilerplate so
// the model only has to carry the decisions.
export const TOOL_SCHEMA = {
  fs_read: '{"path":"<path inside the workspace>"}',
  fs_find: '{"root":"<dir>","pattern":"*.ext"}',
  fs_search: '{"pattern":"<text or regex>","path":"<dir>"}',
  fs_hash: '{"path":"<path>"}',
  fs_create: '{"path":"<new file path>","text":"<file body>"}',
  fs_write: '{"path":"<file path>","text":"<the COMPLETE file body>"}',
  fs_patch: '{"path":"<file path>","edits":[{"find":"<exact text to replace>","replace":"<new text>"}]}',
  git_status: '{}',
  git_diff: '{}',
  terminal_execute: '{"env":"windows","argv":["cmd.exe","/c","<command>"]}',
  test_execute: '{"repo":"<the workspace path>"}',
  build_execute: '{"repo":"<the workspace path>"}',
};

const SYSTEM = [
  'You are Cipher Claw: a specialist that performs one authorised engineering task.',
  'You do not chat. You act.',
  '',
  'Reply with EXACTLY ONE JSON object and no other text:',
  '{"tool":"<tool name>","args":{...}}',
  'For example, to read a file:',
  '{"tool":"fs_read","args":{"path":"src/parse.js"}}',
  'The tool result comes back to you, then you reply with the NEXT single JSON object.',
  '',
  'When the task is DONE, reply with:',
  `{"tool":"${CLAW_FINISH}","args":{"summary":"what you did"}}`,
  '',
  'RULES',
  '  * Work ONLY inside the workspace named below.',
  '  * Use the exact argument names a failed tool asks you for.',
  '  * For fs_write the argument is "text", and it is the COMPLETE file body.',
  '  * Do not modify a test file to make a test pass.',
  '  * Do not claim a command you did not run.',
  '  * If a tool returns an error, read it and fix the actual cause.',
].join('\n');

function userBlock({ objective, workspace, acceptance, constraints, previous }) {
  const lines = [];
  lines.push(`WORKSPACE (every path is inside this directory):`);
  lines.push(`  ${workspace}`);
  lines.push('');
  lines.push(`OBJECTIVE:`);
  lines.push(String(objective || '').trim());
  if (acceptance?.length) {
    lines.push('');
    lines.push('THE TASK IS DONE WHEN ALL OF THESE HOLD:');
    for (const a of acceptance) lines.push(`  - ${a}`);
  }
  if (constraints?.length) {
    lines.push('');
    lines.push('CONSTRAINTS:');
    for (const c of constraints) lines.push(`  - ${c}`);
  }
  if (previous?.length) {
    lines.push('');
    lines.push('WHAT YOU ALREADY DID (do not repeat it):');
    for (const p of previous) lines.push(`  - ${p}`);
  }
  lines.push('');
  lines.push('Begin. Reply with one JSON tool call.');
  return lines.join('\n');
}

function toolBlock(name, result) {
  const body = typeof result === 'string' ? result : JSON.stringify(result);
  const clipped = body.length > 4000 ? body.slice(0, 4000) + '\n...[truncated]' : body;
  // A FAILURE MUST TEACH. The platform's tool errors carry no detail
  // ("PATH_REQUIRED" and nothing else), so a model that cannot guess the
  // argument names learns nothing and repeats the same failure. The Claw
  // carries the schema and delivers it exactly where the model needs it.
  const failed = result && result.ok === false;
  const schema = TOOL_SCHEMA[name];
  const help = failed && schema
    ? `\nThat call FAILED (${result.error || 'ERROR'}). The exact arguments ${name} takes are: ${schema}\nRetry with those arguments.`
    : '';
  return `TOOL RESULT (${name}):\n${clipped}${help}\n\nReply with your next single JSON tool call, or ${CLAW_FINISH} if the task is done.`;
}

/**
 * Extract one tool intent from a model reply.
 *
 * The reply may contain prose around the JSON. We take the FIRST balanced JSON
 * object in it and hand it to the canonical normaliser. If there is none, the
 * model produced no intent and the caller decides what to do about it.
 */
export function extractIntent(reply, legalTools) {
  const text = String(reply || '');
  const spans = [];
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c !== '{') continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let j = i; j < text.length; j += 1) {
      const d = text[j];
      if (esc) { esc = false; continue; }
      if (d === '\\') { esc = true; continue; }
      if (d === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (d === '{') depth += 1;
      else if (d === '}') {
        depth -= 1;
        if (depth === 0) { spans.push(text.slice(i, j + 1)); i = j; break; }
      }
    }
  }
  for (const s of spans) {
    let obj = null;
    try { obj = JSON.parse(s); } catch { continue; }
    const intent = normalizeToolIntent(obj, legalTools);
    if (intent.ok) return { ...intent, raw: s };
    // The object parsed but named something illegal: that is a REFUSAL to
    // report, not a silent skip.
    return { ok: false, reason: intent.reason || 'INTENT_REJECTED', detail: intent.detail || null, raw: s };
  }
  return { ok: false, reason: 'NO_TOOL_INTENT', detail: 'the reply contained no JSON object with a tool name' };
}

/**
 * Run one bounded specialist task.
 *
 * model:    async ({ messages }) => ({ text, usage? })
 * runTool:  async (name, args) => ({ ok, result, error? })
 */
export async function runClaw({
  objective,
  workspace,
  acceptance = [],
  constraints = [],
  tools = CLAW_TOOLS,
  model,
  runTool,
  maxSteps = 12,
  maxToolCalls = 40,
  timeoutMs = 10 * 60 * 1000,
  requireVerification = true,
  signal = null,
  onEvent = null,
} = {}) {
  const started = Date.now();
  const legal = [...tools, CLAW_FINISH];
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: userBlock({ objective, workspace, acceptance, constraints }) },
  ];

  const trace = [];
  let toolCalls = 0;
  let steps = 0;
  let stopReason = 'budget_exhausted';
  let summary = null;
  let lastIntent = null;
  const seenSigs = new Set();
  const used = new Set();
  let pendingFailure = null;
  let pendingFailureText = '';
  let correctedFailure = false;
  let unresolvedFailure = false;
  let unverified = false;
  // A CHANGE MUST BE VERIFIED AFTER IT.
  let needsVerification = false;
  let verifyChallenged = false;
  let noIntentCorrections = 0;
  // The cost of the whole run, accumulated per step. A cancelled or abandoned
  // run still cost the tokens it spent, so the figure is never dropped.
  let usedTokens = 0;
  let promptTokens = 0;
  let completionTokens = 0;

  const emit = (e) => { try { onEvent?.(e); } catch { /* never break the loop */ } };

  while (steps < maxSteps) {
    // CANCELLATION IS OBSERVED BEFORE ANY MORE WORK IS DONE. A task the
    // operator stopped must stop spending tokens, must not run another tool,
    // and must report `cancelled` rather than a budget or model excuse.
    if (signal?.aborted) { stopReason = 'cancelled'; break; }
    if (Date.now() - started > timeoutMs) { stopReason = 'timeout'; break; }
    if (toolCalls >= maxToolCalls) { stopReason = 'budget_exhausted'; break; }
    steps += 1;

    let reply = null;
    try {
      // The signal is handed to the model call as well, so an in-flight
      // inference request is torn down instead of finishing into a dead run.
      reply = await model({ messages, signal });
    } catch (e) {
      if (signal?.aborted) {
        stopReason = 'cancelled';
        trace.push({ step: steps, kind: 'cancelled', detail: 'the model call was cancelled' });
        emit({ type: 'error', error: 'CANCELLED', detail: 'the model call was cancelled' });
        break;
      }
      stopReason = 'model_error';
      trace.push({ step: steps, kind: 'model_error', detail: String(e?.message || e).slice(0, 200) });
      emit({ type: 'error', error: 'MODEL_CALL_FAILED', detail: String(e?.message || e).slice(0, 200) });
      break;
    }
    // The cost is ACCUMULATED across the whole run, not taken from the last
    // step - the same law the external adapter follows.
    const stepUsage = reply?.usage || null;
    if (stepUsage) {
      usedTokens += Number(stepUsage.total_tokens ?? stepUsage.prompt_tokens ?? 0) || 0;
      promptTokens += Number(stepUsage.prompt_tokens || 0) || 0;
      completionTokens += Number(stepUsage.completion_tokens || 0) || 0;
    }
    const text = String(reply?.text ?? reply ?? '');
    emit({ type: 'text', text });

    // A cancellation that arrived WHILE THE MODEL WAS THINKING is honoured
    // here. The reply is kept for the trace, but nothing it asks for runs.
    if (signal?.aborted) { stopReason = 'cancelled'; break; }

    const intent = extractIntent(text, legal);
    lastIntent = intent;

    if (!intent.ok) {
      trace.push({ step: steps, kind: 'no_intent', reason: intent.reason, detail: intent.detail });
      emit({ type: 'error', error: intent.reason, detail: intent.detail });
      // A BOUNDED CORRECTION, THEN AN HONEST STOP. A model that will not emit
      // a tool call is not allowed to loop forever - but it IS allowed to be
      // corrected, which is what a small model needs after it has seen an
      // error. (The earlier form compared the STEP count against a threshold
      // of 3, so in any real run the correction was never delivered at all.)
      noIntentCorrections += 1;
      if (noIntentCorrections > MAX_NO_INTENT_CORRECTIONS) { stopReason = 'no_tool_intent'; break; }
      messages.push({ role: 'assistant', content: text.slice(0, 2000) });
      messages.push({
        role: 'user',
        content: `That reply contained no usable tool call (${intent.reason}). Reply with EXACTLY ONE JSON object like {"tool":"fs_read","args":{"path":"..."}} and nothing else. If the work is done, reply with {"tool":"${CLAW_FINISH}","args":{"summary":"..."}}.`,
      });
      continue;
    }
    noIntentCorrections = 0;

    const name = intent.tool;
    const args = intent.args || {};
    if (name === CLAW_FINISH) {
      // A DECLARATION IS NOT A RESULT. If the last command failed, the model
      // is being asked to declare victory over a broken workspace. It gets ONE
      // correction, with the failure, before its declaration is accepted - and
      // even then the acceptance criteria decide the verdict, not the model.
      //
      // THE FAILURE IS NOT FORGIVEN BY THE CHALLENGE. `pendingFailure` stays
      // set until a command actually SUCCEEDS, so a model that simply
      // re-declares cannot turn a red workspace green.
      if (pendingFailure && !correctedFailure) {
        correctedFailure = true;
        trace.push({ step: steps, kind: 'premature_finish', detail: 'the last tool failed; the finish was not accepted' });
        messages.push({ role: 'assistant', content: text.slice(0, 2000) });
        messages.push({
          role: 'user',
          content: `NOT FINISHED. The last command FAILED:\n${String(pendingFailureText).slice(0, 1200)}\n\nRead that error, fix the ACTUAL cause, and re-run the verification. Only declare the task finished when the command has actually succeeded.`,
        });
        emit({ type: 'error', error: 'PREMATURE_FINISH', detail: String(pendingFailureText).slice(0, 200) });
        continue;
      }
      // THE CHANGE WAS NEVER VERIFIED. The model edited the workspace and
      // declared victory without running anything. It gets ONE instruction to
      // verify, and the loop does not accept the declaration until a
      // verification command has actually succeeded after the last change.
      if (requireVerification && needsVerification && !verifyChallenged) {
        verifyChallenged = true;
        trace.push({ step: steps, kind: 'unverified_finish', detail: 'the work changed after the last successful verification' });
        messages.push({ role: 'assistant', content: text.slice(0, 2000) });
        messages.push({
          role: 'user',
          content: 'NOT FINISHED. You changed files AFTER your last successful verification, so the result is UNVERIFIED. Run the project verification command now (for example test_execute), read what it says, and only declare the task finished when it has actually PASSED.',
        });
        emit({ type: 'error', error: 'UNVERIFIED_FINISH', detail: 'the last change was never verified' });
        continue;
      }
      summary = typeof args.summary === 'string' ? args.summary : null;
      stopReason = 'completed';
      unresolvedFailure = !!pendingFailure;
      // The workspace is still dirty: the last change was never verified.
      // The declaration ends the loop, but it is NOT a result.
      unverified = requireVerification && needsVerification;
      trace.push({ step: steps, kind: 'finish', summary, unresolvedFailure, unverified });
      emit({ type: 'done', summary });
      break;
    }

    // The same tool with the SAME arguments, over and over, is the model
    // stuck. The signature is kept in its own set, separate from `lastIntent`,
    // which is rewritten every turn and would otherwise never match. A repeat
    // is BLOCKED, not merely discouraged: the call does not run again.
    const sig = `${name}:${JSON.stringify(args)}`;
    if (seenSigs.has(sig)) {
      trace.push({ step: steps, kind: 'repeat', tool: name, sig });
      messages.push({ role: 'assistant', content: text.slice(0, 2000) });
      messages.push({ role: 'user', content: 'That exact call already ran. It will not run again. Do something different, or declare the task finished.' });
      continue;
    }
    seenSigs.add(sig);
    used.add(name);

    toolCalls += 1;
    emit({ type: 'tool', tool: name, args });
    let result = null;
    try {
      result = await runTool(name, args);
    } catch (e) {
      result = { ok: false, error: 'TOOL_THREW', detail: String(e?.message || e).slice(0, 200) };
    }
    trace.push({ step: steps, kind: 'tool', tool: name, ok: result?.ok !== false, error: result?.error || null, detail: String(result?.detail || '').slice(0, 200), args: JSON.stringify(args).slice(0, 200) });
    // A failed tool is remembered, so that a finish declaration over it can
    // be challenged once with the actual error. The memory is cleared only by
    // a SUCCESS - a command that actually ran and actually worked.
    if (result?.ok === false) {
      pendingFailure = result;
      pendingFailureText = `${result?.error || 'TOOL_FAILED'}: ${result?.detail || JSON.stringify(result?.result || {}).slice(0, 400)}`;
    } else {
      pendingFailure = null;
      pendingFailureText = '';
      correctedFailure = false; // a fresh failure deserves a fresh challenge
    }
    // A CHANGE MUST BE VERIFIED AFTER IT. The workspace is now dirty until a
    // verification command succeeds.
    if (result?.ok !== false && MUTATING_TOOLS.has(name)) {
      needsVerification = true;
      verifyChallenged = false;
    }
    if (result?.ok !== false && VERIFYING_TOOLS.has(name)) {
      needsVerification = false;
      verifyChallenged = false;
    }
    // A cancellation that arrived while the tool was running is honoured
    // BEFORE the next model turn: the result is recorded, nothing more is
    // spent, and the run reports that it was cancelled.
    if (signal?.aborted) { stopReason = 'cancelled'; break; }
    messages.push({ role: 'assistant', content: text.slice(0, 2000) });
    messages.push({ role: 'user', content: toolBlock(name, result) });
  }

  return {
    schema: CLAW_SCHEMA,
    // `ok` requires ALL THREE: the model declared done, no command is left
    // failing, and the last change was actually verified. A declaration over a
    // red OR an unverified workspace is not a success.
    ok: stopReason === 'completed' && !unresolvedFailure && !unverified,
    stopReason,
    unresolvedFailure,
    unverified,
    summary,
    steps,
    toolCalls,
    durationMs: Date.now() - started,
    // THE COST IS THE RUN'S, NOT THE LAST STEP'S. `tokens` is what the broker
    // journals; the split is kept so a local run can still be accounted for
    // honestly even though its spend is zero.
    usage: {
      tokens: usedTokens,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
    },
    trace,
    lastIntent: lastIntent ? { ok: lastIntent.ok, tool: lastIntent.tool || null, reason: lastIntent.reason || null } : null,
  };
}

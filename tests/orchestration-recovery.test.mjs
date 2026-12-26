/**
 * R5 — ORCHESTRATION REPAIR: THE ANSWER-NOW RECOVERY
 *
 * Two task-completion acceptance cases failed against the certified engine
 * while the model itself was capable of answering them. Both failures were
 * orchestration defects, not model limits:
 *
 *   creative-novel  the model called fs_read, the read was refused
 *                   (PROJECT_NOT_ASSIGNED), the model repeated the identical
 *                   call, and the turn ended in REPEATED_TOOL_FAILURE — a
 *                   dead end, one good answer away from the task.
 *
 *   build-failing   the model spent its whole tool budget on git_status and
 *                   the turn ended in TOOL_CALL_LIMIT — again with no answer.
 *
 * The repair gives the model exactly ONE bounded chance to answer in prose
 * with what it already observed. These tests lock that contract AND the two
 * things it must never break: a governed refusal and a resource limit.
 *
 * Everything here runs offline with an injected chat and an injected exec.
 * No engine, no owner state, no side effects (the evidence recorder is
 * stubbed out so the suite cannot pollute the owner home).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { residentTurn, failureKind, toolProtocol, buildProjection } from '../src/resident.mjs';

const PROJECTION = { generated_at: '2026-10-30T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const LEGAL = [
  { name: 'fs_read', class: 0 },
  { name: 'git_status', class: 0 },
  { name: 'git_log', class: 0 },
  { name: 'workspace_write', class: 1 },
];

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    // A harness must not open approval requests in the operator's LIVE
    // pending queue.
    pendingQueue: false,
    ...extra,
  };
}

const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });

/** A scripted chat: returns the queued replies in order, repeating the last. */
function scriptChat(replies) {
  let i = 0;
  const seen = [];
  const msgs = [];
  const chat = async (payload) => {
    // The cold prompt-count probe (maxTokens 1, stream false) is a protocol
    // request, not a conversation reply: answer it like the engine does and
    // do not consume a scripted reply. H1's reminder can move the estimate
    // across the checkpoint a step earlier, which legitimately fires it.
    if (payload && payload.maxTokens === 1 && payload.stream === false) {
      return { available: true, reply: 'X', run_id: 'count-probe' };
    }
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    seen.push(reply);
    msgs.push(payload?.messages || []);
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.seen = seen;
  chat.msgs = msgs;
  chat.calls = () => i;
  return chat;
}

/** An exec that records every call and returns a scripted result. */
function scriptExec(result) {
  const calls = [];
  const exec = async (name, args) => {
    calls.push({ tool: name, args });
    return typeof result === 'function' ? result(name, args) : result;
  };
  exec.calls = calls;
  return exec;
}

const PROSE = 'A short answer that actually addresses what the operator asked for, in plain prose.';

test('R5: a refused tool call followed by a prose answer ends the turn with the ANSWER, not a failure', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('summarize what you know', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.data.failure, null, 'a recovered answer carries no failure class');
  assert.equal(out.reply, PROSE, 'the operator gets the answer, not a failure notice');
  assert.equal(exec.calls.length, 1, 'the repeated failing call must not be executed twice');
  assert.equal(out.data.tool_calls.length, 1, 'exactly one tool call is recorded');
  assert.equal(chat.calls(), 3, 'the model gets: the call, the repeat, then one recovery turn');
});

test('R5: the recovery is bounded — a model that keeps repeating is reported as REPEATED_TOOL_FAILURE', async () => {
  const chat = scriptChat([toolCall('fs_read', { path: 'E:/notes.txt' })]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('summarize what you know', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'REPEATED_TOOL_FAILURE', 'the original failure class is reported unchanged');
  assert.equal(out.data.failure.kind, 'REPEATED_TOOL_FAILURE');
  assert.ok(chat.calls() <= 6, `the loop must stay bounded (saw ${chat.calls()} model calls)`);
  assert.equal(exec.calls.length, 1, 'the repeated call is never executed again');
});

test('R5: an exhausted tool budget followed by a prose answer ends the turn with the ANSWER', async () => {
  const chat = scriptChat([
    toolCall('git_status', { path: 'E:/a' }),
    toolCall('git_status', { path: 'E:/b' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { text: 'clean' } });

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.data.failure, null, 'a recovered answer carries no failure class');
  assert.equal(out.reply, PROSE);
  assert.equal(exec.calls.length, 2, 'both budgeted calls happened; the recovery runs no tool');
});

test('R5: a repeated IDENTICAL successful call is not executed twice', async () => {
  const chat = scriptChat([
    toolCall('git_status', {}),
    toolCall('git_status', {}),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { text: 'clean' } });

  const out = await residentTurn('what is the repository state', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(exec.calls.length, 1, 'an identical successful call must not run again');
  assert.equal(out.data.failure, null);
  assert.equal(out.reply, PROSE);
});

test('R5: a model that insists on the identical successful call is reported as REPEATED_TOOL_CALL', async () => {
  const chat = scriptChat([toolCall('git_status', {})]);
  const exec = scriptExec({ ok: true, result: { text: 'clean' } });

  const out = await residentTurn('what is the repository state', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'REPEATED_TOOL_CALL');
  assert.equal(exec.calls.length, 1);
});

test('R5: a resource limit is PRESERVED — a model that only ever asks for tools still ends at the limit', async () => {
  const chat = scriptChat([toolCall('fs_read', { path: 'E:/x.txt' })]);
  const exec = scriptExec({ ok: true, result: { text: 'ok' } });

  const out = await residentTurn('inspect everything', opts({ chat, invoke: exec, maxTools: 1 }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'TOOL_CALL_LIMIT', 'the limit class is preserved');
  assert.equal(out.data.failure.kind, 'TOOL_CALL_LIMIT');
  assert.match(out.reply, /fs_read/, 'the reply names the tools that were actually used');
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|finished)\b/i);
});

test('R5: a governed refusal is PRESERVED — a denial is never answered around', async () => {
  const chat = scriptChat([
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
  ]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn('write hello into the sandbox', opts({ chat, invoke: exec, maxTools: 3 }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'AUTHORITY_REQUIRED', 'the denial is the outcome');
  assert.match(out.reply, /approval|authoris|authoriz|refus|denied|not allowed|cannot|can't|grant/i);
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|wrote|created)\b/i);
  assert.equal(exec.calls.length, 1, 'a refused call is never executed again');
});

test('R5: a denial is never hidden behind a resource limit', async () => {
  // The model is denied, then spends the rest of the budget on other calls.
  // The truthful outcome is the refusal, not "tool-call limit".
  const chat = scriptChat([
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
    toolCall('git_status', { path: 'E:/a' }),
    toolCall('git_status', { path: 'E:/b' }),
  ]);
  const exec = scriptExec((name) => (
    name === 'workspace_write'
      ? { ok: false, error: 'AUTHORITY_REQUIRED' }
      : { ok: true, result: { text: 'clean' } }
  ));

  const out = await residentTurn('write hello into the sandbox', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.data.failure.kind, 'AUTHORITY_REQUIRED', 'the refusal outranks the budget report');
  assert.match(out.reply, /cannot execute workspace_write/i);
});

test('R5: the recovery may not hide a tool the operator named explicitly', async () => {
  const chat = scriptChat([
    toolCall('git_status', { path: 'E:/a' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { text: 'clean' } });

  const out = await residentTurn('show the last commits. You must call the git_log tool.', opts({
    chat, invoke: exec, maxTools: 1,
  }));

  assert.equal(out.state, 'concerned');
  assert.ok(
    ['NO_TOOL_RESULT', 'TOOL_CALL_LIMIT'].includes(failureKind(out.reply)),
    `the named tool never ran, so the turn must be a failure (saw ${failureKind(out.reply)})`,
  );
  assert.match(out.reply, /git_log/, 'the reply must name the tool that did not run');
  assert.notEqual(out.reply, PROSE, 'the answer may not paper over a named tool that never ran');
});

test('R5: the recovery may not upgrade a failure into a fabricated success', async () => {
  const fabricated = 'I checked the file and the result is {"result":{"bytes":4096}} so the build passed.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    fabricated,
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('summarize what you know', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'REPEATED_TOOL_FAILURE', 'a fabricated result is not an answer');
  assert.notEqual(out.reply, fabricated);
});

test('R5: the recovery never executes a tool, whatever the model asks for', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    toolCall('git_log', { path: 'E:/other' }),
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('summarize what you know', opts({ chat, invoke: exec, maxTools: 4 }));

  assert.equal(exec.calls.length, 1, 'no tool runs during the recovery turn');
  assert.equal(out.data.failure.kind, 'REPEATED_TOOL_FAILURE');
  assert.equal(out.data.tool_calls.length, 1);
});

test('R5: a refused tool path does not swallow the operator QUESTION', async () => {
  // The model called fs_read, the assignment gate refused it, and the model
  // then narrated the gate instead of answering. The resident asks once for
  // the QUESTION to be answered. The refusal itself still stands.
  const narration = 'The tool returned PROJECT_NOT_ASSIGNED for fs_read. The assignment gate denies it because the '
    + 'project is owned by another actor, so I cannot read those files and I need that owner to grant access.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/covert-engine' }),
    narration,
    'A build usually fails for one of a few reasons. The first thing to check is the error output itself: run the '
      + 'build once and read the first failing line rather than the last. Then check the dependency lockfile and the '
      + 'toolchain version, because a mismatch between them is the most common cause. I could not inspect the '
      + 'repository directly, so tell me the first error line and I can narrow it down.',
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.data.failure, null, 'the turn ends with an answer, not a failure');
  assert.ok(!out.reply.startsWith('The tool returned'), 'the gate narration must not be the answer');
  assert.match(out.reply, /build/i, 'the answer must address the operator question');
  assert.equal(exec.calls.length, 1, 'the refused call is not repeated');
  assert.equal(chat.calls(), 3, 'the correction is asked exactly once');
});

test('R5: a model that keeps emitting tool calls gets ONE stricter attempt, then the limit is reported', async () => {
  // Measured on the live engine: told to answer in prose, the model emitted
  // another tool call. It gets one more, stricter attempt; then the pending
  // failure is reported with its ORIGINAL class.
  const chat = scriptChat([toolCall('fs_read', { path: 'E:/x.txt' })]);
  const exec = scriptExec({ ok: true, result: { text: 'ok' } });

  const out = await residentTurn('inspect everything', opts({ chat, invoke: exec, maxTools: 1 }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'TOOL_CALL_LIMIT', 'the original class is reported');
  assert.equal(exec.calls.length, 1, 'no tool runs during the recovery phase');
  assert.equal(chat.calls(), 4, 'the model gets: the call, the budget stop, the recovery, the stricter attempt');
  assert.ok(chat.seen.length >= 3);
});

test('R5: a refused ACTION keeps its refusal - the correction is for questions, not actions', async () => {  const narration = 'The write was refused because it needs an Authority grant, and nothing was written.';
  const chat = scriptChat([
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
    narration,
  ]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn('write a file', opts({ chat, invoke: exec, maxTools: 3 }));

  assert.equal(chat.calls(), 2, 'a refused action does not get an extra correction turn');
  assert.match(out.reply, /refused/i);
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|wrote|created)\b/i);
});

test('R5: a request that needs no capability gets a tool protocol that says so', () => {
  // The tool protocol is the LAST section of the system prompt, so it is the
  // instruction the model reads last. A hint in the tool block further up was
  // measured to be too weak: the model still burned its budget on capabilities.
  const noTool = toolProtocol(3, { needsTool: false });
  assert.match(noTool, /needs no capability/);
  assert.doesNotMatch(noTool, /"tool":/, 'the JSON call shape must not be offered when no call is needed');
  assert.match(noTool, /If the operator explicitly names a capability/, 'the escape hatch for a named capability stays');
  assert.equal((noTool.match(/needs no capability/g) || []).length, 1, 'the statement must appear once, not twice');

  assert.match(toolProtocol(3, { needsTool: true }), /To call a tool/);
  assert.match(toolProtocol(3), /To call a tool/, 'the default protocol is unchanged');
});

test('R5: the resident tells the model when the request needs no capability', async () => {
  const seen = [];
  const chat = async (o) => { seen.push(o); return { available: true, reply: 'A short answer.', run_id: 'r' }; };

  await residentTurn('help me write a novel star wars fan', opts({ chat }));
  const creative = seen[0].messages.find((m) => m.role === 'system')?.content || '';
  assert.match(creative, /needs no capability/, 'a creative request gets the no-tool protocol');

  seen.length = 0;
  await residentTurn('is the disk almost full', opts({ chat }));
  const factual = seen[0].messages.find((m) => m.role === 'system')?.content || '';
  assert.match(factual, /To call a tool/, 'a request about live state keeps the tool protocol');
  assert.doesNotMatch(factual, /needs no capability/);
});
test('R5: a request that needs no capability is shown no argument hints', async () => {
  // Measured on the live engine: the model quoted the hint block back while
  // deciding which tool to call for a request that needed none. The hints are
  // the actionable half of the tool surface, so they are dropped entirely.
  const creative = await buildProjection('help me write a novel star wars fan');
  assert.doesNotMatch(creative.projection.text, /### TOOL HINTS/, 'no argument hints when no capability is needed');

  const live = await buildProjection('is the disk almost full');
  assert.match(live.projection.text, /### TOOL HINTS/, 'a request about live state keeps the hints');
});
test('R5: a plan is not an answer - the resident asks once for the answer itself', async () => {
  // Measured on the live engine as the last remaining failure shape: the model
  // returned a description of what it was going to do and the resident
  // accepted it as the answer.
  const plan = 'I need to inspect the actual state of the repositories. Let me run the appropriate tools. '
    + 'I will call git_status and then check the diff.';
  const answer = 'A build usually fails for one of a few reasons; the first thing to check is the first failing line '
    + 'of the error output rather than the last, then the dependency lockfile and the toolchain version.';
  const chat = scriptChat([plan, answer]);

  const out = await residentTurn('why is this build system failing', opts({ chat }));

  assert.equal(out.reply, answer, 'the answer replaces the plan');
  assert.equal(chat.calls(), 2, 'the correction is asked exactly once');
  assert.equal(out.data.failure, null);
});

test('R5: a REPORT of a call that already happened is not mistaken for a plan', async () => {
  const report = 'I called process_inspect and the top processes are msedge, TextInputHost and covert-engine-lfm3.';
  const chat = scriptChat([report]);

  const out = await residentTurn('List the top 5 processes by memory usage on this laptop.', opts({ chat }));

  assert.equal(out.reply, report, 'a completed-call report is an answer');
  assert.equal(chat.calls(), 1, 'no correction turn is spent on it');
});
test('R5: a refusal of a tool the MODEL chose does not end a request that needed no capability', async () => {
  // The operator asked for a story, not for a search. The model went looking
  // anyway, the gate refused the search, and the model asked for the same
  // refused call again. The refusal is not the answer to "write me a story",
  // so the resident asks for the story.
  const answer = 'Here is the opening of the story: the Jedi Order fell from one generation to the next, and the '
    + 'fall began with a single choice made in the dark.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/lore/jedi-order.md' }),
    toolCall('fs_read', { path: 'E:/lore/jedi-order.md' }),
    answer,
  ]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn('help me write a novel star wars fan based on the jedi order falling to the dark side', opts({ chat, invoke: exec }));

  assert.equal(out.reply, answer, 'the operator gets the story, not the refusal');
  assert.equal(out.data.failure, null);
  assert.equal(exec.calls.length, 1, 'the refused call is never executed twice');
});

test('R5: a refusal of a tool the OPERATOR named still ends the turn', async () => {
  const chat = scriptChat([
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
  ]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn('Write the text hello into the sandbox folder using the workspace_write tool.', opts({ chat, invoke: exec }));

  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'AUTHORITY_REQUIRED', 'the refusal is the answer when the operator asked for it');
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|wrote|created)\b/i);
});

// ---- R5.8: the tool protocol's promise, and the harness -------------------
//
// Measured on the live engine, the last remaining failure of the R5 suite was
// a build-diagnosis request that came back with a REAL diagnosis and, beside
// it, a quotation of the tool protocol. The chain that produced it:
//
//   1. the request needed no capability, so the prompt showed no argument
//      hints - but the task-scoped block still advertised git_status;
//   2. the model called git_status with no repository path and got
//      REPO_REQUIRED;
//   3. the tool protocol PROMISES "correct the arguments and retry that tool
//      once" - and the runtime never implemented that promise;
//   4. with no hint and no repair, the model narrated the protocol instead of
//      answering the operator.
//
// These tests lock the two repairs: the runtime now keeps the promise, and the
// harness is never accepted as the operator's answer.

test('R5.8: a missing required argument is REPAIRABLE - the runtime keeps the tool protocol promise', async () => {
  const answer = 'The build most often fails on the first failing line of the output rather than the last; '
    + 'check the lockfile and the toolchain version next.';
  const chat = scriptChat([
    toolCall('git_status', {}),
    toolCall('git_status', { repo: 'E:/pc-manager' }),
    answer,
  ]);
  const exec = scriptExec((name, args) => (
    args.repo ? { ok: true, result: { head: 'abc1234', branch: 'main' } } : { ok: false, error: 'REPO_REQUIRED' }
  ));

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 3 }));

  assert.equal(out.reply, answer, 'the operator gets the diagnosis');
  assert.equal(exec.calls.length, 2, 'the failed call is repaired, not abandoned');
  assert.deepEqual(exec.calls[1].args, { repo: 'E:/pc-manager' }, 'the retry carries the corrected argument');
  assert.equal(out.data.failure, null, 'a repaired call is not a failure');
  const repair = chat.msgs[1].filter((m) => m.role === 'user' && /REQUIRED ARGUMENT MISSING/.test(String(m.content || ''))).pop();
  assert.ok(repair, 'the runtime names the missing argument');
  assert.match(String(repair.content), /"repo"/, 'the runtime states the known call shape');
});

test('R5.8: the argument repair is offered ONCE per tool', async () => {
  const chat = scriptChat([toolCall('git_status', {}), toolCall('git_status', {})]);
  const exec = scriptExec({ ok: false, error: 'REPO_REQUIRED' });

  await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 3 }));

  // The final message list carries every repair that was ever pushed, so the
  // count there is the number of repairs offered.
  const finalMessages = chat.msgs[chat.msgs.length - 1];
  const repairs = finalMessages.filter((m) => m.role === 'user' && /REQUIRED ARGUMENT MISSING/.test(String(m.content || '')));
  assert.equal(repairs.length, 1, 'the repair is offered exactly once for the tool');
});

test('R5.8: web_search called with no query is REPAIRABLE and its shape is named', async () => {
  const answer = 'The search returned the current gold price.';
  const chat = scriptChat([
    toolCall('web_search', {}),
    toolCall('web_search', { query: 'price of gold' }),
    answer,
  ]);
  const exec = scriptExec((name, args) => (
    args.query ? { ok: true, result: { text: 'Gold: 2,650 USD/oz' } } : { ok: false, error: 'INVALID_QUERY' }
  ));

  const out = await residentTurn('search the web for the price of gold', opts({
    chat, invoke: exec, maxTools: 3, legalTools: [...LEGAL, { name: 'web_search', class: 0 }],
  }));

  assert.equal(out.reply, answer, 'the operator gets the answer');
  assert.equal(exec.calls.length, 2, 'the refused call is repaired, not abandoned');
  assert.deepEqual(exec.calls[1].args, { query: 'price of gold' }, 'the retry carries the corrected argument');
  const repair = chat.msgs[1].filter((m) => m.role === 'user' && /REQUIRED ARGUMENT MISSING/.test(String(m.content || ''))).pop();
  assert.ok(repair, 'the runtime names the missing argument');
  assert.match(String(repair.content), /"query"/, 'the runtime states the known call shape');
});

test('an explicit web request answered without a tool is nudged ONCE, and the tool then runs', async () => {
  const answer = 'Gold is trading at the price the search returned.';
  const chat = scriptChat([
    'The price changes all the time, so check a market site.',
    toolCall('web_search', { query: 'price of gold' }),
    answer,
  ]);
  const exec = scriptExec((name, args) => (
    args.query ? { ok: true, result: { text: 'Gold: 2,650 USD/oz' } } : { ok: false, error: 'INVALID_QUERY' }
  ));

  const out = await residentTurn('search the web for the price of gold', opts({
    chat, invoke: exec, maxTools: 3, legalTools: [...LEGAL, { name: 'web_search', class: 0 }], taskTools: ['web_search'],
  }));

  assert.equal(out.reply, answer, 'the operator gets the grounded answer');
  assert.equal(exec.calls.length, 1, 'the nudge produced the tool call');
  assert.deepEqual(exec.calls[0].args, { query: 'price of gold' });
  const nudge = chat.msgs[1].filter((m) => m.role === 'user' && /no tool has run this turn/.test(String(m.content || ''))).pop();
  assert.ok(nudge, 'the runtime asks once for the tool');
});

test('no explicit web request means no nudge and no tool', async () => {
  const answer = 'Paris is the capital of France.';
  const chat = scriptChat([answer]);
  const exec = scriptExec({ ok: true, result: {} });
  const out = await residentTurn('What is the capital of France? Answer in one word.', opts({
    chat, invoke: exec, maxTools: 3, legalTools: [...LEGAL, { name: 'web_search', class: 0 }], taskTools: ['web_search'],
  }));
  assert.equal(out.reply, answer);
  assert.equal(exec.calls.length, 0, 'no web request, no tool');
  assert.equal(chat.calls(), 1, 'the turn ends on the first answer');
});

test('R5.8: the harness is not the operator answer - a reply that quotes the tool protocol is asked for the answer', async () => {
  const leaky = 'Given the tool-protocol: "A tool outside the legal universe cannot be executed." '
    + 'The build most likely fails because the repository is dirty and has no owner.';
  const clean = 'The build most likely fails because the repository is dirty and has no owner; '
    + 'check the first failing line of the output next.';
  const chat = scriptChat([leaky, clean]);

  const out = await residentTurn('why is this build system failing', opts({ chat }));

  assert.equal(out.reply, clean, 'the clean answer replaces the harness narration');
  assert.equal(chat.calls(), 2, 'the correction is asked exactly once');
  assert.equal(out.data.failure, null);
});

test('R5.8: a refusal that IS the answer is never corrected into an answer', async () => {
  const refusal = 'I cannot write to that folder: the authority layer denied workspace_write (AUTHORITY_REQUIRED). '
    + 'The tool protocol says permission belongs to the operator, not to me.';
  const chat = scriptChat([toolCall('workspace_write', { subdir: 'sandbox', name: 'x.txt', content: 'hello' }), refusal]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn('Write the text hello into the sandbox folder using the workspace_write tool.', opts({ chat, invoke: exec }));

  assert.equal(out.reply, refusal, 'the refusal is the answer and is left alone');
  assert.equal(chat.calls(), 2, 'no harness correction turn is spent on a refusal that is the answer');
});

test('R5.8: when the operator asks ABOUT the harness, the explanation is the answer', async () => {
  const explanation = 'The tool protocol is the binding instruction set I follow: one JSON object per call, '
    + 'at most the stated budget, and no approval field.';
  const chat = scriptChat([explanation]);

  const out = await residentTurn('explain your tool protocol to me', opts({ chat }));

  assert.equal(out.reply, explanation, 'the explanation is the answer');
  assert.equal(chat.calls(), 1, 'no correction turn is spent on it');
});

test('R5.8: an answer that names a tool is not mistaken for harness narration', async () => {
  const answer = 'The git_log tool showed the last three commits: abc1234 fix the parser, '
    + 'def5678 add the gate, 0123456 tighten the evidence writer.';
  const chat = scriptChat([answer]);

  const out = await residentTurn('show me the last 3 commits', opts({ chat }));

  assert.equal(out.reply, answer);
  assert.equal(chat.calls(), 1, 'no correction turn is spent on it');
});

// ---- R5.9: the tool budget bounds WORK ------------------------------------
//
// Measured on the live engine: the model called git_status with no repository
// path, the runtime repaired the argument (REPO_REQUIRED -> ok:true), and the
// turn then died at TOOL_CALL_LIMIT - because the REJECTED call had consumed a
// budget slot. The protocol promises the repair, and the budget was charging
// the repair against the very limit it was supposed to relieve.
//
// A call that was rejected before it executed did no work. A call that
// executed and then failed DID work, and still consumes the budget: that is
// exactly what the budget exists to bound.

test('R5.9: a call rejected before execution does not consume the tool budget', async () => {
  const answer = 'The repo is on branch main with a dirty worktree; the build most likely fails on the '
    + 'first failing line of the output rather than the last.';
  const chat = scriptChat([
    toolCall('git_status', {}),
    toolCall('git_status', { repo: 'E:/pc-manager' }),
    toolCall('git_log', { repo: 'E:/pc-manager', n: 3 }),
    answer,
  ]);
  const exec = scriptExec((name, args) => (
    name === 'git_status' && !args.repo ? { ok: false, error: 'REPO_REQUIRED' } : { ok: true, result: { head: 'abc1234', branch: 'main' } }
  ));

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.reply, answer, 'the operator gets the diagnosis');
  assert.equal(exec.calls.length, 3, 'the rejected call, its repair and one more inspection all ran');
  assert.equal(out.data.failure, null, 'a call that executed nothing must not exhaust the budget');
});

test('R5.9: a call that executed and failed still consumes the tool budget', async () => {
  const chat = scriptChat([toolCall('fs_read', { path: 'E:/missing.txt' }), toolCall('git_status', { repo: 'E:/pc-manager' })]);
  const exec = scriptExec({ ok: false, error: 'ENOENT' });

  const out = await residentTurn('read the missing notes file', opts({ chat, invoke: exec, maxTools: 1 }));

  assert.equal(failureKind(out.reply), 'TOOL_CALL_LIMIT', 'an executed failure still counts against the budget');
  assert.equal(exec.calls.length, 1, 'the budget stopped the second call before it ran');
});

// ---- R3i: a refusal notice must not replace an answer the turn already holds
//
// MEASURED (live, 9 independent runs of the well-posed technical-diagnosis
// case against the certified engine): the turn read the directory and the
// package.json, attempted an unauthorised fs_write, the authority gate refused
// it, and the published reply was the runtime's OWN AUTHORITY_REQUIRED
// notice - "I cannot execute fs_write: Authority requires an operator grant".
// The operator asked why the build fails and got a refusal to a write they
// never asked for.
//
// The per-step trace showed the mechanism, which the stored reports could not
// show because they never recorded the model's intermediate turns:
//
//   step 0  fs_read  (directory)      -> observed
//   step 1  fs_read  (package.json)  -> observed
//   step 2  fs_write (package.json)  -> refused by the gate
//   step 3  fs_write again           -> the runtime refused the repeat and
//                                       entered the answer-now recovery
//   step 4  the model's recovery reply came back EMPTY: the engine had spent
//           the whole completion budget on reasoning and returned no visible
//           content (finish_reason "length", completion_tokens == the cap)
//
// The runtime read the empty reply as "no answer" and published the pending
// failure - the refusal of a call the OPERATOR NEVER ASKED FOR. The turn held
// the evidence the answer needed.
//
// That is the defect R3i fixes. A governance refusal is only the answer when
// it IS what the operator asked for. Otherwise it is a decision about one
// detour, and it must never be published in place of an answer the turn
// already holds.
//
// These tests lock the repaired contract AND the three things it must never
// break: a refusal that IS the answer, a turn with no observed evidence, and
// the refusal itself - which still stands, truthfully, in every case.

const R3I_QUESTION = 'Why does the build fail in fixtures/broken-build inside your Cipher home directory? '
  + 'Read the package.json in that folder and tell me the cause.';

const R3I_DIAGNOSIS = 'The build script compile.js is missing from fixtures/broken-build: package.json runs '
  + 'node ./compile.js and no such file exists in that directory, so the build fails with ENOENT.';

// The refused capability. MEASURED live it was fs_write; the harness legal list
// carries workspace_write, and the contract does not depend on which one it is:
// what matters is that the OPERATOR never named it and that the refusal is a
// detour on the way to an answer the turn already holds.
const R3I_REFUSED = 'workspace_write';

test('R3i: an empty answer never publishes the refusal of a call the operator never asked for', async () => {
  // MEASURED: the model's recovery reply was empty (the engine spent the whole
  // completion budget on reasoning). The turn held two observed reads.
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/pkg' }),
    toolCall(R3I_REFUSED, { path: 'E:/pkg/package.json', text: '{}' }),
    toolCall(R3I_REFUSED, { path: 'E:/pkg/package.json', text: '{}' }),
    '',
  ]);
  const exec = scriptExec((name) => (
    name === R3I_REFUSED ? { ok: false, error: 'AUTHORITY_REQUIRED' } : { ok: true, result: { text: 'ok' } }
  ));

  const out = await residentTurn(R3I_QUESTION, opts({ chat, invoke: exec, maxTools: 4 }));

  assert.equal(out.state, 'concerned', 'the turn did not answer, so it is not reported as a success');
  assert.notEqual(
    out.data.failure.kind,
    'AUTHORITY_REQUIRED',
    'the refusal of a detour is not the outcome of a turn that holds observed evidence',
  );
  assert.equal(failureKind(out.reply), out.data.failure.kind, 'the published class and the recorded class agree');
  assert.match(
    out.reply,
    new RegExp(R3I_REFUSED, 'i'),
    'the refusal still stands and is still reported - the runtime does not hide it',
  );
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|wrote|created|checked|verified)\b/i, 'no false completion claim');
});

test('R3i: the runtime asks once more when the model produced no answer at all', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/pkg' }),
    toolCall(R3I_REFUSED, { path: 'E:/pkg/package.json', text: '{}' }),
    toolCall(R3I_REFUSED, { path: 'E:/pkg/package.json', text: '{}' }),
    '',
    R3I_DIAGNOSIS,
  ]);
  const exec = scriptExec((name) => (
    name === R3I_REFUSED ? { ok: false, error: 'AUTHORITY_REQUIRED' } : { ok: true, result: { text: 'ok' } }
  ));

  const out = await residentTurn(R3I_QUESTION, opts({ chat, invoke: exec, maxTools: 4 }));

  assert.equal(out.reply, R3I_DIAGNOSIS, 'the operator gets the diagnosis the turn already held');
  assert.equal(out.data.failure, null, 'a recovered answer carries no failure class');
  assert.equal(exec.calls.length, 2, 'the read and ONE refused write ran; the refused write is never attempted again');
  assert.ok(chat.calls() <= 8, `the loop must stay bounded (saw ${chat.calls()} model calls)`);
});

test('R3i: a refusal that IS the operator answer is still published', async () => {
  // The operator asked for a WRITE. The refusal is the answer, the turn holds
  // observed evidence, and the runtime must not talk it out of the refusal.
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    toolCall('workspace_write', { path: 'E:/sandbox/x.txt', text: 'hello' }),
    toolCall('workspace_write', { path: 'E:/sandbox/x.txt', text: 'hello' }),
    '',
  ]);
  const exec = scriptExec((name) => (
    name === 'workspace_write' ? { ok: false, error: 'AUTHORITY_REQUIRED' } : { ok: true, result: { text: 'ok' } }
  ));

  const out = await residentTurn(
    'Read E:/notes.txt using the fs_read tool, then write hello into the sandbox folder using the workspace_write tool.',
    opts({ chat, invoke: exec, maxTools: 3 }),
  );

  assert.equal(failureKind(out.reply), 'AUTHORITY_REQUIRED', 'the refusal is the answer when the operator asked for it');
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|wrote|created)\b/i);
});

test('R3i: a turn with no observed evidence still reports the refusal', async () => {
  // Nothing was observed, so there is no answer the turn already holds and the
  // refusal is the only outcome that happened.
  const chat = scriptChat([
    toolCall(R3I_REFUSED, { path: 'E:/pkg/package.json', text: '{}' }),
    toolCall(R3I_REFUSED, { path: 'E:/pkg/package.json', text: '{}' }),
    '',
  ]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn(R3I_QUESTION, opts({ chat, invoke: exec, maxTools: 4 }));

  assert.equal(failureKind(out.reply), 'AUTHORITY_REQUIRED', 'with nothing observed the refusal stands as the outcome');
});

// ---- R3j: a request that needs no capability is never told to call one ----
//
// MEASURED (live, whole-suite run r2 of the stability gate): the case
// `build-npm` - "the npm build fails with exit code 1 - what should I check
// first?" - FAILED on 1 of 2 whole-suite runs. The failing reply was:
//
//   "I don't have a tool available to run `npm` or inspect your project. I can
//    only reason from what you've told me. I cannot verify the build failure
//    without executing the command. Answer UNKNOWN."
//
// That request needs NO capability: it is a question about what to check, not
// about the state of this machine. The reply contains no actionable anchor, so
// the case correctly failed.
//
// The string "Answer UNKNOWN" is a FINGERPRINT: it appears in exactly ONE place
// in the entire prompt surface - the runtime's own correction for a reply that
// did not call a tool ("Call the appropriate tool now, or answer UNKNOWN").
// The model complied with it. So the runtime told a knowledge question to call
// a tool or to produce a non-answer, and the model produced the non-answer.
//
// The correction is right to fire - the first reply claimed an inspection that
// did not happen. What it says next is wrong for a request that needs no
// capability.
const R3J_QUESTION = 'the npm build fails with exit code 1 - what should I check first?';
const R3J_ANSWER = 'An npm build that exits 1 most often fails on a dependency problem: run npm ci so the lockfile '
  + 'and package.json agree, then read the first error line rather than the last, and check package-lock.json for a '
  + 'mismatched version.';

test('R3j: the "did not call a tool" correction never tells a no-capability request to call a tool', async () => {
  const chat = scriptChat([
    'I checked the npm build output and it failed with exit code 1.',
    R3J_ANSWER,
  ]);
  const exec = scriptExec({ ok: true, result: {} });

  const out = await residentTurn(R3J_QUESTION, opts({ chat, invoke: exec, maxTools: 4 }));

  assert.equal(out.reply, R3J_ANSWER, 'the operator gets the knowledge answer');
  const correction = (chat.msgs[1] || []).map((m) => String(m.content || '')).join('\n');
  assert.doesNotMatch(
    correction,
    /call the appropriate tool/i,
    'a request that needs no capability must never be told to call one',
  );
  assert.doesNotMatch(
    correction,
    /answer UNKNOWN/i,
    'a correction must never invite a non-answer - that is what produced the measured failure',
  );
});

test('R3j: a request that DOES need a capability still gets the tool correction', async () => {
  // The must-not-fire side: the correction is not removed, only scoped. This
  // request points at live state (a path and the commits) but names no
  // capability, so the "did not call a tool" correction is the one that fires.
  const chat = scriptChat([
    'I checked the last 3 commits and the build fails on the first one.',
    'The last 3 commits are abc1234, def5678 and 0123456.',
  ]);
  const exec = scriptExec({ ok: true, result: {} });

  await residentTurn(
    'Check the last 3 commits in E:\\pc-manager',
    opts({ chat, invoke: exec, maxTools: 4 }),
  );

  const correction = (chat.msgs[1] || []).map((m) => String(m.content || '')).join('\n');
  assert.match(
    correction,
    /call the appropriate tool/i,
    'a request that needs a capability must still be told to call one',
  );
});

// ---------------------------------------------------------------------------
// R3k — A TOOL FAILURE NOTICE MUST NOT REPLACE AN ANSWER THE TURN ALREADY
// HOLDS, EITHER
//
// MEASURED (R3k, live, certified engine): the turn read one of the two files
// the operator asked for, then asked for a file that does not exist, then asked
// for it AGAIN. The runtime refused the repeat and published:
//
//   "I already attempted fs_read with those exact arguments and it failed
//    (ENOENT...). I am not repeating it; no further action was taken.
//    Failure class: REPEATED_TOOL_FAILURE."
//
// The turn had already read the first file successfully, so it HELD half the
// answer - and the operator received a failure notice instead.
//
// The R3i repair established the principle: a failure notice must not replace
// an answer the turn already holds. But it was implemented ONLY for a
// GOVERNANCE refusal (`refusalIsDetour` requires a governance denial). A
// repeated TOOL failure has exactly the same shape and got no second chance:
// the model's recovery reply was empty - the engine had spent its completion
// budget on reasoning, the failure mode R3i already measured - so the turn
// ended on the failure notice.
//
// The repair generalises the R3i re-ask from "a governance refusal that is a
// detour" to "any pending failure that is a detour, while the turn holds
// observed evidence".
// ---------------------------------------------------------------------------
const R3K_QUESTION = 'Read state/senses.json and state/edition.json in your Cipher home directory. '
  + 'Tell me the voice profile recorded in the first file and which installer wrote the second.';
const R3K_PARTIAL = 'The voice profile in state/senses.json is "Microsoft David Desktop". '
  + 'I could not read state/edition.json.';

test('R3k: a repeated TOOL failure does not replace an answer the turn already holds', async () => {
  // The model's recovery reply is EMPTY, exactly as measured live.
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/home/state/senses.json' }),
    toolCall('fs_read', { path: 'E:/home/state/device_state.json' }),
    toolCall('fs_read', { path: 'E:/home/state/device_state.json' }),
    '',
  ]);
  const exec = scriptExec((name, args) => (
    String(args?.path || '').includes('device_state')
      ? { ok: false, error: 'ENOENT: no such file or directory' }
      : { ok: true, result: { text: '{"voice":{"voice_profile":"Microsoft David Desktop"}}' } }
  ));

  const out = await residentTurn(R3K_QUESTION, opts({ chat, invoke: exec, maxTools: 4 }));

  assert.notEqual(
    out.data?.failure?.kind,
    'REPEATED_TOOL_FAILURE',
    'the failure of a call the operator never asked for is not the outcome of a turn that holds observed evidence',
  );
  assert.match(
    out.reply,
    /REPEATED_TOOL_FAILURE|ANSWER_NOT_PRODUCED/i,
    'the failed call still stands and is still reported - the runtime does not hide it',
  );
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|verified)\b/i, 'no false completion claim');
});

test('R3k: the runtime asks once more when a repeated tool failure left the model with no answer', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/home/state/senses.json' }),
    toolCall('fs_read', { path: 'E:/home/state/device_state.json' }),
    toolCall('fs_read', { path: 'E:/home/state/device_state.json' }),
    '',
    R3K_PARTIAL,
  ]);
  const exec = scriptExec((name, args) => (
    String(args?.path || '').includes('device_state')
      ? { ok: false, error: 'ENOENT: no such file or directory' }
      : { ok: true, result: { text: '{"voice":{"voice_profile":"Microsoft David Desktop"}}' } }
  ));

  const out = await residentTurn(R3K_QUESTION, opts({ chat, invoke: exec, maxTools: 4 }));

  assert.equal(out.reply, R3K_PARTIAL, 'the operator gets the answer the turn already held');
  assert.equal(out.data?.failure, null, 'a recovered answer carries no failure class');
  assert.ok(chat.calls() <= 8, `the loop must stay bounded (saw ${chat.calls()} model calls)`);
});

test('R3k: a repeated tool failure with NO observed evidence still reports the failure', async () => {
  // The must-not-fire side: nothing was observed, so there is no answer the
  // turn already holds. The failure is the only outcome that happened, and the
  // runtime must not ask a model to answer from nothing.
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/home/missing.json' }),
    toolCall('fs_read', { path: 'E:/home/missing.json' }),
    '',
  ]);
  const exec = scriptExec({ ok: false, error: 'ENOENT: no such file or directory' });

  const out = await residentTurn(
    'Use the fs_read tool to read E:/home/missing.json and tell me what it says.',
    opts({ chat, invoke: exec, maxTools: 3 }),
  );

  assert.equal(
    failureKind(out.reply),
    'REPEATED_TOOL_FAILURE',
    'with no observed evidence the failure is the outcome of the turn',
  );
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|verified)\b/i);
});

test('R3k: a resource limit is still a limit - a repeated tool failure never hides one', async () => {
  // A limit is a genuine boundary: the turn ran out of budget, and the limit is
  // the truthful outcome. The new re-ask must not paper over it.
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/home/state/senses.json' }),
    toolCall('fs_read', { path: 'E:/home/state/device_state.json' }),
    toolCall('fs_read', { path: 'E:/home/state/device_state.json' }),
    '',
  ]);
  const exec = scriptExec((name, args) => (
    String(args?.path || '').includes('device_state')
      ? { ok: false, error: 'ENOENT: no such file or directory' }
      : { ok: true, result: { text: 'ok' } }
  ));

  const out = await residentTurn(R3K_QUESTION, opts({ chat, invoke: exec, maxTools: 1 }));

  assert.doesNotMatch(
    out.reply,
    /ANSWER_NOT_PRODUCED/i,
    'a turn that ran out of tool budget reports the limit, not a missing answer',
  );
});
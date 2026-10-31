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
    ...extra,
  };
}

const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });

/** A scripted chat: returns the queued replies in order, repeating the last. */
function scriptChat(replies) {
  let i = 0;
  const seen = [];
  const chat = async () => {
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    seen.push(reply);
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.seen = seen;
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
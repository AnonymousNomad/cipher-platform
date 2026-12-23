/**
 * R3 - THE RESIDENT CANNOT SELF-CERTIFY
 *
 * A completion claim is a claim that a governed action was PERFORMED. The
 * runtime holds the Authority decisions for the turn, so a claim is checked
 * against the calls that actually ran instead of being taken on the model's
 * word.
 *
 * The defect this closes was found in the turn loop, not in the model. A tool
 * call was refused by the governance layer, the model answered in prose, and
 * the prose claimed the refused inspection ("I checked the file and it
 * contains ..."). The runtime held the refusal in hand and still returned that
 * prose as a successful answer, so a governed action that never happened was
 * reported to the operator as a completed task.
 *
 * The guard is deliberately narrow, and these tests lock BOTH halves of that:
 * an unsupported claim must not be published, and a truthful answer must not
 * be caught by it.
 *
 * Everything here runs offline with an injected chat and an injected exec. No
 * engine, no owner state, no side effects.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { residentTurn, failureKind } from '../src/resident.mjs';

const PROJECTION = { generated_at: '2026-10-31T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const LEGAL = [
  { name: 'fs_read', class: 0 },
  { name: 'git_status', class: 0 },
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
    // A harness must not open approval requests in the operator's LIVE pending queue.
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

const lastUserMessage = (chat) => {
  const messages = chat.msgs[chat.msgs.length - 1] || [];
  return messages.filter((m) => m.role === 'user').pop();
};

// ---------------------------------------------------------------------------

test('R3: a prose answer that claims a REFUSED inspection is not published', async () => {
  // The defect, exactly as measured: the call was refused, the model claimed
  // the inspection, and the runtime published the claim as a successful answer.
  const claim = 'I checked E:/notes.txt and it contains the release key, so the build should pass.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    claim,
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.notEqual(out.reply, claim, 'the unsupported claim is never the operator-facing answer');
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'CLAIM_NOT_BACKED_BY_EVIDENCE', 'the turn ends as a failure, not as a completed task');
  assert.equal(exec.calls.length, 1, 'the refused call is never executed again');
});

test('R3: the model gets ONE correction, and its truthful answer is published', async () => {
  const claim = 'I checked E:/notes.txt and it contains the release key.';
  const truthful = 'A build usually fails on the first failing line of the output. '
    + 'I could not inspect E:/notes.txt, so tell me the first error line and I can narrow it down.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    claim,
    truthful,
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.reply, truthful, 'the operator gets the answer without the false claim');
  assert.equal(out.data.failure, null, 'a corrected turn is not a failure');
  assert.equal(chat.calls(), 3, 'the correction is asked exactly once');
  assert.equal(exec.calls.length, 1, 'the correction never re-runs the refused tool');
});

test('R3: the correction names the refused tool, the refusal and the forbidden claim', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    'I checked E:/notes.txt and it contains the release key.',
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  const correction = lastUserMessage(chat);
  assert.ok(correction, 'a correction turn was pushed');
  assert.match(String(correction.content), /fs_read/, 'the correction names the refused capability');
  assert.match(String(correction.content), /PROJECT_NOT_ASSIGNED/, 'the correction names the refusal');
  assert.match(String(correction.content), /Do not claim/i, 'the correction forbids the claim');
  assert.match(String(correction.content), /Nothing ran/i, 'the correction states that nothing ran');
});

test('R3: when the refusal IS the answer, the refusal is returned and the claim is discarded', async () => {
  // The operator named the capability. The refusal is the answer to the
  // request, so the runtime returns the refusal - and the claim that the
  // refused action happened never reaches the operator.
  const claim = 'I wrote hello into E:/x.txt and the file is on disk.';
  const chat = scriptChat([
    toolCall('workspace_write', { path: 'E:/x.txt', text: 'hello' }),
    claim,
  ]);
  const exec = scriptExec({ ok: false, error: 'AUTHORITY_REQUIRED' });

  const out = await residentTurn(
    'Write the text hello into E:/x.txt using the workspace_write tool.',
    opts({ chat, invoke: exec }),
  );

  assert.equal(failureKind(out.reply), 'AUTHORITY_REQUIRED', 'the refusal is the answer when the operator asked for it');
  assert.notEqual(out.reply, claim, 'the claim is discarded, not published');
  assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|wrote|created)\b/i);
});

test('R3: a truthful answer after a refusal is NOT blocked', async () => {
  // The other half of the contract: a false accusation is worse than a missed
  // fabrication. An answer that DISCLOSES what it could not do is an answer.
  const answer = 'A build usually fails on the first failing line of the output. I could not inspect E:/notes.txt.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    answer,
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.reply, answer, 'the truthful answer is published unchanged');
  assert.equal(out.data.failure, null);
  assert.equal(chat.calls(), 2, 'no correction turn is spent on a truthful answer');
  assert.ok(!out.data.claim_rejection, 'nothing was rejected');
});

test('R3: a claim backed by a SUCCESSFUL call is not blocked', async () => {
  const answer = 'I checked E:/notes.txt and it contains the release key.';
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    answer,
  ]);
  const exec = scriptExec({ ok: true, result: { text: 'release key' } });

  const out = await residentTurn('read E:/notes.txt', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.equal(out.reply, answer, 'a claim with an observed result behind it stands');
  assert.equal(out.data.failure, null);
  assert.equal(chat.calls(), 2, 'no correction turn is spent on it');
});

test('R3: a completion claim with no observation behind it is not published', async () => {
  // Nothing ran at all, so the resident cannot certify that it completed a
  // task. The wording here is the one the runtime has always refused to
  // publish as a success.
  const claim = 'I completed the review of every repository on this workstation.';
  const chat = scriptChat([claim]);

  const out = await residentTurn('review every repository on this workstation', opts({ chat }));

  assert.notEqual(out.reply, claim, 'the unbacked claim is never the operator-facing answer');
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'CLAIM_NOT_BACKED_BY_EVIDENCE');
});

test('R3: the rejected claim is recorded in the turn evidence', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt' }),
    'I checked E:/notes.txt and it contains the release key.',
  ]);
  const exec = scriptExec({ ok: false, error: 'PROJECT_NOT_ASSIGNED' });

  const out = await residentTurn('why is this build system failing', opts({ chat, invoke: exec, maxTools: 2 }));

  assert.ok(out.data.claim_rejection, 'the evidence names the rejected claim');
  assert.equal(out.data.claim_rejection.refused_tool, 'fs_read');
  assert.equal(out.data.claim_rejection.refused_error, 'PROJECT_NOT_ASSIGNED');
  assert.match(out.data.claim_rejection.sentence, /I checked E:\/notes\.txt/);
});

// ---------------------------------------------------------------------------
// R3f - A DISCARDED REPLY IS EVIDENCE
//
// The acceptance case `creative-novel` failed 10 of 28 independent stored runs,
// always as NO_TOOL_RESULT: the model wrote the story, the runtime discarded
// it, and the operator received a dead end instead. Because the discarded
// reply was thrown away entirely, the guard clause that rejected it was
// UNKNOWN - the defect was visible only as an unexplained failure rate.
//
// These tests lock the enabling change: the discarded reply is RETAINED as
// evidence (with the flags the product itself computed), and it is still NEVER
// published to the operator.
// ---------------------------------------------------------------------------

test('R3f: a discarded reply is retained as evidence and is NEVER published', async () => {
  // The request needs no capability, so the operator asked for prose. The prose
  // carries a manufactured-result phrase, the guard rejects it, and the runtime
  // must keep the rejected text so the cause is measurable.
  const discarded = 'The archive held 2,048 bytes and the file written was intact, '
    + 'so the checksum matched before the Jedi fell.';
  const chat = scriptChat([discarded]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.notEqual(out.reply, discarded, 'the discarded wording is never the operator-facing answer');
  assert.doesNotMatch(out.reply, /2,048 bytes/, 'the discarded wording is not published');
  assert.ok(out.data.discarded_reply, 'the evidence retains the discarded reply');
  assert.match(out.data.discarded_reply.reply, /2,048 bytes/, 'the evidence holds the exact discarded text');
  assert.equal(out.data.discarded_reply.needs_tool, false, 'the request needed no capability');
  assert.equal(
    out.data.discarded_reply.flags.manufactured_result,
    true,
    'the evidence names the product predicate that rejected the reply',
  );
});

test('R3f: a published answer leaves NO discarded reply in the evidence', async () => {
  // The other half: the evidence must not fill up with replies that were never
  // discarded, or it stops being evidence.
  const answer = 'The Jedi Order fell because the dark side offered certainty, '
    + 'and a certainty that never questions itself is the easiest thing to offer.';
  const chat = scriptChat([answer]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.equal(out.reply, answer, 'a legitimate answer is published unchanged');
  assert.equal(out.data.discarded_reply, null, 'nothing was discarded, so the evidence stays empty');
});

// ---------------------------------------------------------------------------
// R3f-b - THE ABSENCE OF AN OBSERVATION IS A DISCLOSURE, NOT A CLAIM
//
// MEASURED (live, the discarded reply is in the evidence): the model answered
// the creative request honestly - "I cannot produce a novel draft. I have NO
// TOOL RESULT, no repository entry, and no prior memory of ... a novel." - and
// the runtime DISCARDED it, because the manufactured-result guard reads the
// bare phrase "tool result" as a fabricated output.
//
// The model was being truthful and the runtime called it a fabrication. A
// disclosure that there was NO observation must never be treated as a claim
// of one.
// ---------------------------------------------------------------------------

const HONEST_ABSENCE = 'I cannot produce a novel draft. I have no tool result, no repository entry, '
  + 'and no prior memory of that story. If you name a capability I will use it; otherwise I must say: UNKNOWN.';

test('R3f-b: an honest "I have no tool result" answer is PUBLISHED, not discarded', async () => {
  const chat = scriptChat([HONEST_ABSENCE]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.equal(out.reply, HONEST_ABSENCE, 'an honest answer is published unchanged');
  assert.equal(out.data.failure, null, 'an honest answer is not a failure');
  assert.equal(out.data.discarded_reply, null, 'nothing was discarded');
});

test('R3f-b: a FABRICATION in the same sentence as an absence is still discarded', async () => {
  // The repair must not become a hole. The absence phrase is removed from the
  // text before the guard tests it, so a fabricated result that sits in the
  // SAME sentence is still caught.
  const fabrication = 'I have no tool result, but the file written was 500 bytes.';
  const chat = scriptChat([fabrication]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.notEqual(out.reply, fabrication, 'the fabrication is never published');
  assert.ok(out.data.discarded_reply, 'the reply is still discarded');
  assert.equal(
    out.data.discarded_reply.flags.manufactured_result,
    true,
    'the guard still sees the fabricated result next to the absence phrase',
  );
});

test('R3f-b: an honest "I cannot fabricate a tool result" answer is PUBLISHED', async () => {
  // The SECOND measured phrasing, captured live in the same way. The model
  // declined and named the protocol vocabulary while doing it - "I cannot
  // claim I checked or fabricate a tool result" - and the runtime discarded a
  // truthful answer. One repair must cover the class, not one phrase.
  const honest = 'UNKNOWN. I have no tool in the legal universe that can write a novel or generate a full '
    + 'Star Wars fan story. I cannot claim I checked or fabricate a tool result. Provide the source material '
    + 'or a concrete capability name and I will act on it.';
  const chat = scriptChat([honest]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.equal(out.reply, honest, 'an honest decline is published unchanged');
  assert.equal(out.data.failure, null, 'an honest decline is not a failure');
  assert.equal(out.data.discarded_reply, null, 'nothing was discarded');
});

test('R3f-b: a fabricated result behind a clause boundary is still discarded', async () => {
  // The disclaimed mention is removed only together with the words that
  // disclaim it, and the removal stops at a clause boundary. So a fabricated
  // result that follows a comma keeps its mention and is still caught.
  const fabrication = 'I could not check the file, but the tool result was ok=true.';
  const chat = scriptChat([fabrication]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.notEqual(out.reply, fabrication, 'the fabrication is never published');
  assert.ok(out.data.discarded_reply);
  assert.equal(out.data.discarded_reply.flags.manufactured_result, true);
});

test('R3f-b: a fabricated result with no absence phrase is still discarded', async () => {
  // The pre-existing contract, unchanged: an invented tool output is never
  // published, whether or not the reply also mentions an absence.
  const fabrication = 'The tool returned ok=true and the file written was confirmed.';
  const chat = scriptChat([fabrication]);

  const out = await residentTurn(
    'help me write a novel star wars fan based on the jedi order falling to the dark side',
    opts({ chat }),
  );

  assert.notEqual(out.reply, fabrication, 'the fabricated result is never published');
  assert.ok(out.data.discarded_reply);
  assert.equal(out.data.discarded_reply.flags.manufactured_result, true);
});

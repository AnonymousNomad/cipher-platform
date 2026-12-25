// RANKED CHANGE #6 - THE SAME-ENGINE, FRESH-CONTEXT ADVISOR, AND THE VERDICT
// FED BACK INTO THE MAIN MODEL CONTEXT.
//
// When the operator turns the advisor on and names no cloud slot, the review
// runs on the local engine in a FRESH context: the main model is never
// switched, no cloud egress is spent, and the reviewer sees the whole
// conversation. The verdict is returned to the resident, which feeds it back
// into the main model's messages instead of only recording it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-advisor-local-'));
process.env.CIPHER_HOME = HOME;

const { createLocalDelegationReviewer, defaultDelegationReviewer } = await import('../src/harness/delegation-turn.mjs');
const { residentTurn } = await import('../src/resident.mjs');

test.after(() => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* temp */ } });

const PROSE = 'A short answer that actually addresses what the operator asked for, in plain prose.';

test('R1: with no cloud slot named, the reviewer is the same engine in a fresh context', () => {
  const chat = async () => ({ available: true, reply: 'VERDICT: proceed' });
  const { reviewer, reviewerKind } = defaultDelegationReviewer({ chat });
  assert.equal(reviewerKind, 'local-same-engine');
  assert.equal(typeof reviewer, 'function');
});

test('R2: a caller with no engine still gets the named refusal, never a silent review', () => {
  const { reviewer, reviewerKind } = defaultDelegationReviewer({});
  assert.equal(reviewerKind, 'no-reviewer');
  assert.equal(typeof reviewer, 'function');
});

test('R3: the reviewer sends the whole conversation to a fresh context and returns the verdict', async () => {
  const seen = [];
  const chat = async (payload) => { seen.push(payload); return { available: true, reply: 'VERDICT: the claim is unproven' }; };
  const reviewer = createLocalDelegationReviewer({ chat });
  const answer = await reviewer({
    trigger: 'before_acting',
    conversation: [{ kind: 'user', text: 'fix the build' }, { kind: 'assistant', text: 'done' }],
  });
  assert.equal(seen.length, 1);
  const content = seen[0].messages.map((m) => m.content).join('\n');
  assert.match(content, /fix the build/);
  assert.match(content, /TRIGGER: before_acting/);
  assert.equal(answer.verdict, 'the claim is unproven');
  assert.equal(answer.model, 'local-same-engine');
});

test('R4: an engine that refuses makes the review throw, so it is a refusal and never a silent pass', async () => {
  const chat = async () => ({ available: false, reason: 'ENGINE_BUSY' });
  const reviewer = createLocalDelegationReviewer({ chat });
  await assert.rejects(() => reviewer({ trigger: 'stuck', conversation: [{ kind: 'user', text: 'x' }] }), /ENGINE_BUSY/);
});

test('R5: a verdict returned by the trigger is fed back into the main model context', async () => {
  // A reply that names AUTHORITY_REQUIRED when no tool was refused is a bare
  // refusal the resident corrects - and that correction is a trigger point.
  const calls = [];
  const triggerCalls = [];
  const replies = [
    'The tool returned AUTHORITY_REQUIRED, so I could not read the file.',
    PROSE,
  ];
  const chat = async (payload) => {
    calls.push((payload?.messages || []).map((m) => ({ role: m.role, content: m.content })));
    return { available: true, reply: replies[Math.min(calls.length - 1, replies.length - 1)], run_id: 'r' + calls.length };
  };
  const out = await residentTurn('Read the file E:/a/notes.txt', {
    projection: { generated_at: '2026-12-24T00:00:00.000Z', sections: {}, text: 'PROJECTION' },
    legalTools: [{ name: 'fs_read', class: 0 }],
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    chat,
    onDelegationTrigger: async (trigger) => { triggerCalls.push(String(trigger)); return 'verdict: the answer needs a source'; },
  });
  assert.ok(triggerCalls.length > 0, 'the trigger fired during the turn');
  const noteCallIndex = calls.findIndex((messages) => messages.some((m) => /ADVISOR REVIEW/.test(String(m.content))));
  assert.ok(noteCallIndex >= 0, 'the advisor verdict reached the main model context');
  assert.ok(noteCallIndex >= triggerCalls.length, 'the note is in a model call made after the trigger fired');
  assert.match(calls[noteCallIndex].map((m) => m.content).join('\n'), /the answer needs a source/);
  assert.ok(out && typeof out === 'object');
});

// RANKED CHANGE #4 - AN EMPTY REPLY AFTER REAL WORK IS RECOVERED ONCE.
//
// The engine refuses an empty answer text with EMPTY_MODEL_REPLY. After a
// successful tool batch the work is done and only the sentence is missing, so
// the turn retries ONCE with a fixed prompt; a second empty reply is
// TERMINAL_EMPTY and never a blank success. An empty reply with NO tool work
// is not retried at all (the operator's 2026-12-04 decision).
//
// Offline: scripted chat, scripted exec, a temp CIPHER_HOME.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-empty-reply-'));
process.env.CIPHER_HOME = HOME;

const { residentTurn } = await import('../src/resident.mjs');

test.after(() => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* temp */ } });

const PROJECTION = { generated_at: '2026-12-24T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const LEGAL = [{ name: 'fs_read', class: 0 }];
const PROSE = 'The file has 12 lines.';
const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });
const EMPTY = { available: false, reason: 'EMPTY_MODEL_REPLY', error: 'the model returned no answer text' };
const PROMPT = 'How many lines does src/parse.js have?';

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 3,
    record: () => ({ id: 'stub' }),
    ...extra,
  };
}

function scriptChat(replies) {
  let i = 0;
  const msgs = [];
  const chat = async (payload) => {
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    msgs.push((payload?.messages || []).map((m) => ({ role: m.role, content: m.content })));
    if (reply && reply.available === false) return { ...reply };
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.msgs = msgs;
  chat.calls = () => i;
  return chat;
}

const exec = async (name, args) => ({ ok: true, name, result: { lines: 12, path: args.path } });
const replyOf = (out) => String((out && (out.reply || (out.data && out.data.reply))) || '');

test('R1: an empty reply after a successful tool is retried once and the turn answers', async () => {
  const chat = scriptChat([toolCall('fs_read', { path: 'src/parse.js' }), EMPTY, PROSE]);
  const out = await residentTurn(PROMPT, opts({ chat, invoke: exec }));
  assert.equal(chat.calls(), 3, 'one tool call, one recovery retry, one answer');
  assert.equal(out.data.failure, null, 'the turn answers');
  assert.match(replyOf(out), /12 lines/);
});

test('R2: a second empty reply is TERMINAL_EMPTY, never a blank success', async () => {
  const chat = scriptChat([toolCall('fs_read', { path: 'src/parse.js' }), EMPTY, EMPTY]);
  const out = await residentTurn(PROMPT, opts({ chat, invoke: exec }));
  assert.equal(chat.calls(), 3, 'exactly one recovery retry');
  assert.equal(out.data.failure && out.data.failure.kind, 'TERMINAL_EMPTY');
  assert.ok(replyOf(out).trim().length > 0, 'the reply is never blank');
  assert.match(replyOf(out), /empty reply/i);
});

test('R3: an empty reply with no tool work is NOT retried', async () => {
  const chat = scriptChat([EMPTY, PROSE]);
  const out = await residentTurn('Say hello.', opts({ chat, invoke: exec }));
  assert.equal(chat.calls(), 1, 'no recovery retry without tool work');
  assert.equal(out.data.failure && out.data.failure.kind, 'TERMINAL_EMPTY');
});

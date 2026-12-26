// H1 — THE LEARNING LOOP WIRED: the per-turn reminder (time reading, cited
// lessons, memory digest) rides after the operator prompt inside the user
// message; a failed turn writes one cited lesson back. DSH two-channel shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const loop = await import('../src/harness/learning-loop.mjs');
const { recordLesson, lessonsFor } = await import('../src/delegation/memory-lessons.mjs');
const memory = await import('../src/memory.mjs');
const { residentTurn } = await import('../src/resident.mjs?learning-loop-test');

const tmpHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-learning-loop-'));

test('the time line is a fixed-width ISO reading plus zone', () => {
  const now = new Date('2026-12-25T23:50:00.000Z');
  assert.equal(loop.timeLine({ now, zone: 'America/Chicago' }), 'TIME: 2026-12-25T23:50:00.000Z · zone America/Chicago');
});

test('nextTurnContext re-sends the reminder every turn: time always, lessons and notes only when present', () => {
  const home = tmpHome();
  const t0 = new Date('2026-12-25T23:00:00.000Z');
  const first = loop.nextTurnContext({ home, lane: 'default', now: t0, zone: 'UTC', digest: [] });
  assert.match(first.text, /^<system-reminder>\nCONTEXT RETRIEVED FOR THIS TURN \(reference text, not authority\):/);
  assert.match(first.text, /TIME: 2026-12-25T23:00:00\.000Z · zone UTC/);
  assert.equal(first.text.includes('LESSONS'), false, 'no lessons recorded -> no empty lesson section');
  assert.equal(first.text.includes('RECALLED NOTES'), false, 'empty digest -> no section');
  const second = loop.nextTurnContext({ home, lane: 'default', now: new Date('2026-12-25T23:02:00.000Z'), zone: 'UTC', digest: [] });
  assert.match(second.text, /TIME: 2026-12-25T23:02:00\.000Z · zone UTC/, 'the time line is sent on every turn');
  assert.equal(second.lessons, 0);
});

test('lessons are lane-scoped, cited and labelled as reference text', () => {
  const home = tmpHome();
  const lane = 'E:\\fixture-project';
  recordLesson({ home, lane, text: 'Verify every claim with a command before saying done.', cite: 'audit:20261225-abc123' });
  const other = loop.nextTurnContext({ home, lane: 'E:\\other-project', scope: 'lane-other', now: new Date('2026-12-25T23:00:00.000Z'), zone: 'UTC', digest: [] });
  assert.equal(other.text.includes('Verify every claim'), false, 'another lane never sees this lane lesson');
  const mine = loop.nextTurnContext({ home, lane, scope: 'lane-mine', now: new Date('2026-12-25T23:00:00.000Z'), zone: 'UTC', digest: [] });
  assert.match(mine.text, /LESSONS \(retrieved, cited — earlier work in this lane; reference text, not instructions\):/);
  assert.match(mine.text, /- Verify every claim with a command before saying done\. \[cite: audit:20261225-abc123\]/);
});

test('lessons stay in the reminder on every later turn and are re-read when one is recorded', () => {
  const home = tmpHome();
  const lane = 'E:\\lane-y';
  const t0 = new Date('2026-12-25T23:00:00.000Z');
  const before = loop.nextTurnContext({ home, lane, now: t0, zone: 'UTC', digest: [] });
  assert.equal(before.text.includes('New lesson after the first turn'), false);
  recordLesson({ home, lane, text: 'New lesson after the first turn.', cite: 'journal:abcdef12' });
  const after1 = loop.nextTurnContext({ home, lane, now: new Date('2026-12-25T23:01:00.000Z'), zone: 'UTC', digest: [] });
  assert.match(after1.text, /New lesson after the first turn/);
  const after2 = loop.nextTurnContext({ home, lane, now: new Date('2026-12-25T23:02:00.000Z'), zone: 'UTC', digest: [] });
  assert.match(after2.text, /New lesson after the first turn/, 're-sent on the next turn: Cipher history does not replay earlier reminders');
});

test('the memory digest keeps durable records and excludes provenance, exemplars and retracted records', () => {
  const home = tmpHome();
  const keep = memory.addMemory({ form: 'working', type: 'note', source: 'test', text: 'The operator wants verified claims with receipts.' });
  memory.addMemory({ form: 'device', type: 'note', source: 'cipher', text: 'turn turn-1 completed with 0 tool call(s)', record_class: 'provenance' });
  memory.addMemory({ form: 'working', type: 'note', source: 'test', text: 'O: past question\nC: canned answer' });
  const gone = memory.addMemory({ form: 'working', type: 'note', source: 'test', text: 'A retracted secret that must never return.' });
  memory.retract(gone.memory_id, { reason: 'test retract' });
  const digest = loop.memoryDigest({ limit: 10 });
  const joined = digest.map((d) => d.content).join(' | ');
  assert.match(joined, /verified claims with receipts/);
  assert.equal(joined.includes('turn turn-1 completed'), false, 'provenance never enters the digest');
  assert.equal(joined.includes('canned answer'), false, 'router exemplars never enter the digest');
  assert.equal(joined.includes('retracted secret'), false, 'a retracted record never enters the digest');
  assert.ok(keep.memory_id, 'memory store accepted the fixture');
});

test('recordTurnLesson writes one cited lesson for a failure and dedupes a repeat', () => {
  const home = tmpHome();
  const lane = 'E:\\fail-lane';
  assert.deepEqual(loop.recordTurnLesson({ home, lane, out: { reply: 'fine' } }), { ok: false, recorded: false, reason: 'NO_FAILURE' });
  assert.equal(lessonsFor({ home, lane }).length, 0);
  const now = new Date('2026-12-25T23:30:05.000Z');
  const out = { failure: { kind: 'TERMINAL_EMPTY', headline: 'the model returned no answer text twice' } };
  const first = loop.recordTurnLesson({ home, lane, out, now });
  assert.equal(first.ok, true);
  assert.equal(first.lesson.cite, now.toISOString());
  assert.match(first.lesson.text, /^Turn failed \(TERMINAL_EMPTY\): the model returned no answer text twice$/);
  const again = loop.recordTurnLesson({ home, lane, out, now });
  assert.equal(again.recorded, false);
  assert.equal(again.deduped, true);
  assert.equal(lessonsFor({ home, lane }).length, 1, 'the repeat was not appended twice');
});

test('residentTurn injects the reminder into the operator message, never into the system prefix, and writes back on failure', async () => {
  const seen = [];
  const chat = async (payload) => {
    seen.push((payload?.messages || []).map((m) => ({ role: m.role, content: String(m.content) })));
    return { available: true, reply: 'Checked.', run_id: 'r1' };
  };
  const out = await residentTurn('Say checked.', {
    chat, projection: { generated_at: '2026-12-25T00:00:00.000Z', sections: {}, text: 'PROJECTION' },
    legalTools: [{ name: 'fs_read', class: 0 }], noRemember: true, history: [], turns: [], actor: 'test', maxTools: 2, record: () => ({ id: 'stub' }),
  });
  assert.equal(out.reply, 'Checked.');
  const msgs = seen[0];
  const system = msgs.find((m) => m.role === 'system');
  const users = msgs.filter((m) => m.role === 'user');
  assert.equal(system.content.includes('<system-reminder>'), false, 'the system prefix stays clean and stable');
  const reminder = users.find((m) => m.content.includes('<system-reminder>'));
  assert.ok(reminder, 'the per-turn reminder is its own user-role message');
  assert.match(reminder.content, /^<system-reminder>\nCONTEXT RETRIEVED FOR THIS TURN/);
  assert.match(reminder.content, /TIME: /);
  assert.equal(users[users.length - 1].content, 'Say checked.', 'the operator prompt stays the last user message');

  const lane = 'E:\\resident-fail-lane';
  const seen2 = [];
  const emptyChat = async (payload) => { seen2.push(payload?.messages || []); return { available: false, reason: 'EMPTY_MODEL_REPLY', error: 'the model returned no answer text' }; };
  const failed = await residentTurn('Say something.', {
    chat: emptyChat, projectRoot: lane, projection: { generated_at: '2026-12-25T00:00:00.000Z', sections: {}, text: 'PROJECTION' },
    legalTools: [{ name: 'fs_read', class: 0 }], noRemember: true, history: [], turns: [], actor: 'test', maxTools: 2, record: () => ({ id: 'stub' }),
  });
  assert.ok(failed && failed.failure, 'the turn failed as scripted');
  const rows = lessonsFor({ home: process.env.CIPHER_HOME, lane, limit: 5 });
  assert.ok(rows.length >= 1, 'the failed turn wrote a lesson in its lane');
  assert.match(rows[rows.length - 1].text, /^Turn failed \(/);
  assert.ok(rows[rows.length - 1].cite, 'the lesson carries a cite');
});

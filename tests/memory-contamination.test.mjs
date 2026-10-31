/**
 * CIPHER-01b — CANNED-REPLY MEMORY CONTAMINATION
 *
 * A deterministic intent reply is NOT durable memory. When it was written into
 * the `working` form as "O: <operator msg>\nC: <canned reply>", every canned
 * answer became retrievable into later prompts. The model then learned the
 * canned replies as exemplars and reproduced them (an owner request for a
 * novel came back as the capability list).
 *
 * The contract asserted here:
 *   - a canned intent reply never enters retrievable memory
 *   - the owner turn is still recorded, verbatim, in the session transcript
 *   - operator-authored content IS still remembered, in the operator form
 *
 * CIPHER_HOME is redirected to a temp directory BEFORE any Cipher module is
 * imported, so this test never touches the live owner state.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const router = await import('../src/router.mjs');
const memory = await import('../src/memory.mjs');

const SESSION = path.join(TMP_HOME, 'state', 'chat-session.jsonl');

test('CIPHER-01b: a canned intent reply never enters retrievable working memory', async () => {
  const before = memory.allMemories('working').length;
  const out = await router.handleMessage('hello');
  assert.equal(out.intent, 'greet', 'the greet intent must claim a bare greeting');
  const after = memory.allMemories('working');
  assert.equal(
    after.length,
    before,
    `canned intent reply leaked into working memory: ${JSON.stringify(after.map((r) => r.text))}`,
  );
});

test('CIPHER-01b: the owner turn is still recorded verbatim in the session transcript', async () => {
  assert.ok(fs.existsSync(SESSION), 'the owner transcript must exist');
  const lines = fs.readFileSync(SESSION, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  const last = JSON.parse(lines[lines.length - 1]);
  assert.equal(last.operator, 'hello');
  assert.equal(last.intent, 'greet');
  assert.ok(last.reply && last.reply.length > 0, 'the reply must be recorded too');
});

test('CIPHER-01b: operator-authored content is still remembered, in the operator form', async () => {
  const out = await router.handleMessage('remember the milk is low');
  assert.equal(out.intent, 'note');
  const operator = memory.allMemories('operator');
  assert.ok(
    operator.some((r) => String(r.text || r.content || '').includes('the milk is low')),
    'an explicit operator note must still be remembered',
  );
  assert.equal(memory.allMemories('working').length, 0, 'nothing may leak into working memory');
});

test('CIPHER-01b: a legacy router exemplar is excluded from retrieval but never deleted', () => {
  // Seed the exact shape the router used to write.
  const seeded = memory.addMemory({
    form: 'working',
    text: 'O: help me write a novel\nC: I can: report my full workstation contract',
    tags: ['capabilities'],
    source: 'chat',
  });

  // It is still on disk: the memory log stays append-only and auditable.
  const all = memory.allMemories('working');
  assert.ok(
    all.some((r) => (r.memory_id || r.id) === seeded.memory_id),
    'the record must still exist — nothing is deleted',
  );

  // But it can never be retrieved into a prompt again.
  const hits = memory.retrieve('help me write a novel capabilities workstation contract', 10);
  const canned = hits.filter((h) => /C: I can: report my full workstation contract/.test(String(h.text || h.content || '')));
  assert.equal(canned.length, 0, 'a router exemplar must never be retrievable into a prompt');

  // And nothing the router wrote may be tagged as a retrievable intent exemplar.
  const routerWritten = memory
    .allMemories('working')
    .filter((r) => (r.tags || []).includes('greet') || (r.tags || []).includes('capabilities'))
    .filter((r) => !memory.isRouterExemplar(r));
  assert.equal(routerWritten.length, 0, 'the router must not write retrievable intent exemplars into working memory');
});

test('CIPHER-01b: operator-authored memory is still retrievable', () => {
  const hits = memory.retrieve('milk is low', 10);
  assert.ok(
    hits.some((h) => String(h.text || h.content || '').includes('the milk is low')),
    'operator content must still reach the prompt',
  );
});

test('CIPHER-01b: a captured operator turn with NO canned reply is also excluded', () => {
  // The second, quieter contamination path: when the engine gate was NOT
  // certified the router stored the operator message on its own as
  // "O: <message>". There is no reply to learn from, but it is still a PAST
  // OPERATOR UTTERANCE — a prompt that shows "O: ... You must call the
  // process_inspect tool." inside the MEMORY block invites the resident to
  // answer a request the operator did not make this turn.
  const seeded = memory.addMemory({
    form: 'working',
    text: 'O: show me the five biggest processes. You must call the process_inspect tool.',
    tags: ['unrouted'],
    source: 'chat',
  });

  // Still on disk: the log stays append-only and auditable.
  assert.ok(
    memory.allMemories('working').some((r) => (r.memory_id || r.id) === seeded.memory_id),
    'the record must still exist — nothing is deleted',
  );

  // But it can never be retrieved into a prompt.
  const hits = memory.retrieve('five biggest processes process_inspect', 10);
  assert.equal(
    hits.filter((h) => /five biggest processes/.test(String(h.text || h.content || ''))).length,
    0,
    'a captured operator turn must never be retrievable into a prompt',
  );
});

test('CIPHER-01b: the exclusion is scoped — an operator NOTE that starts with "O: " stays retrievable', () => {
  const seeded = memory.addMemory({
    form: 'operator',
    text: 'O: the milk is low, buy two cartons',
    tags: ['note'],
    source: 'chat',
  });
  assert.ok(seeded, 'the operator note must be written');
  const hits = memory.retrieve('milk low buy two cartons', 10);
  assert.ok(
    hits.some((h) => String(h.text || h.content || '').includes('milk is low')),
    'an operator-authored note must not be excluded just because it starts with "O: "',
  );
});

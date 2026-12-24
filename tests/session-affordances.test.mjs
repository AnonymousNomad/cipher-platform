// Steer versus Queue, Side Chat, manual Compact, and Fork.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  DELIVERY,
  createSession,
  startTurn,
  closeTurn,
  sendMessage,
  sideChat,
  manualCompact,
  forkSession,
  transcriptDigest,
} = await import('../src/harness/session-affordances.mjs');

const dirs = [];
function archiveDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-affordance-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

function session() {
  return createSession({
    id: 's1',
    items: [
      { id: 'p', kind: 'prefix', text: 'SYSTEM' },
      { id: 'u1', kind: 'user', text: 'first question' },
      { id: 'a1', kind: 'assistant', text: 'first answer' },
    ],
  });
}

test('a message while idle is delivered immediately', () => {
  const s = session();
  const r = sendMessage(s, { text: 'second question' });
  assert.equal(r.delivery, DELIVERY.IMMEDIATE);
  assert.equal(s.items[s.items.length - 1].text, 'second question');
});

test('while a turn is live the delivery mode must be chosen, not defaulted', () => {
  const s = session();
  startTurn(s);
  const r = sendMessage(s, { text: 'no mode given' });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE');
  assert.equal(s.queue.length, 0, 'nothing was queued by accident');
  assert.equal(s.steers.length, 0, 'and nothing was steered by accident');
});

test('a steer reaches the running turn and is never dropped', () => {
  const s = session();
  startTurn(s);
  const r = sendMessage(s, { text: 'actually, do it the other way', mode: DELIVERY.STEER });
  assert.equal(r.delivery, DELIVERY.STEER);
  assert.equal(s.steers.length, 1);
  assert.equal(s.steers[0].text, 'actually, do it the other way');
  assert.equal(s.queue.length, 0);
});

test('a queued message waits, and is delivered only after the turn closes', () => {
  const s = session();
  startTurn(s);
  const r = sendMessage(s, { text: 'later question', mode: DELIVERY.QUEUED });
  assert.equal(r.delivery, DELIVERY.QUEUED);
  assert.equal(s.queue.length, 1);
  assert.equal(s.items.some((i) => i.text === 'later question'), false, 'never delivered early');

  const closed = closeTurn(s, { outcome: 'ok' });
  assert.equal(closed.delivered.length, 1);
  assert.equal(s.items.some((i) => i.text === 'later question'), true);
  assert.equal(s.queue.length, 0);
});

test('queued messages keep their order', () => {
  const s = session();
  startTurn(s);
  sendMessage(s, { text: 'one', mode: DELIVERY.QUEUED, id: 'q1' });
  sendMessage(s, { text: 'two', mode: DELIVERY.QUEUED, id: 'q2' });
  closeTurn(s);
  const delivered = s.items.filter((i) => i.delivered_after_turn).map((i) => i.text);
  assert.deepEqual(delivered, ['one', 'two']);
});

test('a side chat does not move the main transcript', () => {
  const s = session();
  const before = transcriptDigest(s.items);
  const r = sideChat(s, { text: 'a quiet aside' });
  assert.equal(r.main_unchanged, true);
  assert.equal(r.main_digest_before, before);
  assert.equal(r.main_digest_after, before);
  assert.equal(r.side.items[0].text, 'a quiet aside');
  assert.equal(r.side.parent, 's1');
  assert.notEqual(r.side.id, s.id);
});

test('manual compact is refused while a turn is live', () => {
  const s = session();
  startTurn(s);
  const r = manualCompact(s, { archiveDir: archiveDir() });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'COMPACT_REFUSED_WHILE_A_TURN_IS_LIVE');
  assert.equal(s.checkpoint, null, 'no checkpoint is written for a refused compaction');
});

test('manual compact records a checkpoint and a receipt', () => {
  const s = session();
  const big = 'x'.repeat(300 * 1024);
  s.items.push({ id: 't1', round: 1, kind: 'tool_output', text: big });
  for (let round = 2; round <= 7; round += 1) s.items.push({ id: 't' + round, round, kind: 'tool_output', text: 'small' });

  const r = manualCompact(s, { archiveDir: archiveDir() });
  assert.equal(r.ok, true);
  assert.equal(r.archived.length, 1, 'the old oversized output was archived');
  assert.equal(r.prefix_unchanged, true);
  assert.ok(r.checkpoint.id.startsWith('ckpt-'));
  assert.equal(s.checkpoint.id, r.checkpoint.id);
  assert.equal(s.receipts.some((x) => x.kind === 'MANUAL_COMPACT'), true);
});

test('a fork starts from the parent and leaves the parent byte-identical', () => {
  const s = session();
  const before = transcriptDigest(s.items);
  const r = forkSession(s, { at: 'u1' });
  assert.equal(r.parent_unchanged, true);
  assert.equal(r.parent_digest_before, before);
  assert.equal(r.parent_digest_after, before);
  assert.equal(r.child.items.length, 2, 'the child has the prefix and the first question only');
  assert.notEqual(r.child.id, s.id);

  // WS-2 item 10 (owner decision 2026-12-23): a fork is a SNAPSHOT until a
  // continuation path exists. Sending to it is refused and nothing moves.
  assert.equal(r.snapshot, true);
  assert.equal(r.continuable, false);
  assert.match(String(r.label), /snapshot/i);
  assert.equal(r.child.snapshot, true);
  assert.equal(r.child.continuable, false);
  const itemCount = r.child.items.length;
  const refused = sendMessage(r.child, { text: 'only in the child' });
  assert.equal(refused.ok, false, 'a snapshot fork cannot be continued');
  assert.equal(refused.reason, 'SNAPSHOT_NOT_CONTINUABLE');
  assert.equal(r.child.items.length, itemCount, 'the snapshot is unchanged');
  assert.equal(s.items.some((i) => i.text === 'only in the child'), false, 'the parent never sees the child turn');
});

test('a session refuses to exist without an identity', () => {
  assert.throws(() => createSession({}), /SESSION_ID_REQUIRED/);
  assert.throws(() => sendMessage(session(), { text: '' }), /MESSAGE_TEXT_REQUIRED/);
});

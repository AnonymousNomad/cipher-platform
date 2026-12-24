import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-affordance-persistence-'));
process.env.CIPHER_HOME = home;
const affordances = await import('../src/harness/conversation-affordances.mjs');
const { appendChatTurn } = await import('../src/session.mjs');
const moduleUrl = new URL('../src/harness/conversation-affordances.mjs', import.meta.url).href;
function freshState(extra = '') {
  const source = "import { affordanceState, beginTurn, takePendingSteers } from '" + moduleUrl + "'; const before = affordanceState(); const token = beginTurn().token; const taken = takePendingSteers(token); console.log(JSON.stringify({ before, taken }));" + extra;
  const r = spawnSync(process.execPath, ['-e', source], { encoding: 'utf8', env: { ...process.env, CIPHER_HOME: home }, timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

// WS-2 item 10: Side Chat runs a real model turn, so the test awaits it and
// supplies the caller-supplied model seam. The side conversation is what must
// survive the interrupt.
const SIDE_PROJECTION = { generated_at: '2026-12-23T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
function sideOptions() {
  return {
    projection: SIDE_PROJECTION,
    actor: 'test',
    maxTools: 1,
    record: () => ({ id: 'stub' }),
    chat: async () => ({ available: true, reply: 'the interrupted aside reply', usage: { prompt_tokens: 4, completion_tokens: 3 } }),
  };
}

test('an interrupted queue and steer are dropped and recorded, never inherited', async () => {
  affordances.resetAffordanceSession();
  await affordances.sideChatFor({ text: 'child that must survive the interrupt', ...sideOptions() });
  affordances.forkFor({ id: 'main-fork-interrupted' });
  affordances.beginTurn();
  affordances.deliverForTurn({ text: 'queued before interruption', mode: affordances.DELIVERY.QUEUED });
  affordances.deliverForTurn({ text: 'steer before interruption', mode: affordances.DELIVERY.STEER });
  const expected = affordances.affordanceState();
  const restored = freshState();
  assert.equal(restored.before.live, false);
  assert.equal(restored.before.queued, 0);
  assert.equal(restored.before.steers_pending, 0);
  assert.equal(restored.taken.length, 0);
  const receipt = restored.before.receipts.find((r) => r.kind === 'INTERRUPTED_STATE_DROPPED');
  assert.deepEqual(receipt, { kind: 'INTERRUPTED_STATE_DROPPED', queued: 1, steers: 1 });
  assert.equal(restored.before.side_chats.length, 1, 'the side chat survives the interrupted restore');
  assert.equal(restored.before.forks.length, 1, 'the fork survives the interrupted restore');
  assert.equal(restored.before.side_chats[0].transcript_sha256, expected.side_chats[0].transcript_sha256);
  assert.equal(restored.before.forks[0].transcript_sha256, expected.forks[0].transcript_sha256);
});

test('a 100-item fork restores with identical count and digest, without truncation', () => {
  affordances.resetAffordanceSession();
  for (let i = 0; i < 50; i++) appendChatTurn({ operator: 'question ' + i, reply: 'answer ' + i });
  const fork = affordances.forkFor({ id: 'main-fork-100' });
  assert.equal(fork.child.items.length, 100);
  const restored = freshState();
  assert.equal(restored.before.forks.length, 1);
  assert.equal(restored.before.forks[0].items, 100);
  assert.equal(restored.before.forks[0].transcript_sha256, restored.before.transcript_sha256);
});

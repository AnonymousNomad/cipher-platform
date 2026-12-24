// AN UNREAD STEER CANNOT LEAK INTO THE NEXT TURN.
//
// A steer that arrives after the turn's last model call was never read by the
// model. When the turn ends it is recorded as an explicit NOT_SEEN receipt and
// cleared, so the next turn receives none of it. A steer that WAS read during
// its turn keeps working exactly as before.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-steer-not-seen-'));
process.env.CIPHER_HOME = home;

const unit = await import('../src/harness/session-affordances.mjs');
const affordances = await import('../src/harness/conversation-affordances.mjs');
const { DELIVERY } = affordances;

test('unit: closeTurn records an unread steer as STEER_NOT_SEEN and clears it', () => {
  const s = unit.createSession({ id: 's1', items: [] });
  unit.startTurn(s);
  unit.sendMessage(s, { text: 'too late to be read', mode: DELIVERY.STEER, id: 'steer-late' });
  assert.equal(s.steers.length, 1);
  const closed = unit.closeTurn(s, { outcome: 'ok' });
  assert.equal(s.steers.length, 0, 'the unread steer must be cleared');
  assert.deepEqual(closed.not_seen.map((x) => x.id), ['steer-late']);
  const receipt = s.receipts.find((r) => r.kind === 'STEER_NOT_SEEN');
  assert.ok(receipt, 'a NOT_SEEN receipt must be recorded');
  assert.equal(receipt.id, 'steer-late');
  assert.equal(receipt.text, 'too late to be read');
  const closedReceipt = s.receipts.find((r) => r.kind === 'TURN_CLOSED');
  assert.equal(closedReceipt.steers_not_seen, 1);
  assert.equal(s.items.some((i) => i.text === 'too late to be read'), false, 'a not-seen steer never enters the transcript');
});

test('wired: an unread steer is NOT_SEEN at turn end and absent from the next turn', () => {
  affordances.resetAffordanceSession();
  const first = affordances.beginTurn().token;
  affordances.deliverForTurn({ text: 'arrived after the last model call', mode: DELIVERY.STEER });
  const closed = affordances.endTurn({ outcome: 'ok', token: first });
  assert.equal(closed.ok, true);
  assert.equal(closed.delivered.length, 0);
  assert.equal(closed.steers_not_seen.length, 1, 'endTurn reports the not-seen steer');
  assert.match(closed.steers_not_seen[0].text, /after the last model call/);
  assert.equal(affordances.pendingSteers().length, 0, 'the unread steer is cleared, not pending');
  const state = affordances.affordanceState();
  assert.equal(state.steers_pending, 0);
  const receipt = state.receipts.find((r) => r.kind === 'STEER_NOT_SEEN');
  assert.ok(receipt, 'the NOT_SEEN receipt is visible with the turn receipts');
  assert.match(receipt.text, /after the last model call/);

  // The next turn sees none of it.
  const second = affordances.beginTurn().token;
  assert.equal(affordances.takePendingSteers(second).length, 0, 'the next turn must not receive an unread steer');
  const closedSecond = affordances.endTurn({ outcome: 'ok', token: second });
  assert.equal(closedSecond.steers_not_seen.length, 0);
});

test('wired: a steer that WAS read keeps working and is not marked NOT_SEEN', () => {
  affordances.resetAffordanceSession();
  const token = affordances.beginTurn().token;
  affordances.deliverForTurn({ text: 'read by the running turn', mode: DELIVERY.STEER });
  const taken = affordances.takePendingSteers(token);
  assert.equal(taken.length, 1);
  const closed = affordances.endTurn({ outcome: 'ok', token });
  assert.equal(closed.steers_not_seen.length, 0);
  assert.equal(affordances.affordanceState().receipts.some((r) => r.kind === 'STEER_NOT_SEEN'), false);
});

test('persisted: a fresh process sees no leftover steer from a closed turn', () => {
  affordances.resetAffordanceSession();
  const token = affordances.beginTurn().token;
  affordances.deliverForTurn({ text: 'must not survive the process', mode: DELIVERY.STEER });
  affordances.endTurn({ outcome: 'ok', token });
  const moduleUrl = new URL('../src/harness/conversation-affordances.mjs', import.meta.url).href;
  const source = [
    "import { affordanceState, beginTurn, takePendingSteers } from '" + moduleUrl + "';",
    'const before = affordanceState();',
    'const token = beginTurn().token;',
    'const taken = takePendingSteers(token);',
    'console.log(JSON.stringify({ before, taken }));',
  ].join(' ');
  const r = spawnSync(process.execPath, ['-e', source], { encoding: 'utf8', env: { ...process.env, CIPHER_HOME: home }, timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.before.steers_pending, 0);
  assert.equal(out.taken.length, 0);
  assert.ok(out.before.receipts.some((x) => x.kind === 'STEER_NOT_SEEN' && /must not survive the process/.test(x.text)));
});

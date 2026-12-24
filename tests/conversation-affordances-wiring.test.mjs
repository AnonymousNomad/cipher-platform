// THE CONVERSATION AFFORDANCES, WIRED.
//
// The unit in src/harness/session-affordances.mjs was verified and nothing
// called it. These tests pin the WIRING: that the delivery mode is required
// while a turn is live, that a queued message waits for the turn to close, that
// a steer is taken by the running turn, and that a side chat and a fork leave
// the main transcript byte-identical.
//
// No model is needed: the affordances act on the conversation, not on the
// engine.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-affordances-'));
process.env.CIPHER_HOME = home;

const affordances = await import('../src/harness/conversation-affordances.mjs');
const { DELIVERY } = affordances;

function reset() {
  affordances.resetAffordanceSession();
}

// WS-2 item 10: Side Chat now runs a real model turn through the governed
// seam. Tests supply the module's caller-supplied model seam (`chat`) so no
// engine is needed; the projection keeps the resident off live state.
const SIDE_PROJECTION = { generated_at: '2026-12-23T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
function sideOptions(extra = {}) {
  return {
    projection: SIDE_PROJECTION,
    actor: 'test',
    maxTools: 1,
    record: () => ({ id: 'stub' }),
    chat: async () => ({ available: true, reply: 'the quiet reply', usage: { prompt_tokens: 4, completion_tokens: 3 } }),
    ...extra,
  };
}

test('with no turn live a message is delivered immediately', () => {
  reset();
  const r = affordances.deliverForTurn({ text: 'first question' });
  assert.equal(r.ok, true);
  assert.equal(r.delivery, DELIVERY.IMMEDIATE);
  assert.ok(r.id);
});

test('while a turn is live the delivery mode is REQUIRED, and the platform does not guess', () => {
  reset();
  affordances.beginTurn();
  const refused = affordances.deliverForTurn({ text: 'no mode given' });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE');
  affordances.endTurn({ outcome: 'ok' });
});

test('a queued message is NOT delivered before the turn closes, and is delivered after it', () => {
  reset();
  affordances.beginTurn();
  const queued = affordances.deliverForTurn({ text: 'later question', mode: DELIVERY.QUEUED });
  assert.equal(queued.ok, true);
  assert.equal(queued.delivery, DELIVERY.QUEUED);
  // While the turn is live it is still queued.
  assert.equal(affordanceQueued(), 1);
  const closed = affordances.endTurn({ outcome: 'ok' });
  assert.equal(closed.ok, true);
  assert.equal(closed.delivered.length, 1);
  assert.equal(closed.delivered[0].text, 'later question');
  assert.equal(affordanceQueued(), 0);
});

test('a steer is taken by the running turn, and it is delivered exactly once', () => {
  reset();
  const token = affordances.beginTurn().token;
  const steered = affordances.deliverForTurn({ text: 'actually, do it the other way', mode: DELIVERY.STEER });
  assert.equal(steered.ok, true);
  assert.equal(steered.delivery, DELIVERY.STEER);
  // ONLY THE OWNING TURN TAKES IT: the token is the proof of ownership.
  assert.equal(affordances.takePendingSteers(null).length, 0, 'a turn with no token must not take the steer');
  assert.equal(affordances.takePendingSteers('someone-elses-token').length, 0, 'a foreign turn must not take the steer');
  const taken = affordances.takePendingSteers(token);
  assert.equal(taken.length, 1);
  assert.match(taken[0].text, /other way/);
  // A second read finds nothing: the steer was not delivered twice.
  assert.equal(affordances.takePendingSteers(token).length, 0);
  affordances.endTurn({ outcome: 'ok', token });
});

test('a steer that the turn never read is reported as NOT SEEN, not as delivered', () => {
  reset();
  affordances.beginTurn();
  affordances.deliverForTurn({ text: 'too late to be read', mode: DELIVERY.STEER });
  // The turn ends without another model call.
  const closed = affordances.endTurn({ outcome: 'ok' });
  // It is DROPPED from the pending set and recorded NOT_SEEN: an unread steer
  // must never leak into the next turn.
  assert.equal(affordances.pendingSteers().length, 0);
  assert.equal(closed.steers_not_seen.length, 1);
  assert.ok(affordances.affordanceState().receipts.some((r) => r.kind === 'STEER_NOT_SEEN'));
  // The next turn sees none of it.
  const next = affordances.beginTurn().token;
  assert.equal(affordances.takePendingSteers(next).length, 0);
  affordances.endTurn({ outcome: 'ok', token: next });
});

test('a side chat runs a model turn and does not touch the main transcript', async () => {
  reset();
  const before = affordances.affordanceState().transcript_sha256;
  const r = await affordances.sideChatFor({ text: 'a quiet aside', ...sideOptions() });
  assert.equal(r.main_unchanged, true);
  assert.equal(r.side.parent, 'main');
  // WS-2 item 10: the side transcript records the operator message AND the
  // model reply, instead of one user item with no conversation.
  assert.equal(r.reply, 'the quiet reply');
  assert.equal(r.side.items.length, 2);
  assert.equal(affordances.affordanceState().transcript_sha256, before);
});

test('a fork leaves the parent byte-identical and gives the child its own items', () => {
  reset();
  const before = affordances.affordanceState().transcript_sha256;
  const r = affordances.forkFor({});
  assert.equal(r.parent_unchanged, true);
  assert.ok(r.child.id.startsWith('main-fork-'));
  assert.equal(affordances.affordanceState().transcript_sha256, before);
});

test('side chats and forks survive a fresh process with no live turn resurrected', async () => {
  reset();
  await affordances.sideChatFor({ text: 'the aside survives', ...sideOptions() });
  affordances.forkFor({ id: 'main-fork-proof' });
  const compacted = affordances.compactFor({ requestedBy: 'operator' });
  assert.equal(compacted.ok, true);
  const moduleUrl = new URL('../src/harness/conversation-affordances.mjs', import.meta.url).href;
  const source = [
    "import { affordanceState } from '" + moduleUrl + "';",
    'console.log(JSON.stringify(affordanceState()));',
  ].join(' ');
  const fresh = spawnSync(process.execPath, ['-e', source], { encoding: 'utf8', env: { ...process.env, CIPHER_HOME: home }, timeout: 30000 });
  assert.equal(fresh.status, 0, fresh.stderr);
  const restored = JSON.parse(fresh.stdout);
  assert.equal(restored.live, false, 'a dead process leaves no live turn');
  assert.equal(restored.side_chats.length, 1);
  assert.equal(restored.side_chats[0].parent, 'main');
  assert.equal(restored.side_chats[0].items, 2, 'the side transcript holds the question and the model reply');
  assert.equal(restored.forks.length, 1);
  assert.equal(restored.forks[0].id, 'main-fork-proof');
  assert.equal(restored.forks[0].parent, 'main');
  assert.ok(restored.checkpoint?.id?.startsWith('ckpt-main-'), 'the manual compact checkpoint also survives');
});

test('a manual compact is REFUSED while a turn is live', () => {
  reset();
  affordances.beginTurn();
  const refused = affordances.compactFor({});
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'COMPACT_REFUSED_WHILE_A_TURN_IS_LIVE');
  affordances.endTurn({ outcome: 'ok' });
});

test('a manual compact with no turn live writes a checkpoint and does not move the prefix', () => {
  reset();
  const before = affordances.affordanceState().transcript_sha256;
  const r = affordances.compactFor({ requestedBy: 'operator' });
  assert.equal(r.ok, true);
  assert.ok(r.checkpoint);
  assert.ok(r.checkpoint.id.startsWith('ckpt-main-'));
  assert.equal(r.prefix_unchanged, true);
  assert.equal(r.archived.length, 0);
  assert.equal(affordances.affordanceState().transcript_sha256, before);
});

test('the affordance state reports what the operator can act on', () => {
  reset();
  const s = affordances.affordanceState();
  assert.equal(s.schema, 'cipher-harness-conversation-affordance/1');
  assert.equal(s.live, false);
  assert.equal(s.queued, 0);
  assert.equal(s.steers_pending, 0);
  assert.equal(typeof s.transcript_sha256, 'string');
  assert.equal(s.transcript_sha256.length, 64);
  assert.deepEqual(s.delivery_modes, [DELIVERY.STEER, DELIVERY.QUEUED]);
  assert.equal(s.default_mode_when_idle, DELIVERY.IMMEDIATE);
});

test('the resident reads the pending steers between its model calls', () => {
  const source = fs.readFileSync(path.join(REPO, 'src', 'resident.mjs'), 'utf8');
  assert.match(source, /takePendingSteers\(/, 'the turn path must take the pending steers');
  assert.match(source, /takePendingSteers\(opts\?\.turnToken/, 'the turn path must pass its token, so only the owner takes the steer');
  assert.match(source, /OPERATOR STEER:/, 'a steer must enter the conversation');
});

test('a queued message is ANSWERED after the turn, not only delivered', () => {
  const source = fs.readFileSync(path.join(REPO, 'src', 'server.mjs'), 'utf8');
  assert.match(source, /A QUEUED MESSAGE IS DELIVERED, AND THEN IT IS ANSWERED/, 'the queue must run the message');
  assert.match(source, /queued_turns/, 'the queued answers must be reported on the turn');
  assert.match(source, /handleMessage\(queued\.text/, 'the queued message must run as its own turn');
});

test('the server refuses an undelivered message while a turn is live, and routes the three acts', () => {
  const source = fs.readFileSync(path.join(REPO, 'src', 'server.mjs'), 'utf8');
  assert.match(source, /deliverForTurn\(/, 'the chat route must go through the delivery decision');
  assert.match(source, /409/, 'a refused delivery must answer 409');
  assert.match(source, /\/api\/session\/side-chat/, 'the side chat route must exist');
  assert.match(source, /\/api\/session\/compact/, 'the manual compact route must exist');
  assert.match(source, /\/api\/session\/fork/, 'the fork route must exist');
});

test('the four capabilities are registered on the bus, and the three that act are class 1', () => {
  const source = fs.readFileSync(path.join(REPO, 'src', 'workstation', 'index.mjs'), 'utf8');
  for (const name of ['conversation_affordances', 'conversation_side_chat', 'conversation_compact', 'conversation_fork']) {
    assert.match(source, new RegExp(name + ':'), name + ' must be registered');
  }
  // The capability entries are single lines and their functions contain braces,
  // so the class is matched on the SAME LINE and not across the entry.
  assert.match(source, /conversation_side_chat: \{[^\n]*class: 1/, 'the side chat acts and is class 1');
  assert.match(source, /conversation_compact: \{[^\n]*class: 1/, 'the compact acts and is class 1');
  assert.match(source, /conversation_fork: \{[^\n]*class: 1/, 'the fork acts and is class 1');
  assert.match(source, /conversation_affordances: \{[^\n]*class: 0/, 'the state read is class 0');
});

function affordanceQueued() {
  return affordances.affordanceState().queued;
}

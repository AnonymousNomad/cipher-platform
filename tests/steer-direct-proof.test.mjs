// THE STEER IS PROVEN DIRECTLY, NOT INFERRED.
//
// The live probe showed a steer consumed by the running turn and the answer
// reshaped by it. A shorter answer could also be ordinary model variation, so
// this test proves the thing itself: the REQUEST THE MODEL RECEIVED carries
// the operator steer.
//
// The resident is driven with an injected chat, so no engine is needed and the
// captured messages are the evidence.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-steer-proof-'));
process.env.CIPHER_HOME = home;

const affordances = await import('../src/harness/conversation-affordances.mjs');
const { residentTurn } = await import('../src/resident.mjs');

const PROJECTION = { generated_at: '2026-10-30T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }],
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    ...extra,
  };
}

test('the request the model receives CARRIES the operator steer', async () => {
  affordances.resetAffordanceSession();
  const token = affordances.beginTurn().token;
  const steered = affordances.deliverForTurn({ text: 'answer in exactly one short sentence', mode: 'steer' });
  assert.equal(steered.ok, true);
  assert.equal(steered.delivery, 'steer');

  let captured = null;
  const out = await residentTurn('list two prime numbers', opts({
    turnToken: token,
    chat: async (request) => {
      captured = request;
      return { available: true, reply: 'Two prime numbers are 3 and 7.', usage: { prompt_tokens: 10, completion_tokens: 8 } };
    },
  }));
  affordances.endTurn({ outcome: 'ok', token });

  assert.ok(captured, 'the model call must have been captured');
  const messages = captured.messages || [];
  const steers = messages.filter((m) => String(m.content || '').startsWith('OPERATOR STEER:'));
  assert.equal(steers.length, 1, 'the steer must be in the request the model received');
  assert.match(steers[0].content, /exactly one short sentence/);
  assert.equal(out.state, 'observant');
});

test('a turn that does not own the session cannot take the steer', async () => {
  affordances.resetAffordanceSession();
  const ownerToken = affordances.beginTurn().token;
  affordances.deliverForTurn({ text: 'this steer belongs to the chat turn', mode: 'steer' });

  // A background turn, with no token, must not receive it.
  let captured = null;
  await residentTurn('a background goal turn', opts({
    chat: async (request) => {
      captured = request;
      return { available: true, reply: 'done', usage: { prompt_tokens: 5, completion_tokens: 2 } };
    },
  }));
  const backgroundSteers = (captured.messages || []).filter((m) => String(m.content || '').startsWith('OPERATOR STEER:'));
  assert.equal(backgroundSteers.length, 0, 'a background turn must not swallow the operator steer');

  // The owning turn still gets it.
  let ownerCapture = null;
  await residentTurn('the chat turn', opts({
    turnToken: ownerToken,
    chat: async (request) => {
      ownerCapture = request;
      return { available: true, reply: 'done', usage: { prompt_tokens: 5, completion_tokens: 2 } };
    },
  }));
  affordances.endTurn({ outcome: 'ok', token: ownerToken });
  const ownerSteers = (ownerCapture.messages || []).filter((m) => String(m.content || '').startsWith('OPERATOR STEER:'));
  assert.equal(ownerSteers.length, 1, 'the owning turn must still receive the steer');
});

test('a stale turn cannot close the session that came after it', () => {
  affordances.resetAffordanceSession();
  const first = affordances.beginTurn().token;
  affordances.endTurn({ outcome: 'ok', token: first });
  const second = affordances.beginTurn().token;
  const stale = affordances.endTurn({ outcome: 'ok', token: first });
  assert.equal(stale.ok, false);
  assert.equal(stale.reason, 'TURN_TOKEN_MISMATCH');
  assert.equal(affordances.affordanceState().live, true, 'the live turn must still be live');
  affordances.endTurn({ outcome: 'ok', token: second });
  assert.equal(affordances.affordanceState().live, false);
});

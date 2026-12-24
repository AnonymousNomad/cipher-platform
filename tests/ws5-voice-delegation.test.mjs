// WS-5 item 3 — a spoken turn cannot reach the cloud.
// With CIPHER_DELEGATION_MODE=D1/ASK a work-like utterance must still not call
// the delegation reviewer from the voice path: the voice turn passes delegation
// OFF explicitly. The chat/default delegation policy is unchanged.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws5-voice-delegation-'));

const turn = await import('../src/voice/turn.mjs');
const loop = await import('../src/voice/loop.mjs');
const { runWithDelegation } = await import('../src/harness/delegation-turn.mjs');
const { chatModeContext } = await import('../src/chat-mode.mjs');

function withDelegationEnv(value, fn) {
  const prev = process.env.CIPHER_DELEGATION_MODE;
  if (value === undefined) delete process.env.CIPHER_DELEGATION_MODE;
  else process.env.CIPHER_DELEGATION_MODE = value;
  return Promise.resolve().then(fn).finally(() => {
    if (prev === undefined) delete process.env.CIPHER_DELEGATION_MODE;
    else process.env.CIPHER_DELEGATION_MODE = prev;
  });
}

test('with CIPHER_DELEGATION_MODE=D1/ASK a spoken turn passes delegation OFF and never calls the reviewer', async () => {
  await withDelegationEnv('D1', async () => {
    loop.resetSession();
    let seenCtx = null;
    let reviewerCalls = 0;
    const reviewer = async () => { reviewerCalls++; return { verdict: 'reviewed', model: 'stub-reviewer' }; };
    const handleMessage = async (text, ctx) => {
      seenCtx = ctx ?? null;
      // Emulate the router's delegation point: relevance is set for a
      // work-like utterance and the mode comes from the turn context/env.
      return runWithDelegation({
        raw: text,
        ctx: { ...(ctx || {}), delegationRelevant: true, delegationReviewer: reviewer },
        run: async () => ({ ok: true, reply: 'answered: ' + text }),
      });
    };
    const receipt = await turn.spokenTurn({
      text: 'run terminal_execute to list the files in the workspace',
      speak: false,
      handleMessage,
    });
    assert.equal(receipt.ok, true, JSON.stringify(receipt));
    assert.ok(seenCtx && seenCtx.delegationMode === 'OFF', 'the voice turn must pass delegationMode OFF explicitly');
    assert.equal(reviewerCalls, 0, 'a spoken turn must not call the cloud reviewer');
  });
});

test('the delegation default for a normal chat turn is unchanged: unset env means OFF and no reviewer', async () => {
  await withDelegationEnv(undefined, async () => {
    let reviewerCalls = 0;
    const reviewer = async () => { reviewerCalls++; return { verdict: 'reviewed', model: 'stub-reviewer' }; };
    const out = await runWithDelegation({
      raw: 'run terminal_execute to list the files in the workspace',
      ctx: { delegationRelevant: true, delegationReviewer: reviewer },
      run: async () => ({ ok: true, reply: 'done' }),
    });
    assert.equal(out.ok, true);
    assert.equal(reviewerCalls, 0);
    assert.equal(out.delegation, undefined, 'with delegation OFF the turn returns without a delegation record');
  });
});

test('control: with env D1 and no explicit OFF the reviewer IS called, so the guard is what prevents egress', async () => {
  await withDelegationEnv('D1', async () => {
    let reviewerCalls = 0;
    const reviewer = async () => { reviewerCalls++; return { verdict: 'reviewed', model: 'stub-reviewer' }; };
    const out = await runWithDelegation({
      raw: 'run terminal_execute to list the files in the workspace',
      ctx: { delegationRelevant: true, delegationReviewer: reviewer },
      run: async () => ({ ok: true, reply: 'done' }),
    });
    assert.equal(out.ok, true);
    assert.ok(reviewerCalls >= 1, 'the control proves D1/ASK would consult the reviewer without the explicit OFF');
    assert.equal(out.delegation.mode, 'ASK');
  });
});

test('the chat mode context preserves an explicit delegationMode on the way to the router delegation point', () => {
  const built = chatModeContext({ delegationMode: 'OFF' }, 'build');
  assert.equal(built.delegationMode, 'OFF');
});

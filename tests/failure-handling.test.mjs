/**
 * CIPHER-02 — FAILURE PROVENANCE
 *
 * A failure must say WHICH stage failed, what was actually observed, and what
 * to do next. Two different failures must never read identically, and a failure
 * must never be dressed up as a success.
 *
 * The resident is driven with an injected `chat` / `invoke`, so every failure
 * path is exercised without a live model and without touching owner state.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { residentTurn, failureKind } from '../src/resident.mjs';

const LEGAL = [{ name: 'fs_read', class: 0 }];
const PROJECTION = { generated_at: '2026-10-30T00:00:00.000Z', sections: {}, text: 'PROJECTION' };

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    // Stub the evidence recorder: an offline test must not append to the
    // owner's evidence ledger.
    record: () => ({ id: 'stub' }),
    ...extra,
  };
}

const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });
const okExec = async () => ({ ok: true, result: { text: 'hello' } });

test('CIPHER-02: an unreachable certified engine is reported as ENGINE_UNAVAILABLE', async () => {
  const out = await residentTurn('summarize the repository', opts({
    chat: async () => ({ available: false, reason: 'MODEL_NOT_LOADED', error: 'model not loaded' }),
  }));
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'ENGINE_UNAVAILABLE');
  assert.match(out.reply, /MODEL_NOT_LOADED/, 'the real engine reason must survive into the reply');
  assert.equal(out.data.failure.kind, 'ENGINE_UNAVAILABLE');
  assert.ok(Array.isArray(out.data.failure.observed) && out.data.failure.observed.length > 0);
});

// MEASURED 2026-12-04: the certified resident serves one turn at a time and
// answers a concurrent turn with HTTP 503 and the code ENGINE_BUSY in ~100 ms.
// Filing that under ENGINE_UNAVAILABLE told the goal ledger the engine was
// gone when it was present and working, so the two wait states could not be
// told apart in a receipt.
test('CIPHER-02: an engine that refuses because it is BUSY is reported as ENGINE_BUSY, not as absent', async () => {
  const out = await residentTurn('summarize the repository', opts({
    chat: async () => ({ available: false, reason: 'ENGINE_BUSY', status: 503, error: 'the engine is serving another turn' }),
  }));
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'ENGINE_BUSY');
  assert.match(out.reply, /busy answering another turn/, 'the reply must say the engine is busy, not missing');
  assert.doesNotMatch(out.reply, /did not answer/, 'a busy engine must never read as an absent one');
  assert.equal(out.data.failure.kind, 'ENGINE_BUSY');
  assert.ok(Array.isArray(out.data.failure.observed) && out.data.failure.observed.length > 0);
});

test('CIPHER-02: a 503 or 429 refusal without an engine code is still BUSY', async () => {
  for (const refusal of [{ reason: 'HTTP_503' }, { reason: 'HTTP_429' }, { status: 503 }, { status: 429 }]) {
    const out = await residentTurn('summarize the repository', opts({ chat: async () => ({ available: false, ...refusal }) }));
    assert.equal(failureKind(out.reply), 'ENGINE_BUSY', 'refusal ' + JSON.stringify(refusal) + ' must read as busy');
  }
});

test('CIPHER-02: a 500, a refused connection and an unloaded model are still an ABSENT engine', async () => {
  for (const refusal of [{ reason: 'HTTP_500', status: 500 }, { reason: 'ECONNREFUSED' }, { reason: 'MODEL_NOT_LOADED' }]) {
    const out = await residentTurn('summarize the repository', opts({ chat: async () => ({ available: false, ...refusal }) }));
    assert.equal(failureKind(out.reply), 'ENGINE_UNAVAILABLE', 'refusal ' + JSON.stringify(refusal) + ' must stay unavailable');
  }
});

test('CIPHER-02: isEngineBusy recognises the engine\'s own busy answers and nothing else', async () => {
  const { isEngineBusy } = await import('../src/resident.mjs');
  assert.equal(isEngineBusy({ reason: 'ENGINE_BUSY' }), true);
  assert.equal(isEngineBusy({ reason: 'HTTP_503' }), true);
  assert.equal(isEngineBusy({ reason: 'HTTP_429' }), true);
  assert.equal(isEngineBusy({ status: 503 }), true);
  assert.equal(isEngineBusy({ status: 429 }), true);
  assert.equal(isEngineBusy({ reason: 'HTTP_500', status: 500 }), false);
  assert.equal(isEngineBusy({ reason: 'ECONNREFUSED' }), false);
  assert.equal(isEngineBusy({ reason: 'MODEL_NOT_LOADED' }), false);
  assert.equal(isEngineBusy(null), false);
  assert.equal(isEngineBusy(undefined), false);
});

test('CIPHER-02: an illegal tool name fails closed as TOOL_PROTOCOL_ERROR', async () => {
  let calls = 0;
  const out = await residentTurn('read the mission file', opts({
    chat: async () => {
      calls += 1;
      return { available: true, reply: toolCall('not_a_real_tool'), run_id: 'r1' };
    },
  }));
  assert.ok(calls >= 2, 'the runtime must retry the protocol before giving up');
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'TOOL_PROTOCOL_ERROR');
  assert.match(out.reply, /NO_SUCH_CAPABILITY/, 'the real rejection reason must survive into the reply');
});

test('CIPHER-02: exhausting the tool budget is reported as TOOL_CALL_LIMIT', async () => {
  const out = await residentTurn('inspect everything', opts({
    maxTools: 1,
    chat: async () => ({ available: true, reply: toolCall('fs_read', { path: 'E:/x.txt' }), run_id: 'r1' }),
    invoke: okExec,
  }));
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'TOOL_CALL_LIMIT');
  assert.match(out.reply, /fs_read/, 'the reply must name the tools that were actually used');
});

test('CIPHER-02: exhausting the turn deadline is reported as TURN_DEADLINE_EXCEEDED', async () => {
  const out = await residentTurn('do the thing', opts({
    turnTimeoutMs: 10000,
    chat: async () => {
      await new Promise((r) => setTimeout(r, 7200));
      return { available: true, reply: toolCall('fs_read', { path: 'E:/x.txt' }), run_id: 'r1' };
    },
    invoke: okExec,
  }));
  assert.equal(out.state, 'concerned');
  assert.equal(failureKind(out.reply), 'TURN_DEADLINE_EXCEEDED');
  assert.match(out.reply, /deadline/i);
  assert.match(out.reply, /model call\(s\) completed/, 'the reply must report what actually happened');
});

test('CIPHER-02: different failures never read identically', async () => {
  const engineDown = await residentTurn('x', opts({
    chat: async () => ({ available: false, reason: 'UNREACHABLE' }),
  }));
  const badTool = await residentTurn('x', opts({
    chat: async () => ({ available: true, reply: toolCall('nope'), run_id: 'r1' }),
  }));
  const limit = await residentTurn('x', opts({
    maxTools: 1,
    chat: async () => ({ available: true, reply: toolCall('fs_read', { path: 'E:/x' }), run_id: 'r1' }),
    invoke: okExec,
  }));

  const replies = [engineDown.reply, badTool.reply, limit.reply];
  assert.equal(new Set(replies).size, 3, 'three different failures must produce three different replies');

  const kinds = replies.map(failureKind);
  assert.equal(new Set(kinds).size, 3, 'three different failures must carry three different classes');
  assert.deepEqual(
    [...kinds].sort(),
    ['ENGINE_UNAVAILABLE', 'TOOL_CALL_LIMIT', 'TOOL_PROTOCOL_ERROR'],
  );
});

test('CIPHER-02: a failure reply never claims success', async () => {
  const outs = await Promise.all([
    residentTurn('x', opts({ chat: async () => ({ available: false, reason: 'UNREACHABLE' }) })),
    residentTurn('x', opts({ chat: async () => ({ available: true, reply: toolCall('nope'), run_id: 'r1' }) })),
    residentTurn('x', opts({
      maxTools: 1,
      chat: async () => ({ available: true, reply: toolCall('fs_read', { path: 'E:/x' }), run_id: 'r1' }),
      invoke: okExec,
    })),
  ]);
  for (const out of outs) {
    assert.match(out.reply, /Failure class: [A-Z_]+\./, 'every failure must name its class');
    assert.doesNotMatch(out.reply, /\bI (?:completed|succeeded|verified|finished|ran)\b/i);
    assert.doesNotMatch(out.reply, /result:\s*ok=true/i);
    assert.doesNotMatch(out.reply, /everything (?:is )?fine/i);
  }
});

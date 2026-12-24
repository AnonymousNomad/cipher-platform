// WS-2 item 8 — the per-call output ceiling.
//
// A turn's output is bounded by a ceiling computed before generation from the
// turn's prompt estimate and the window policy (outputAllowance), recorded on
// the turn receipt, and enforced at the engine. A reply the engine cut short
// at the limit (a length finish reason or a truncated stream) must end as a
// named failure that carries the ceiling and what was produced — never as a
// complete answer.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws2-output-ceiling-'));
const previous = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  CIPHER_MISSION_ROOT: process.env.CIPHER_MISSION_ROOT,
  CIPHER_PRODUCTION: process.env.CIPHER_PRODUCTION,
  CIPHER_CONTEXT_WINDOW: process.env.CIPHER_CONTEXT_WINDOW,
  COVERT_TOKEN_FILE: process.env.COVERT_TOKEN_FILE,
};
const tokenFile = path.join(home, 'engine-token');
fs.writeFileSync(tokenFile, 'synthetic-test-token-only\n', 'utf8');
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.CIPHER_PRODUCTION = '0';
process.env.COVERT_TOKEN_FILE = tokenFile;
delete process.env.CIPHER_CONTEXT_WINDOW;

const turnBudget = await import('../src/harness/turn-budget.mjs');
const { effectiveWindowPolicy } = await import('../src/harness/window-policy.mjs');
const residentModule = await import('../src/resident.mjs');
const { turnState } = await import('../src/engine/turn-state.mjs');
const { chatB5 } = await import('../src/engine/covert-client.mjs');

const { residentTurn, failureKind } = residentModule;

after(() => {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(home, { recursive: true, force: true });
});

const PROJECTION = { generated_at: '2026-12-23T00:00:00.000Z', sections: {}, text: 'PROJECTION' };

async function runTurn({ chat, maxTokens = 1024, thinking = false, window } = {}) {
  if (window === undefined) delete process.env.CIPHER_CONTEXT_WINDOW;
  else process.env.CIPHER_CONTEXT_WINDOW = String(window);
  const turnId = turnState.open({ source: 'ws2-output-ceiling-test' });
  const requests = [];
  let out;
  try {
    out = await residentTurn('Write one short paragraph about the sea.', {
      projection: PROJECTION,
      legalTools: [],
      noRemember: true,
      turns: [],
      history: [],
      actor: 'test',
      maxTools: 1,
      maxTokens,
      thinking,
      timeoutMs: 5000,
      turnTimeoutMs: 20000,
      turnId,
      chat: async (request) => {
        if (request.maxTokens === 1) {
          return { available: true, reply: 'X', usage: { prompt_tokens: 20, completion_tokens: 1 } };
        }
        requests.push(request);
        return chat(request);
      },
    });
    return { out, receipt: turnState.snapshot().ceiling, requests };
  } finally {
    turnState.close(turnId, { outcome: out?.failure ? 'fault' : 'ok' });
  }
}

function stubEngineFetch({ buffered, sse } = {}) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.endsWith('/v1/system')) {
      return new Response(JSON.stringify({
        capabilities: { streaming: true, thinking: false, thinking_streaming: false, reasoning_summary: false },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (sse !== undefined) {
      return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    return new Response(JSON.stringify(buffered), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return () => { globalThis.fetch = real; };
}

const MESSAGES = [
  { role: 'system', content: 'You are a test fixture.' },
  { role: 'user', content: 'Describe the sea in one sentence.' },
];

// ---- the ceiling helper ----------------------------------------------------

test('the ceiling helper computes the allowance, honours the floor and never exceeds the room', () => {
  assert.equal(typeof turnBudget.callOutputLimit, 'function', 'turn-budget exports the per-call ceiling helper');
  assert.ok(turnBudget.OUTPUT_FLOOR_TOKENS >= 256, 'the safe floor is at least 256 tokens');
  const policy = effectiveWindowPolicy({ maximumTokens: 8192 });

  const normal = turnBudget.callOutputLimit({ outputCeilingTokens: 1024, promptTokens: 300, windowPolicy: policy });
  assert.equal(normal.ceiling_tokens, 1024);
  assert.equal(normal.allowance_tokens, turnBudget.outputAllowance({ ceilingTokens: 1024, thinkingTokens: 0 }).allowance_tokens);
  assert.equal(normal.limit_tokens, 1024);

  // A window whose output reserve sits below the floor: the floor wins while room remains.
  const tinyReserve = turnBudget.callOutputLimit({
    outputCeilingTokens: 1024,
    promptTokens: 300,
    windowPolicy: { maximumTokens: 8192, outputReserveTokens: 64 },
  });
  assert.equal(tinyReserve.allowance_tokens, 64);
  assert.equal(tinyReserve.limit_tokens, turnBudget.OUTPUT_FLOOR_TOKENS);

  // A prompt that leaves less room than the floor: the room wins, never exceeded.
  const full = turnBudget.callOutputLimit({
    outputCeilingTokens: 1024,
    promptTokens: 8192 - 64 - 100,
    windowPolicy: policy,
  });
  assert.equal(full.remaining_room_tokens, 100);
  assert.equal(full.limit_tokens, 100);
  assert.ok(full.limit_tokens <= full.remaining_room_tokens);

  // The caller's own ceiling still bounds the request.
  const small = turnBudget.callOutputLimit({ outputCeilingTokens: 64, promptTokens: 300, windowPolicy: policy });
  assert.equal(small.limit_tokens, 64);
});

// ---- resident: computed, passed, recorded ----------------------------------

test('the allowance is computed from the turn and passed to the model call and the receipt', async () => {
  const { out, receipt, requests } = await runTurn({
    chat: async () => ({ available: true, reply: 'The sea moves in slow lines.', finish_reason: 'stop', usage: { prompt_tokens: 30, completion_tokens: 7 } }),
  });
  assert.equal(out.failure ?? null, null);
  assert.equal(requests.length, 1);
  const passed = requests[0].maxTokens;
  const ceiling = receipt?.output_allowance;
  assert.ok(ceiling, 'the receipt carries the computed ceiling record');
  assert.equal(receipt.ceiling_tokens, passed, 'the receipt ceiling is the limit the engine was given');
  assert.equal(receipt.output_limit_tokens, passed);
  assert.equal(ceiling.limit_tokens, passed);
  assert.equal(ceiling.floor_tokens, turnBudget.OUTPUT_FLOOR_TOKENS);
  assert.equal(
    ceiling.allowance_tokens,
    turnBudget.outputAllowance({ ceilingTokens: ceiling.ceiling_tokens, thinkingTokens: 0 }).allowance_tokens,
    'the allowance is the outputAllowance of the computed ceiling',
  );
  assert.equal(passed, Math.min(1024, ceiling.remaining_room_tokens, Math.max(turnBudget.OUTPUT_FLOOR_TOKENS, ceiling.allowance_tokens)));
  assert.ok(passed <= ceiling.remaining_room_tokens, 'never above the remaining room');
  assert.ok(passed <= 1024, 'never above the callers own output ceiling');
  assert.ok(passed >= turnBudget.OUTPUT_FLOOR_TOKENS, 'never below the floor when the room holds it');
});

test('a small requested window does not cut a legitimate reply below the floor', async () => {
  const { receipt, requests } = await runTurn({
    window: 256,
    maxTokens: 1024,
    chat: async () => ({ available: true, reply: 'The sea is loud.', finish_reason: 'stop', usage: { completion_tokens: 4, prompt_tokens: 20 } }),
  });
  const passed = requests[0].maxTokens;
  assert.ok(receipt.output_allowance.allowance_tokens < turnBudget.OUTPUT_FLOOR_TOKENS, 'the window allowance alone was below the floor');
  assert.ok(passed >= turnBudget.OUTPUT_FLOOR_TOKENS, 'the floor keeps a small window from truncating a legitimate reply');
  assert.ok(passed <= receipt.output_allowance.remaining_room_tokens, 'the limit never exceeds the remaining room');
});

// ---- resident: truncated reply is a named failure -------------------------

test('a reply cut by the length finish reason ends with the named failure, not an answer', async () => {
  const partial = 'The sea moves in slow lines along the shore and the';
  const { out, receipt, requests } = await runTurn({
    chat: async () => ({
      available: true,
      reply: partial,
      finish_reason: 'length',
      usage: { prompt_tokens: 30, completion_tokens: 64 },
    }),
  });
  const passed = requests[0].maxTokens;
  assert.equal(out.state, 'concerned');
  assert.equal(out.data.failure.kind, 'OUTPUT_LIMIT_REACHED');
  assert.equal(failureKind(out.reply), 'OUTPUT_LIMIT_REACHED');
  assert.equal(out.data.failure.ceiling_tokens, passed, 'the failure carries the ceiling that cut the reply');
  assert.equal(out.data.failure.produced_chars, partial.length, 'the failure carries what was produced');
  assert.equal(out.data.failure.produced_tokens, 64);
  assert.equal(out.reply.includes(partial), false, 'the truncated text is never presented as the answer');
  assert.match(out.reply, /Failure class: OUTPUT_LIMIT_REACHED\./);
  assert.equal(receipt.ceiling_tokens, passed);
  assert.equal(receipt.output_tokens, 64);
});

test('a stream that ended before its final answer chunk ends with the same named failure', async () => {
  const partial = 'half a senten';
  const { out } = await runTurn({
    chat: async () => ({
      available: true,
      reply: partial,
      stream_truncated: true,
      usage: { completion_tokens: 12 },
    }),
  });
  assert.equal(out.state, 'concerned');
  assert.equal(out.data.failure.kind, 'OUTPUT_LIMIT_REACHED');
  assert.equal(failureKind(out.reply), 'OUTPUT_LIMIT_REACHED');
  assert.equal(out.reply.includes(partial), false, 'the partial stream is never presented as the answer');
  assert.equal(out.data.failure.produced_chars, partial.length);
});

test('a normal reply under the ceiling is unchanged: an answer with no failure', async () => {
  const answer = 'The sea moves in slow lines along the shore.';
  const { out, requests } = await runTurn({
    chat: async () => ({
      available: true,
      reply: answer,
      finish_reason: 'stop',
      usage: { prompt_tokens: 30, completion_tokens: 9 },
    }),
  });
  assert.equal(out.state, 'observant');
  assert.equal(out.data.failure, null);
  assert.equal(failureKind(out.reply), null);
  assert.equal(out.reply.includes(answer), true);
  assert.equal(requests.length, 1);
});

// ---- engine client: the wire signals are surfaced --------------------------

test('the engine client reports a length finish reason and a truncated stream as truncated', async () => {
  const restoreBuffered = stubEngineFetch({
    buffered: {
      choices: [{ index: 0, message: { role: 'assistant', content: 'partial buffered' }, finish_reason: 'length' }],
      usage: { prompt_tokens: 20, completion_tokens: 64 },
    },
  });
  let buffered;
  try {
    buffered = await chatB5({ messages: MESSAGES, maxTokens: 64 });
  } finally {
    restoreBuffered();
  }
  assert.equal(buffered.available, true);
  assert.equal(buffered.finish_reason, 'length');
  assert.equal(buffered.truncated, true);

  const truncatedSse = 'data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: 'partial stream' } }] }) + '\n\n'
    + 'data: [DONE]\n\n';
  const restoreTruncated = stubEngineFetch({ sse: truncatedSse });
  let streamedTruncated;
  try {
    streamedTruncated = await chatB5({ messages: MESSAGES, maxTokens: 64, stream: true });
  } finally {
    restoreTruncated();
  }
  assert.equal(streamedTruncated.available, true);
  assert.equal(streamedTruncated.streamed, true);
  assert.equal(streamedTruncated.stream_truncated, true);
  assert.equal(streamedTruncated.truncated, true);

  const completeSse = 'data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: 'complete ' } }] }) + '\n\n'
    + 'data: ' + JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop' }], content: 'complete answer', parity: 'MATCH' }) + '\n\n'
    + 'data: [DONE]\n\n';
  const restoreComplete = stubEngineFetch({ sse: completeSse });
  let streamedComplete;
  try {
    streamedComplete = await chatB5({ messages: MESSAGES, maxTokens: 64, stream: true });
  } finally {
    restoreComplete();
  }
  assert.equal(streamedComplete.available, true);
  assert.equal(streamedComplete.reply, 'complete answer');
  assert.equal(streamedComplete.stream_truncated, false);
  assert.equal(streamedComplete.truncated, false);
  assert.equal(streamedComplete.finish_reason, 'stop');
});

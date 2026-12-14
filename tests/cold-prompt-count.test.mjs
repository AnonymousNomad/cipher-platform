import test from 'node:test';
import assert from 'assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cold-prompt-count-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_COMPACTION = 'auto';

const { residentTurn } = await import('../src/resident.mjs');
const { turnState } = await import('../src/engine/turn-state.mjs');
const { setThinking } = await import('../src/thinking.mjs');
const { writePromptCalibration, readPromptCalibration } = await import('../src/harness/prompt-estimate.mjs');
const { providerSupervisorState } = await import('../src/engine/provider.mjs');

const PROJECTION = { generated_at: '2026-12-13T00:00:00.000Z', sections: {}, text: 'PROJECTION' };

async function run({ window = '2048', count = null, real = null, thinking = false, home: isolated = null } = {}) {
  process.env.CIPHER_HOME = isolated || fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cold-prompt-count-case-'));
  setThinking(thinking);
  process.env.CIPHER_CONTEXT_WINDOW = window;
  const requests = [];
  const turnId = turnState.open({ source: 'cold-prompt-count-test' });
  let out;
  try {
    out = await residentTurn('In one short sentence, what is the capital of Portugal?', {
      projection: PROJECTION,
      legalTools: [],
      noRemember: true,
      turns: [],
      actor: 'test',
      maxTools: 1,
      maxTokens: 64,
      timeoutMs: 5000,
      turnTimeoutMs: 20000,
      turnId,
      chat: async (request) => {
        requests.push({ ...request, messages: request.messages.map((message) => ({ ...message })) });
        if (request.maxTokens === 1) {
          return count ?? {
            available: true,
            reply: 'X',
            usage: { prompt_tokens: 1000, completion_tokens: 1 },
          };
        }
        return real ?? {
          available: true,
          reply: 'done',
          usage: { prompt_tokens: 1000, completion_tokens: 2 },
        };
      },
    });
    const receipt = turnState.snapshot().ceiling;
    return { out, receipt, requests };
  } finally {
    turnState.close(turnId, { outcome: out?.failure ? 'fault' : 'ok' });
  }
}

test('an ordinary cold turn below the checkpoint does not pay for a count call', async () => {
  const { out, receipt, requests } = await run({ window: '6144' });
  assert.equal(out.state, 'observant');
  assert.equal(requests.length, 1);
  assert.notEqual(requests[0].maxTokens, 1);
  assert.equal(receipt.window.cold_prompt_count.attempted, false);
  assert.equal(receipt.window.cold_prompt_count.measured, false);
});

test('a cold checkpoint crossing uses the exact same-turn count instead of a false compaction and rot verdict', async () => {
  const { out, receipt, requests } = await run({ window: '2048' });
  assert.equal(out.state, 'observant');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].maxTokens, 1);
  assert.equal(requests[0].stream, false);
  assert.equal(requests[0].thinking, false);
  assert.equal(requests[1].stream, true);
  assert.notEqual(requests[1].maxTokens, 1);
  assert.equal(receipt.window.estimated_prompt_tokens, 1000);
  assert.equal(receipt.window.compaction_ran, false);
  assert.equal(receipt.window.rot_reached, false);
  assert.equal(receipt.window.cold_prompt_count.attempted, true);
  assert.equal(receipt.window.cold_prompt_count.measured, true);
  assert.equal(receipt.window.cold_prompt_count.prompt_tokens, 1000);
  assert.equal(receipt.window.cold_prompt_count.completion_tokens, 1);
  assert.match(receipt.window.prompt_estimate.source, /same-turn one-token engine count/);
  const persisted = readPromptCalibration(undefined, providerSupervisorState().model || null);
  assert.equal(persisted.actual, 1000);
  assert.equal(persisted.estimate, receipt.window.prompt_estimate.raw, 'the store must retain raw characters versus engine tokens, not exact tokens versus themselves');
});

test('warm model and home calibration never pays for another cold count', async () => {
  const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cold-prompt-count-warm-'));
  process.env.CIPHER_HOME = isolated;
  writePromptCalibration({
    model: providerSupervisorState().model || null,
    estimate: 3000,
    actual: 1500,
  });
  const { out, receipt, requests } = await run({ window: '2048', home: isolated });
  assert.equal(out.state, 'observant');
  assert.equal(requests.length, 1);
  assert.notEqual(requests[0].maxTokens, 1);
  assert.equal(receipt.window.cold_prompt_count.attempted, false);
  assert.match(receipt.window.prompt_estimate.source, /previous turn/);
});

test('a refused count preserves the raw-estimate fallback and still runs the real turn', async () => {
  const { out, receipt, requests } = await run({
    window: '2048',
    count: { available: false, reason: 'CONTEXT_EXCEEDED', status: 400, usage: null },
  });
  assert.equal(out.state, 'observant');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].maxTokens, 1);
  assert.notEqual(requests[1].maxTokens, 1);
  assert.equal(receipt.window.cold_prompt_count.attempted, true);
  assert.equal(receipt.window.cold_prompt_count.measured, false);
  assert.equal(receipt.window.cold_prompt_count.reason, 'CONTEXT_EXCEEDED');
  assert.equal(receipt.window.compaction_ran, true);
  assert.equal(receipt.window.rot_reached, true);
  assert.match(receipt.window.prompt_estimate.source, /no measured turn yet/);
});

test('a thinking-incomplete count still supplies usage and preserves the thinking flag for the real turn', async () => {
  const { out, receipt, requests } = await run({
    window: '2048',
    thinking: true,
    count: {
      available: false,
      reason: 'THINKING_INCOMPLETE',
      thinking: 'x',
      usage: { prompt_tokens: 1000, completion_tokens: 1 },
    },
  });
  assert.equal(out.state, 'observant');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].thinking, true);
  assert.equal(requests[1].thinking, true);
  assert.equal(receipt.window.cold_prompt_count.measured, true);
  assert.equal(receipt.window.cold_prompt_count.prompt_tokens, 1000);
  assert.equal(receipt.window.cold_prompt_count.completion_tokens, 1);
});


test('a cold count never becomes the stale estimate for a later tool round', async () => {
  process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cold-prompt-count-multicall-'));
  process.env.CIPHER_CONTEXT_WINDOW = '2048';
  setThinking(false);
  const requests = [];
  let realCalls = 0;
  const turnId = turnState.open({ source: 'cold-prompt-count-multicall-test' });
  let out;
  try {
    out = await residentTurn('Read the note and answer in one short sentence.', {
      projection: PROJECTION,
      legalTools: [{ name: 'fs_read', class: 0 }],
      noRemember: true,
      turns: [],
      actor: 'test',
      maxTools: 1,
      maxTokens: 64,
      timeoutMs: 5000,
      turnTimeoutMs: 20000,
      turnId,
      pendingQueue: false,
      record: () => ({ id: 'stub' }),
      invoke: async () => ({ ok: true, result: { content: 'observed note' } }),
      chat: async (request) => {
        requests.push({ ...request, messages: request.messages.map((message) => ({ ...message })) });
        if (request.maxTokens === 1) {
          return { available: true, reply: 'X', usage: { prompt_tokens: 1000, completion_tokens: 1 } };
        }
        realCalls += 1;
        if (realCalls === 1) {
          return {
            available: true,
            reply: JSON.stringify({ tool: 'fs_read', args: { path: 'E:/notes.txt' } }),
            usage: { prompt_tokens: 1000, completion_tokens: 5 },
          };
        }
        return { available: true, reply: 'done', usage: { prompt_tokens: 1200, completion_tokens: 2 } };
      },
    });
    const receipt = turnState.snapshot().ceiling;
    assert.equal(out.data.failure, null);
    assert.equal(requests.length, 3);
    assert.equal(out.data.tool_calls.length, 1, 'the tool round really executed');
    assert.equal(receipt.window.cold_prompt_count.prompt_tokens, 1000, 'the original count remains in the receipt');
    assert.notEqual(receipt.window.estimated_prompt_tokens, 1000, 'the old exact count must not describe new messages');
    assert.match(receipt.window.prompt_estimate.source, /previous turn/);
  } finally {
    turnState.close(turnId, { outcome: out?.failure ? 'fault' : 'ok' });
  }
});


test('an extreme same-turn ratio stays exact without becoming a portable calibration factor', async () => {
  const { out, receipt, requests } = await run({
    window: '256',
    count: { available: true, reply: 'X', usage: { prompt_tokens: 100, completion_tokens: 1 } },
    real: { available: true, reply: 'done', usage: { prompt_tokens: 100, completion_tokens: 2 } },
  });
  assert.equal(out.state, 'observant');
  assert.equal(requests.length, 2);
  assert.equal(receipt.window.estimated_prompt_tokens, 100, 'the exact count still applies to the unchanged prompt');
  assert.equal(receipt.window.prompt_estimate.factor, null, 'the shared calibration guard rejects an extreme extrapolation ratio');
  assert.match(receipt.window.prompt_estimate.source, /same-turn one-token engine count/);
});

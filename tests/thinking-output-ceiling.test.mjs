import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-thinking-ceiling-'));
process.env.CIPHER_HOME = home;
const { residentTurn } = await import('../src/resident.mjs');
const { turnState } = await import('../src/engine/turn-state.mjs');

test('a thinking-incomplete response becomes a refusal with a ceiling receipt, never a 500', async () => {
  const turnId = turnState.open({ source: 'test' });
  const out = await residentTurn('prove whether 131071 is prime', {
    turns: [],
    maxTools: 1,
    maxTokens: 64,
    timeoutMs: 5000,
    turnTimeoutMs: 20000,
    turnId,
    chat: async () => ({
      available: false,
      reason: 'THINKING_INCOMPLETE',
      thinking: 'x'.repeat(600),
      usage: { prompt_tokens: 100, completion_tokens: 64 },
    }),
  });
  assert.equal(out.state, 'concerned');
  assert.equal(out.failure.kind, 'THINKING_INCOMPLETE');
  assert.ok(out.reply.trim().length > 0);
  const receipt = turnState.snapshot().ceiling;
  assert.equal(receipt.ceiling_tokens, 64);
  assert.equal(receipt.thinking_tokens, 204, '600 thinking chars are estimated as 204 tokens');
  assert.equal(receipt.output_tokens, 64);
  assert.equal(receipt.used_tokens, 268);
  assert.equal(receipt.over_ceiling, true);
  assert.equal(receipt.reason, 'OUTPUT_CEILING_EXCEEDED');
  turnState.close(turnId, { outcome: 'fault' });
});

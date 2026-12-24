// WS-4 ITEM 4 — the terminal footer prints the reasoning volume against its
// ceiling when the turn carried the receipt, and NOT MEASURED when it did not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderTurn } from '../src/tui/main.mjs';
import { volumeLine } from '../src/ui/desktop/reasoning.js';

test('terminal renderTurn prints the reasoning volume against its ceiling from the receipt', () => {
  const lines = renderTurn('none', {
    reply: 'pong', state: 'idle',
    mark: { model: 'm.gguf', summary: '8.7 tok/s' },
    ceiling: { schema: 'cipher.turn-budget/1', thinking_tokens: 812, output_tokens: 356, used_tokens: 1168, ceiling_tokens: 2048, headroom_tokens: 880, over_ceiling: false, reason: null },
  }, 90);
  const text = lines.join('\n');
  assert.match(text, /thinking 812 tok of ceiling 2048 \(output 356\)/);
});

test('terminal renderTurn says NOT MEASURED when the turn carried no volume receipt', () => {
  const text = renderTurn('none', { reply: 'pong', state: 'idle', mark: { model: 'm.gguf', summary: '8.7 tok/s' } }, 90).join('\n');
  assert.match(text, /thinking NOT MEASURED/);
  assert.equal(/thinking \d+ tok of ceiling/.test(text), false, 'no number is invented without a receipt');
});

test('volumeLine never invents a number from a missing or partial receipt', () => {
  assert.equal(volumeLine(null), 'thinking NOT MEASURED');
  assert.equal(volumeLine(undefined), 'thinking NOT MEASURED');
  assert.equal(volumeLine({ thinking_tokens: 5 }), 'thinking NOT MEASURED');
  assert.equal(volumeLine({ thinking_tokens: 5, ceiling_tokens: 100, output_tokens: 0 }), 'thinking 5 tok of ceiling 100 (output 0)');
});

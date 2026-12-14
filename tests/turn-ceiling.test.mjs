// The reasoning-volume receipt on the turn record.

import test from 'node:test';
import assert from 'node:assert/strict';

const { createTurnState } = await import('../src/engine/turn-state.mjs');
const { accountTurn } = await import('../src/harness/turn-budget.mjs');

test('a turn carries the reasoning volume instead of hiding it', () => {
  const ts = createTurnState({ publish: () => {} });
  const id = ts.open({ source: 'chat' });
  assert.equal(ts.snapshot().ceiling, null, 'unmeasured is null, never a zero');

  const receipt = accountTurn({ thinkingTokens: 700, outputTokens: 100, ceilingTokens: 2000 });
  assert.equal(ts.setCeiling(id, receipt), true);

  const live = ts.snapshot();
  assert.equal(live.ceiling.thinking_tokens, 700);
  assert.equal(live.ceiling.output_tokens, 100);
  assert.equal(live.ceiling.ceiling_tokens, 2000);

  const closed = ts.close(id, { outcome: 'ok' });
  assert.equal(closed.ceiling.thinking_tokens, 700, 'the receipt survives the close');
  assert.equal(ts.snapshot().ceiling.thinking_tokens, 700);
});

test('a receipt is refused for a turn that does not exist, or that is not a receipt', () => {
  const ts = createTurnState({ publish: () => {} });
  const id = ts.open({});
  assert.equal(ts.setCeiling('turn-that-never-existed', { thinking_tokens: 1 }), false);
  assert.equal(ts.setCeiling(id, null), false);
  assert.equal(ts.setCeiling(id, 'not-a-receipt'), false);
  assert.equal(ts.snapshot().ceiling, null);
});

// The turn budget: a window default that is not the maximum, and an output
// ceiling that charges thinking first.

import test from 'node:test';
import assert from 'node:assert/strict';

const { contextWindowPolicy, shouldCompact, accountTurn, outputAllowance } = await import('../src/harness/turn-budget.mjs');

test('a default equal to the maximum is refused - that is not a default', () => {
  assert.throws(() => contextWindowPolicy({ maximumTokens: 8192, defaultTokens: 8192 }), /WINDOW_DEFAULT_MUST_BE_BELOW_MAXIMUM/);
  assert.throws(() => contextWindowPolicy({ maximumTokens: 8192, defaultTokens: 9000 }), /WINDOW_DEFAULT_MUST_BE_BELOW_MAXIMUM/);
});

test('the policy states the rot threshold in tokens, not just as a fraction', () => {
  const policy = contextWindowPolicy({ maximumTokens: 8192, defaultTokens: 4096 });
  assert.equal(policy.defaultTokens, 4096);
  assert.equal(policy.maximumTokens, 8192);
  assert.equal(policy.headroomTokens, 4096);
  assert.equal(policy.rotFraction, 0.8);
  assert.equal(policy.rotThresholdTokens, 3276);
});

test('compaction is due at the rot threshold and not before', () => {
  const policy = contextWindowPolicy({ maximumTokens: 8192, defaultTokens: 4096 });
  assert.equal(shouldCompact({ usedTokens: 3275, policy }), false);
  assert.equal(shouldCompact({ usedTokens: 3276, policy }), true);
  assert.equal(shouldCompact({ usedTokens: 4096, policy }), true);
  assert.equal(shouldCompact({ usedTokens: 0 }), false);
});

test('thinking is charged against the output ceiling', () => {
  const within = accountTurn({ thinkingTokens: 500, outputTokens: 400, ceilingTokens: 1000 });
  assert.equal(within.used_tokens, 900);
  assert.equal(within.over_ceiling, false);
  assert.equal(within.reason, null);
  assert.equal(within.headroom_tokens, 100);

  const over = accountTurn({ thinkingTokens: 900, outputTokens: 200, ceilingTokens: 1000 });
  assert.equal(over.used_tokens, 1100);
  assert.equal(over.over_ceiling, true);
  assert.equal(over.reason, 'OUTPUT_CEILING_EXCEEDED');
});

test('the receipt shows reasoning volume rather than hiding it', () => {
  const receipt = accountTurn({ thinkingTokens: 700, outputTokens: 100, ceilingTokens: 2000 });
  assert.equal(receipt.thinking_tokens, 700);
  assert.equal(receipt.output_tokens, 100);
  assert.equal(receipt.used_tokens, 800);
  assert.equal(receipt.ceiling_tokens, 2000);
  assert.ok('thinking_tokens' in receipt, 'the reasoning volume is a first-class field');
});

test('a turn that reasons its whole allowance has nothing left to say', () => {
  const allowance = outputAllowance({ ceilingTokens: 1000, thinkingTokens: 1000 });
  assert.equal(allowance.allowance_tokens, 0);
  assert.equal(allowance.exhausted, true);
  assert.equal(allowance.reason, 'THINKING_CONSUMED_THE_CEILING');

  const ok = outputAllowance({ ceilingTokens: 1000, thinkingTokens: 250 });
  assert.equal(ok.allowance_tokens, 750);
  assert.equal(ok.exhausted, false);
});

test('garbage is refused rather than guessed', () => {
  assert.throws(() => contextWindowPolicy({ defaultTokens: 4096 }), /WINDOW_MAXIMUM_REQUIRED/);
  assert.throws(() => contextWindowPolicy({ maximumTokens: 8192 }), /WINDOW_DEFAULT_REQUIRED/);
  assert.throws(() => contextWindowPolicy({ maximumTokens: 8192, defaultTokens: 4096, rotFraction: 1 }), /ROT_FRACTION_INVALID/);
  assert.throws(() => accountTurn({ thinkingTokens: 1 }), /CEILING_REQUIRED/);
  assert.throws(() => outputAllowance({ thinkingTokens: 1 }), /CEILING_REQUIRED/);
  // Negative counts are clamped, never subtracted into a bigger allowance.
  assert.equal(accountTurn({ thinkingTokens: -50, outputTokens: -50, ceilingTokens: 100 }).used_tokens, 0);
});

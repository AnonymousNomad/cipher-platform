import test from 'node:test';
import assert from 'node:assert/strict';
import { protectedRounds, PROTECTED_TOOL_ROUNDS } from '../src/harness/compaction.mjs';

const items = (rounds) => rounds.map((round) => ({ kind: 'tool_output', round }));

test('the latest five tool rounds are protected by default', () => {
  const set = protectedRounds(items([1, 2, 3, 4, 5, 6, 7]));
  assert.deepEqual([...set].sort((a, b) => a - b), [3, 4, 5, 6, 7]);
  assert.equal(PROTECTED_TOOL_ROUNDS, 5);
});

test('a count of 0 protects no round (slice(-0) would protect every round)', () => {
  assert.equal(protectedRounds(items([1, 2, 3]), 0).size, 0);
  assert.equal(protectedRounds(items([1, 2, 3]), -1).size, 0);
});

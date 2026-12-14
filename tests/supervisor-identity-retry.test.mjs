import test from 'node:test';
import assert from 'node:assert/strict';

const { resolveProcessImageWithRetry } = await import('../src/engine/supervisor.mjs');

test('ownership resolution retries a transient tasklist miss and then verifies identity', () => {
  const answers = ['', '', 'covert-engine.exe'];
  let calls = 0;
  const image = resolveProcessImageWithRetry(() => answers[calls++], 3);
  assert.equal(image, 'covert-engine.exe');
  assert.equal(calls, 3);
});

test('an unresolved process is still refused after the bounded attempt budget', () => {
  let calls = 0;
  const image = resolveProcessImageWithRetry(() => { calls += 1; return ''; }, 3);
  assert.equal(image, '');
  assert.equal(calls, 3);
});

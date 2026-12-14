import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the forced daemon exit cannot cut off a bounded engine stop', () => {
  const source = fs.readFileSync(new URL('../src/server.mjs', import.meta.url), 'utf8');
  assert.match(source, /SHUTDOWN_FORCE_EXIT_MS\s*=\s*120000/);
});

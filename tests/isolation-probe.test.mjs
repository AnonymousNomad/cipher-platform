// ISOLATION PROBE - proves the suite isolation module ran in this test-file process.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

test('isolation probe: CIPHER_HOME is a per-file temp directory', () => {
  const home = process.env.CIPHER_HOME || '';
  process.stdout.write('ISOLATION_PROBE CIPHER_HOME=' + home + '\n');
  assert.ok(home, 'CIPHER_HOME must be set by the suite isolation module');
  const rel = path.relative(os.tmpdir(), home);
  assert.ok(rel && !rel.startsWith('..') && !path.isAbsolute(rel), 'CIPHER_HOME must be inside os.tmpdir(): ' + home);
  assert.ok(path.basename(home).startsWith('cipher-test-home-'), 'CIPHER_HOME must be the isolation mkdtemp home: ' + home);
});

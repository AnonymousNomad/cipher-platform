// SUITE ISOLATION - one mechanism for every test file.
//
// node --test runs each test file in its own child process. The suite runs
// with `--import ./tests/isolation.mjs`, so Node evaluates this module inside
// every test-file process BEFORE the file's own top-level code. It replaces
// the inherited CIPHER_HOME (on the operator's machine that is the live
// E:\CipherHome) with a fresh mkdtemp home under os.tmpdir(). A test file that
// wants a home of its own may still override CIPHER_HOME after this runs.
//
// The same module is the launcher for `npm run test:offline`: invoked directly
// with --offline it runs the suite with CIPHER_TEST_OFFLINE=1, which makes the
// live-stack tests report as SKIPPED (never PASSED) without touching the stack.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(SELF), '..');

function invokedDirectly() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry).toLowerCase() === path.resolve(SELF).toLowerCase();
}

if (invokedDirectly()) {
  const args = process.argv.slice(2);
  const offline = args.includes('--offline');
  const patterns = args.filter((a) => a !== '--offline');
  if (!offline) {
    process.stderr.write('usage: node tests/isolation.mjs --offline [test-file-pattern ...]\n');
    process.exit(2);
  }
  const runnerArgs = ['--test', '--import', './tests/isolation.mjs', ...(patterns.length ? patterns : ['tests/**/*.test.mjs'])];
  const r = spawnSync(process.execPath, runnerArgs, {
    cwd: REPO_ROOT,
    env: { ...process.env, CIPHER_TEST_OFFLINE: '1' },
    stdio: 'inherit',
  });
  if (r.error) {
    process.stderr.write('test:offline launcher failed: ' + r.error.message + '\n');
    process.exit(1);
  }
  process.exit(typeof r.status === 'number' ? r.status : 1);
} else {
  // Preloaded into each test file process. Always replace an inherited home.
  const isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-test-home-'));
  process.env.CIPHER_HOME = isolatedHome;
}

// The live-stack tests run by default (npm test REQUIRES the daemon/engine).
// npm run test:offline sets CIPHER_TEST_OFFLINE=1 and makes them SKIPPED;
// the runner reports them under `skipped`, never under `pass`.
export function liveSkipReason() {
  return process.env.CIPHER_TEST_OFFLINE === '1'
    ? 'live-stack test skipped in offline mode (CIPHER_TEST_OFFLINE=1)'
    : false;
}

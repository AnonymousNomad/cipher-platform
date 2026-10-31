/**
 * CIPHER — BACKUP CLI IS INVOCABLE
 *
 * CipherHome lives on degraded E:. A verified backup on healthy C: is an
 * operational prerequisite before substantial new work, and the repo ships the
 * tool that does it: scripts/backup-restore.mjs.
 *
 * That tool's CLI entry was unreachable. It used `fileURLToPath` without
 * importing it, so the CLI-entry guard threw a ReferenceError BEFORE any
 * command was dispatched - the backup could never have been taken from the
 * command line, and the failure looked like a broken script rather than a
 * broken prerequisite.
 *
 * This test invokes the CLI the way an operator would and asserts it answers.
 * It performs NO backup and touches NO data: the no-argument path prints usage
 * and exits.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(SRC, 'scripts', 'backup-restore.mjs');

test('the backup CLI answers instead of throwing', () => {
  const r = spawnSync(process.execPath, [CLI], { encoding: 'utf8', timeout: 30000 });
  assert.notEqual(r.status, null, 'the CLI did not run to completion');
  assert.doesNotMatch(r.stderr || '', /ReferenceError/,
    `the CLI threw before dispatching a command:\n${r.stderr}`);
  assert.equal(r.status, 0, `expected a clean exit, got ${r.status}:\n${r.stderr}`);
  assert.match(r.stdout || '', /usage:/,
    `the CLI did not print its usage:\n${r.stdout}\n${r.stderr}`);
});

test('the backup CLI reports both operations it supports', () => {
  const r = spawnSync(process.execPath, [CLI], { encoding: 'utf8', timeout: 30000 });
  const out = r.stdout || '';
  assert.match(out, /backup/, 'the usage text does not mention the backup operation');
  assert.match(out, /drill/, 'the usage text does not mention the restore drill');
});

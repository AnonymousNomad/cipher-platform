import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { read } from '../src/workstation/v0/fs.mjs';

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('fs_read bounds bytes read and labels prefix hashes honestly', (t) => {
  const root = tempDir('cipher-fs-bounded-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const body = 'x'.repeat(2_000_000);
  fs.writeFileSync(path.join(root, 'large.txt'), body);
  const result = read({ roots: [root], path: 'large.txt', maxBytes: 1024 });
  assert.equal(result.bytes, body.length);
  assert.equal(result.text.length, 1024);
  assert.equal(result.truncated, true);
  assert.equal(result.sha256_scope, 'READ_PREFIX');
  assert.equal(result.sha256_bytes, 1024);
});

test('fs_read refuses a symlinked file path that escapes its allowed root', (t) => {
  const root = tempDir('cipher-fs-root-');
  const outside = tempDir('cipher-fs-outside-');
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(outside, 'private.txt'), 'outside-root-data');
  fs.symlinkSync(outside, path.join(root, 'escape'), 'junction');
  assert.throws(
    () => read({ roots: [root], path: 'escape/private.txt', maxBytes: 100 }),
    (error) => error?.code === 'PATH_ESCAPE_SYMLINK',
  );
  assert.throws(
    () => read({ roots: [root], path: 'escape/private.txt', maxBytes: 100, rejectSymlinks: true }),
    (error) => error?.code === 'PATH_SYMLINK_NOT_ALLOWED',
  );
});

/**
 * WORKSHOP SKILL MANUALS - the available-manual listing must be disk truth.
 *
 * `listManuals()` decides which operating manuals actually exist. It used to
 * map the directory entries to their SKILL.md paths first and then filter
 * those paths with a callback that read `d.name` - a dirent from the previous
 * callback, out of scope. Every call therefore threw a ReferenceError that
 * the function's own `catch` turned into an empty list, so
 * `/api/workshop/manuals` reported `available_manuals: []` while seven
 * manuals sat in the repository.
 *
 * The contract asserted here:
 *   - the listing is the set of manual directories that really hold a SKILL.md
 *   - a directory without a SKILL.md is not listed
 *   - a missing manuals root fails closed with an empty list, never a throw
 *   - a manual DECLARED by a registry entry stays declared even when the file
 *     is absent, and only the available list is disk truth
 *
 * CIPHER_HOME is redirected to a temp directory BEFORE any Cipher module is
 * imported, so this test never touches the live owner state.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const { listManuals, resolveManuals } = await import('../src/workshop/resolver.mjs');

const REPO_MANUALS = path.resolve('skills', 'cipher-workshop');

test.after(() => {
  fs.rmSync(TMP_HOME, { recursive: true, force: true });
});

// Disk truth, recomputed here so the test never inherits the module's own
// logic as its expectation.
function dirsWithManual(root) {
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(root, d.name, 'SKILL.md')))
    .map((d) => `skills/cipher-workshop/${d.name}/SKILL.md`)
    .sort();
}

test('the repo manual listing is disk truth, not an empty list', () => {
  const listed = listManuals().slice().sort();
  const expected = dirsWithManual(REPO_MANUALS);
  assert.ok(expected.length > 0, 'the fixture assumes the repository ships at least one manual');
  assert.deepEqual(listed, expected);
  for (const p of listed) {
    assert.ok(fs.existsSync(path.resolve(p)), `listed manual must exist on disk: ${p}`);
  }
});

test('a directory without a SKILL.md is not listed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-manuals-'));
  try {
    fs.mkdirSync(path.join(root, 'alpha'));
    fs.writeFileSync(path.join(root, 'alpha', 'SKILL.md'), '# alpha\n', 'utf8');
    fs.mkdirSync(path.join(root, 'beta'));
    assert.deepEqual(listManuals(root), ['skills/cipher-workshop/alpha/SKILL.md']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a missing manuals root fails closed with an empty list', () => {
  const missing = path.join(os.tmpdir(), `cipher-manuals-absent-${process.pid}`);
  assert.equal(fs.existsSync(missing), false);
  assert.deepEqual(listManuals(missing), []);
});

test('a declared manual stays declared while only the available list is disk truth', () => {
  const registry = {
    entries: [
      { id: 'git', status: 'READY', manual: 'skills/cipher-workshop/git/SKILL.md' },
      { id: 'node', status: 'READY', manual: 'skills/cipher-workshop/absent-manual/SKILL.md' },
    ],
  };
  const out = resolveManuals('commit the staged change with git', { registry });
  assert.equal(out.schema, 'cipher-workshop-manual-plan/1');
  const declared = out.manuals.map((m) => m.manual);
  assert.ok(
    declared.includes('skills/cipher-workshop/absent-manual/SKILL.md'),
    'a declared manual must survive in the declared list',
  );
  assert.equal(fs.existsSync(path.resolve('skills/cipher-workshop/absent-manual/SKILL.md')), false);
  assert.deepEqual(out.available_manuals.slice().sort(), listManuals().slice().sort());
  assert.ok(out.available_manuals.length > 0, 'the available list must not be empty while manuals exist');
  assert.equal(out.available_manuals.includes('skills/cipher-workshop/absent-manual/SKILL.md'), false);
});

test('the registry source declares no manual that has no file', () => {
  const src = fs.readFileSync(path.resolve('src/workshop/registry.mjs'), 'utf8');
  const declared = [...src.matchAll(/manual:\s*'(skills\/cipher-workshop\/[^/]+\/SKILL\.md)'/g)].map((m) => m[1]);
  assert.ok(declared.length > 0, 'the fixture assumes the registry still declares manuals');
  const missing = [...new Set(declared)].filter((p) => !fs.existsSync(path.resolve(p)));
  assert.deepEqual(missing, [], `the registry points at manuals that do not exist: ${missing.join(', ')}`);
});


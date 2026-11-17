// THE HANDS — exact-context editing and content search.
//
// These are the two capabilities the platform planned and never built:
//   * assignment.mjs already listed `fs_search` in its scope table, but there
//     was no such capability in the registry.
//   * editing was whole-file REPLACE only, which is the single largest hazard
//     in a tool that edits a working tree.
//
// The laws under test:
//   1. exact match or nothing
//   2. unambiguous or nothing
//   3. all or nothing
//   4. the file must not have moved since it was read
//   5. atomic write
//   6. containment: nothing outside the allowed roots

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const root = fs.mkdtempSync(path.join(SANDBOX, 'cipher-hands-'));
const { applyEdits, createFile } = await import('../src/workstation/v0/patch.mjs');
const { search, findFiles } = await import('../src/workstation/v0/search.mjs');

const write = (rel, text) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8');
  return p;
};
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

test('an exact-context patch changes only what it names', () => {
  const p = write('a.js', 'const a = 1;\nconst b = 2;\nconst c = 3;\n');
  const r = applyEdits({ roots: [root], path: p, edits: [{ find: 'const b = 2;', replace: 'const b = 22;' }] });
  assert.equal(r.ok, true);
  assert.equal(r.changed, true);
  assert.equal(fs.readFileSync(p, 'utf8'), 'const a = 1;\nconst b = 22;\nconst c = 3;\n');
  assert.notEqual(r.before_sha256, r.after_sha256);
  assert.match(r.diff, /^-const b = 2;$/m);
  assert.match(r.diff, /^\+const b = 22;$/m);
});

test('a patch whose search text is absent changes nothing', () => {
  const p = write('b.js', 'hello world\n');
  const before = fs.readFileSync(p, 'utf8');
  assert.throws(() => applyEdits({ roots: [root], path: p, edits: [{ find: 'goodbye', replace: 'x' }] }),
    (e) => e.code === 'FIND_NOT_FOUND');
  assert.equal(fs.readFileSync(p, 'utf8'), before, 'the file must be untouched');
});

test('an ambiguous search text is refused, not guessed', () => {
  const p = write('c.js', 'x = 1;\nx = 1;\n');
  assert.throws(() => applyEdits({ roots: [root], path: p, edits: [{ find: 'x = 1;', replace: 'x = 2;' }] }),
    (e) => e.code === 'FIND_AMBIGUOUS' && e.occurrences === 2);
  assert.equal(fs.readFileSync(p, 'utf8'), 'x = 1;\nx = 1;\n', 'nothing may be written');
});

test('all-or-nothing: one bad hunk means no write at all', () => {
  const p = write('d.js', 'one\ntwo\nthree\n');
  assert.throws(() => applyEdits({
    roots: [root], path: p,
    edits: [{ find: 'one', replace: 'ONE' }, { find: 'NOT PRESENT', replace: 'x' }],
  }), (e) => e.code === 'FIND_NOT_FOUND');
  assert.equal(fs.readFileSync(p, 'utf8'), 'one\ntwo\nthree\n', 'the good hunk must not have landed either');
});

test('a stale plan cannot overwrite newer work', () => {
  const p = write('e.js', 'v1\n');
  const stale = sha(p);
  fs.writeFileSync(p, 'v2 written by someone else\n', 'utf8');
  assert.throws(() => applyEdits({ roots: [root], path: p, edits: [{ find: 'v1', replace: 'v3' }], expected_sha256: stale }),
    (e) => e.code === 'FILE_CHANGED_SINCE_READ');
  assert.equal(fs.readFileSync(p, 'utf8'), 'v2 written by someone else\n');
});

test('the expected hash that DOES match is accepted', () => {
  const p = write('f.js', 'v1\n');
  const r = applyEdits({ roots: [root], path: p, edits: [{ find: 'v1', replace: 'v2' }], expected_sha256: sha(p) });
  assert.equal(r.ok, true);
  assert.equal(fs.readFileSync(p, 'utf8'), 'v2\n');
});

test('a dry run returns the diff and writes nothing', () => {
  const p = write('g.js', 'a\nb\n');
  const r = applyEdits({ roots: [root], path: p, edits: [{ find: 'a', replace: 'A' }], dryRun: true });
  assert.equal(r.dry_run, true);
  assert.equal(fs.readFileSync(p, 'utf8'), 'a\nb\n');
  assert.match(r.diff, /^\+A$/m);
});

test('create refuses to overwrite an existing file', () => {
  const p = write('h.js', 'existing\n');
  assert.throws(() => createFile({ roots: [root], path: p, text: 'new' }), (e) => e.code === 'FILE_EXISTS');
  const fresh = path.join(root, 'new', 'i.js');
  const r = createFile({ roots: [root], path: fresh, text: 'created\n' });
  assert.equal(r.created, true);
  assert.equal(fs.readFileSync(fresh, 'utf8'), 'created\n');
});

test('containment: nothing outside the allowed roots is reachable', () => {
  const outside = path.join(SANDBOX, 'cipher-hands-outside.txt');
  fs.writeFileSync(outside, 'secret\n', 'utf8');
  assert.throws(() => applyEdits({ roots: [root], path: outside, edits: [{ find: 'secret', replace: 'x' }] }));
  assert.throws(() => search({ roots: [root], root: outside, pattern: 'secret' }));
  assert.equal(fs.readFileSync(outside, 'utf8'), 'secret\n', 'the outside file must be untouched');
});

test('content search finds real matches and reports where', () => {
  write('s/one.txt', 'alpha needle\nbeta\n');
  write('s/two.txt', 'needle again\n');
  write('s/three.md', 'no match here\n');
  const r = search({ roots: [root], root: path.join(root, 's'), pattern: 'needle' });
  assert.equal(r.ok, true);
  assert.equal(r.match_count, 2);
  assert.equal(r.files_with_hits, 2);
  const hit = r.matches.find((m) => m.path.endsWith('one.txt'));
  assert.equal(hit.line, 1);
  assert.match(hit.text, /alpha needle/);
});

test('search is case-insensitive by default and case-sensitive on request', () => {
  write('c/case.txt', 'Needle\nneedle\n');
  const dir = path.join(root, 'c');
  assert.equal(search({ roots: [root], root: dir, pattern: 'needle' }).match_count, 2);
  assert.equal(search({ roots: [root], root: dir, pattern: 'needle', caseSensitive: true }).match_count, 1);
});

test('regex search works and a broken regex is refused', () => {
  write('r/x.txt', 'value = 42\n');
  const dir = path.join(root, 'r');
  assert.equal(search({ roots: [root], root: dir, pattern: 'value\\s*=\\s*\\d+', regex: true }).match_count, 1);
  assert.throws(() => search({ roots: [root], root: dir, pattern: 'value = (', regex: true }), (e) => e.code === 'INVALID_REGEX');
});

test('generated trees are skipped unless asked for', () => {
  write('gen/node_modules/pkg/index.js', 'needle in a generated file\n');
  const dir = path.join(root, 'gen');
  const skipped = search({ roots: [root], root: dir, pattern: 'needle in a generated file' });
  assert.equal(skipped.match_count, 0);
  const included = search({ roots: [root], root: dir, pattern: 'needle in a generated file', include_generated: true });
  assert.equal(included.match_count, 1);
});

test('files can be found by name', () => {
  write('n/thing.ts', 'x\n');
  const r = findFiles({ roots: [root], root: path.join(root, 'n'), pattern: '*.ts' });
  assert.ok(r.matches.some((m) => m.path.endsWith('thing.ts')));
});

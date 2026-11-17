// THE ORGANISING CAPABILITIES.
//
// Cipher could not move a file and could not delete one, so it could not
// organise anything. These laws are under test:
//   1. QUARANTINE BEFORE DELETE - quarantine MOVES, it never unlinks, and it
//      returns a restore path
//   2. EVERY MOVE REPORTS ITS HASHES, so the caller can prove the bytes
//      survived
//   3. EVERYTHING STAYS INSIDE THE ROOTS
//   4. A RESTORE PATH IS ALWAYS RETURNED
//   5. ONLY PURGE IS IRREVERSIBLE

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const root = fs.mkdtempSync(path.join(SANDBOX, 'cipher-fsops-'));
const { move, quarantine, listQuarantine, restore, purge } = await import('../src/workstation/v0/fs-ops.mjs');

const write = (rel, text) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8');
  return p;
};
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

test('a move relocates the file and proves the bytes survived', () => {
  const src = write('a.txt', 'payload\n');
  const before = sha(src);
  const r = move({ roots: [root], from: src, to: path.join(root, 'sorted', 'a.txt') });
  assert.equal(r.ok, true);
  assert.equal(fs.existsSync(src), false, 'the source must be gone');
  assert.equal(fs.readFileSync(path.join(root, 'sorted', 'a.txt'), 'utf8'), 'payload\n');
  assert.equal(r.sha256_before, before);
  assert.equal(r.sha256_after, before);
  assert.equal(r.reversible, true);
});

test('a move refuses to overwrite and refuses to escape the roots', () => {
  const src = write('b.txt', 'x\n');
  const dst = write('c.txt', 'y\n');
  assert.throws(() => move({ roots: [root], from: src, to: dst }), (e) => e.code === 'DESTINATION_EXISTS');
  const outside = path.join(SANDBOX, 'fsops-outside.txt');
  fs.writeFileSync(outside, 'not yours\n', 'utf8');
  assert.throws(() => move({ roots: [root], from: src, to: outside }));
  assert.throws(() => move({ roots: [root], from: outside, to: path.join(root, 'z.txt') }));
  assert.equal(fs.readFileSync(outside, 'utf8'), 'not yours\n', 'the outside file must be untouched');
});

test('a move of a missing file is refused by name', () => {
  assert.throws(() => move({ roots: [root], from: path.join(root, 'nope.txt'), to: path.join(root, 'x.txt') }),
    (e) => e.code === 'SOURCE_NOT_FOUND');
});

test('quarantine MOVES the file - it never deletes it', () => {
  const p = write('downloads/old-installer.exe', 'MZ fake\n');
  const before = sha(p);
  const r = quarantine({ roots: [root], path: p, reason: 'organising downloads' });
  assert.equal(r.ok, true);
  assert.equal(fs.existsSync(p), false, 'the file left its original place');
  assert.equal(fs.existsSync(r.quarantine_path), true, 'the file still EXISTS somewhere');
  assert.equal(sha(r.quarantine_path), before, 'the bytes are unchanged');
  assert.match(r.restore_hint, /fs_restore/);
  assert.equal(r.note.includes('MOVED'), true);
});

test('a quarantined file is listed and can be restored', () => {
  const p = write('downloads/notes.txt', 'keep me\n');
  const q = quarantine({ roots: [root], path: p, reason: 'test' });
  const list = listQuarantine({ roots: [root] });
  assert.ok(list.count >= 1);
  const item = list.items.find((i) => i.id === q.id);
  assert.ok(item, 'the item must be listed');
  assert.equal(item.present, true);
  const back = restore({ roots: [root], id: q.id });
  assert.equal(back.ok, true);
  assert.equal(fs.existsSync(p), true, 'the file is back where it came from');
  assert.equal(fs.readFileSync(p, 'utf8'), 'keep me\n');
  assert.equal(fs.existsSync(q.quarantine_path), false);
});

test('a restore to an occupied path is refused', () => {
  const p = write('downloads/dup.txt', 'one\n');
  const q = quarantine({ roots: [root], path: p });
  write('downloads/dup.txt', 'occupied\n');
  assert.throws(() => restore({ roots: [root], id: q.id }), (e) => e.code === 'DESTINATION_EXISTS');
  assert.equal(fs.readFileSync(path.join(root, 'downloads', 'dup.txt'), 'utf8'), 'occupied\n');
});

test('purge is the only irreversible operation, and it says so', () => {
  const p = write('downloads/junk.bin', 'junk\n');
  const q = quarantine({ roots: [root], path: p });
  const r = purge({ roots: [root], id: q.id });
  assert.equal(r.ok, true);
  assert.equal(r.irreversible, true);
  assert.equal(fs.existsSync(q.quarantine_path), false);
  assert.throws(() => restore({ roots: [root], id: q.id }), (e) => e.code === 'QUARANTINE_ITEM_MISSING');
});

test('quarantining a missing file is refused by name', () => {
  assert.throws(() => quarantine({ roots: [root], path: path.join(root, 'ghost.txt') }),
    (e) => e.code === 'FILE_NOT_FOUND');
});

test('the quarantine ledger keeps the history of what happened', () => {
  const qroot = path.join(root, '.cipher-quarantine');
  const rows = fs.readFileSync(path.join(qroot, 'index.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.ok(rows.length >= 3, 'every quarantine action is on the ledger');
  assert.ok(rows.some((r) => r.state === 'QUARANTINED'));
  assert.ok(rows.some((r) => r.state === 'RESTORED'));
  assert.ok(rows.some((r) => r.state === 'PURGED'));
});

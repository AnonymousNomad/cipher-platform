// THE GIT WRITE SURFACE.
//
// The platform could read a repository and commit to it. It could not branch,
// switch, push, pull, stash, cherry-pick or revert - so it could not manage
// its own work. These tests run against a REAL disposable repository and a
// REAL bare remote, because a mocked git proves nothing.
//
// The laws under test:
//   1. git runs as an argv vector, never a shell string
//   2. git's own refusals are reported, not bypassed
//   3. pull is fast-forward only unless a merge is asked for
//   4. nothing is forced without being asked for
//   5. every write is observable

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const root = fs.mkdtempSync(path.join(SANDBOX, 'cipher-git-'));
const { branch, createBranch, checkout, push, pull, fetch, stash, cherryPick, revert, worktree, diffPath } =
  await import('../src/workstation/v0/git-write.mjs');

const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });

function makeRepo(name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@cipher.local');
  git(dir, 'config', 'user.name', 'Cipher Test');
  git(dir, 'config', 'commit.gpgsign', 'false');
  git(dir, 'config', 'core.autocrlf', 'false');   // byte-exact content on Windows
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n', 'utf8');
  git(dir, 'add', 'a.txt');
  git(dir, 'commit', '-m', 'first');
  return dir;
}

test('branches are listed with the current one marked', async () => {
  const repo = makeRepo('list');
  const r = await branch({ repo });
  assert.equal(r.ok, true);
  assert.ok(r.branches.some((b) => b.name === 'main' && b.current === true));
  assert.equal(r.current, 'main');
});

test('a branch can be created and switched to', async () => {
  const repo = makeRepo('create');
  const r = await createBranch({ repo, name: 'feature/thing' });
  assert.equal(r.ok, true, r.detail);
  const after = await branch({ repo });
  assert.equal(after.current, 'feature/thing');
  assert.ok(after.branches.some((b) => b.name === 'feature/thing'));
});

test('an invalid branch name is refused before git is touched', async () => {
  const repo = makeRepo('invalid');
  await assert.rejects(() => createBranch({ repo, name: 'bad name; rm -rf' }), (e) => e.code === 'INVALID_BRANCH_NAME');
});

test('checkout switches and reports git refusal on a dirty tree', async () => {
  const repo = makeRepo('checkout');
  // the branches must DIFFER on a.txt, otherwise git is right to allow the
  // switch (the local edit is preserved and not overwritten).
  await createBranch({ repo, name: 'other' });
  fs.writeFileSync(path.join(repo, 'a.txt'), 'branch version\n', 'utf8');
  git(repo, 'commit', '-am', 'change on other');
  git(repo, 'checkout', 'main');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'local dirty edit\n', 'utf8');
  const refused = await checkout({ repo, ref: 'other' });
  assert.equal(refused.ok, false, 'git must refuse a switch over a dirty tree');
  assert.equal(refused.error, 'GIT_CHECKOUT_FAILED');
  assert.ok(refused.detail && refused.detail.length, 'the refusal must be reported, not swallowed');
  // and the refusal is honest: the file is still dirty
  assert.equal(fs.readFileSync(path.join(repo, 'a.txt'), 'utf8'), 'local dirty edit\n');
});

test('a one-path diff is reviewable', async () => {
  const repo = makeRepo('diff');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\ntwo\n', 'utf8');
  const r = await diffPath({ repo, path: 'a.txt' });
  assert.equal(r.ok, true, r.detail);
  assert.ok(r.diff.includes('+two'), 'the diff must contain the added line');
  assert.ok(r.diff.includes('a.txt'), 'the diff must name the path');
  assert.ok(!r.diff.includes('-one'), 'an unchanged line must not appear as removed');
  assert.ok(r.bytes > 0);
});

test('stash pushes, lists and pops', async () => {
  const repo = makeRepo('stash');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'stashed change\n', 'utf8');
  const pushed = await stash({ repo, action: 'push', message: 'wip' });
  assert.equal(pushed.ok, true, pushed.detail);
  const list = await stash({ repo, action: 'list' });
  assert.equal(list.ok, true);
  assert.ok(list.stdout.includes('wip'), 'the stash must be listed');
  const popped = await stash({ repo, action: 'pop' });
  assert.equal(popped.ok, true, popped.detail);
  assert.equal(fs.readFileSync(path.join(repo, 'a.txt'), 'utf8'), 'stashed change\n');
});

test('an invalid stash action is refused', async () => {
  const repo = makeRepo('stashbad');
  await assert.rejects(() => stash({ repo, action: 'burn' }), (e) => e.code === 'INVALID_STASH_ACTION');
});

test('push and pull work against a real bare remote', async () => {
  const remote = path.join(root, 'remote.git');
  git(root, 'init', '--bare', '-b', 'main', remote);
  const repo = makeRepo('pushpull');
  git(repo, 'remote', 'add', 'origin', remote);
  const p = await push({ repo, remote: 'origin', branch: 'main' });
  assert.equal(p.ok, true, p.detail);
  const clone = path.join(root, 'clone');
  git(root, 'clone', remote, clone);
  git(clone, 'config', 'user.email', 't@c.local');
  git(clone, 'config', 'user.name', 'T');
  fs.writeFileSync(path.join(clone, 'b.txt'), 'from the clone\n', 'utf8');
  git(clone, 'add', 'b.txt');
  git(clone, 'commit', '-m', 'clone work');
  // the clone publishes, the ORIGINAL repo pulls it back down
  const cp = await push({ repo: clone, remote: 'origin', branch: 'main' });
  assert.equal(cp.ok, true, cp.detail);
  const pl = await pull({ repo, remote: 'origin', branch: 'main' });
  assert.equal(pl.ok, true, pl.detail);
  assert.equal(pl.mode, 'fast-forward-only');
  assert.ok(fs.existsSync(path.join(repo, 'b.txt')), 'the pull must bring the commit');
});

test('pull is fast-forward only by default', async () => {
  const repo = makeRepo('ffonly');
  const r = await pull({ repo });
  assert.equal(r.mode, 'fast-forward-only');
});

test('a commit can be cherry-picked and then reverted', async () => {
  const repo = makeRepo('pick');
  const head = git(repo, 'rev-parse', 'HEAD').stdout.trim();
  git(repo, 'checkout', '-b', 'side');
  fs.writeFileSync(path.join(repo, 'c.txt'), 'side work\n', 'utf8');
  git(repo, 'add', 'c.txt');
  git(repo, 'commit', '-m', 'side commit');
  const side = git(repo, 'rev-parse', 'HEAD').stdout.trim();
  git(repo, 'checkout', 'main');
  const picked = await cherryPick({ repo, commits: [side] });
  assert.equal(picked.ok, true, picked.detail);
  assert.ok(fs.existsSync(path.join(repo, 'c.txt')), 'the cherry-pick must land');
  const rev = await revert({ repo, commit: side });
  assert.equal(rev.ok, true, rev.detail);
  assert.ok(!fs.existsSync(path.join(repo, 'c.txt')), 'the revert must undo it');
  void head;
});

test('cherry-pick without commits is refused', async () => {
  const repo = makeRepo('pickbad');
  await assert.rejects(() => cherryPick({ repo, commits: [] }), (e) => e.code === 'COMMITS_REQUIRED');
});

test('worktrees can be listed and created', async () => {
  const repo = makeRepo('wt');
  const listed = await worktree({ repo, action: 'list' });
  assert.equal(listed.ok, true, listed.detail);
  assert.ok(listed.stdout.includes(repo.replace(/\\/g, '/')) || listed.stdout.length > 0);
  const wtPath = path.join(root, 'wt-branch');
  const added = await worktree({ repo, action: 'add', path: wtPath, branch: 'sidecar' });
  assert.equal(added.ok, true, added.detail);
  assert.ok(fs.existsSync(wtPath), 'the worktree must exist on disk');
});

test('a missing repo is reported, not thrown', async () => {
  const r = await branch({ repo: path.join(root, 'does-not-exist') });
  assert.equal(r.ok, false);
  assert.ok(r.detail || r.error);
});

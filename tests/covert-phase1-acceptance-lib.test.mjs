import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PassThrough } from 'node:stream';
import { attachChildLog, classifyUiLedger, repoSnapshot, sha256, waitFor, withDeadline } from '../scripts/covert-phase1-acceptance-lib.mjs';
import * as acceptanceLib from '../scripts/covert-phase1-acceptance-lib.mjs';

test('UI ledger accepts only the WebSocket counterpart of the facade origin', () => {
  const facade = 'http://127.0.0.1:4780';
  const ui = 'http://127.0.0.1:4174';
  const entries = [
    { origin: facade, method: 'POST', path: '/api/pairing/offer' },
    { origin: facade, method: 'POST', path: '/api/authority/pair' },
  ];
  const classify = socket => classifyUiLedger(entries, [socket], [], {}, facade, ui);

  assert.deepEqual(classify({ origin: 'ws://127.0.0.1:4780', path: '/ws' }), []);
  for (const socket of [
    { origin: 'http://127.0.0.1:4780', path: '/ws' },
    { origin: 'ws://localhost:4780', path: '/ws' },
    { origin: 'ws://127.0.0.1:4781', path: '/ws' },
    { origin: 'ws://127.0.0.1:4780', path: '/other' },
  ]) {
    assert.ok(classify(socket).includes('UNCLASSIFIED_WEBSOCKET'), JSON.stringify(socket));
  }
});

test('repoSnapshot reads the index of a linked Git worktree', async t => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'covert-phase1-snapshot-test-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const main = path.join(scratch, 'main');
  const linked = path.join(scratch, 'linked');
  fs.mkdirSync(main, { recursive: true });
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  const git = (root, args) => execFileSync('git', ['-C', root, ...args], {
    env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  }).trim();

  git(main, ['init', '-b', 'fixture']);
  git(main, ['config', 'user.name', 'Phase1 Snapshot Test']);
  git(main, ['config', 'user.email', 'phase1@fixture.invalid']);
  fs.writeFileSync(path.join(main, 'tracked.txt'), 'tracked fixture\n');
  git(main, ['add', '--', 'tracked.txt']);
  git(main, ['commit', '-m', 'snapshot fixture']);
  git(main, ['worktree', 'add', '-b', 'linked', linked]);

  const reportedIndex = git(linked, ['rev-parse', '--git-path', 'index']);
  const indexFile = path.resolve(linked, reportedIndex);
  const expectedIndexHash = sha256(fs.readFileSync(indexFile));
  const snapshot = await repoSnapshot(linked);

  assert.equal(snapshot.index_sha256, expectedIndexHash);
});

test('browserBundleIdentity binds the typed HTML entry to its exact module bytes', async t => {
  assert.equal(typeof acceptanceLib.browserBundleIdentity, 'function');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'covert-phase1-bundle-test-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const dist = path.join(scratch, 'browser', 'dist');
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  const html = '<script type="module" crossorigin src="/assets/index-fixture.js"></script>';
  const moduleBytes = Buffer.from('window.addEventListener("pagehide", () => {});\n');
  fs.writeFileSync(path.join(dist, 'index.html'), html);
  fs.writeFileSync(path.join(dist, 'assets', 'index-fixture.js'), moduleBytes);

  assert.deepEqual(acceptanceLib.browserBundleIdentity(scratch), {
    index_sha256: sha256(Buffer.from(html)),
    module_path: 'assets/index-fixture.js',
    module_sha256: sha256(moduleBytes),
  });
});

test('repoSnapshot records a tracked file deleted in the working tree instead of throwing', async t => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'covert-phase1-deleted-test-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const root = path.join(scratch, 'repo');
  fs.mkdirSync(root, { recursive: true });
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  const git = args => execFileSync('git', ['-C', root, ...args], {
    env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  }).trim();

  git(['init', '-b', 'fixture']);
  git(['config', 'user.name', 'Phase1 Deleted Fixture']);
  git(['config', 'user.email', 'phase1@fixture.invalid']);
  fs.writeFileSync(path.join(root, 'kept.txt'), 'kept\n');
  fs.writeFileSync(path.join(root, 'removed.txt'), 'removed\n');
  git(['add', '--', 'kept.txt', 'removed.txt']);
  git(['commit', '-m', 'deleted fixture']);
  fs.rmSync(path.join(root, 'removed.txt'));

  const snapshot = await repoSnapshot(root);
  assert.equal(snapshot.dirty_untracked_file_count, 1);
  assert.equal(snapshot.files.length, 1);
  assert.equal(snapshot.files[0].missing, true);
  assert.equal(snapshot.files[0].sha256, null);

  // The before/after comparison must stay exact: restoring the file has to
  // change the snapshot, so a file appearing or disappearing is still detected.
  fs.writeFileSync(path.join(root, 'removed.txt'), 'restored\n');
  const restored = await repoSnapshot(root);
  assert.notEqual(restored.files_sha256, snapshot.files_sha256);
  assert.equal(restored.files[0].missing, undefined);
});

test('withDeadline clears its deadline timer when the guarded work settles', async () => {
  const originalClear = globalThis.clearTimeout;
  const cleared = [];
  globalThis.clearTimeout = timer => { cleared.push(timer); return originalClear(timer); };
  try {
    assert.equal(await withDeadline(Promise.resolve('ok'), 60000, 'unit'), 'ok');
    assert.equal(cleared.length, 1, 'a settled wait must not leave its deadline timer pending');
    await assert.rejects(() => withDeadline(new Promise(() => {}), 20, 'unit'), /DEADLINE unit/);
    assert.equal(cleared.length, 2, 'an expired deadline must also be cleared');
  } finally {
    globalThis.clearTimeout = originalClear;
  }
});

test('waitFor clears the deadline timer of every attempt', async () => {
  const originalClear = globalThis.clearTimeout;
  let cleared = 0;
  globalThis.clearTimeout = timer => { cleared += 1; return originalClear(timer); };
  try {
    assert.equal(await waitFor(async () => 'ready', 'unit', 1000), 'ready');
    assert.ok(cleared >= 1, 'the attempt deadline timer must be cleared');
  } finally {
    globalThis.clearTimeout = originalClear;
  }
});

test('attachChildLog ends the log stream so the acceptance process can exit', async t => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'covert-phase1-log-test-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const file = path.join(scratch, 'covert-launch.log');
  const child = { stdout: new PassThrough(), stderr: new PassThrough() };
  const log = attachChildLog(child, file);
  child.stdout.write('out\n');
  child.stderr.write('err\n');
  await new Promise(resolve => setImmediate(resolve));
  await log.close();
  assert.equal(log.stream.writableEnded, true, 'an open write stream would keep the process alive');
  const written = fs.readFileSync(file, 'utf8');
  assert.ok(written.includes('out\n'), written);
  assert.ok(written.includes('err\n'), written);
  await log.close();
  assert.equal(log.stream.writableEnded, true, 'closing twice must stay harmless');
});

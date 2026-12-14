/**
 * CIPHER — REPOSITORY AND GIT-HISTORY PRESERVATION
 *
 * The branch has NO REMOTE CONFIGURED, and the working tree lives on a
 * DEGRADED volume. Every commit since the fork - the R3i/R3j/R3k runtime
 * repairs and the whole evaluation record - exists only in the object store of
 * that working tree. A git bundle carries the history to healthy media.
 *
 * This is deliberately SEPARATE from scripts/backup-restore.mjs, which
 * protects OPERATOR STATE (the CipherHome tree). One protects the code and
 * its history; the other protects identity, memory and journal.
 *
 * The tests run against a SYNTHETIC repository in a temporary directory. They
 * never touch the live repository, never run git against E:\pc-manager, and
 * need no engine.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let modulePromise = null;
const loadModule = () => (modulePromise ??= import(pathToFileURL(path.join(SRC, 'scripts', 'repo-preserve.mjs')).href));

/** A tiny git repository with one commit and one untracked evidence file. */
function makeSyntheticRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-fixture-'));
  const g = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  g('init', '--quiet', '--initial-branch=main');
  g('config', 'user.email', 'fixture@example.invalid');
  g('config', 'user.name', 'Cipher Fixture');
  fs.writeFileSync(path.join(dir, 'tracked.txt'), 'the committed state\n');
  g('add', 'tracked.txt');
  g('commit', '--quiet', '-m', 'the first commit');
  fs.mkdirSync(path.join(dir, 'artifacts'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'artifacts', 'evidence.json'), '{"kept":true}\n');
  return dir;
}

test('a preserve carries the history AND the untracked evidence', async () => {
  const { preserve } = await loadModule();
  const repo = makeSyntheticRepo();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-preserve-'));

  const result = preserve(target, repo);
  assert.equal(result.tracked, 1, 'the tracked file was not counted');
  assert.equal(result.untracked, 1, 'the untracked evidence was not counted');
  assert.ok(result.commits >= 1, 'no commit was recorded');
  assert.ok(result.bundle_bytes > 0, 'the history bundle is empty');

  const manifest = JSON.parse(fs.readFileSync(path.join(result.preserve_root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.files.length, 2, 'the manifest does not describe both files');
  assert.ok(manifest.files.some((f) => f.path === 'artifacts/evidence.json'),
    'the untracked evidence is missing from the manifest');
  assert.ok(fs.existsSync(path.join(result.preserve_root, 'repo.bundle')), 'the bundle was not written');
});

test('a drill restores the history and every file', async () => {
  const { preserve, drill } = await loadModule();
  const repo = makeSyntheticRepo();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-preserve-'));
  const drillTarget = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-drill-'));

  const result = preserve(target, repo);
  const r = drill(result.preserve_root, drillTarget);

  assert.equal(r.bundle_cloned, true, `the bundle did not clone:\n${r.errors.join('\n')}`);
  assert.equal(r.head_present, true, 'the recorded HEAD is not in the clone');
  assert.equal(r.files_verified, 2, 'not every preserved file was verified');
  assert.equal(r.files_mismatched, 0, 'a preserved file did not match its hash');
  assert.equal(r.files_missing, 0, 'a preserved file was missing');
  assert.equal(r.verified, true, 'the drill did not certify the preservation');
});

test('a corrupted preserved file is detected', async () => {
  const { preserve, drill } = await loadModule();
  const repo = makeSyntheticRepo();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-preserve-'));
  const drillTarget = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-drill-'));

  const result = preserve(target, repo);
  fs.writeFileSync(path.join(result.preserve_root, 'worktree', 'tracked.txt'), 'tampered\n');

  const r = drill(result.preserve_root, drillTarget);
  assert.equal(r.files_mismatched, 1, 'a corrupted preserved file was not detected');
  assert.equal(r.verified, false, 'the drill certified a corrupted preservation');
});

test('a missing history bundle is detected', async () => {
  const { preserve, drill } = await loadModule();
  const repo = makeSyntheticRepo();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-preserve-'));
  const drillTarget = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-repo-drill-'));

  const result = preserve(target, repo);
  fs.rmSync(path.join(result.preserve_root, 'repo.bundle'));

  const r = drill(result.preserve_root, drillTarget);
  assert.equal(r.bundle_cloned, false, 'a missing bundle was not detected');
  assert.equal(r.verified, false, 'the drill certified a preservation with no history');
});

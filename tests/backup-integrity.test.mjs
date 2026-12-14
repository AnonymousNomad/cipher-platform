/**
 * CIPHER — BACKUP INTEGRITY: NO DUPLICATE ENUMERATION, AND THE RESTORED
 * DESTINATION IS WHAT GETS HASHED
 *
 * Two defects, both measured on the real CipherHome backup.
 *
 * 1. DUPLICATE ENUMERATION. `BACKUP_DIRS` walks the `state/` subtree, and
 *    `BACKUP_FILES` then named `state/projects.json` and
 *    `state/authority.json` explicitly. Both are already inside `state/`, so
 *    both were enumerated TWICE. The verified backup on C: carries 171
 *    manifest records for 169 unique paths, and its `total_bytes` was
 *    inflated by the duplicated files. The count was never wrong by
 *    accident - it was a second enumeration of add.
 *
 * 2. THE DRILL VERIFIED THE WRONG THING. The restore drill hashed the files
 *    in the BACKUP and then copied them out. It never hashed what it wrote,
 *    so a restore that produced the wrong bytes would still have been
 *    reported as verified. The destination is what an operator would boot
 *    from, so the destination is what must be hashed.
 *
 * These tests run against a FIXTURE home (a temporary directory), never the
 * live CipherHome. They perform no engine work and touch no operator data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(SRC, 'scripts', 'backup-restore.mjs');
// On Windows an absolute path is not a valid ESM specifier - it must be a
// file:// URL. Importing the module twice under two URLs would give two
// instances, so the module is loaded ONCE, lazily, and shared.
let modulePromise = null;
const loadModule = () => (modulePromise ??= import(pathToFileURL(path.join(SRC, 'scripts', 'backup-restore.mjs')).href));
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** A throwaway CipherHome-shaped tree. The identity file is created by the
 *  tool itself when it loads, exactly as it would on a real home. */
function makeFixtureHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-fixture-'));
  const write = (rel, content) => {
    const p = path.join(home, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  };
  write('state/authority.json', JSON.stringify({ level: 'operator', grants: [] }));
  write('state/projects.json', JSON.stringify({ projects: [{ id: 'p1' }] }));
  write('state/edition.json', JSON.stringify({ edition: 'operator' }));
  write('memory/note.json', JSON.stringify({ note: 'remember this' }));
  write('journal/entry.json', JSON.stringify({ entry: 'a turn happened' }));
  return home;
}

function runCli(args, home) {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    timeout: 120000,
    env: { ...process.env, CIPHER_HOME: home },
  });
}

/** Take a backup of the fixture and return the manifest. */
function backupFixture(home, target) {
  const r = runCli(['backup', target], home);
  assert.equal(r.status, 0, `the backup failed:\n${r.stderr}`);
  const result = JSON.parse(r.stdout);
  const manifest = JSON.parse(fs.readFileSync(path.join(result.backup_root, 'manifest.json'), 'utf8'));
  return { result, manifest, backupRoot: result.backup_root };
}

test('a backup enumerates each file once', () => {
  const home = makeFixtureHome();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-out-'));
  const { manifest } = backupFixture(home, target);

  const paths = manifest.files.map((f) => f.path);
  const unique = new Set(paths);
  assert.equal(paths.length, unique.size,
    `the manifest enumerates ${paths.length} records for ${unique.size} unique paths`);
  const dupes = paths.filter((p, i) => paths.indexOf(p) !== i);
  assert.deepEqual(dupes, [], 'the manifest enumerates the same path more than once');
});

test('the file count and the byte total describe the same files as the manifest', () => {
  const home = makeFixtureHome();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-out-'));
  const { manifest } = backupFixture(home, target);

  assert.equal(manifest.file_count, manifest.files.length,
    'file_count does not match the number of manifest records');
  assert.equal(manifest.file_count, new Set(manifest.files.map((f) => f.path)).size,
    'file_count does not match the number of unique paths');
  const bytes = manifest.files.reduce((a, f) => a + f.size, 0);
  assert.equal(manifest.total_bytes, bytes,
    `total_bytes (${manifest.total_bytes}) is not the sum of the unique files (${bytes})`);
});

test('the critical files are present exactly once', () => {
  const home = makeFixtureHome();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-out-'));
  const { manifest } = backupFixture(home, target);

  for (const rel of ['state/authority.json', 'state/projects.json']) {
    const hits = manifest.files.filter((f) => f.path === rel);
    assert.equal(hits.length, 1, `${rel} appears ${hits.length} times in the manifest, expected once`);
  }
});

test('the restore drill verifies the hashes of the ACTUAL RESTORED DESTINATION', () => {
  const home = makeFixtureHome();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-out-'));
  const drill = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-drill-'));
  const { manifest, backupRoot } = backupFixture(home, target);

  const r = runCli(['drill', drill, backupRoot], home);
  assert.equal(r.status, 0, `the drill reported a failure:\n${r.stdout}\n${r.stderr}`);
  const results = JSON.parse(r.stdout);

  assert.equal(results.duplicate_paths.length, 0,
    `the manifest holds duplicate paths: ${results.duplicate_paths.join(', ')}`);
  assert.equal(results.restored_files_verified, results.unique_paths,
    'not every unique file was verified in the restored destination');
  assert.equal(results.restored_files_mismatched, 0, 'a restored file did not match its manifest hash');
  assert.equal(results.restored_files_missing, 0, 'a restored file was missing');
  assert.equal(results.verified, true, 'the drill did not certify the restore');

  // And the hashes are the manifest's, checked against the bytes on disk in
  // the drill target - independently of the tool's own counters.
  for (const f of manifest.files) {
    const dest = path.join(drill, f.path);
    assert.ok(fs.existsSync(dest), `${f.path} was not restored`);
    assert.equal(sha256(fs.readFileSync(dest)), f.sha256,
      `the restored ${f.path} does not match the manifest hash`);
  }
});

test('a corrupted RESTORED file is detected (the check is not vacuous)', async () => {
  const home = makeFixtureHome();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-out-'));
  const drill = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-drill-'));
  const { manifest, backupRoot } = backupFixture(home, target);

  const r = runCli(['drill', drill, backupRoot], home);
  assert.equal(r.status, 0, `the drill reported a failure:\n${r.stdout}\n${r.stderr}`);

  // Corrupt ONE restored file, then re-verify the restored tree.
  const victim = path.join(drill, 'state', 'projects.json');
  fs.writeFileSync(victim, '{"projects":[{"id":"tampered"}]}');

  const { verifyRestoredTree } = await loadModule();
  const check = verifyRestoredTree(manifest.files, drill);
  assert.equal(check.files_mismatched, 1,
    'a corrupted restored file was not detected');
  assert.ok(check.errors.some((e) => e.includes('state/projects.json')),
    `the mismatch was not attributed to the tampered file: ${check.errors.join('; ')}`);
  assert.equal(check.files_verified, check.unique_paths - 1,
    'the tampered file was still counted as verified');
});

test('a missing RESTORED file is detected', async () => {
  const home = makeFixtureHome();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-out-'));
  const drill = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-backup-drill-'));
  const { manifest, backupRoot } = backupFixture(home, target);

  const r = runCli(['drill', drill, backupRoot], home);
  assert.equal(r.status, 0, `the drill reported a failure:\n${r.stdout}\n${r.stderr}`);

  fs.rmSync(path.join(drill, 'memory', 'note.json'));

  const { verifyRestoredTree } = await loadModule();
  const check = verifyRestoredTree(manifest.files, drill);
  assert.equal(check.files_missing, 1, 'a missing restored file was not detected');
  assert.ok(check.errors.some((e) => e.includes('memory/note.json')),
    `the absence was not attributed to the missing file: ${check.errors.join('; ')}`);
});

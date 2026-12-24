// WS-7b items 6 and 7: tracked-files-only artifact manifest, BUILD.json writer
// and repo wiring. Every case uses a temp tree and an injected git seam; no git
// command runs and no daemon starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACT_URL = pathToFileURL(path.join(REPO, 'scripts', 'phase10-artifact.mjs')).href;
const BUILD_JSON_URL = pathToFileURL(path.join(REPO, 'scripts', 'write-build-json.mjs')).href;
const IDENTITY_URL = pathToFileURL(path.join(REPO, 'src', 'engine', 'certified-identity.mjs')).href;

const loadArtifact = () => import(ARTIFACT_URL);
const loadBuildJson = () => import(BUILD_JSON_URL);

function tempTree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-artifact-src-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

function fakeGit({ tracked = [], head = 'a'.repeat(40), porcelain = '', failLs = false, failHead = false, failStatus = false } = {}) {
  const calls = [];
  const git = (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'ls-files') {
      return failLs
        ? { ok: false, out: '', error: 'not a git repository' }
        : { ok: true, out: tracked.length ? tracked.join('\0') + '\0' : '' };
    }
    if (args[0] === 'rev-parse') {
      return failHead ? { ok: false, out: '', error: 'git failed' } : { ok: true, out: head + '\n' };
    }
    if (args[0] === 'status') {
      return failStatus ? { ok: false, out: '', error: 'git failed' } : { ok: true, out: porcelain };
    }
    return { ok: false, out: '', error: 'unexpected git call: ' + args.join(' ') };
  };
  git.calls = calls;
  return git;
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

test('listTrackedFiles runs git ls-files -z and returns sorted normalized paths', async () => {
  const { listTrackedFiles } = await loadArtifact();
  const git = fakeGit({ tracked: ['sub\\b.txt', 'a.txt', 'sub/b.txt'] });
  const files = listTrackedFiles(tempTree({}), { git });
  assert.deepEqual(files, ['a.txt', 'sub/b.txt', 'sub/b.txt'].filter((v, i, a) => a.indexOf(v) === i));
  assert.ok(git.calls.includes('ls-files -z'));
});

test('listTrackedFiles throws GIT_LS_FILES_FAILED when git cannot list files', async () => {
  const { listTrackedFiles } = await loadArtifact();
  assert.throws(
    () => listTrackedFiles(tempTree({}), { git: fakeGit({ failLs: true }) }),
    (err) => err.code === 'GIT_LS_FILES_FAILED',
  );
});

test('buildManifest covers tracked files only and excludes untracked output', async () => {
  const { buildManifest } = await loadArtifact();
  const root = tempTree({
    'a.txt': 'alpha\n',
    'sub/b.txt': 'beta\n',
    'untracked.txt': 'not tracked\n',
    'artifacts/out.json': '{}\n',
  });
  const git = fakeGit({ tracked: ['sub/b.txt', 'a.txt'], head: 'c'.repeat(40) });
  const manifest = buildManifest(root, { git });
  const paths = manifest.files.map((row) => row.path);
  assert.deepEqual(paths, ['a.txt', 'sub/b.txt']);
  assert.equal(manifest.file_count, 2);
  assert.ok(!paths.includes('untracked.txt'));
  assert.ok(!paths.includes('artifacts/out.json'));

  const rows = [
    { path: 'a.txt', content: 'alpha\n' },
    { path: 'sub/b.txt', content: 'beta\n' },
  ].map((r) => ({
    path: r.path,
    bytes: Buffer.byteLength(r.content),
    sha256: sha256(r.content),
  }));
  const expectedTree = sha256(rows.map((r) => r.path + '\0' + String(r.bytes) + '\0' + r.sha256 + '\n').join(''));
  assert.equal(manifest.tree_sha256, expectedTree);
  assert.equal(manifest.total_bytes, rows.reduce((n, r) => n + r.bytes, 0));
});

test('buildManifest carries source.commit and source.dirty from git', async () => {
  const { buildManifest } = await loadArtifact();
  const root = tempTree({ 'a.txt': 'alpha\n' });
  const clean = buildManifest(root, { git: fakeGit({ tracked: ['a.txt'], head: 'd'.repeat(40), porcelain: '' }) });
  assert.equal(clean.source.commit, 'd'.repeat(40));
  assert.equal(clean.source.dirty, false);

  const dirty = buildManifest(root, { git: fakeGit({ tracked: ['a.txt'], head: 'd'.repeat(40), porcelain: ' M a.txt\n' }) });
  assert.equal(dirty.source.dirty, true);
});

test('the manifest tree hash does not depend on git listing order', async () => {
  const { buildManifest } = await loadArtifact();
  const root = tempTree({ 'a.txt': 'alpha\n', 'sub/b.txt': 'beta\n' });
  const m1 = buildManifest(root, { git: fakeGit({ tracked: ['a.txt', 'sub/b.txt'] }) });
  const m2 = buildManifest(root, { git: fakeGit({ tracked: ['sub/b.txt', 'a.txt'] }) });
  assert.equal(m1.tree_sha256, m2.tree_sha256);
  assert.deepEqual(m1.files, m2.files);
});

test('sourceState never claims clean when the status probe fails', async () => {
  const { sourceState } = await loadArtifact();
  const state = sourceState(tempTree({}), { git: fakeGit({ failStatus: true, head: 'e'.repeat(40) }) });
  assert.equal(state.commit, 'e'.repeat(40));
  assert.equal(state.dirty, true);
});

test('sourceState throws GIT_HEAD_UNREADABLE when rev-parse fails', async () => {
  const { sourceState } = await loadArtifact();
  assert.throws(
    () => sourceState(tempTree({}), { git: fakeGit({ failHead: true }) }),
    (err) => err.code === 'GIT_HEAD_UNREADABLE',
  );
});

test('buildManifest throws TRACKED_FILE_MISSING when a tracked file is absent on disk', async () => {
  const { buildManifest } = await loadArtifact();
  const root = tempTree({ 'a.txt': 'alpha\n' });
  assert.throws(
    () => buildManifest(root, { git: fakeGit({ tracked: ['a.txt', 'missing.txt'] }) }),
    (err) => err.code === 'TRACKED_FILE_MISSING' && /missing\.txt/.test(err.message),
  );
});

test('buildStampFromManifest writes the BUILD.json contract with the written pins', async () => {
  const { buildManifest } = await loadArtifact();
  const { buildStampFromManifest } = await loadBuildJson();
  const { CERTIFIED_BUILD_ID, CERTIFIED_MODEL_SHA256 } = await import(IDENTITY_URL);

  const root = tempTree({ 'a.txt': 'alpha\n' });
  const manifest = buildManifest(root, { git: fakeGit({ tracked: ['a.txt'], head: 'f'.repeat(40) }) });
  const stamp = buildStampFromManifest(manifest, { now: '2026-12-23T00:00:00.000Z', node: 'v26.4.0' });

  assert.deepEqual(Object.keys(stamp), ['schema', 'generated_at', 'source', 'tree_sha256', 'node', 'engine_build_id', 'models']);
  assert.equal(stamp.generated_at, '2026-12-23T00:00:00.000Z');
  assert.deepEqual(stamp.source, { commit: 'f'.repeat(40), dirty: false });
  assert.equal(stamp.tree_sha256, manifest.tree_sha256);
  assert.equal(stamp.node, 'v26.4.0');
  assert.equal(stamp.engine_build_id, CERTIFIED_BUILD_ID);
  assert.equal(stamp.models.certified_sha256, CERTIFIED_MODEL_SHA256);
});

test('writeBuildJson writes BUILD.json at the root and keeps the commit contract', async () => {
  const { writeBuildJson } = await loadBuildJson();
  const root = tempTree({ 'a.txt': 'alpha\n' });
  const git = fakeGit({ tracked: ['a.txt'], head: '1234567890abcdef1234567890abcdef12345678', porcelain: ' M a.txt\n' });
  const result = writeBuildJson({ root, git, now: '2026-12-23T01:02:03.000Z', node: 'v26.4.0' });
  const file = path.join(root, 'BUILD.json');
  assert.equal(result.outFile, file);
  const raw = fs.readFileSync(file, 'utf8');
  assert.ok(raw.endsWith('\n'));
  const stamp = JSON.parse(raw);
  assert.equal(stamp.source.commit, '1234567890abcdef1234567890abcdef12345678');
  assert.equal(stamp.source.dirty, true);
  assert.equal(stamp.tree_sha256, result.record.tree_sha256);
  assert.ok(Array.isArray(result.record.models) === false && result.record.models && typeof result.record.models === 'object');
});

test('.gitignore ignores BUILD.json so the tracked-tree hash is not self-referential', () => {
  const text = fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8');
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  assert.ok(lines.includes('BUILD.json'), '.gitignore must list BUILD.json');
});

test('package.json exposes the build-stamp and phase-10 gate scripts', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['build:stamp'], 'node scripts/write-build-json.mjs');
  assert.equal(pkg.scripts['gate:artifact'], 'node scripts/phase10-artifact.mjs');
  assert.equal(pkg.scripts['gate:clean-install'], 'node scripts/phase10-clean-install.mjs');
  assert.match(String(pkg.scripts.test || ''), /--import \.\/tests\/isolation\.mjs/);
});

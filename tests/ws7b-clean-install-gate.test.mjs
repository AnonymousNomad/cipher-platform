// WS-7b item 6: the repo-owned clean-install gate's pure boundaries. The gate
// itself boots a daemon and is run by hand; these tests never start a process,
// never touch a live home and never open a listening socket.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GATE_URL = pathToFileURL(path.join(REPO, 'scripts', 'phase10-clean-install.mjs')).href;
const ARTIFACT_URL = pathToFileURL(path.join(REPO, 'scripts', 'phase10-artifact.mjs')).href;
const BUILD_JSON_URL = pathToFileURL(path.join(REPO, 'scripts', 'write-build-json.mjs')).href;

const loadGate = () => import(GATE_URL);
const loadArtifact = () => import(ARTIFACT_URL);
const loadBuildJson = () => import(BUILD_JSON_URL);

function tempTree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-gate-src-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return root;
}

function fakeGit({ tracked = [], head = 'b'.repeat(40), porcelain = '' } = {}) {
  return (args) => {
    if (args[0] === 'ls-files') return { ok: true, out: tracked.length ? tracked.join('\0') + '\0' : '' };
    if (args[0] === 'rev-parse') return { ok: true, out: head + '\n' };
    if (args[0] === 'status') return { ok: true, out: porcelain };
    return { ok: false, out: '', error: 'unexpected git call' };
  };
}

test('verifySource passes when the tracked tree still matches the manifest', async () => {
  const { verifySource } = await loadGate();
  const { buildManifest, hashFiles } = await loadArtifact();
  const root = tempTree({ 'a.txt': 'alpha\n', 'sub/b.txt': 'beta\n' });
  const manifest = buildManifest(root, { git: fakeGit({ tracked: ['a.txt', 'sub/b.txt'] }) });
  const check = verifySource(root, manifest, { compute: (r) => hashFiles(r, ['a.txt', 'sub/b.txt']) });
  assert.equal(check.ok, true);
  assert.equal(check.detail.manifest, manifest.tree_sha256);
  assert.equal(check.detail.now, manifest.tree_sha256);
  assert.equal(check.detail.file_count, 2);
});

test('verifySource fails when a tracked file changed after the manifest was taken', async () => {
  const { verifySource } = await loadGate();
  const { buildManifest, hashFiles } = await loadArtifact();
  const root = tempTree({ 'a.txt': 'alpha\n', 'sub/b.txt': 'beta\n' });
  const manifest = buildManifest(root, { git: fakeGit({ tracked: ['a.txt', 'sub/b.txt'] }) });
  fs.writeFileSync(path.join(root, 'a.txt'), 'alpha changed\n', 'utf8');
  const check = verifySource(root, manifest, { compute: (r) => hashFiles(r, ['a.txt', 'sub/b.txt']) });
  assert.equal(check.ok, false);
  assert.notEqual(check.detail.now, manifest.tree_sha256);
});

test('copyManifestFiles copies exactly the manifest files and nothing untracked', async () => {
  const { copyManifestFiles } = await loadGate();
  const { buildManifest } = await loadArtifact();
  const root = tempTree({
    'a.txt': 'alpha\n',
    'sub/b.txt': 'beta\n',
    'untracked.txt': 'not in the artifact\n',
    'artifacts/output.bin': 'output\n',
  });
  const manifest = buildManifest(root, { git: fakeGit({ tracked: ['a.txt', 'sub/b.txt'] }) });
  const installDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-gate-install-'));
  const result = copyManifestFiles(root, manifest, installDir);
  assert.equal(result.ok, true);
  assert.equal(result.tree_sha256, manifest.tree_sha256);
  assert.equal(result.file_count, 2);
  assert.equal(fs.readFileSync(path.join(installDir, 'a.txt'), 'utf8'), 'alpha\n');
  assert.equal(fs.readFileSync(path.join(installDir, 'sub', 'b.txt'), 'utf8'), 'beta\n');
  assert.equal(fs.existsSync(path.join(installDir, 'untracked.txt')), false);
  assert.equal(fs.existsSync(path.join(installDir, 'artifacts')), false);
});

test('copyManifestFiles refuses a manifest path that escapes the install directory', async () => {
  const { copyManifestFiles } = await loadGate();
  const root = tempTree({ 'a.txt': 'alpha\n' });
  const installDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-gate-unsafe-'));
  const manifest = {
    tree_sha256: '0'.repeat(64),
    files: [{ path: '../escape.txt', bytes: 5, sha256: '0'.repeat(64) }],
  };
  assert.throws(
    () => copyManifestFiles(root, manifest, installDir),
    (err) => err.code === 'MANIFEST_PATH_UNSAFE',
  );
  assert.equal(fs.existsSync(path.join(installDir, '..', 'escape.txt')), false);
});

test('expectedBuild truncates to 12 hex and appends +dirty only when dirty', async () => {
  const { expectedBuild } = await loadGate();
  assert.equal(expectedBuild({ source: { commit: 'abcdef0123456789abcdef', dirty: false } }), 'abcdef012345');
  assert.equal(expectedBuild({ source: { commit: 'abcdef0123456789abcdef', dirty: true } }), 'abcdef012345+dirty');
  assert.equal(expectedBuild({ source: { commit: 'unknown', dirty: false } }), null);
  assert.equal(expectedBuild({}), null);
  assert.equal(expectedBuild(null), null);
});

test('checkHealth passes only when /health names the BUILD.json commit', async () => {
  const { checkHealth } = await loadGate();
  const stamp = { source: { commit: 'abcdef0123456789abcdef', dirty: false } };
  const good = checkHealth({ status: 200, json: { service: 'cipher', version: '0.1.0', build: 'abcdef012345' } }, stamp);
  assert.equal(good.ok, true);
  assert.equal(good.detail.expected, 'abcdef012345');

  const dirtyStamp = { source: { commit: 'abcdef0123456789abcdef', dirty: true } };
  const dirty = checkHealth({ status: 200, json: { build: 'abcdef012345+dirty' } }, dirtyStamp);
  assert.equal(dirty.ok, true);

  const unknown = checkHealth({ status: 200, json: { build: 'unknown' } }, stamp);
  assert.equal(unknown.ok, false);

  const mismatch = checkHealth({ status: 200, json: { build: '999999999999' } }, stamp);
  assert.equal(mismatch.ok, false);

  const missing = checkHealth({ status: 200, json: {} }, stamp);
  assert.equal(missing.ok, false);

  const badStatus = checkHealth({ status: 503, json: { build: 'abcdef012345' } }, stamp);
  assert.equal(badStatus.ok, false);
});

test('buildInstallEnv isolates the home, pins a nonexistent engine and clears refusal vars', async () => {
  const { buildInstallEnv } = await loadGate();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-gate-env-home-'));
  const engineExe = path.join(home, 'no-engine', 'covert-engine.exe');
  const baseEnv = {
    ...process.env,
    CIPHER_SILENT_ORIGINS: 'https://example.invalid',
    COVERT_CERTIFIED_BUILD_ID: 'override',
    COVERT_CERTIFIED_BINARY_SHA256: 'f'.repeat(64),
    CIPHER_ALLOW_CERT_OVERRIDES: '1',
  };
  const env = buildInstallEnv({ baseEnv, home, port: 18881, enginePort: 18882, engineExe });
  assert.equal(env.CIPHER_HOME, home);
  assert.equal(env.CIPHER_PORT, '18881');
  assert.equal(env.COVERT_PORT, '18882');
  assert.equal(env.COVERT_ENGINE_EXE, engineExe);
  assert.equal(fs.existsSync(env.COVERT_ENGINE_EXE), false);
  assert.equal(env.COVERT_TOKEN_FILE, path.join(home, 'state', 'engine-token'));
  assert.equal('CIPHER_SILENT_ORIGINS' in env, false);
  assert.equal('COVERT_CERTIFIED_BUILD_ID' in env, false);
  assert.equal('COVERT_CERTIFIED_BINARY_SHA256' in env, false);
  assert.equal('CIPHER_ALLOW_CERT_OVERRIDES' in env, false);
  assert.equal(baseEnv.CIPHER_HOME === home, false);
});

test('a copy with its written BUILD.json satisfies the health expectation', async () => {
  const { copyManifestFiles, expectedBuild, checkHealth } = await loadGate();
  const { buildManifest } = await loadArtifact();
  const { buildStampFromManifest, writeStampFile } = await loadBuildJson();
  const root = tempTree({ 'a.txt': 'alpha\n' });
  const manifest = buildManifest(root, { git: fakeGit({ tracked: ['a.txt'], head: 'c'.repeat(40) }) });
  const installDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-gate-stamp-'));
  copyManifestFiles(root, manifest, installDir);
  const stamp = buildStampFromManifest(manifest, { now: '2026-12-23T00:00:00.000Z', node: 'v26.4.0' });
  const file = writeStampFile(installDir, stamp);
  assert.equal(file, path.join(installDir, 'BUILD.json'));
  const written = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(written.source, { commit: 'c'.repeat(40), dirty: false });
  const check = checkHealth({ status: 200, json: { build: expectedBuild(written) } }, written);
  assert.equal(check.ok, true);
});

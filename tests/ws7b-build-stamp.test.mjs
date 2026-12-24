// WS-7b item 7: BUILD.json fallback extraction (src/build-stamp.mjs) and the
// src/config.mjs call site. Pure unit tests over temp directories; no daemon
// starts, no git command is issued by the test (the config call-site case runs
// in a temp tree that is not a repository, so config's own git probe cannot
// answer and the BUILD.json fallback is what answers).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD_STAMP_URL = pathToFileURL(path.join(REPO, 'src', 'build-stamp.mjs')).href;

const loadBuildStamp = () => import(BUILD_STAMP_URL);

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', 'utf8');
}

test('readBuildStamp reads source.commit from ROOT/BUILD.json and truncates to 12 hex', async () => {
  const { readBuildStamp } = await loadBuildStamp();
  const root = tempDir('cipher-stamp-root-');
  writeJson(path.join(root, 'BUILD.json'), {
    schema: 'cipher-build/1',
    source: { commit: 'abcdef0123456789abcdef', dirty: false },
  });
  assert.equal(readBuildStamp(root), 'abcdef012345');
});

test('readBuildStamp appends +dirty when source.dirty is true', async () => {
  const { readBuildStamp } = await loadBuildStamp();
  const root = tempDir('cipher-stamp-dirty-');
  writeJson(path.join(root, 'BUILD.json'), {
    source: { commit: '0123456789abcdef0123', dirty: true },
  });
  assert.equal(readBuildStamp(root), '0123456789ab+dirty');
});

test('readBuildStamp falls back to ROOT/../BUILD.json', async () => {
  const { readBuildStamp } = await loadBuildStamp();
  const base = tempDir('cipher-stamp-parent-');
  const app = path.join(base, 'app');
  fs.mkdirSync(app, { recursive: true });
  writeJson(path.join(base, 'BUILD.json'), { source: { commit: 'fedcba9876543210fedc', dirty: false } });
  assert.equal(readBuildStamp(app), 'fedcba987654');
});

test('readBuildStamp prefers ROOT/BUILD.json over ROOT/../BUILD.json', async () => {
  const { readBuildStamp } = await loadBuildStamp();
  const base = tempDir('cipher-stamp-precedence-');
  const app = path.join(base, 'app');
  fs.mkdirSync(app, { recursive: true });
  writeJson(path.join(base, 'BUILD.json'), { source: { commit: '11111111111111111111', dirty: false } });
  writeJson(path.join(app, 'BUILD.json'), { source: { commit: '22222222222222222222', dirty: false } });
  assert.equal(readBuildStamp(app), '222222222222');
});

test('readBuildStamp returns null for missing, malformed or commit-less BUILD.json', async () => {
  const { readBuildStamp } = await loadBuildStamp();
  const empty = tempDir('cipher-stamp-empty-');
  assert.equal(readBuildStamp(empty), null);

  const malformed = tempDir('cipher-stamp-bad-');
  writeJson(path.join(malformed, 'BUILD.json'), '{not json');
  assert.equal(readBuildStamp(malformed), null);

  const noCommit = tempDir('cipher-stamp-nocommit-');
  writeJson(path.join(noCommit, 'BUILD.json'), { source: { dirty: false } });
  assert.equal(readBuildStamp(noCommit), null);

  const nonString = tempDir('cipher-stamp-nonstring-');
  writeJson(path.join(nonString, 'BUILD.json'), { source: { commit: 12345 } });
  assert.equal(readBuildStamp(nonString), null);
});

function makeConfigApp({ rootStamp, parentStamp } = {}) {
  const base = tempDir('cipher-stamp-config-');
  const app = path.join(base, 'app');
  const src = path.join(app, 'src');
  fs.mkdirSync(src, { recursive: true });
  for (const name of ['config.mjs', 'home-guard.mjs', 'build-stamp.mjs']) {
    fs.copyFileSync(path.join(REPO, 'src', name), path.join(src, name));
  }
  if (rootStamp !== undefined) writeJson(path.join(app, 'BUILD.json'), rootStamp);
  if (parentStamp !== undefined) writeJson(path.join(base, 'BUILD.json'), parentStamp);
  return { base, app, home: path.join(base, 'home') };
}

function readConfigBuild(app, home) {
  const env = {
    ...process.env,
    CIPHER_HOME: home,
    CIPHER_EDITION: '',
    CIPHER_SILENT_ORIGINS: '',
    COVERT_CERTIFIED_BUILD_ID: '',
    COVERT_CERTIFIED_BINARY_SHA256: '',
    CIPHER_ALLOW_CERT_OVERRIDES: '',
  };
  const configUrl = pathToFileURL(path.join(app, 'src', 'config.mjs')).href;
  const r = spawnSync(process.execPath, [
    '--input-type=module', '-e',
    'const c = await import(' + JSON.stringify(configUrl) + '); console.log(JSON.stringify({ build: c.BUILD }));',
  ], { cwd: app, env, encoding: 'utf8', timeout: 30000, windowsHide: true });
  assert.equal(r.status, 0, 'config import must succeed: ' + String(r.stderr || ''));
  return JSON.parse(r.stdout.trim()).build;
}

test('config.mjs reports the BUILD.json commit when git cannot answer', () => {
  const { app, home } = makeConfigApp({
    rootStamp: { schema: 'cipher-build/1', source: { commit: 'abcdef0123456789abcdef', dirty: false } },
  });
  assert.equal(readConfigBuild(app, home), 'abcdef012345');
});

test('config.mjs reports commit+dirty from BUILD.json when source.dirty is true', () => {
  const { app, home } = makeConfigApp({
    rootStamp: { schema: 'cipher-build/1', source: { commit: 'abcdef0123456789abcdef', dirty: true } },
  });
  assert.equal(readConfigBuild(app, home), 'abcdef012345+dirty');
});

test('config.mjs reads the parent BUILD.json fallback', () => {
  const { app, home } = makeConfigApp({
    parentStamp: { schema: 'cipher-build/1', source: { commit: '99999999999999999999', dirty: false } },
  });
  assert.equal(readConfigBuild(app, home), '999999999999');
});

test('config.mjs keeps BUILD=unknown when BUILD.json is missing or malformed', () => {
  const missing = makeConfigApp({});
  assert.equal(readConfigBuild(missing.app, missing.home), 'unknown');

  const malformed = makeConfigApp({ rootStamp: '{broken' });
  assert.equal(readConfigBuild(malformed.app, malformed.home), 'unknown');

  const noCommit = makeConfigApp({ rootStamp: { source: { dirty: false } } });
  assert.equal(readConfigBuild(noCommit.app, noCommit.home), 'unknown');
});

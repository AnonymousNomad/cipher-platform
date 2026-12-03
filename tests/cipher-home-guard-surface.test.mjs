// Guard SURFACE contract: every entry point that touches CIPHER_HOME must
// refuse a guarded home - including the ones that never import src/config.mjs.
//
// MEASURED 2026-12-03: the first guard lived only in src/config.mjs. A
// whole-tree scan found entry points that read CIPHER_HOME and write inside it
// without importing config at all, so a guarded home could still have received
// Cipher state. This test locks the widened surface.
//
// The behavioural cases run in CHILD PROCESSES: the guard must refuse at
// import, and a module already imported in this process cannot be re-imported
// with a different home.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SAFE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-guard-surface-'));
process.env.CIPHER_HOME = SAFE_HOME;

const url = (rel) => pathToFileURL(path.join(REPO, ...rel.split('/'))).href;
const guard = await import(url('src/home-guard.mjs'));
const config = await import(url('src/config.mjs'));

const GUARDED = os.homedir();

function runNode(code, home) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: REPO,
    env: { ...process.env, CIPHER_HOME: home },
    encoding: 'utf8',
    timeout: 120000,
  });
}

test('config still exports the guard and agrees with home-guard', () => {
  assert.equal(typeof config.unsafeCipherHomeReason, 'function');
  assert.equal(config.unsafeCipherHomeReason(GUARDED), guard.unsafeCipherHomeReason(GUARDED));
  assert.equal(config.unsafeCipherHomeReason(SAFE_HOME), null);
  assert.equal(config.CIPHER_HOME, SAFE_HOME);
});

test('assertSafeCipherHome resolves a safe home and refuses a guarded one', () => {
  assert.equal(guard.assertSafeCipherHome(SAFE_HOME, 'test'), path.resolve(SAFE_HOME));
  assert.throws(() => guard.assertSafeCipherHome(GUARDED, 'test'), (e) => e.code === 'CIPHER_HOME_UNSAFE');
  assert.throws(
    () => guard.assertSafeCipherHome(path.parse(GUARDED).root, 'test'),
    (e) => e.code === 'CIPHER_HOME_UNSAFE'
  );
});

test('a home INSIDE the profile is still accepted', () => {
  const inside = path.join(GUARDED, 'AppData', 'Local', 'Temp', 'cipher-guard-inside-' + Date.now());
  assert.equal(guard.unsafeCipherHomeReason(inside), null);
});

test('storage.mjs refuses a guarded home at import (it never imports config)', () => {
  const r = runNode('await import(' + JSON.stringify(url('src/workstation/v0/storage.mjs')) + ');', GUARDED);
  assert.notEqual(r.status, 0, 'the import must fail');
  assert.match(r.stderr, /CIPHER_HOME_UNSAFE/);
});

test('boot-selection.mjs refuses a guarded home at import (main imports it before config)', () => {
  const r = runNode('await import(' + JSON.stringify(url('src/models/boot-selection.mjs')) + ');', GUARDED);
  assert.notEqual(r.status, 0, 'the import must fail');
  assert.match(r.stderr, /CIPHER_HOME_UNSAFE/);
});

test('home.mjs refuses a guarded home at import', () => {
  const r = runNode('await import(' + JSON.stringify(url('src/home.mjs')) + ');', GUARDED);
  assert.notEqual(r.status, 0, 'the import must fail');
  assert.match(r.stderr, /CIPHER_HOME_UNSAFE/);
});

test('a safe home still imports every guarded module', () => {
  const code =
    'const s = await import(' + JSON.stringify(url('src/workstation/v0/storage.mjs')) + ');' +
    'const b = await import(' + JSON.stringify(url('src/models/boot-selection.mjs')) + ');' +
    'const h = await import(' + JSON.stringify(url('src/home.mjs')) + ');' +
    'if (typeof s.storageHealth !== "function") throw new Error("storageHealth missing");' +
    'if (typeof b.selectionBoot !== "object") throw new Error("selectionBoot missing");' +
    'if (h.homePath("x") !== ' + JSON.stringify(path.join(SAFE_HOME, 'x')) + ') throw new Error("homePath wrong: " + h.homePath("x"));';
  const r = runNode(code, SAFE_HOME);
  assert.equal(r.status, 0, r.stderr);
});

test('every src module that reads process.env.CIPHER_HOME imports the guard', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!e.name.endsWith('.mjs')) continue;
      const text = fs.readFileSync(full, 'utf8');
      if (!/process\.env\.CIPHER_HOME/.test(text)) continue;
      if (!/from\s+['"][^'"]*home-guard\.mjs['"]/.test(text)) offenders.push(path.relative(REPO, full));
    }
  };
  walk(path.join(REPO, 'src'));
  assert.deepEqual(offenders, [], 'these modules read CIPHER_HOME without importing the guard');
});

test('the widened scripts import and call the guard (static check, not behavioural)', () => {
  for (const rel of [
    'scripts/adopt-project.mjs',
    'scripts/commission-fixtures.mjs',
    'scripts/acceptance-battery.mjs',
    'scripts/model-compare.mjs',
    'scripts/migration/snapshot.mjs',
  ]) {
    const text = fs.readFileSync(path.join(REPO, ...rel.split('/')), 'utf8');
    assert.match(text, /assertSafeCipherHome/, rel + ' must call the guard');
    assert.match(text, /from\s+['"][^'"]*home-guard\.mjs['"]/, rel + ' must import the guard');
  }
});

import test from 'node:test';
import assert from 'assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const launcherPath = path.join(repo, 'scripts', 'cipher-service.cmd');
const launcher = fs.readFileSync(launcherPath, 'utf8');

const DOSSIER_BIN = 'E:\\covert-engine\\target\\debug\\covert-dossier.exe';
const DOSSIER_STORE = path.join(repo, 'artifacts', 'dossier-resident-20261213', 'store');

// The launcher writes a machine-specific value only when the operator has not
// already named one (WS-7 item 3 made these paths env-overridable, so the line
// is now `if not defined X set "X=..."`). Read the DEFAULT the launcher itself
// would apply: the assertion is about the value that binds, not about the shape
// of the line that writes it. The paths stay exact.
function launcherDefault(name) {
  let value = null;
  for (const raw of launcher.split(/\r?\n/)) {
    const line = raw.trim();
    const plain = line.match(/^set\s+"?([A-Za-z0-9_]+)=(.*?)"?$/);
    if (plain && plain[1] === name) { value = plain[2]; continue; }
    const guarded = line.match(/^if not defined ([A-Za-z0-9_]+) set\s+"?([A-Za-z0-9_]+)=(.*?)"?$/i);
    if (guarded && guarded[2] === name) { value = guarded[3]; }
  }
  return value;
}

test('the production launcher binds the owner-accepted dossier by path, never a credential', () => {
  assert.equal(launcherDefault('CIPHER_DOSSIER_BIN'), DOSSIER_BIN);
  const store = launcherDefault('CIPHER_DOSSIER_STORE');
  assert.ok(store, 'the launcher must bind a dossier store');
  assert.equal(path.normalize(store.replace(/%APP_DIR%/gi, repo)), DOSSIER_STORE);
  assert.match(launcher, /accepted revision|owner-accepted/i, 'the launcher must distinguish accepted evidence from a fixture');
  assert.doesNotMatch(launcher, /CIPHER_CLOUD_[A-Z0-9_]*KEY/);
});

test('the launcher derives its own paths and honours the home and port it is given', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-launcher-print-'));
  const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: '8899', CIPHER_NODE: process.execPath };
  delete env.CIPHER_DOSSIER_BIN;
  delete env.CIPHER_DOSSIER_STORE;
  delete env.CIPHER_SILENT_ORIGINS;
  delete env.COVERT_CERTIFIED_BUILD_ID;
  delete env.COVERT_CERTIFIED_BINARY_SHA256;
  const r = spawnSync(process.env.ComSpec || 'cmd.exe', ['/c', launcherPath, '--print-config'], {
    env, cwd: repo, encoding: 'utf8', timeout: 60000, windowsHide: true,
  });
  const out = String(r.stdout || '') + String(r.stderr || '');
  assert.equal(r.status, 0, 'the launcher must answer --print-config: ' + out);
  assert.match(out, /^repo=/m);
  assert.match(out, /^node=/m);
  assert.match(out, new RegExp('^home=' + home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'm'));
  assert.match(out, /^port=8899$/m);
});

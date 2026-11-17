import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('operating profile persists across process restart without changing identity', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-profile-test-'));
  const env = { ...process.env, CIPHER_HOME: home };
  const moduleUrl = new URL('../src/operating-profile.mjs', import.meta.url).href;
  const firstRun = spawnSync(process.execPath, ['--input-type=module', '-e', `
    const p = await import(${JSON.stringify(moduleUrl)});
    const before = p.operatingProfile();
    const personal = p.setOperatingProfile('personal');
    let invalid = false;
    try { p.setOperatingProfile('admin'); } catch (error) { invalid = error.message === 'OPERATING_PROFILE_INVALID'; }
    console.log(JSON.stringify({ before: before.mode, after: personal.mode, invalid }));
  `], { cwd: repo, env, encoding: 'utf8' });
  assert.equal(firstRun.status, 0, firstRun.stderr);
  assert.deepEqual(JSON.parse(firstRun.stdout.trim()), { before: 'developer', after: 'personal', invalid: true });

  const afterRestart = spawnSync(process.execPath, ['--input-type=module', '-e', `
    const p = await import(${JSON.stringify(moduleUrl)});
    console.log(JSON.stringify(p.operatingProfile()));
  `], { cwd: repo, env, encoding: 'utf8' });
  try {
    assert.equal(afterRestart.status, 0, afterRestart.stderr);
    const profile = JSON.parse(afterRestart.stdout.trim());
    assert.equal(profile.mode, 'personal');
    assert.equal(profile.label, 'Personal Assistant');
    assert.deepEqual(profile.choices.map(item => item.id), ['personal', 'developer']);
    const identity = JSON.parse(fs.readFileSync(path.join(home, 'identity', 'identity.json'), 'utf8'));
    assert.equal(identity.preferences.operating_mode, 'personal');
    assert.equal(identity.name, 'Cipher');
  } finally {
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

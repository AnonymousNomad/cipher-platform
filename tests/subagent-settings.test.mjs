// SUBAGENT SETTINGS - the operator's durable control surface over background agents.
// Pure module + a temp file; no daemon, no network, no live state.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  normalizeSettings, readSettings, writeSettings, resolveSubagents, subagentState,
  SUBAGENT_ROLES, DEFAULT_CONCURRENCY, MAX_CONCURRENCY, DEFAULT_MAX_RUNTIME_MS, MAX_MAX_RUNTIME_MS,
} from '../src/harness/subagent-settings.mjs';

function tmpFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-subagent-settings-')), 'settings.json');
}

test('the defaults are the measured service defaults and every role is allowed', () => {
  const s = normalizeSettings(null);
  assert.equal(s.enabled, true);
  assert.equal(s.concurrency, DEFAULT_CONCURRENCY);
  assert.deepEqual(s.allowed_roles, [...SUBAGENT_ROLES]);
  assert.equal(s.max_runtime_ms, DEFAULT_MAX_RUNTIME_MS);
  assert.deepEqual([...SUBAGENT_ROLES], ['explore', 'worker', 'verifier']);
  assert.equal(Object.prototype.hasOwnProperty.call(s, 'default_role'), false, 'a spawn must name its role; there is no default');
});

test('a setting is clamped and validated, never trusted', () => {
  const s = normalizeSettings({
    enabled: 'off',
    concurrency: 99,
    allowed_roles: ['explore', 'bogus', 'WORKER'],
    max_runtime_ms: 1e13,
  });
  assert.equal(s.enabled, false);
  assert.equal(s.concurrency, MAX_CONCURRENCY);
  assert.deepEqual(s.allowed_roles, ['explore', 'worker'], 'unknown roles are dropped, real ones kept in role order');
  assert.equal(s.max_runtime_ms, MAX_MAX_RUNTIME_MS);
  assert.equal(normalizeSettings({ concurrency: -3 }).concurrency, 1);
  assert.equal(normalizeSettings({ concurrency: 'many' }).concurrency, DEFAULT_CONCURRENCY);
  assert.equal(normalizeSettings({ max_runtime_ms: 0 }).max_runtime_ms, 0, 'zero means no limit and is honoured');
  assert.deepEqual(normalizeSettings({ allowed_roles: [] }).allowed_roles, [], 'an explicit empty list means nothing may spawn');
});

test('a write is read back as what the next read will actually see', () => {
  const file = tmpFile();
  const written = writeSettings({ enabled: false, concurrency: 5, allowed_roles: ['explore'] }, { file });
  assert.equal(written.enabled, false);
  assert.equal(written.concurrency, 5);
  assert.deepEqual(written.allowed_roles, ['explore']);
  const again = readSettings({ file });
  assert.deepEqual(again, written);
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(raw.schema, 'cipher-subagent-settings/1');
  assert.ok(raw.at, 'the file carries when it was written');
  // A patch only touches what it names.
  const patched = writeSettings({ concurrency: 3 }, { file });
  assert.equal(patched.concurrency, 3);
  assert.equal(patched.enabled, false);
  assert.deepEqual(patched.allowed_roles, ['explore']);
});

test('an absent or unreadable file is the defaults, never a guess', () => {
  assert.deepEqual(readSettings({ file: tmpFile() }), normalizeSettings(null));
  const file = tmpFile();
  fs.writeFileSync(file, '{ not json', 'utf8');
  assert.deepEqual(readSettings({ file }), normalizeSettings(null));
});

test('the environment overrides the durable concurrency and an option overrides both', () => {
  const file = tmpFile();
  writeSettings({ concurrency: 4 }, { file });
  assert.equal(resolveSubagents({ env: {}, file }).concurrency, 4);
  assert.equal(resolveSubagents({ env: {}, file }).source, 'settings');
  const env = resolveSubagents({ env: { CIPHER_SUBAGENT_CONCURRENCY: '7' }, file });
  assert.equal(env.concurrency, 7);
  assert.equal(env.source, 'env');
  const opt = resolveSubagents({ env: { CIPHER_SUBAGENT_CONCURRENCY: '7' }, file, options: { concurrency: 2 } });
  assert.equal(opt.concurrency, 2);
  assert.equal(opt.source, 'option');
  assert.equal(resolveSubagents({ env: { CIPHER_SUBAGENT_CONCURRENCY: 'nonsense' }, file }).concurrency, 4);
});

test('the state a route returns carries the role table, the limits and the notice, and no path', () => {
  const state = subagentState({ env: {}, file: tmpFile() });
  assert.equal(state.schema, 'cipher-subagent-state/1');
  assert.equal(state.enabled, true);
  assert.deepEqual(state.roles.explore.classes, [0]);
  assert.deepEqual(state.roles.worker.classes, [0, 1]);
  assert.deepEqual(state.roles.verifier.classes, [0]);
  assert.match(state.roles.worker.note, /approval/);
  assert.equal(state.limits.max_concurrency, MAX_CONCURRENCY);
  assert.match(state.notice, /approval/);
  assert.equal(JSON.stringify(state).includes('cipher-platform'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(state, 'file'), false);
});

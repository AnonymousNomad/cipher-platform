import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-model-selection-'));
process.env.CIPHER_HOME = home;
const profileUrl = srcUrl('src/models/profile.mjs').href;
const { refreshModelProfile, selectModelRoute, verificationOutcome } = await import(profileUrl);
const profileFile = path.join(home, 'state', 'model-profile.json');

function readProfile() {
  return JSON.parse(fs.readFileSync(profileFile, 'utf8'));
}

function writeProfile(profile) {
  fs.writeFileSync(profileFile, JSON.stringify(profile, null, 2));
}

function digest(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function tinyRoute(t, expectedDigest) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-model-route-'));
  const file = path.join(dir, 'tiny.gguf');
  fs.writeFileSync(file, 'verified-bytes');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const profile = readProfile();
  const route = profile.routes.find((r) => r.route_id === 'qwen35-4b-primary');
  route.model = { ...route.model, path: file, exists: true, bytes: 14 };
  route.runtime = { ...route.runtime, path: null, exists: false };
  route.template = { ...route.template, path: null, exists: false, embedded: true };
  route.tokenizer = { ...route.tokenizer, path: null, exists: false, embedded: true };
  route.verification = {
    ...route.verification,
    runtime_sha256_expected: null,
    template_sha256_expected: null,
    model_sha256_expected: expectedDigest,
  };
  route.size_matches_expected = true;
  route.engine_support = { ...route.engine_support, admitted: true, admitted_families: ['qwen35'] };
  route.status = 'ASSETS_PRESENT';
  route.can_activate = true;
  route.activation_env = {
    CIPHER_RESIDENT_PROVIDER: 'covert',
    COVERT_ENGINE_EXE: 'E:/covert-engine-r7/covert-engine.exe',
    COVERT_ENGINE_MODEL: file,
  };
  writeProfile(profile);
  return { file, route };
}

test('invalid model identity cannot be selected, and repaired identity can be selected', async (t) => {
  await refreshModelProfile();
  const { file } = tinyRoute(t, '0'.repeat(64));
  await assert.rejects(
    selectModelRoute({ route_id: 'qwen35-4b-primary', confirm: true }),
    (error) => ['HASH_MISMATCH', 'ROUTE_NOT_RUNNABLE'].includes(error.code),
  );
  const refused = readProfile();
  assert.equal(refused.selected_route, null);
  assert.equal(refused.routes.find((r) => r.route_id === 'qwen35-4b-primary').can_activate, false);

  const repaired = readProfile();
  const route = repaired.routes.find((r) => r.route_id === 'qwen35-4b-primary');
  route.verification.model_sha256_expected = digest(file);
  writeProfile(repaired);

  const selected = await selectModelRoute({ route_id: 'qwen35-4b-primary', confirm: true });
  assert.equal(selected.selected_route.route_id, 'qwen35-4b-primary');
  assert.equal(selected.selected_route.status, 'RESTART_REQUIRED');
  const active = readProfile().routes.find((r) => r.route_id === 'qwen35-4b-primary');
  assert.equal(active.verification.status, 'VERIFIED');
  assert.equal(active.can_activate, true);
  assert.ok(active.activation_env);
});

test('an inconclusive expiry is not a mismatch and grants nothing', () => {
  const expiry = verificationOutcome([
    { role: 'model', expected_sha256: 'a'.repeat(64), match: null, error: 'IDENTITY_UNVERIFIED_TIMEOUT', transient: true },
  ]);
  assert.equal(expiry.status, 'IDENTITY_UNVERIFIED_TIMEOUT');
  assert.equal(expiry.mismatch, false);
  assert.equal(expiry.inconclusive, true);

  const mismatch = verificationOutcome([
    { role: 'model', expected_sha256: 'a'.repeat(64), match: false, actual_sha256: 'b'.repeat(64) },
  ]);
  assert.equal(mismatch.status, 'MISMATCH');
  assert.equal(mismatch.mismatch, true);
  assert.equal(mismatch.inconclusive, false);

  const verified = verificationOutcome([
    { role: 'model', expected_sha256: 'a'.repeat(64), match: true, actual_sha256: 'a'.repeat(64) },
  ]);
  assert.equal(verified.status, 'VERIFIED');
  assert.equal(verified.inconclusive, false);

  const recorded = verificationOutcome([{ role: 'tokenizer', expected_sha256: null, match: null }]);
  assert.equal(recorded.status, 'HASH_RECORDED');
});

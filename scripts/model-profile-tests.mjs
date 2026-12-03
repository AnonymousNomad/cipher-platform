// Model profile acceptance: discovery, license facts, resource fit, explicit
// selection, hash verification, subject isolation, and no credential leakage.
//
// Repaired 2026-12-03. The script had been red since 2026-11-28 and neither
// defect was a product regression:
//   1. selectModelRoute is async, so assert.throws could never observe its
//      rejection and the file aborted at the first refusal check. The Barry
//      edition probe had the same defect: it called selectModelRoute without
//      awaiting it, so a refusal was never caught.
//   2. The layout checks were written for the retired LFM3-first profile -
//      three routes, LFM3 first, a CONFIGURED_NOT_LIVE_TESTED fallback. The
//      profile now carries five routes, recommends the production resident
//      (Gemma-4 E4B on the certified R7 engine) and its fallback policy is
//      DISABLED_BY_POLICY.
//
// The selection / verification / boot cycle runs against a SYNTHETIC route (a
// 14-byte artifact with a known digest), the same shape
// tests/model-profile-selection.test.mjs uses: it proves the machinery without
// hashing a multi-gigabyte model, and it writes only into this script's temp
// home.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-model-profile-'));
const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-model-route-'));
// Clean up on EVERY exit path, including a failed assertion. The previous
// version leaked its temp home whenever it aborted.
process.on('exit', () => {
  for (const dir of [home, scratchDir]) {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* best effort */ }
  }
});
process.env.CIPHER_HOME = home;
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_COLLABORATOR_ID = 'operator';
process.env.OPENAI_API_KEY = 'sk-model-profile-test-must-not-leak';

const profileMod = await import('../src/models/profile.mjs');
const hardware = {
  availability: 'AVAILABLE',
  gpu: { availability: 'AVAILABLE', devices: [{ name: 'NVIDIA GeForce GTX 1060', vram: '6144 MiB', driver: '582.28', source: 'nvidia-smi' }] },
};
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
}

const source = fs.readFileSync(new URL('../src/models/profile.mjs', import.meta.url), 'utf8');
check('no network client in model profile', !/\bfetch\s*\(|https?:\/\/|axios|curl\.exe|Invoke-WebRequest/i.test(source));
check('no automatic download primitive', !/createWriteStream\s*\(|pipeline\s*\(|from\s+['"]node:https?['"]|require\(['"]https?['"]\)/i.test(source));

const first = await profileMod.refreshModelProfile({ hardware, aiTools: [{ tool: 'codex', available: true, path: 'C:\\fake\\codex.exe', version: 'codex 1.0' }] });
const routeById = (id) => first.routes.find((r) => r.route_id === id);
const RESIDENT_ID = 'gemma4-e4b-primary';
const EXPECTED_ROUTES = ['gemma4-e4b-primary', 'qwen35-4b-primary', 'lfm3-certified', 'qwen-covert-certified', 'lfm25-recovery'];

check('profile is available', first.status === undefined && first.routes.length > 0);
check('the profile carries every route the product declares', EXPECTED_ROUTES.every((id) => !!routeById(id)), EXPECTED_ROUTES.filter((id) => !routeById(id)).join(','));

const resident = routeById(RESIDENT_ID);
check(
  'production resident route detected with honest licence evidence',
  !!resident
    && resident.provider === 'covert'
    && resident.kind === 'local_primary'
    && resident.license.name === 'UNKNOWN'
    && resident.license.spdx === null
    && resident.license.requires_acknowledgement === true
    && resident.license.status !== 'CATALOG_ONLY',
  resident ? String(resident.license.status) : 'route missing',
);
check('LFM3 recovery route keeps its licence evidence', routeById('lfm3-certified')?.license.name === 'LFM Open License v1.0');
check('resident resource fit is measured', !!resident && ['FITS', 'TIGHT', 'INSUFFICIENT'].includes(resident.resource_fit.fit), resident?.resource_fit?.fit);
check('resident hash pins present but not recomputed', !!resident && resident.verification.status === 'PINS_PRESENT_NOT_RECOMPUTED' && !!resident.verification.model_sha256_expected);
check('recommendation uses the production resident', first.recommendation.route_id === RESIDENT_ID, String(first.recommendation.route_id));
check('restricted license requires acknowledgement', first.recommendation.license_ack_required === true);
check(
  'fallback is disabled by policy, not falsely live-tested',
  first.fallback.status === 'DISABLED_BY_POLICY'
    && first.fallback.live_test_required === false
    && first.fallback.automatic_model_substitution === false
    && Array.isArray(first.fallback.chain)
    && first.fallback.chain.length === 0,
);
check('external CLI is candidate only', first.external_candidates.some((c) => c.route_id === 'codex-cli' && c.can_activate === false && c.status === 'CANDIDATE_NOT_VERIFIED'));
check('external key presence is unverified and leaked?', first.external_candidates.some((c) => c.route_id === 'openai-route' && c.can_activate === false));
check('credential value is not serialized', !JSON.stringify(first).includes('sk-model-profile-test-must-not-leak'));

// ---- explicit selection, verification and boot, on a SYNTHETIC route --------
const profileFile = path.join(home, 'state', 'model-profile.json');
function readProfile() { return JSON.parse(fs.readFileSync(profileFile, 'utf8')); }
function writeProfile(profile) { fs.writeFileSync(profileFile, JSON.stringify(profile, null, 2)); }

const tinyFile = path.join(scratchDir, 'tiny.gguf');
fs.writeFileSync(tinyFile, 'verified-bytes');
const tinyDigest = crypto.createHash('sha256').update(fs.readFileSync(tinyFile)).digest('hex');

{
  const profile = readProfile();
  const route = profile.routes.find((r) => r.route_id === RESIDENT_ID);
  route.model = { ...route.model, path: tinyFile, exists: true, bytes: fs.statSync(tinyFile).size };
  route.runtime = { ...route.runtime, path: null, exists: false };
  route.template = { ...route.template, path: null, exists: false, embedded: true };
  route.tokenizer = { ...route.tokenizer, path: null, exists: false, embedded: true };
  route.verification = {
    ...route.verification,
    runtime_sha256_expected: null,
    template_sha256_expected: null,
    model_sha256_expected: '0'.repeat(64),
  };
  route.size_matches_expected = true;
  route.engine_support = { ...route.engine_support, admitted: true, admitted_families: ['gemma4'] };
  route.status = 'ASSETS_PRESENT';
  route.can_activate = true;
  route.activation_env = {
    CIPHER_RESIDENT_PROVIDER: 'covert',
    COVERT_ENGINE_EXE: 'E:/covert-engine-r7/covert-engine.exe',
    COVERT_ENGINE_MODEL: tinyFile,
  };
  writeProfile(profile);
}

// A selection is refused until the identity has actually been recomputed, and
// a refusal must be observed as a rejection - selectModelRoute is async.
await assert.rejects(profileMod.selectModelRoute({ route_id: RESIDENT_ID }), /SELECTION_CONFIRMATION_REQUIRED|confirmation/i);
await assert.rejects(
  profileMod.selectModelRoute({ route_id: RESIDENT_ID, confirm: true }),
  (error) => error.code === 'HASH_MISMATCH',
);
const refused = readProfile();
check('an identity that does not verify cannot be selected', refused.selected_route === null && refused.routes.find((r) => r.route_id === RESIDENT_ID).can_activate === false);

const repaired = readProfile();
repaired.routes.find((r) => r.route_id === RESIDENT_ID).verification.model_sha256_expected = tinyDigest;
writeProfile(repaired);

await assert.rejects(
  profileMod.selectModelRoute({ route_id: RESIDENT_ID, confirm: true }),
  /LICENSE_ACKNOWLEDGEMENT_REQUIRED|acknowledgement/i,
);
const selected = await profileMod.selectModelRoute({ route_id: RESIDENT_ID, confirm: true, acknowledge_license: true, actor: 'collaborator' });
check('explicit selection records restart-required state', selected.selected_route?.status === 'RESTART_REQUIRED' && selected.selected_route?.route_id === RESIDENT_ID);
check('activation contains paths but no credentials', selected.selected_route?.activation_env?.COVERT_ENGINE_MODEL === tinyFile && !JSON.stringify(selected.selected_route).includes('key'));

const verified = await profileMod.verifyModelRoute({ route_id: RESIDENT_ID, confirm: true });
const verifiedRoute = verified.routes.find((r) => r.route_id === RESIDENT_ID);
check('explicit verification recomputes expected hashes', verifiedRoute.verification.status === 'VERIFIED' && verifiedRoute.verification.files.some((f) => f.role === 'model' && f.match === true), verifiedRoute.verification.status);
check('verification did not change authority or mutate projects', verified.policy.grants_authority === false && verified.policy.mutates_projects === false);

// ---- the identity deadline and its own failure state ----------------------
const identityMod = await import('../src/models/artifact-identity.mjs');
const MEASURED_RESIDENT_DIGEST_MS = 799300;
check(
  'the identity deadline can accommodate the resident artifact',
  identityMod.identityTimeoutMs(resident?.model?.bytes) > MEASURED_RESIDENT_DIGEST_MS,
  `${identityMod.identityTimeoutMs(resident?.model?.bytes)} ms deadline vs ${MEASURED_RESIDENT_DIGEST_MS} ms measured`,
);
const expiry = await identityMod.verifyArtifactIdentity(
  { file: tinyFile, bytes: fs.statSync(tinyFile).size, sha256: 'a'.repeat(64) },
  {
    cache: new Map(),
    hashFile: async () => {
      const error = new Error('HASH_TIMEOUT after 120000ms');
      error.code = 'HASH_TIMEOUT';
      throw error;
    },
  },
);
check('a deadline expiry has its own state and grants nothing', expiry.ok === false && expiry.error === 'IDENTITY_UNVERIFIED_TIMEOUT' && expiry.transient === true, String(expiry.error));
check(
  'an inconclusive expiry is not reported as a mismatch',
  profileMod.verificationOutcome([{ role: 'model', expected_sha256: 'a'.repeat(64), match: null, error: 'IDENTITY_UNVERIFIED_TIMEOUT', transient: true }]).status === 'IDENTITY_UNVERIFIED_TIMEOUT'
    && profileMod.verificationOutcome([{ role: 'model', expected_sha256: 'a'.repeat(64), match: false }]).status === 'MISMATCH',
);

const profileModule = pathToFileURL(path.resolve('src/models/profile.mjs')).href;
const bootModule = pathToFileURL(path.resolve('src/models/boot-selection.mjs')).href;
const childCode = 'import { selectionBoot } from ' + JSON.stringify(bootModule)
  + '; const { modelProfileStatus } = await import(' + JSON.stringify(profileModule) + ');'
  + ' const s = modelProfileStatus();'
  + ' console.log(JSON.stringify({ boot: selectionBoot, status: s.status, selected: s.selected_route?.status, provider: process.env.CIPHER_RESIDENT_PROVIDER, model: process.env.COVERT_ENGINE_MODEL }));';
const child = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', childCode], {
  encoding: 'utf8',
  env: { ...process.env, CIPHER_HOME: home, CIPHER_EDITION: 'operator', CIPHER_COLLABORATOR_ID: 'operator' },
}).trim());
check('saved selection applies at backend boot', child.boot.applied === true && child.provider === 'covert' && child.model === tinyFile);
check('applied route is reported as present in this process', child.selected === 'APPLIED_THIS_PROCESS' && child.status === 'AVAILABLE');

// A refresh rebuilds the routes from the filesystem and keeps the selection.
// It does not verify anything, so this does not hash the real resident.
const refreshed = await profileMod.refreshModelProfile({ hardware });
check('refresh preserves the collaborator selection', refreshed.selected_route?.route_id === RESIDENT_ID && refreshed.selected_route?.status === 'RESTART_REQUIRED');

process.env.CIPHER_COLLABORATOR_ID = 'someone-else';
const crossed = (() => {
  const code = 'const m = await import(' + JSON.stringify(profileModule) + '); console.log(JSON.stringify({ status: m.modelProfileStatus().status }));';
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
    env: { ...process.env, CIPHER_HOME: home, CIPHER_EDITION: 'operator', CIPHER_COLLABORATOR_ID: 'someone-else' },
  }).trim());
})();
check('profile refuses a different collaborator subject', crossed.status === 'SUBJECT_CHANGED');
process.env.CIPHER_COLLABORATOR_ID = 'operator';

const barryCode = 'const m = await import(' + JSON.stringify(profileModule) + ');'
  + ' const p = await m.refreshModelProfile({ hardware: ' + JSON.stringify(hardware) + ', aiTools: [] });'
  + ' let selectionRefused = false;'
  + ' try { await m.selectModelRoute({ route_id: ' + JSON.stringify('lfm3-certified') + ', confirm: true, acknowledge_license: true }); } catch { selectionRefused = true; }'
  + ' console.log(JSON.stringify({ can: p.routes.map((r) => r.can_activate), statuses: p.routes.map((r) => r.status), recommendation: p.recommendation, selected: p.selected_route, selectionRefused, candidates: p.candidate_models.every((x) => x.can_activate === false) }));';
const empty = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', barryCode], {
  encoding: 'utf8',
  env: {
    ...process.env,
    CIPHER_HOME: home,
    CIPHER_EDITION: 'barry',
    CIPHER_COLLABORATOR_ID: 'barry',
    COVERT_ENGINE_EXE: path.join(home, 'missing-engine.exe'),
    COVERT_ENGINE_MODEL: path.join(home, 'missing-qwen.gguf'),
    COVERT_ENGINE_TOKENIZER: path.join(home, 'missing-tokenizer.json'),
  },
}).trim());
check('Barry edition without assets makes no operator assumption', empty.can.every((x) => x === false), empty.statuses.join(','));
check('no runnable route is stated honestly', empty.recommendation.route_id === null && String(empty.recommendation.why || '').includes('No runnable local brain route'));
check('no selection is possible without assets', empty.selectionRefused === true);
check('candidate models are not silently activated', empty.candidates === true);

const failed = checks.filter((c) => !c.ok);
console.log('\n' + (failed.length ? 'MODEL_PROFILE_PARTIAL' : 'MODEL_PROFILE_ACCEPTED') + ' — ' + (checks.length - failed.length) + '/' + checks.length);
if (failed.length) process.exitCode = 1;

// Model profile acceptance: discovery, license facts, resource fit, explicit
// selection, hash verification, subject isolation, and no credential leakage.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-model-profile-'));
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
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const source = fs.readFileSync(new URL('../src/models/profile.mjs', import.meta.url), 'utf8');
check('no network client in model profile', !/\bfetch\s*\(|https?:\/\/|axios|curl\.exe|Invoke-WebRequest/i.test(source));
check('no automatic download primitive', !/createWriteStream\s*\(|pipeline\s*\(|from\s+['"]node:https?['"]|require\(['"]https?['"]\)/i.test(source));

const first = await profileMod.refreshModelProfile({ hardware, aiTools: [{ tool: 'codex', available: true, path: 'C:\\fake\\codex.exe', version: 'codex 1.0' }] });
check('profile is available', first.status === undefined && first.routes.length === 3);
check('LFM3 route detected with license evidence', first.routes[0].route_id === 'lfm3-certified' && first.routes[0].license.name === 'LFM Open License v1.0');
check('LFM3 resource fit is measured', ['FITS', 'TIGHT', 'INSUFFICIENT'].includes(first.routes[0].resource_fit.fit), first.routes[0].resource_fit.fit);
check('LFM3 hash pins present but not recomputed', first.routes[0].verification.status === 'PINS_PRESENT_NOT_RECOMPUTED' && !!first.routes[0].verification.model_sha256_expected);
check('recommendation uses the available LFM3 route', first.recommendation.route_id === 'lfm3-certified');
check('restricted license requires acknowledgement', first.recommendation.license_ack_required === true);
check('fallback is configured but not falsely live-tested', first.fallback.status === 'CONFIGURED_NOT_LIVE_TESTED' && first.fallback.live_test_required === true);
check('external CLI is candidate only', first.external_candidates.some((c) => c.route_id === 'codex-cli' && c.can_activate === false && c.status === 'CANDIDATE_NOT_VERIFIED'));
check('external key presence is unverified and leaked?', first.external_candidates.some((c) => c.route_id === 'openai-route' && c.can_activate === false));
check('credential value is not serialized', !JSON.stringify(first).includes('sk-model-profile-test-must-not-leak'));

const route = first.routes[0];
const profileModule = pathToFileURL(path.resolve('src/models/profile.mjs')).href;
if (route.can_activate) {
  assert.throws(() => profileMod.selectModelRoute({ route_id: route.route_id }), /SELECTION_CONFIRMATION_REQUIRED|confirmation/i);
  assert.throws(() => profileMod.selectModelRoute({ route_id: route.route_id, confirm: true }), /LICENSE_ACKNOWLEDGEMENT_REQUIRED|acknowledgement/i);
  const selected = profileMod.selectModelRoute({ route_id: route.route_id, confirm: true, acknowledge_license: true, actor: 'collaborator' });
  check('explicit selection records restart-required state', selected.selected_route?.status === 'RESTART_REQUIRED' && selected.selected_route?.route_id === route.route_id);
  check('activation contains paths but no credentials', selected.selected_route?.activation_env?.CIPHER_LLAMA_MODEL_PATH === route.model.path && !JSON.stringify(selected.selected_route).includes('key'));
  const refreshed = await profileMod.refreshModelProfile({ hardware });
  check('refresh preserves the collaborator selection', refreshed.selected_route?.route_id === route.route_id && refreshed.selected_route?.status === 'RESTART_REQUIRED');
  const verified = await profileMod.verifyModelRoute({ route_id: route.route_id, confirm: true });
  const v = verified.routes.find((r) => r.route_id === route.route_id);
  check('explicit verification recomputes expected hashes', v.verification.status === 'VERIFIED' && v.verification.files.some((f) => f.role === 'model' && f.match === true), v.verification.status);
  check('verification did not change authority or mutate projects', verified.policy.grants_authority === false && verified.policy.mutates_projects === false);

  const bootModule = pathToFileURL(path.resolve('src/models/boot-selection.mjs')).href;
  const childCode = `import { selectionBoot } from ${JSON.stringify(bootModule)}; const { modelProfileStatus } = await import(${JSON.stringify(profileModule)}); const s = modelProfileStatus(); console.log(JSON.stringify({ boot: selectionBoot, status: s.status, selected: s.selected_route?.status, provider: process.env.CIPHER_RESIDENT_PROVIDER, model: process.env.CIPHER_LLAMA_MODEL_PATH }));`;
  const child = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', childCode], {
    encoding: 'utf8',
    env: { ...process.env, CIPHER_HOME: home, CIPHER_EDITION: 'operator', CIPHER_COLLABORATOR_ID: 'operator' },
  }).trim());
  check('saved selection applies at backend boot', child.boot.applied === true && child.provider === 'llama' && child.model === route.model.path);
  check('applied route is reported as present in this process', child.selected === 'APPLIED_THIS_PROCESS' && child.status === 'AVAILABLE');
} else {
  check('operator certified assets available for selection acceptance', false, route.status);
}

process.env.CIPHER_COLLABORATOR_ID = 'someone-else';
const crossed = (() => {
  const code = `const m = await import(${JSON.stringify(profileModule)}); console.log(JSON.stringify({ status: m.modelProfileStatus().status }));`;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
    env: { ...process.env, CIPHER_HOME: home, CIPHER_EDITION: 'operator', CIPHER_COLLABORATOR_ID: 'someone-else' },
  }).trim());
})();
check('profile refuses a different collaborator subject', crossed.status === 'SUBJECT_CHANGED');
process.env.CIPHER_COLLABORATOR_ID = 'operator';

const barryCode = `const m = await import(${JSON.stringify(profileModule)}); const p = await m.refreshModelProfile({ hardware: ${JSON.stringify(hardware)}, aiTools: [] }); let selectionRefused = false; try { m.selectModelRoute({ route_id: 'lfm3-certified', confirm: true, acknowledge_license: true }); } catch { selectionRefused = true; } console.log(JSON.stringify({ can: p.routes.map((r) => r.can_activate), statuses: p.routes.map((r) => r.status), recommendation: p.recommendation, selected: p.selected_route, selectionRefused, candidates: p.candidate_models.every((x) => x.can_activate === false) }));`;
const empty = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', barryCode], {
  encoding: 'utf8',
  env: {
    ...process.env,
    CIPHER_HOME: home,
    CIPHER_EDITION: 'barry',
    CIPHER_COLLABORATOR_ID: 'barry',
    CIPHER_LLAMA_SERVER_EXE: path.join(home, 'missing-llama-server.exe'),
    CIPHER_LLAMA_MODEL_PATH: path.join(home, 'missing.gguf'),
    CIPHER_LLAMA_TEMPLATE_PATH: path.join(home, 'missing.jinja'),
    COVERT_ENGINE_EXE: path.join(home, 'missing-engine.exe'),
    COVERT_ENGINE_MODEL: path.join(home, 'missing-qwen.gguf'),
    COVERT_ENGINE_TOKENIZER: path.join(home, 'missing-tokenizer.json'),
  },
}).trim());
check('Barry edition without assets makes no operator assumption', empty.can.every((x) => x === false), empty.statuses.join(','));
check('no runnable route is stated honestly', empty.recommendation.route_id === null && empty.recommendation.why.includes('No runnable local brain route'));
check('no selection is possible without assets', empty.selectionRefused === true);
check('candidate models are not silently activated', empty.candidates === true);

const failed = checks.filter((c) => !c.ok);
fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`\n${failed.length ? 'MODEL_PROFILE_PARTIAL' : 'MODEL_PROFILE_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;

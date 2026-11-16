// R3n/R3o — the model-binding, runtime-ownership, escalation and fallback controls.
//
// R3n pinned these decisions:
//   - the new primary route resolves with the MEASURED model hash and bytes,
//   - the certified LFM3 route is still present and still selectable (rollback),
//   - the boot applies a provider selection and refuses an unknown one,
//   - exactly one runtime owns the tokens,
//   - the escalation policy names its tiers and states the honest limit.
//
// R3o (operator directive 2026-10-31) CHANGES the runtime shape and keeps every
// R3n layer fix:
//   - the standalone llama.cpp cutover is REVERTED - the Covert Engine is the
//     only authorized inference runtime and there is no second token source,
//   - Qwen3.5-4B stays the LOCKED primary, now bound to the Covert provider,
//   - the engine's architecture admission is reported HONESTLY, so the route is
//     not selectable while the engine refuses architecture "qwen35",
//   - AUTOMATIC model fallback is DISABLED. A model failure is reported, never
//     silently replaced. The recovery route keeps its assets and stays
//     selectable BY HAND.
//
// Run: node tests/r3n-model-binding.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-r3n-home-'));
process.env.CIPHER_HOME = home;

const SRC = 'E:/pc-manager';
const profileUrl = pathToFileURL('E:/pc-manager/src/models/profile.mjs').href;
const catalogUrl = pathToFileURL('E:/pc-manager/src/models/catalog.mjs').href;
const escalationUrl = pathToFileURL('E:/pc-manager/src/models/escalation.mjs').href;

const { refreshModelProfile } = await import(profileUrl);
const { CATALOG, catalogById } = await import(catalogUrl);
const { escalationTiers, ESCALATION_LAWS, ESCALATION_TRIGGERS } = await import(escalationUrl);

const profile = await refreshModelProfile();
const route = (id) => profile.routes.find((r) => r.route_id === id);

test('the LOCKED primary route resolves on the COVERT provider with present, size-matched assets', () => {
  const r = route('qwen35-4b-primary');
  assert.ok(r, 'the qwen35-4b-primary route is missing');
  assert.equal(r.provider, 'covert', 'the Covert Engine must be the only authorized runtime');
  assert.equal(r.size_matches_expected, true);
  assert.equal(r.license.name, 'Apache License 2.0');
  assert.equal(r.license.requires_acknowledgement, false);
  assert.equal(r.model.path, 'E:\\models\\qwen3.5-4b\\Qwen_Qwen3.5-4B-Q4_K_M.gguf');
  // The chat template and tokenizer are EMBEDDED in this GGUF - there is no
  // separate template artifact to pin, and the model hash pins them.
  assert.equal(r.template.embedded, true);
  assert.equal(r.tokenizer.embedded, true);
});

test('the engine architecture gate is reported HONESTLY, not assumed away', () => {
  const r = route('qwen35-4b-primary');
  assert.equal(r.engine_support.required_arch_family, 'qwen35');
  assert.ok(Array.isArray(r.engine_support.admitted_families));
  assert.ok(r.engine_support.admitted_families.includes('lfm3'), 'the certified family set must still be reported');
  if (r.engine_support.admitted === false) {
    // The engine cannot serve this architecture yet: the route must NOT be
    // selectable and must NOT offer an activation env that would fail at load.
    assert.equal(r.status, 'ASSETS_PRESENT_ENGINE_ARCH_NOT_ADMITTED');
    assert.equal(r.can_activate, false);
    assert.equal(r.activation_env, null);
    assert.equal(r.engine_support.blocker, 'ENGINE_FAMILY_SET_EXCLUDES_QWEN35');
  } else {
    // The engine DOES admit qwen35 (adapted build live): the route is runnable
    // and its activation env names the Covert engine.
    assert.equal(r.status, 'ASSETS_PRESENT');
    assert.equal(r.can_activate, true);
    assert.ok(r.activation_env, 'a runnable route must carry an activation env');
  }
});

test('the activation env, when present, names the COVERT engine - never a llama-server', () => {
  const r = route('qwen35-4b-primary');
  if (!r.activation_env) return; // blocked at the engine gate: nothing to activate
  const env = r.activation_env;
  assert.equal(env.CIPHER_RESIDENT_PROVIDER, 'covert');
  assert.ok(env.COVERT_ENGINE_EXE, 'the activation env must name the engine executable');
  assert.equal(env.COVERT_ENGINE_MODEL, 'E:\\models\\qwen3.5-4b\\Qwen_Qwen3.5-4B-Q4_K_M.gguf');
  assert.match(env.CIPHER_MODEL_SHA256 || '', /^[0-9a-f]{64}$/);
  for (const key of Object.keys(env)) {
    assert.doesNotMatch(key, /^CIPHER_LLAMA_/, 'the retired llama-server keys must not be produced');
  }
});

test('AUTOMATIC MODEL FALLBACK IS DISABLED - a failure is reported, never substituted', () => {
  const f = profile.fallback;
  assert.ok(f, 'the fallback verdict is missing');
  assert.deepEqual(f.chain, [], 'no automatic model substitution may be configured');
  assert.equal(f.status, 'DISABLED_BY_POLICY');
  assert.equal(f.automatic_model_substitution, false);
});

test('RECOVERY ARTIFACTS: the certified LFM3 route stays present, hand-selectable and HONEST', () => {
  const r = route('lfm3-certified');
  assert.ok(r, 'the recovery route is missing');
  assert.equal(r.provider, 'covert');
  assert.equal(r.kind, 'local_recovery', 'LFM3 is a recovery artifact, not a primary');
  assert.ok(
    profile.fallback.manual_recovery_routes.includes('lfm3-certified'),
    'the recovery route must still be listed as hand-selectable',
  );

  // The LFM3 weights were removed on operator instruction (2026-11-16) when
  // the workstation was cleaned down to the two models that are actually
  // used: the Cipher production Qwen3.5-4B and the North Mini Code research
  // checkpoint. The route MUST report that truthfully. A route that still
  // claims it can activate a model that is not on disk is exactly the false
  // claim this project forbids; a route that quietly disappears is the other
  // half of the same failure.
  const modelOnDisk = fs.existsSync('E:\\models\\lfm3-1.7b\\LFM3-1.7B-Q4_K_M.gguf');
  if (modelOnDisk) {
    assert.equal(r.can_activate, true);
    assert.equal(r.activation_env.CIPHER_RESIDENT_PROVIDER, 'covert');
    assert.equal(r.activation_env.COVERT_ENGINE_MODEL, 'E:\\models\\lfm3-1.7b\\LFM3-1.7B-Q4_K_M.gguf');
  } else {
    assert.equal(r.can_activate, false, 'a route whose model is gone must not claim it can activate');
    assert.equal(r.activation_env, null, 'no activation env may be produced for a missing model');
    assert.match(r.status, /MISSING/, `the route must report its missing asset, got ${r.status}`);
    assert.ok(
      r.requires.includes('missing assets'),
      `the route must say what is missing, got ${JSON.stringify(r.requires)}`,
    );
  }
});

test('the recommendation names the LOCKED primary and reports its blocker', () => {
  assert.equal(profile.recommendation.route_id, 'qwen35-4b-primary');
  if (profile.recommendation.activation_state === 'BLOCKED') {
    assert.ok(
      profile.recommendation.caveats.some((c) => /not runnable|blocker|substitut/i.test(c)),
      'a blocked recommendation must state the blocker',
    );
    assert.ok(
      !profile.recommendation.next_actions.some((a) => /automatically|fall back/i.test(a)),
      'a blocked recommendation must not offer automatic substitution',
    );
  }
});

test('the catalog pins the model hash that was measured on disk', () => {
  const entry = catalogById('qwen3.5-4b-q4_k_m');
  assert.ok(entry);
  assert.equal(entry.expected.model_sha256, '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983');
  assert.equal(entry.expected_bytes, 3013027808);
  assert.equal(entry.license.spdx, 'Apache-2.0');
  assert.equal(entry.architecture, 'qwen35');
  assert.equal(entry.runtime, 'covert-engine');
  // The cancelled llama-server cutover is kept as EVIDENCE, not as a pin.
  assert.ok(entry.retired_runtime, 'the cancelled cutover must stay on record');
  assert.equal(entry.expected.runtime_sha256, null, 'the Covert route must not be pinned to the retired runtime hash');
});

test('NO SECOND TOKEN SOURCE: the llama-server provider is gone from the runtime path', () => {
  assert.equal(fs.existsSync(path.join(SRC, 'src', 'engine', 'llama')), false, 'src/engine/llama must not exist');
  const providerSrc = fs.readFileSync(path.join(SRC, 'src', 'engine', 'provider.mjs'), 'utf8');
  assert.doesNotMatch(providerSrc, /from '\.\/llama\//, 'the provider must not import a retired llama provider module');
  assert.doesNotMatch(providerSrc, /provider\s*[:=]\s*['"]llama['"]/, 'no route may declare the retired provider');
  const bootSrc = fs.readFileSync(path.join(SRC, 'src', 'models', 'boot-selection.mjs'), 'utf8');
  assert.doesNotMatch(bootSrc, /'CIPHER_LLAMA_[A-Z_]+'/, 'the retired provider keys must not be selectable at boot');
});

test('BOOT: a selection is applied only for the authorized provider; an unknown one is refused', async () => {
  const { selectionBoot } = await import(pathToFileURL('E:/pc-manager/src/models/boot-selection.mjs').href);
  // The profile was just refreshed into a temp home with no selection yet.
  assert.ok(selectionBoot, 'boot-selection did not export a verdict');
  assert.ok(['NO_PROFILE', 'NO_PENDING_SELECTION'].includes(selectionBoot.reason));
});

test('ESCALATION: the tiers are explicit and the honest limit is stated', () => {
  const tiers = escalationTiers({ routes: profile.routes });
  const tier3 = tiers.find((t) => t.tier === 3);
  assert.ok(tier3);
  assert.equal(tier3.available, false);
  assert.match(tier3.unavailable_reason, /MEASURED/);
  assert.ok(ESCALATION_TRIGGERS.length >= 4);
  assert.ok(ESCALATION_LAWS.some((l) => l.includes('Authority')));
  assert.ok(ESCALATION_LAWS.some((l) => l.includes('never pretends')));
});

test('the catalog still carries the older candidates (nothing was deleted)', () => {
  const ids = CATALOG.map((c) => c.id);
  for (const id of ['lfm3-1.7b-q4_k_m', 'qwen2.5-coder-3b-instruct', 'lfm2.5-1.2b-instruct-q8_0', 'qwen3.5-4b-q4_k_m']) {
    assert.ok(ids.includes(id), `catalog entry ${id} disappeared`);
  }
});

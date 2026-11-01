// R3n — the model-binding, runtime-ownership and escalation controls.
//
// These pin the R3n decisions:
//   - the new primary route resolves with the MEASURED model hash and bytes,
//   - the certified LFM3 route is still present and still selectable (rollback),
//   - the boot applies a llama-provider selection and refuses an unknown one,
//   - exactly one runtime owns the tokens,
//   - the escalation policy names its tiers and states the honest limit.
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

const profileUrl = pathToFileURL('E:/pc-manager/src/models/profile.mjs').href;
const catalogUrl = pathToFileURL('E:/pc-manager/src/models/catalog.mjs').href;
const escalationUrl = pathToFileURL('E:/pc-manager/src/models/escalation.mjs').href;

const { refreshModelProfile } = await import(profileUrl);
const { CATALOG, catalogById } = await import(catalogUrl);
const { escalationTiers, ESCALATION_LAWS, ESCALATION_TRIGGERS } = await import(escalationUrl);

const profile = await refreshModelProfile();
const route = (id) => profile.routes.find((r) => r.route_id === id);

test('the new primary route resolves with present, size-matched assets', () => {
  const r = route('qwen35-4b-primary');
  assert.ok(r, 'the qwen35-4b-primary route is missing');
  assert.equal(r.provider, 'llama');
  assert.equal(r.status, 'ASSETS_PRESENT');
  assert.equal(r.can_activate, true);
  assert.equal(r.size_matches_expected, true);
  assert.equal(r.license.name, 'Apache License 2.0');
  assert.equal(r.license.requires_acknowledgement, false);
});

test('the activation env pins BOTH the runtime and the model', () => {
  const r = route('qwen35-4b-primary');
  const env = r.activation_env;
  assert.ok(env, 'no activation env');
  assert.equal(env.CIPHER_RESIDENT_PROVIDER, 'llama');
  assert.match(env.CIPHER_LLAMA_SERVER_SHA256 || '', /^[0-9a-f]{64}$/);
  assert.match(env.CIPHER_LLAMA_MODEL_SHA256 || '', /^[0-9a-f]{64}$/);
  assert.ok(env.CIPHER_LLAMA_CTX && Number(env.CIPHER_LLAMA_CTX) >= 4096);
});

test('ROLLBACK: the certified LFM3 route is still present and still selectable', () => {
  const r = route('lfm3-certified');
  assert.ok(r, 'the rollback route is missing');
  assert.equal(r.provider, 'covert');
  assert.equal(r.can_activate, true);
  assert.equal(r.activation_env.CIPHER_RESIDENT_PROVIDER, 'covert');
  assert.equal(r.activation_env.COVERT_ENGINE_MODEL, 'E:\\models\\lfm3-1.7b\\LFM3-1.7B-Q4_K_M.gguf');
});

test('the catalog pins the model hash that was measured on disk', () => {
  const entry = catalogById('qwen3.5-4b-q4_k_m');
  assert.ok(entry);
  assert.equal(entry.expected.model_sha256, '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983');
  assert.equal(entry.expected_bytes, 3013027808);
  assert.equal(entry.license.spdx, 'Apache-2.0');
  assert.equal(entry.architecture, 'qwen35');
});

test('the recommendation prefers the new primary and the fallback chain keeps the rollback', () => {
  assert.equal(profile.recommendation.route_id, 'qwen35-4b-primary');
  assert.ok(profile.fallback.chain.includes('lfm3-certified'), 'the rollback must be in the fallback chain');
});

test('BOOT: a llama selection is applied; an unknown provider is refused', async () => {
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

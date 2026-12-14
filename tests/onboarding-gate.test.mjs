// The onboarding gate, proven on every path that could leak.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  LADDER,
  permissionKey,
  estimateForL2,
  assertProbeIsolation,
  createPermissionStore,
  decideOnboarding,
} = await import('../src/harness/onboarding.mjs');

const ARTIFACT = 'a'.repeat(64);
const ENV = 'b'.repeat(64);
const BATTERY = 'd'.repeat(64);

const NOT_MEASURED = { status: 'NOT_MEASURED', reason: 'DOSSIER_BINARY_NOT_CONFIGURED', revision: null, eligible_roles: null };
const REFUSED = { status: 'REFUSED', reason: 'STORE_REVISION_ID_MISMATCH', revision: null, eligible_roles: null };
const MEASURED = {
  status: 'MEASURED',
  reason: null,
  revision: { artifact_profile_id: ARTIFACT, env_key: ENV, dossier_revision_id: 'c'.repeat(64) },
  eligible_roles: [{ role: 'resident', status: 'VERIFIED' }],
};

const dirs = [];
let lastFile = null;
function newStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-onboarding-'));
  dirs.push(dir);
  lastFile = path.join(dir, 'permissions.json');
  return createPermissionStore({ file: lastFile });
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

const probe = (level, extra = {}) => ({
  level,
  artifactProfileId: ARTIFACT,
  envKey: ENV,
  batteryDigest: BATTERY,
  context: { memoryNamespace: 'probe:test' },
  ...extra,
});

test('an unknown model is refused, never served as a hypothesis', () => {
  const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'never-seen', knownModelIds: ['gemma4-e4b'] });
  assert.equal(d.decision, 'REFUSE_UNKNOWN_MODEL');
  assert.equal(d.served, false);
  assert.ok(d.reason.includes('L0'), 'the refusal names the free first rung');
});

test('a known but unmeasured model is served only as a hypothesis', () => {
  const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'gemma4-e4b', knownModelIds: ['gemma4-e4b'] });
  assert.equal(d.decision, 'SERVE_HYPOTHESIS');
  assert.equal(d.served, true);
  assert.match(d.reason, /nothing has been measured/);
});

test('a measured artifact with an eligible role is served as measured', () => {
  const d = decideOnboarding({ dossier: MEASURED, modelId: 'gemma4-e4b', role: 'resident', knownModelIds: ['gemma4-e4b'] });
  assert.equal(d.decision, 'SERVE_MEASURED');
  assert.equal(d.served, true);
});

test('a measured artifact with no eligibility for the role is not promoted', () => {
  const d = decideOnboarding({ dossier: MEASURED, modelId: 'gemma4-e4b', role: 'judge', knownModelIds: ['gemma4-e4b'] });
  assert.equal(d.decision, 'SERVE_HYPOTHESIS');
  assert.match(d.reason, /no eligibility/);
});

test('a tampered dossier refuses everything, including probes', () => {
  const d = decideOnboarding({
    dossier: REFUSED,
    modelId: 'gemma4-e4b',
    knownModelIds: ['gemma4-e4b'],
    probe: probe(LADDER.L1),
    permissionStore: newStore(),
  });
  assert.equal(d.decision, 'REFUSE_TAMPERED_DOSSIER');
  assert.equal(d.served, false);
  assert.equal(d.probe_allowed, false);
});

test('an L1 probe without permission asks, and does not run', () => {
  const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'm', probe: probe(LADDER.L1), permissionStore: newStore(), now: 1000 });
  assert.equal(d.decision, 'ASK_PERMISSION');
  assert.equal(d.probe_allowed, false);
  assert.equal(d.ask.key, permissionKey({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY }));
  assert.equal(d.ask.level, LADDER.L1);
});

test('a matching permission allows the probe', () => {
  const store = newStore();
  store.grant({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY, authority: 'operator', now: 1000 });
  const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'm', probe: probe(LADDER.L1), permissionStore: store, now: 1500 });
  assert.equal(d.decision, 'PROBE_ALLOWED');
  assert.equal(d.probe_allowed, true);
});

test('a different battery digest re-asks', () => {
  const store = newStore();
  store.grant({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY, authority: 'operator', now: 1000 });
  const d = decideOnboarding({
    dossier: NOT_MEASURED,
    modelId: 'm',
    probe: probe(LADDER.L1, { batteryDigest: 'e'.repeat(64) }),
    permissionStore: store,
    now: 1500,
  });
  assert.equal(d.decision, 'ASK_PERMISSION');
  assert.equal(d.reason, 'PERMISSION_NOT_GRANTED');
});

test('an expired permission re-asks', () => {
  const store = newStore();
  store.grant({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY, authority: 'operator', ttlMs: 1000, now: 0 });
  const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'm', probe: probe(LADDER.L1), permissionStore: store, now: 2000 });
  assert.equal(d.decision, 'ASK_PERMISSION');
  assert.equal(d.reason, 'PERMISSION_EXPIRED');
});

test('an L2 ask without an estimate is refused', () => {
  const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'm', probe: probe(LADDER.L2), permissionStore: newStore(), now: 1000 });
  assert.equal(d.decision, 'REFUSE_ESTIMATE_REQUIRED');
  assert.equal(d.probe_allowed, false);
});

test('an L2 ask carries the time and token estimate', () => {
  const estimate = estimateForL2({ cases: 20, tokensPerCase: 400, tokensPerSecond: 20 });
  assert.equal(estimate.tokens, 8000);
  assert.equal(estimate.seconds, 400);
  const d = decideOnboarding({
    dossier: NOT_MEASURED,
    modelId: 'm',
    probe: probe(LADDER.L2),
    permissionStore: newStore(),
    estimate,
    now: 1000,
  });
  assert.equal(d.decision, 'ASK_PERMISSION');
  assert.equal(d.ask.estimate.tokens, 8000);
  assert.equal(d.ask.estimate.seconds, 400);
});

test('L0 and L3 are free and need no permission', () => {
  for (const level of [LADDER.L0, LADDER.L3]) {
    const d = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'm', probe: probe(level), now: 1000 });
    assert.equal(d.decision, 'PROBE_ALLOWED', level + ' must be free');
    assert.equal(d.probe_allowed, true);
  }
});

test('a probe without its own namespace is refused', () => {
  const noNamespace = decideOnboarding({ dossier: NOT_MEASURED, modelId: 'm', probe: probe(LADDER.L0, { context: {} }) });
  assert.equal(noNamespace.decision, 'REFUSE_PROBE_ISOLATION');

  const touchesMemory = decideOnboarding({
    dossier: NOT_MEASURED,
    modelId: 'm',
    probe: probe(LADDER.L0, { context: { memoryNamespace: 'probe:test', touchesModelMemory: true } }),
  });
  assert.equal(touchesMemory.decision, 'REFUSE_PROBE_ISOLATION');
  assert.match(touchesMemory.reason, /may not touch/);

  assert.equal(assertProbeIsolation({ memoryNamespace: 'probe:x' }).ok, true);
});

test('the permission key changes with each component', () => {
  const base = permissionKey({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY });
  assert.notEqual(base, permissionKey({ artifactProfileId: 'z'.repeat(64), envKey: ENV, batteryDigest: BATTERY }));
  assert.notEqual(base, permissionKey({ artifactProfileId: ARTIFACT, envKey: 'z'.repeat(64), batteryDigest: BATTERY }));
  assert.notEqual(base, permissionKey({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: 'z'.repeat(64) }));
});

test('an estimate refuses to be invented', () => {
  assert.throws(() => estimateForL2({ tokensPerCase: 10, tokensPerSecond: 10 }), /ESTIMATE_CASES_REQUIRED/);
  assert.throws(() => estimateForL2({ cases: 10, tokensPerSecond: 10 }), /ESTIMATE_TOKENS_PER_CASE_REQUIRED/);
  assert.throws(() => estimateForL2({ cases: 10, tokensPerCase: 10 }), /ESTIMATE_TOKENS_PER_SECOND_REQUIRED/);
});

test('a granted permission survives a reload of the store', () => {
  const store = newStore();
  store.grant({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY, authority: 'operator', now: 1000 });
  const key = permissionKey({ artifactProfileId: ARTIFACT, envKey: ENV, batteryDigest: BATTERY });
  const reopened = createPermissionStore({ file: lastFile });
  assert.equal(reopened.check(key, 1500).ok, true);
  assert.equal(reopened.revoke(key), true);
  assert.equal(reopened.check(key, 1500).ok, false);
});

// The cloud surface's roles now come from the dossier when one is configured.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildQualifiedStore } from './fixtures/qualification.mjs';

const BINARY = process.env.CIPHER_DOSSIER_BIN || 'E:/covert-engine/target/debug/covert-dossier.exe';

  // NAMED PREREQUISITE GUARD - operator decision 2026-12-26 (DIRECTIVE 001 closure).
// This suite used to THROW when the covert-dossier binary was absent: fail-closed
// by design. The operator replaced that stance for CI with a named skip - the
// tests are NOT weakened: with the binary present everything runs exactly as
// before; without it, every test below skips and prints this reason. The
// build-in-CI decision (publish / vendor / prebuilt artifact) is parked.
const DOSSIER_BINARY_PRESENT = fs.existsSync(BINARY);
const DOSSIER_BINARY_GUARD = DOSSIER_BINARY_PRESENT
  ? false
  : 'DOSSIER_BINARY_PRESENT: the covert-dossier binary is missing (' + BINARY + '); build crates/covert-dossier or set CIPHER_DOSSIER_BIN. The dossier read-path suite is NOT_TESTED without it';

const { projectCloudStateWithDossier } = await import('../src/cloud/projection.mjs');

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-roles-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

test('with no dossier configured the surface is unchanged and says so', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const state = await projectCloudStateWithDossier({ receipts: [] });
  assert.equal(state.role_source, 'static-hypothesis');
  assert.equal(state.dossier.status, 'NOT_MEASURED');
  assert.ok(state.roles.length > 0);
  for (const role of state.roles) {
    assert.equal(role.status, 'HYPOTHESIS_NOT_SCORED', role.role + ' stays a hypothesis until it is scored');
  }
});

test('a refused dossier empties the role surface instead of being served around', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const dir = tmp();
  const q = buildQualifiedStore({ binary: BINARY, dir, role: 'resident', taskClass: 'resident' });
  const revisions = path.join(q.store, 'revisions');
  const files = fs.readdirSync(revisions).filter((f) => f.endsWith('.json'));
  const target = path.join(revisions, files[0]);
  const rev = JSON.parse(fs.readFileSync(target, 'utf8'));
  rev.env_key = 'c'.repeat(64);
  fs.writeFileSync(target, JSON.stringify(rev, null, 2));

  const state = await projectCloudStateWithDossier({ receipts: [], dossierBinary: BINARY, dossierStore: q.store });
  assert.equal(state.dossier.status, 'REFUSED');
  assert.equal(state.role_source, 'refused');
  assert.deepEqual(state.roles, [], 'a refusal must not leave hypotheses standing on the face');
});

test('a measured role replaces its hypothesis and preserves unmeasured fallbacks', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const dir = tmp();
  const q = buildQualifiedStore({ binary: BINARY, dir, role: 'resident', taskClass: 'resident' });

  const state = await projectCloudStateWithDossier({
    receipts: [],
    dossierBinary: BINARY,
    dossierStore: q.store,
    artifactProfileId: q.artifactProfileId,
    envKey: q.envKey,
    taskClass: 'resident',
  });
  assert.equal(state.dossier.status, 'MEASURED');
  assert.equal(state.role_source, 'dossier');
  const measured = state.roles.find((row) => row.role === 'resident');
  assert.equal(measured.state, 'ACCEPTED');
  assert.equal(measured.status, 'ACCEPTED');
  assert.ok(state.roles.some((row) => row.role !== 'resident' && row.status === 'HYPOTHESIS_NOT_SCORED'));
  assert.equal(state.dossier.revision.artifact_profile_id, q.artifactProfileId);
});

test('the surface does not infer serving identity from the accepted revision', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: 'resident', taskClass: 'resident' });
  const state = await projectCloudStateWithDossier({
    receipts: [], dossierBinary: BINARY, dossierStore: q.store, taskClass: 'resident',
  });
  assert.equal(state.role_source, 'static-hypothesis');
  assert.ok(state.roles.every((row) => row.status === 'HYPOTHESIS_NOT_SCORED'));
  assert.ok(!state.roles.some((row) => row.role === 'resident' && row.state === 'ACCEPTED'));
});

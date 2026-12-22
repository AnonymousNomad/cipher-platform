// The adapter's answer must demonstrably change when the dossier changes.
//
// Two stores, identical except that one carries a qualification the substrate
// stamped and accepted. The role that is a hypothesis in the first must be
// measured in the second.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildPlainStore, buildQualifiedStore } from './fixtures/qualification.mjs';

const BINARY = process.env.CIPHER_DOSSIER_BIN || 'E:/covert-engine/target/debug/covert-dossier.exe';
if (!fs.existsSync(BINARY)) {
  throw new Error('DOSSIER_BINARY_MISSING: build crates/covert-dossier or set CIPHER_DOSSIER_BIN. This suite fails rather than skipping.');
}

const { readDossier, roleAssignments, DOSSIER_STATUS } = await import('../src/harness/dossier.mjs');

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-qual-test-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

const ROLE = 'resident';

test('a role stops being a hypothesis when a qualification is ingested', async () => {
  const plain = buildPlainStore({ binary: BINARY, dir: tmp() });
  const qualified = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: ROLE, taskClass: ROLE });

  const before = await readDossier({
    binary: BINARY, store: plain.store,
    artifact: plain.artifactProfileId, env: plain.envKey, taskClass: ROLE,
  });
  const after = await readDossier({
    binary: BINARY, store: qualified.store,
    artifact: qualified.artifactProfileId, env: qualified.envKey, taskClass: ROLE,
  });

  assert.equal(before.status, DOSSIER_STATUS.MEASURED);
  assert.equal(after.status, DOSSIER_STATUS.MEASURED);

  // The revision itself changed: a qualification is attached to the second.
  assert.equal(before.revision.role_qualification_count, 0, 'the plain store has no qualification');
  assert.equal(after.revision.role_qualification_count, 1, 'the qualified store carries one');
  assert.notEqual(before.revision.dossier_revision_id, after.revision.dossier_revision_id);

  const rolesBefore = JSON.stringify(before.eligible_roles ?? []);
  const rolesAfter = JSON.stringify(after.eligible_roles ?? []);
  assert.notEqual(rolesBefore, rolesAfter, 'the eligible roles must change when the dossier changes');
  assert.ok(rolesAfter.includes(ROLE), 'the ingested role appears in the measured answer');
});

test('an accepted role replaces only its exact hypothesis and preserves unmeasured fallbacks', async () => {
  const qualified = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: ROLE, taskClass: ROLE });

  const served = await roleAssignments({
    binary: BINARY, store: qualified.store,
    artifact: qualified.artifactProfileId, env: qualified.envKey, taskClass: ROLE,
  });
  assert.equal(served.source, 'dossier');
  assert.equal(served.served, true);
  const measured = served.roles.find((row) => row.role === ROLE);
  assert.equal(measured.state, 'ACCEPTED');
  assert.equal(measured.status, 'ACCEPTED');
  assert.equal(measured.verification, 'VERIFIED');
  const fallbacks = served.roles.filter((row) => row.role !== ROLE);
  assert.ok(fallbacks.length > 0, 'unrelated capabilities retain their static hypotheses');
  for (const row of fallbacks) {
    assert.equal(row.status, 'HYPOTHESIS_NOT_SCORED');
  }

  const unmeasured = await roleAssignments({});
  assert.equal(unmeasured.source, 'static-hypothesis');
  for (const row of unmeasured.roles) {
    assert.equal(row.status, 'HYPOTHESIS_NOT_SCORED', 'with nothing measured, every row stays a hypothesis');
  }
});

test('a stale environment is never returned as a measured role', async () => {
  const qualified = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: ROLE, taskClass: ROLE });
  const served = await roleAssignments({
    binary: BINARY, store: qualified.store,
    artifact: qualified.artifactProfileId, env: 'c'.repeat(64), taskClass: ROLE,
  });
  assert.equal(served.dossier.eligible_roles[0].state, 'STALE_ENVIRONMENT');
  assert.equal(served.source, 'static-hypothesis');
  assert.ok(served.roles.length > 0);
  assert.ok(served.roles.every((row) => row.status === 'HYPOTHESIS_NOT_SCORED'));
  assert.ok(!served.roles.some((row) => row.role === ROLE && row.state === 'ACCEPTED'));
});

test('a measured role requires explicit artifact and environment identity', async () => {
  const qualified = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: ROLE, taskClass: ROLE });
  const served = await roleAssignments({
    binary: BINARY, store: qualified.store, taskClass: ROLE,
  });
  assert.equal(served.source, 'static-hypothesis');
  assert.ok(served.roles.every((row) => row.status === 'HYPOTHESIS_NOT_SCORED'));
  assert.ok(!served.roles.some((row) => row.role === ROLE && row.state === 'ACCEPTED'));
});

test('non-accepted staging never changes the current serving revision', async () => {
  const pending = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: ROLE, taskClass: ROLE, accept: false });
  assert.equal(pending.ingest.accepted, false);
  assert.ok(pending.ingest.staged_revision_id);
  const served = await roleAssignments({
    binary: BINARY, store: pending.store,
    artifact: pending.artifactProfileId, env: pending.envKey, taskClass: ROLE,
  });
  assert.notEqual(served.dossier.revision.dossier_revision_id, pending.ingest.staged_revision_id);
  assert.equal(served.source, 'static-hypothesis');
  assert.ok(!served.roles.some((row) => row.role === ROLE && row.state === 'ACCEPTED'));
  assert.ok(served.roles.every((row) => row.status === 'HYPOTHESIS_NOT_SCORED'));
});

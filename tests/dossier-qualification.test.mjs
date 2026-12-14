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

test('the adapter serves the dossier answer, not the static table, once a role is measured', async () => {
  const qualified = buildQualifiedStore({ binary: BINARY, dir: tmp(), role: ROLE, taskClass: ROLE });

  const served = await roleAssignments({
    binary: BINARY, store: qualified.store,
    artifact: qualified.artifactProfileId, env: qualified.envKey, taskClass: ROLE,
  });
  assert.equal(served.source, 'dossier');
  assert.equal(served.served, true);
  assert.ok(JSON.stringify(served.roles ?? []).includes(ROLE));

  const unmeasured = await roleAssignments({});
  assert.equal(unmeasured.source, 'static-hypothesis');
  for (const row of unmeasured.roles) {
    assert.equal(row.status, 'HYPOTHESIS_NOT_SCORED', 'with nothing measured, every row stays a hypothesis');
  }
});

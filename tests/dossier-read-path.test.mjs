// The dossier read path, proven against the real substrate.
//
// The fixture store is built by the substrate's own CLI from a synthetic engine
// report. It is a FIXTURE: it proves the read path and the refusal, and it is
// not a qualification of any real model.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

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

const { readDossier, roleAssignments, DOSSIER_STATUS } = await import('../src/harness/dossier.mjs');

function fixtureReport(engineVersion) {
  return {
    model_sha256: 'a'.repeat(64),
    arch_family: 'gemma4',
    quantization: 'Q4_K_M',
    tokenizer_sha256: 'b'.repeat(64),
    template_identity: 'gemma4-renderer-v1',
    model_ir_version: '1',
    exec_ir_version: '1',
    backend_abi_version: '1',
    engine_version: engineVersion,
    backend_policy: 'cpu-canonical-v1',
    backend_revision: 'ggml-x-cpu',
    runtime_kind: 'own-runtime',
    backend: 'cpu',
    placement: 'cpu-only',
  };
}

function buildStore(dir, engineVersion) {
  fs.mkdirSync(dir, { recursive: true });
  const reportPath = path.join(dir, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(fixtureReport(engineVersion), null, 2));
  const store = path.join(dir, 'store');
  execFileSync(BINARY, ['build', '--report', reportPath, '--store', store, '--accept', '--authority', 'test-fixture'], {
    windowsHide: true,
    stdio: 'pipe',
  });
  return store;
}

test('no substrate is NOT_MEASURED, and the static table is served only as a hypothesis', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const d = await readDossier({});
  assert.equal(d.status, DOSSIER_STATUS.NOT_MEASURED);
  assert.equal(d.reason, 'DOSSIER_BINARY_NOT_CONFIGURED');

  const r = await roleAssignments({});
  assert.equal(r.source, 'static-hypothesis');
  assert.ok(r.roles.length > 0);
  for (const row of r.roles) {
    assert.equal(row.status, 'HYPOTHESIS_NOT_SCORED', 'an unmeasured role is never promoted by being the only thing available');
  }
});

test('an empty store is NOT_MEASURED, not a refusal', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-dossier-empty-'));
  const store = path.join(dir, 'store');
  fs.mkdirSync(store, { recursive: true });
  const d = await readDossier({ binary: BINARY, store });
  assert.equal(d.status, DOSSIER_STATUS.NOT_MEASURED);
  assert.equal(d.reason, 'DOSSIER_STORE_HAS_NO_ACCEPTED_REVISION');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('an accepted revision is MEASURED and carries the dossier identity', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-dossier-ok-'));
  const store = buildStore(dir, '0.1.0');
  const d = await readDossier({ binary: BINARY, store });
  assert.equal(d.status, DOSSIER_STATUS.MEASURED);
  assert.equal(d.reason, null);
  assert.match(d.revision.artifact_profile_id, /^[a-f0-9]{64}$/);
  assert.match(d.revision.env_key, /^[a-f0-9]{64}$/);
  assert.equal(d.revision.receipt_authority, 'test-fixture');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a tampered dossier is REFUSED, and nothing is served past the refusal', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-dossier-tamper-'));
  const store = buildStore(dir, '0.1.0');

  const pointer = JSON.parse(fs.readFileSync(path.join(store, 'current.json'), 'utf8'));
  assert.ok(pointer.revision_id, 'the store points at an accepted revision');

  const revisionsDir = path.join(store, 'revisions');
  const files = fs.readdirSync(revisionsDir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length > 0, 'the fixture store has an accepted revision file');
  const target = path.join(revisionsDir, files[0]);
  const rev = JSON.parse(fs.readFileSync(target, 'utf8'));
  rev.env_key = 'c'.repeat(64);
  fs.writeFileSync(target, JSON.stringify(rev, null, 2));

  const d = await readDossier({ binary: BINARY, store });
  assert.equal(d.status, DOSSIER_STATUS.REFUSED, 'a recomputed id that does not match must refuse');
  assert.ok(d.reason && d.reason.length > 0, 'the substrate names why it refused');

  const r = await roleAssignments({ binary: BINARY, store });
  assert.equal(r.source, 'refused');
  assert.equal(r.served, false);
  assert.deepEqual(r.roles, [], 'a refusal must never fall back to the static table');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the answer changes when the dossier changes', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-dossier-change-'));
  const storeA = buildStore(path.join(dir, 'a'), '0.1.0');
  const storeB = buildStore(path.join(dir, 'b'), '0.2.0');
  const a = await readDossier({ binary: BINARY, store: storeA });
  const b = await readDossier({ binary: BINARY, store: storeB });
  assert.equal(a.status, DOSSIER_STATUS.MEASURED);
  assert.equal(b.status, DOSSIER_STATUS.MEASURED);
  assert.notEqual(a.revision.env_key, b.revision.env_key, 'a different engine revision is a different environment');
  assert.notEqual(a.revision.dossier_revision_id, b.revision.dossier_revision_id);
  fs.rmSync(dir, { recursive: true, force: true });
});

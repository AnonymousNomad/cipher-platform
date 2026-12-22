// Build fixture stores that carry a REAL ingested qualification.
//
// The whole chain runs through the substrate's own CLI: build the artifact
// revision, build a battery manifest, write a bundle, let the substrate stamp
// it, then ingest and accept it. Nothing here forges a digest - the substrate
// computes every one of them.
//
// This is a FIXTURE. It proves the read path and the adapter's behaviour; it
// is not a qualification of any real model.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

function run(binary, args) {
  return execFileSync(binary, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
}

/** A store with an accepted artifact revision and NO qualification at all. */
export function buildPlainStore({ binary, dir, engineVersion = '0.1.0' }) {
  fs.mkdirSync(dir, { recursive: true });
  const store = path.join(dir, 'store');
  const reportPath = path.join(dir, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify({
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
  }, null, 2));
  const built = JSON.parse(run(binary, ['build', '--report', reportPath, '--store', store, '--accept', '--authority', 'test-fixture']));
  return { store, artifactProfileId: built.artifact_profile_id, envKey: built.env_key };
}

/** The same store, plus a qualification the substrate stamped and accepted. */
export function buildQualifiedStore({ binary, dir, role = 'resident', taskClass = 'resident', engineVersion = '0.1.0', accept = true }) {
  const plain = buildPlainStore({ binary, dir, engineVersion });
  const store = plain.store;

  const casesPath = path.join(dir, 'cases.json');
  fs.writeFileSync(casesPath, JSON.stringify([
    { id: 'case-1', question: 'fixture question one', answer: 'fixture answer one' },
    { id: 'case-2', question: 'fixture question two', answer: 'fixture answer two' },
  ], null, 2));
  const manifestPath = path.join(dir, 'manifest.json');
  const batteryReportPath = path.join(dir, 'battery-report.json');
  run(binary, ['battery', 'init', '--cases', casesPath, '--id', 'fixture-battery', '--version', '1.0.0', '--out', manifestPath, '--out-json', batteryReportPath]);
  const batteryReport = JSON.parse(fs.readFileSync(batteryReportPath, 'utf8'));

  const evidencePath = path.join(dir, 'battery-run.log');
  fs.writeFileSync(evidencePath, 'fixture battery run\n', 'utf8');
  const evidenceSha = crypto.createHash('sha256').update(fs.readFileSync(evidencePath)).digest('hex');
  const evidenceRef = {
    ref_id: 'battery-run',
    sha256: evidenceSha,
    provenance: 'file:' + evidencePath,
    resolved: true,
    kind: 'run_report',
    path: evidencePath,
  };

  const bundle = {
    schema: 'covert-qualification-bundle/1',
    artifact_profile_id: plain.artifactProfileId,
    env_key: plain.envKey,
    role,
    task_class: taskClass,
    battery: {
      battery_id: batteryReport.battery_id,
      battery_version: batteryReport.battery_version,
      battery_digest: batteryReport.battery_digest,
    },
    harness_profile_revision: 'fixture-harness-1',
    // An EXTERNAL scorer identity: the in-repo scorer's digests are compiled in
    // and this fixture has no claim to them.
    scorer: {
      scorer_id: 'fixture-external-scorer',
      scorer_version: '1.0.0',
      scorer_digest: 'f'.repeat(64),
      scorer_config_digest: 'e'.repeat(64),
    },
    model_params: {},
    per_case: [
      { id: 'case-1', class: 'correct' },
      { id: 'case-2', class: 'correct' },
    ],
    aggregate: { correct: 2, stale: 0, wrong: 0, unparsed: 0, total: 2 },
    evidence_refs: [evidenceRef],
    verifier_stamp: {
      verifier_id: '',
      verifier_version: '',
      verifier_origin: 'deterministic_scorer',
      method: '',
      artifact_profile_id: plain.artifactProfileId,
      env_key: plain.envKey,
      battery_digest: batteryReport.battery_digest,
      result_digest: '',
      evidence_refs: [evidenceRef],
      timestamp_unix_ms: Date.now(),
    },
    timestamp_unix_ms: Date.now(),
  };
  const bundlePath = path.join(dir, 'bundle.json');
  fs.writeFileSync(bundlePath, JSON.stringify(bundle, null, 2));

  const stampedPath = path.join(dir, 'bundle-stamped.json');
  run(binary, [
    'qualification', 'stamp',
    '--bundle', bundlePath,
    '--manifest', manifestPath,
    '--out', stampedPath,
    '--verifier-id', 'fixture-verifier',
    '--verifier-version', '1.0.0',
    '--origin', 'deterministic_scorer',
    '--method', 'fixture_class_scoring',
  ]);

  const ingestArgs = [
    'qualification', 'ingest',
    '--bundle', stampedPath,
    '--manifest', manifestPath,
    '--store', store,
  ];
  if (accept) ingestArgs.push('--accept', '--authority', 'test-fixture');
  const ingest = JSON.parse(run(binary, ingestArgs));

  return { ...plain, batteryDigest: batteryReport.battery_digest, ingest };
}

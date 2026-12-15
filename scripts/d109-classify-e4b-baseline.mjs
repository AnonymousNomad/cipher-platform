#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptsDir, '..');
const outputPath = path.join(root, 'evidence', 'd109-e4b-baseline.json');
const checkpointPath = path.join(root, 'evidence', 'd109-resume-checkpoint.json');
const checkpoint = JSON.parse(fs.readFileSync(checkpointPath, 'utf8'));
const paths = {
  success: 'E:/pc-manager/artifacts/placement-series-2026-12-15T12-25-28-532Z.json',
  failure: 'E:/pc-manager/artifacts/placement-series-2026-12-15T11-36-19-428Z.json',
  replies: 'E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/report.json',
  engineLog: 'E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/engine-raw.log',
  spec: 'E:/pc-manager/artifacts/d109-e4b-role-baseline-series.json',
  probe: 'E:/pc-manager/artifacts/d109-probe-model-placements-full-log.mjs'
};
const evidenceKeys = {
  success: 'd109_success',
  failure: 'd109_failure',
  replies: 'd109_replies',
  engineLog: 'd109_engine_log',
  spec: 'd109_spec',
  probe: 'd109_probe'
};
let checks = 0;
function check(value, message) {
  assert.ok(value, message);
  checks += 1;
}
function sha256Bytes(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}
function sha256File(file) {
  return sha256Bytes(fs.readFileSync(file));
}
function readOne(file, label) {
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(parsed.schema === 'cipher-placement-series/1', label + ' series schema');
  check(Array.isArray(parsed.results) && parsed.results.length === 1, label + ' has one result');
  return parsed.results[0];
}
const identities = {};
for (const [name, file] of Object.entries(paths)) {
  const stat = fs.statSync(file);
  const expected = checkpoint.evidence[evidenceKeys[name]];
  identities[name] = { path: file, bytes: stat.size, sha256: sha256File(file) };
  check(identities[name].bytes === expected.bytes, name + ' bytes match checkpoint');
  check(identities[name].sha256 === expected.sha256, name + ' SHA-256 matches checkpoint');
}
const success = readOne(paths.success, 'success');
const failure = readOne(paths.failure, 'failure');
check(success.ready === true && success.verdict === 'PASS_PLACEMENT_PROBE', 'successful placement reached READY');
check(failure.ready === false && failure.verdict === 'FAIL_PLACEMENT_PROBE', 'failed control preserved');
check(failure.turns.length === 0, 'failed control ran zero turns');
check(failure.failure.includes('3221226505'), 'failed control exit code preserved');
check(failure.failure.includes('GGML_ASSERT(ctx->mem_buffer != NULL)'), 'failed control assertion preserved');
check(success.identity.match === true, 'exact E4B identity matched');
check(success.identity.expected_sha256 === success.digests['engine.model_sha256'], 'identity digest agrees with engine');
check(success.model_bytes === 5335289696, 'E4B byte identity');
check(success.port_closed_after === true && failure.port_closed_after === true, 'both ports closed');
check(success.turns.length === 4, 'four role replies');
const checkpointRoles = new Map(checkpoint.d109.roles.map(role => [role.id, role]));
const roles = success.turns.map(turn => {
  const prior = checkpointRoles.get(turn.id);
  check(prior, 'checkpoint role exists: ' + turn.id);
  check(prior.reply_sha256 === sha256Bytes(Buffer.from(turn.reply, 'utf8')), 'reply hash matches: ' + turn.id);
  const capped = turn.completion_tokens === turn.max_tokens;
  check(capped === prior.output_cap_limited, 'cap classification matches: ' + turn.id);
  return {
    id: turn.id,
    available: turn.available,
    static_verdict: prior.static_verdict,
    evidence_status: capped ? 'STATIC_RESULT_AT_OUTPUT_CAP' : 'STATIC_RESULT_COMPLETE_REPLY',
    output_cap_limited: capped,
    completion_tokens: turn.completion_tokens,
    max_tokens: turn.max_tokens,
    wall_ms: turn.wall_ms,
    wall_tokens_per_sec: turn.wall_tokens_per_sec,
    decode_tokens_per_sec: turn.timings.tokens_per_sec,
    ttft_ms: turn.timings.ttft_ms,
    reply_sha256: prior.reply_sha256
  };
});
check(roles.filter(role => role.static_verdict === 'PASS').length === 4, 'four static passes');
check(roles.filter(role => role.output_cap_limited).map(role => role.id).join(',') === 'AGENT', 'only AGENT capped');
check(roles.find(role => role.id === 'AGENT').completion_tokens === 384, 'AGENT cap is 384');
check(success.host_at_ready.ram.free_gb === 5.59, 'READY RAM preserved');
check(success.host_at_ready.vram.used_mib === 3652, 'READY VRAM preserved');
const classifier = {
  schema: 'cipher-d109-e4b-baseline/1',
  classification: 'MEASURED_BASELINE_NOT_ROLE_QUALIFIED',
  source_checkpoint: 'evidence/d109-resume-checkpoint.json',
  generated_by: 'scripts/d109-classify-e4b-baseline.mjs',
  model: success.model,
  model_bytes: success.model_bytes,
  identity: success.identity,
  placement: success.placement,
  readiness: {
    verdict: success.verdict,
    ready_after_ms: success.ready_after_ms,
    load_ms_reported: success.load_ms_reported,
    port_owner_is_child: success.port_owner_is_child,
    port_closed_after: success.port_closed_after
  },
  roles,
  role_summary: {
    answered: roles.length,
    static_pass: roles.filter(role => role.static_verdict === 'PASS').length,
    capped: roles.filter(role => role.output_cap_limited).map(role => role.id),
    executable_repair_verification: 0,
    role_qualification: false
  },
  host: {
    before: success.host_before,
    at_ready: success.host_at_ready,
    after: success.host_after
  },
  failed_control: {
    verdict: failure.verdict,
    exit_code: 3221226505,
    assertion: 'GGML_ASSERT(ctx->mem_buffer != NULL)',
    root_cause: 'NOT_ESTABLISHED',
    turns_executed: 0,
    port_closed_after: failure.port_closed_after,
    interpretation: 'Preserved infrastructure failure; not generalized into a model defect.'
  },
  qualification: {
    status: 'NOT_ROLE_QUALIFIED',
    reasons: [
      'AGENT reached its 384-token cap before complete verification.',
      'Executable repository-repair verification was zero.',
      'No owner-accepted measured dossier revision was produced by D109.'
    ]
  },
  platform_effect: {
    production_restart: false,
    production_model_swap: false,
    dossier_revision_changed: false,
    existing_d91_acceptance_unchanged: true,
    deepseek_wsp_started_by_this_classification: false
  },
  evidence: identities
};
const serialized = JSON.stringify(classifier, null, 2) + '\n';
const mode = process.argv[2] || '--check';
if (mode === '--write') {
  fs.writeFileSync(outputPath, serialized, 'utf8');
} else if (mode === '--check') {
  check(fs.existsSync(outputPath), 'classifier exists');
  check(fs.readFileSync(outputPath, 'utf8') === serialized, 'classifier reproduces byte-for-byte');
} else {
  throw new Error('usage: node d109-classify-e4b-baseline.mjs [--write|--check]');
}
console.log(JSON.stringify({ status: 'PASS', checks, output: outputPath, mode }, null, 2));

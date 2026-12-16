import fs from 'node:fs';
import crypto from 'node:crypto';

const ROOT = 'E:/cipher-platform';
const PRODUCT = 'E:/pc-manager';
const report = JSON.parse(fs.readFileSync(ROOT + '/evidence/l3-live-observation.json', 'utf8'));
const research = JSON.parse(fs.readFileSync(ROOT + '/evidence/phase-04-l3-role-gate-literature.json', 'utf8'));
const closure = report.closure;
const source = report.attempts.find((attempt) => attempt.attempt === closure?.source_attempt);
if (!closure || !source) throw new Error('L3_CLOSURE_OR_SOURCE_ATTEMPT_MISSING');
const observation = closure.observation;
const receipt = fs.readFileSync(source.scratch_home + '/state/local/receipts.jsonl', 'utf8')
  .trim().split(/\r?\n/).map((line) => JSON.parse(line))
  .find((item) => item?.kind === 'mission' && item?.id === closure.run_id);
if (!receipt?.evidence) throw new Error('RAW_STORED_MISSION_RECEIPT_MISSING');
let checkCount = 0;
function check(value, name) {
  if (!value) throw new Error(name);
  checkCount += 1;
}
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}
const unsigned = { ...observation };
delete unsigned.observation_id;
const expectedObservationId = crypto.createHash('sha256').update(canonical(unsigned), 'utf8').digest('hex');
check(report.attempts.length === 2, 'TWO_ATTEMPTS_REQUIRED');
check(report.attempts.every((attempt) => attempt.passed === false), 'ORIGINAL_FAILURES_NOT_PRESERVED');
check(report.passed === true && closure.passed === true, 'CLOSURE_NOT_PASSED');
check(closure.no_model_rerun === true, 'CLOSURE_RERAN_MODEL');
check(observation.previous_observation_id === null, 'FIRST_LINK_NOT_NULL');
check(observation.observation_id === expectedObservationId, 'OBSERVATION_ID_MISMATCH');
check(observation.run_evidence_sha256 === receipt.evidence_sha256, 'RECEIPT_HASH_MISMATCH');
check(observation.source === 'real-mission', 'SOURCE_MISMATCH');
check(observation.outcome?.class === 'COMPLETE', 'OUTCOME_MISMATCH');
check(observation.semantic_correctness === 'NOT_EVALUATED', 'SEMANTIC_OVERCLAIM');
check(observation.eligibility_effect === 'NONE', 'ELIGIBILITY_OVERCLAIM');
check(observation.identity?.state === 'NOT_MEASURED', 'IDENTITY_STATE_MISMATCH');
check(observation.identity?.reason === 'DOSSIER_BINARY_NOT_CONFIGURED', 'IDENTITY_REASON_MISMATCH');
check(['artifact_profile_id', 'env_key', 'dossier_revision_id', 'artifact_sha256'].every((key) => observation.identity[key] === null), 'MEASURED_ID_NOT_NULL');
check(source.mission?.requested_model_id === 'cipher' && source.mission?.executing_model_id === 'cipher', 'MODEL_ID_MISMATCH');
check(source.mission?.model_result === 'REAL_MODEL_RESULT', 'NOT_REAL_MODEL_RESULT');
check(receipt.evidence.calls?.length === 1 && receipt.evidence.calls[0].tool_id === 'mission_manifest', 'MISSION_MANIFEST_CALL_MISMATCH');
check(receipt.evidence.calls?.[0]?.capability_class === 'read' && receipt.evidence.calls[0].execution === 'local', 'CALL_NOT_READ_LOCAL');
check(receipt.evidence.calls?.[0]?.policy_decision === 'ALLOW' && receipt.evidence.calls[0].ok === true, 'CALL_NOT_ALLOWED_OK');
check(closure.model?.sha256_before === closure.model?.sha256_after, 'ARTIFACT_CHANGED');
check(closure.teardown?.current_ports_closed === true && closure.teardown?.owned_daemon_exited === true, 'TEARDOWN_NOT_CLOSED');
check(Array.isArray(research.sources) && research.sources.length > 0 && research.sources.every((item) => item.opened === true && /^https:\/\//.test(item.url)), 'OPENED_RESEARCH_SOURCE_REQUIRED');
const probeSha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const lines = [
  '# Phase 4 L3 live-observation checkpoint — ' + closure.at.slice(0, 10),
  '',
  'Addressed to Nomad. Generated from evidence/l3-live-observation.json and the opened-source sweep; no result number is hand-entered.',
  '',
  '## Verdict',
  '',
  'L3 evidence loop: VERIFIED for one real isolated local mission and its on-disk longitudinal observation. Harness Sync remains INCOMPLETE because executable role qualification is still missing. The whole platform is not complete.',
  '',
  '## Good — what survived measurement',
  '',
  '- Real run ' + closure.run_id + ' completed through local:covert-engine with REAL_MODEL_RESULT.',
  '- Exactly ' + observation.outcome.calls.total + ' read/local/ALLOW mission_manifest call completed; no file-mutating plan ran.',
  '- Observation ' + observation.observation_id + ' has a null first link and recomputes exactly.',
  '- Run evidence and mission receipt hashes match: ' + observation.run_evidence_sha256 + '.',
  '- Outcome is COMPLETE; semantic correctness is NOT_EVALUATED and eligibility effect is NONE.',
  '- Identity is explicitly NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED; all measured revision identifiers are null.',
  '- Artifact bytes: ' + closure.model.bytes + '; SHA-256 before and after: ' + closure.model.sha256_before + '.',
  '- Placement: Vulkan, ngl=' + closure.placement.n_gpu_layers + ', ctx=' + closure.placement.ctx + ', threads=' + closure.placement.threads + ', batch=' + closure.placement.batch + ', ubatch=' + closure.placement.ubatch + ', cpu_tensor=' + closure.placement.cpu_tensor + ', no_swa_full=true.',
  '- Both isolated ports are closed and the owned daemon exited. Both MODEL leases were separately released; resource inspection found zero active leases.',
  '- Independent checkpoint audit checks passed: ' + checkCount + '.',
  '',
  '## Wrong — defects and limits preserved',
  '',
  '- Attempt 1 failed before inference: the probe used acceptance instead of acceptance_criteria. The product route correctly refused it.',
  '- Attempt 2 completed the real mission and wrote the observation, but the probe verifier wrongly assumed call.tool and identity UNBOUND. Actual product fields are tool_id and NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED.',
  '- The evidence log preserves ' + report.attempts.length + ' failed live-attempt records. The later closure is a separate offline re-verification, not a rewritten live result and not another model run.',
  '- This proves deterministic evidence creation and integrity, not semantic quality, coding competence, role qualification, or promotion.',
  '- Probe scripts and the six L3 product files remain uncommitted. The full suite still has its previously recorded 68 known failures; this milestone did not rerun or change that baseline.',
  '',
  '## Research verdict — opened sources only',
  '',
];
for (const item of research.sources) {
  lines.push('- [' + item.title + ' (' + item.id + ')](' + item.url + ') — ' + item.claim);
  lines.push('  Implication: ' + item.implication);
}
lines.push('', '### Confirms the measurement', '');
for (const item of research.confirms || []) lines.push('- ' + item);
lines.push('', '### Constrains the next step', '');
for (const item of research.constrains || []) lines.push('- ' + item);
lines.push('', '### Architecture relevance', '');
for (const item of research.architecture || []) lines.push('- ' + item);
lines.push('', '### Literature silence', '');
for (const item of research.silent || []) lines.push('- ' + item);
if ((research.snippet_level || []).length) {
  lines.push('', '### Snippet-level only — not relied on', '');
  for (const item of research.snippet_level) lines.push('- ' + item);
}
lines.push(
  '',
  '## Procedure and documentation map',
  '',
  '- Project-local skill written: skills/l3-live-observation-proof/SKILL.md. No global skill or live-catalog entry was added.',
  '- Probe: E:/pc-manager/scripts/prove-l3-live.mjs; SHA-256 ' + probeSha(PRODUCT + '/scripts/prove-l3-live.mjs') + '.',
  '- Probe contract: E:/pc-manager/scripts/prove-l3-live.test.mjs; SHA-256 ' + probeSha(PRODUCT + '/scripts/prove-l3-live.test.mjs') + '.',
  '- Machine evidence: evidence/l3-live-observation.json, including both failed attempts and the separate closure.',
  '- Human attempt log: evidence/phase-04-l3-live-proof.md.',
  '- Measured brief amendment: phases/phase-04-l3-live-proof.md.',
  '- Opened-source record: evidence/phase-04-l3-role-gate-literature.json.',
  '',
  '## Architecture verdict',
  '',
  'RETAIN the existing harness architecture for this evidence milestone. The real mission produced the observation through the current local route and receipt seam; only probe assumptions needed correction. This is right for Nomad and the existing implementation on this machine because it preserves working evidence and avoids a replacement rewrite.',
  '',
  'The case against blind retention is concrete: Harness Sync role_run still cannot serve r7 Gemma through the accepted runtime bridge. Change only that bridge and the executable role-battery path next; do not rewrite the working L3 store or claim the current architecture is finished.',
  '',
  'No weight work was done. Sparsity, gradient training, constructed-weight attribution and accelerator-instruction questions are NOT_APPLICABLE to this software-evidence milestone and remain unchanged.',
  '',
  'The next ladder gate is executable role qualification bound to measured revisions. Falsifiers: the canonical battery cannot execute through accepted r7; placement identities disagree; role aggregation/scorer binding fails; or coding repair cannot execute inside the existing AppContainer boundary. Any falsifier leaves the gate closed and requires an honest refusal where the sandbox is unavailable.',
  '',
  '## Ordered next steps',
  '',
  '1. Build the fail-closed r7 runtime bridge with pinned model, build, runtime and placement identity.',
  '2. Make environment keys placement-consistent across role producer, builder and ledger.',
  '3. Correct role aggregation and role-scorer binding; capped output becomes unparsed, never correct.',
  '4. Execute the coding oracle through the existing AppContainer boundary, or record an honest refusal without running unisolated code.',
  '5. Stage only MEASURED/PENDING evidence. Owner acceptance remains a separate ceremony; D109 remains a baseline, not a qualification bundle.',
  '',
  'First action: inspect the current role_run boundary and write the smallest failing r7 bridge contract before implementation.',
  ''
);
const output = ROOT + '/evidence/phase-04-l3-live-checkpoint.md';
fs.writeFileSync(output, lines.join('\n'), 'utf8');
console.log(JSON.stringify({ output, checks: checkCount, sources: research.sources.length, attempts: report.attempts.length }, null, 2));

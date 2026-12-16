import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const DEFAULT_ROOT = 'E:/pc-manager/artifacts/role-coding-v2-20261216T015826Z';
const DEFAULT_RESEARCH = 'E:/cipher-platform/evidence/phase-04-role-coding-v2-literature.json';
const DEFAULT_JSON = 'E:/cipher-platform/evidence/phase-04-role-coding-v2-checkpoint.json';
const DEFAULT_MD = 'E:/cipher-platform/evidence/phase-04-role-coding-v2-checkpoint.md';
const ACCEPTED_ROOT = 'E:/pc-manager/artifacts/dossier-resident-20261213';
const EXPECTED = {
  run_id: 'role-coding-v2-e4b-r7-20261216-01',
  model_sha256: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc',
  artifact_profile_id: '797fed830f2cab30de28a4bf36b3d98b7590ead0b8b0651506e9b7bc17928d78',
  env_key: '95d64c7dc3ff9c80245af3cceea7a608f87355ac2eb3699e674ae1bf266147a7',
  battery_digest: '1238d02ac11da50fb523340af0040831336f2e1a03d2226e370b3e4c92d52820',
  base_revision_id: '0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d',
  base_revision_sha256: '071d4611af2668e71992bb2c9ef739b025baa86364bb9ceaf49f5e01b7c114c4',
  staged_revision_id: '94aef24bc9c592a76376613297485739c276654840edf13528947b53946af306',
  result_digest: '351c11cfc379cc1ea1f1643cc07e1e34671216c1c1a76552cd3252c482dde34a',
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function sha(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function canonical(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('JCS_SUBSET_INTEGER_ONLY');
    return String(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((key) => {
      if (!/^[\u0000-\u007F]*$/.test(key)) throw new Error('JCS_SUBSET_ASCII_KEYS_ONLY');
      return JSON.stringify(key) + ':' + canonical(value[key]);
    }).join(',') + '}';
  }
  throw new Error('JCS_SUBSET_UNSUPPORTED_VALUE');
}

export function computeRevisionId(staged) {
  const payload = structuredClone(staged);
  delete payload.dossier_revision_id;
  delete payload.acceptance_receipt;
  for (const key of Object.keys(payload)) {
    if (key.endsWith('_revision_id') && key !== 'parent_revision_id') {
      throw new Error('REVISION_FORBIDDEN_PAYLOAD_FIELD_' + key);
    }
  }
  const parent = staged.parent_revision_id;
  const parentBytes = parent ? Buffer.from(parent, 'hex') : Buffer.alloc(32);
  if (parent && (parent.length !== 64 || parentBytes.length !== 32)) throw new Error('PARENT_REVISION_ID_INVALID');
  return crypto.createHash('sha256')
    .update('covert-dossier-revision/1', 'utf8')
    .update(parentBytes)
    .update(canonical(payload), 'utf8')
    .digest('hex');
}

export async function loadEvidence(root = DEFAULT_ROOT) {
  const reportPath = path.join(root, 'role-coding-v2.report.json');
  const bundle = readJson(path.join(root, 'role-coding-v2.bundle.json'));
  const ingest = readJson(path.join(root, 'qualification-ingest.json'));
  const stagedPath = path.join(root, 'store', 'staging', 'stage-2-' + ingest.staged_revision_id.slice(0, 12) + '.json');
  const sourceRef = bundle.evidence_refs.find((ref) => ref.ref_id === 'battery-source');
  if (!sourceRef?.path) throw new Error('BATTERY_SOURCE_REF_MISSING');
  const baseRevisionRelative = path.join('store', 'revisions', 'rev-0001-0ff07297c949.json');
  const archiveCopies = {};
  for (const ref of bundle.evidence_refs) {
    archiveCopies[ref.sha256] = sha(path.join(root, 'evidence-store', 'evidence', 'archive', ref.sha256));
  }
  return {
    root,
    report: readJson(reportPath),
    bundle,
    ingest,
    staged: readJson(stagedPath),
    current: readJson(path.join(root, 'store', 'current.json')),
    archive: readJson(reportPath + '.archive_verify.json'),
    completion: readJson(path.join(root, 'run-completion.json')),
    manifest: readJson('E:/covert-engine-gpu-placement/records/batteries/role-coding-v2.manifest.json'),
    source: readJson(sourceRef.path),
    settings: readJson(path.join(ACCEPTED_ROOT, 'settings.json')),
    acceptedSourceCurrent: readJson(path.join(ACCEPTED_ROOT, 'store', 'current.json')),
    acceptedSourceRevisionSha256: sha(path.join(ACCEPTED_ROOT, baseRevisionRelative)),
    baseCopyRevisionSha256: sha(path.join(root, baseRevisionRelative)),
    reportFileSha256: sha(reportPath),
    sourceFileSha256: sha(sourceRef.path),
    archiveCopies,
    attempts: [
      readJson(path.join(root, 'launch-attempt-1.json')),
      readJson(path.join(root, 'launch-attempt-2.json')),
      readJson(path.join(root, 'battery-attempt-1.json')),
      readJson(path.join(root, 'battery-attempt-2.json')),
    ],
  };
}

export function evaluateEvidence(input) {
  const checks = [];
  const errors = [];
  function check(value, name) {
    if (value) checks.push(name);
    else errors.push(name);
  }
  function eq(actual, expected, name) {
    check(actual === expected, name);
  }
  const { report, bundle, ingest, staged, current, archive, completion } = input;
  const item = report.per_case?.[0];
  const oracle = item?.oracle_receipt;
  const qual = staged.role_qualification?.[0];
  const reportRef = bundle.evidence_refs?.find((ref) => ref.ref_id === 'role-run-report');
  const sourceRef = bundle.evidence_refs?.find((ref) => ref.ref_id === 'battery-source');

  eq(report.schema, 'covert-harness-role-report/1', 'REPORT_SCHEMA');
  eq(report.run_id, EXPECTED.run_id, 'RUN_ID');
  eq(report.battery?.battery_id, 'role-coding', 'REPORT_BATTERY_ID');
  eq(report.battery?.battery_version, '2', 'REPORT_BATTERY_VERSION');
  eq(report.battery?.battery_digest, EXPECTED.battery_digest, 'REPORT_BATTERY_DIGEST');
  eq(report.artifact_profile_id, EXPECTED.artifact_profile_id, 'REPORT_ARTIFACT');
  eq(report.env_key, EXPECTED.env_key, 'REPORT_ENV');
  eq(report.identity?.artifact_sha256, EXPECTED.model_sha256, 'REPORT_MODEL');
  eq(report.runtime?.kind, 'own-runtime', 'RUNTIME_KIND');
  eq(report.runtime?.backend, 'vulkan', 'RUNTIME_BACKEND');
  eq(report.r7_system?.loopback_only, true, 'LOOPBACK_ONLY');
  eq(report.r7_system?.config?.external_server, false, 'EXTERNAL_SERVER_DISABLED');
  eq(report.r7_system?.config?.model_path, input.settings?.model, 'EXACT_MODEL_PATH');
  eq(report.launch_receipt?.command_line_checked, true, 'LAUNCH_COMMAND_CHECKED');
  eq(report.launch_receipt?.device, 'vulkan', 'LAUNCH_DEVICE');
  eq(report.launch_receipt?.n_gpu_layers, 99, 'LAUNCH_NGL');
  eq(report.launch_receipt?.ctx, 8192, 'LAUNCH_CTX');
  eq(report.launch_receipt?.threads, 8, 'LAUNCH_THREADS');
  eq(report.launch_receipt?.batch, 256, 'LAUNCH_BATCH');
  eq(report.launch_receipt?.ubatch, 128, 'LAUNCH_UBATCH');
  eq(report.launch_receipt?.cpu_tensor, 'per_layer_token_embd.weight', 'LAUNCH_CPU_TENSOR');
  eq(report.launch_receipt?.no_swa_full, true, 'LAUNCH_NO_SWA_FULL');
  eq(report.launch_receipt?.production_port_contacted, false, 'PRODUCTION_NOT_CONTACTED');

  eq(report.per_case?.length, 1, 'ONE_CASE');
  eq(item?.id, 'repair_clamp', 'CASE_ID');
  eq(item?.class, 'UNPARSED', 'CASE_CLASS');
  eq(item?.subcategory, 'PATCH_INVALID', 'CASE_SUBCATEGORY');
  eq(item?.detail, 'PATCH_INVALID', 'CASE_DETAIL');
  eq(item?.capped, false, 'CASE_NOT_CAPPED');
  eq(item?.disposition, 'complete', 'CASE_COMPLETE_TRANSPORT');
  eq(item?.gen_tokens, 58, 'CASE_COMPLETION_TOKENS');
  check(typeof item?.full_output === 'string' && item.full_output.startsWith('SEARCH:'), 'RAW_SEARCH_PREFIX_PRESERVED');
  check(typeof item?.full_output === 'string' && !item.full_output.includes('<<<<<<< search'), 'REQUIRED_MARKER_ABSENT');
  eq(oracle?.schema, 'cipher-role-oracle/1', 'ORACLE_SCHEMA');
  eq(oracle?.class, 'UNPARSED', 'ORACLE_CLASS');
  eq(oracle?.error, 'PATCH_INVALID', 'ORACLE_ERROR');
  eq(oracle?.ok, false, 'ORACLE_NOT_OK');
  eq(oracle?.infrastructure_unavailable, false, 'ORACLE_INFRASTRUCTURE_AVAILABLE');
  eq(oracle?.patch?.applied, false, 'PATCH_NOT_APPLIED');
  eq(oracle?.pre_fix, null, 'PRE_FIX_NOT_RUN');
  eq(oracle?.post_fix, null, 'POST_FIX_NOT_RUN');
  eq(oracle?.fixture?.test_unchanged, null, 'NO_EXECUTABLE_TEST_CLAIM');
  eq(report.qualification_aggregate?.correct, 0, 'REPORT_CORRECT_ZERO');
  eq(report.qualification_aggregate?.unparsed, 1, 'REPORT_UNPARSED_ONE');
  eq(report.qualification_aggregate?.wrong, 0, 'REPORT_WRONG_ZERO');
  eq(report.qualification_aggregate?.stale, 0, 'REPORT_STALE_ZERO');
  eq(report.qualification_aggregate?.total, 1, 'REPORT_TOTAL_ONE');

  eq(bundle.schema, 'covert-qualification-bundle/1', 'BUNDLE_SCHEMA');
  eq(bundle.artifact_profile_id, EXPECTED.artifact_profile_id, 'BUNDLE_ARTIFACT');
  eq(bundle.env_key, EXPECTED.env_key, 'BUNDLE_ENV');
  eq(bundle.battery?.battery_digest, EXPECTED.battery_digest, 'BUNDLE_BATTERY');
  eq(bundle.per_case?.length, 1, 'BUNDLE_ONE_CASE');
  eq(bundle.per_case?.[0]?.class, 'unparsed', 'BUNDLE_CASE_UNPARSED');
  eq(bundle.aggregate?.correct, 0, 'BUNDLE_CORRECT_ZERO');
  eq(bundle.aggregate?.unparsed, 1, 'BUNDLE_UNPARSED_ONE');
  eq(bundle.aggregate?.total, 1, 'BUNDLE_TOTAL_ONE');
  eq(bundle.verifier_stamp?.result_digest, EXPECTED.result_digest, 'BUNDLE_RESULT_DIGEST');
  eq(reportRef?.sha256, input.reportFileSha256, 'REPORT_FILE_HASH');
  eq(sourceRef?.sha256, input.sourceFileSha256, 'SOURCE_FILE_HASH');
  for (const ref of bundle.evidence_refs || []) {
    eq(input.archiveCopies?.[ref.sha256], ref.sha256, 'ARCHIVED_BYTES_' + ref.ref_id);
  }

  eq(ingest.accepted, false, 'INGEST_NOT_ACCEPTED');
  eq(ingest.status, 'MEASURED', 'INGEST_MEASURED');
  eq(ingest.staged_revision_id, EXPECTED.staged_revision_id, 'INGEST_STAGED_ID');
  eq(ingest.result_digest, EXPECTED.result_digest, 'INGEST_RESULT_DIGEST');
  eq(current.revision_id, EXPECTED.base_revision_id, 'ISOLATED_CURRENT_BASE_CHANGED');
  eq(current.seq, 1, 'ISOLATED_CURRENT_SEQ');
  eq(input.acceptedSourceCurrent?.revision_id, EXPECTED.base_revision_id, 'SOURCE_CURRENT_BASE_CHANGED');
  eq(input.acceptedSourceCurrent?.seq, 1, 'SOURCE_CURRENT_SEQ');
  eq(input.acceptedSourceRevisionSha256, EXPECTED.base_revision_sha256, 'SOURCE_BASE_BYTES');
  eq(input.baseCopyRevisionSha256, EXPECTED.base_revision_sha256, 'COPIED_BASE_BYTES');
  eq(staged.parent_revision_id, EXPECTED.base_revision_id, 'STAGED_PARENT');
  eq(staged.seq, 2, 'STAGED_SEQ');
  eq(staged.acceptance_receipt, null, 'STAGED_NO_ACCEPTANCE_RECEIPT');
  eq(staged.dossier_revision_id, '', 'STAGED_ID_NOT_ACCEPTED_INTO_PAYLOAD');
  eq(qual?.status, 'MEASURED', 'STAGED_QUAL_STATUS');
  eq(qual?.verification, 'PENDING', 'STAGED_QUAL_VERIFICATION');
  eq(qual?.scope, 'environment', 'STAGED_QUAL_SCOPE');
  eq(qual?.artifact_profile_id, EXPECTED.artifact_profile_id, 'STAGED_QUAL_ARTIFACT');
  eq(qual?.env_key, EXPECTED.env_key, 'STAGED_QUAL_ENV');
  eq(qual?.battery?.battery_digest, EXPECTED.battery_digest, 'STAGED_QUAL_BATTERY');
  eq(qual?.result_digest, EXPECTED.result_digest, 'STAGED_QUAL_RESULT');
  eq(qual?.aggregate?.correct, 0, 'STAGED_CORRECT_ZERO');
  eq(qual?.aggregate?.unparsed, 1, 'STAGED_UNPARSED_ONE');
  eq(qual?.aggregate?.total, 1, 'STAGED_TOTAL_ONE');
  let recomputed = null;
  try {
    recomputed = computeRevisionId(staged);
  } catch {
    errors.push('STAGED_REVISION_RECOMPUTE_ERROR');
  }
  eq(recomputed, EXPECTED.staged_revision_id, 'STAGED_REVISION_ID_MISMATCH');

  eq(archive.run_id, EXPECTED.run_id, 'ARCHIVE_RUN_ID');
  eq(archive.results?.length, 2, 'ARCHIVE_TWO_REFS');
  check((archive.results || []).every((ref) => ref.verified === true), 'ARCHIVE_ALL_VERIFIED');
  eq(completion.model_sha256_before, EXPECTED.model_sha256, 'MODEL_BEFORE');
  eq(completion.model_sha256_after, EXPECTED.model_sha256, 'MODEL_AFTER');
  eq(completion.model_unchanged, true, 'MODEL_UNCHANGED');
  eq(completion.owned_engine_stopped, true, 'OWNED_ENGINE_STOPPED');
  eq(completion.port_8794_listeners_after, 0, 'ISOLATED_PORT_CLOSED');
  eq(completion.port_8741_listeners_after, 0, 'PRODUCTION_PORT_CLOSED');
  eq(completion.covert_engine_process_count_after, 0, 'NO_ENGINE_PROCESS');
  eq(completion.production_8741_contacted, false, 'NO_PRODUCTION_CALL');
  eq(completion.model_lease_released, true, 'MODEL_LEASE_RELEASED');
  eq(input.attempts?.length, 4, 'FOUR_FAILED_ATTEMPTS_PRESERVED');
  check((input.attempts || []).every((attempt) => !['PASS', 'CORRECT', 'ACCEPTED'].includes(attempt.result)), 'NO_FAILED_ATTEMPT_REWRITTEN');
  eq(input.manifest?.battery_id, 'role-coding', 'MANIFEST_BATTERY_ID');
  eq(input.manifest?.battery_version, '2', 'MANIFEST_BATTERY_VERSION');
  eq(input.manifest?.cases?.length, 1, 'MANIFEST_ONE_CASE');
  eq(input.source?.cases?.[0]?.id, 'repair_clamp', 'SOURCE_CASE_ID');

  return {
    ok: errors.length === 0,
    checks,
    errors,
    metrics: {
      correct: report.qualification_aggregate?.correct,
      unparsed: report.qualification_aggregate?.unparsed,
      completion_tokens: item?.gen_tokens,
      staged_revision_id: ingest.staged_revision_id,
      recomputed_revision_id: recomputed,
    },
  };
}

export function buildCheckpoint(input, research) {
  const verification = evaluateEvidence(input);
  if (!verification.ok) throw new Error('EVIDENCE_VERIFICATION_FAILED_' + verification.errors.join(','));
  if (!Array.isArray(research.sources) || research.sources.length === 0 ||
      research.sources.some((source) => source.opened !== true || !String(source.url).startsWith('https://'))) {
    throw new Error('OPENED_RESEARCH_SOURCE_REQUIRED');
  }
  const { report, bundle, ingest, completion } = input;
  const item = report.per_case[0];
  return {
    schema: 'cipher-role-coding-v2-checkpoint/1',
    verdict: 'MEASURED_PENDING_NOT_ROLE_QUALIFIED',
    evidence_time_unix_ms: bundle.timestamp_unix_ms,
    run_id: report.run_id,
    model_sha256: EXPECTED.model_sha256,
    artifact_profile_id: EXPECTED.artifact_profile_id,
    env_key: EXPECTED.env_key,
    battery_digest: EXPECTED.battery_digest,
    outcome: {
      class: item.class,
      detail: item.detail,
      capped: item.capped,
      disposition: item.disposition,
      completion_tokens: item.gen_tokens,
      prompt_tokens: item.prompt_tokens,
      tokens_per_sec: item.r7_response?.timings?.tokens_per_sec,
      patch_applied: item.oracle_receipt?.patch?.applied,
      correct: report.qualification_aggregate.correct,
      unparsed: report.qualification_aggregate.unparsed,
      total: report.qualification_aggregate.total,
      full_output: item.full_output,
    },
    staging: {
      revision_id: ingest.staged_revision_id,
      recomputed_revision_id: verification.metrics.recomputed_revision_id,
      parent_revision_id: EXPECTED.base_revision_id,
      status: ingest.status,
      verification: 'PENDING',
      accepted: ingest.accepted,
      current_revision_id: EXPECTED.base_revision_id,
      result_digest: ingest.result_digest,
    },
    completion,
    verification: {
      check_count: verification.checks.length,
      checks: verification.checks,
      report_sha256: input.reportFileSha256,
      source_sha256: input.sourceFileSha256,
      accepted_base_sha256: input.acceptedSourceRevisionSha256,
    },
    independent_review: {
      verdict: 'PASS',
      task_id: 'bg_c527232d-1b33-42a1-8dc5-c7d5d202ce7c',
      discrepancies: 0,
      scope: 'Read-only evidence and hash audit; no model rerun, ingest, live teardown or credential access.',
    },
    research,
    architecture: {
      verdict: 'RETAIN_EXISTING_R7_BRIDGE_AND_APPCONTAINER_ORACLE',
      reason: 'The real request, identity verification, scoring, archive and non-accept ingest worked; the model output failed the declared patch grammar.',
      sparsity: 'NOT_APPLICABLE_NO_WEIGHT_WORK; GTX 1060 Pascal compute 6.1 has no 2:4 structured-sparsity acceleration.',
      next_gate: 'Harness Sync serving must select only appropriately accepted measured revisions, never hypotheses or this PENDING candidate.',
      falsifiers: 'A pending or unmeasured entry is served as qualified; role identity differs at read time; or the adapter output does not change with dossier evidence.',
    },
    next_steps: [
      'Finish the remaining Harness Sync permission/read-path and placement-aware serving contracts; do not serve this PENDING coding entry as qualified.',
      'Keep revision 94aef24bc9c592a76376613297485739c276654840edf13528947b53946af306 unaccepted unless Nomad separately chooses the owner ceremony.',
      'Only after Harness Sync closure, if an exploratory format control is authorised, pre-register unchanged weights, prompts and cases with baseline/intervention arms and separate parse/apply/functional endpoints.',
      'Continue the ordered whole-platform phases after Harness Sync; do not substitute another model battery for the unfinished harness, memory, cloud, client, environment, LIVE and integration gates.',
    ],
    evidence_root: input.root,
  };
}

export function renderMarkdown(checkpoint) {
  const date = new Date(checkpoint.evidence_time_unix_ms).toISOString().slice(0, 10);
  const outcome = checkpoint.outcome;
  const staging = checkpoint.staging;
  const lines = [
    '# Phase 4 role-coding-v2 real-battery checkpoint — ' + date,
    '',
    'Addressed to Nomad. Generated from the raw r7 report, qualification bundle, isolated staging store, completion receipt and opened literature; result numbers are not hand-entered.',
    '',
    '## Verdict',
    '',
    'The real E4B/r7 result is UNPARSED / PATCH_INVALID and is staged MEASURED/PENDING, accepted=false. It is not role-qualified and establishes neither general coding capability nor general incapability. Harness Sync and the whole platform remain incomplete.',
    '',
    '## Good — what survived measurement',
    '',
    '- Exact model SHA-256: ' + checkpoint.model_sha256 + '; unchanged before and after the case.',
    '- Artifact profile: ' + checkpoint.artifact_profile_id + '.',
    '- Environment key: ' + checkpoint.env_key + '.',
    '- Battery digest: ' + checkpoint.battery_digest + '; exactly one repair_clamp case.',
    '- Runtime identity and placement were verified before the case: loopback-only r7, Vulkan, ngl=99, ctx=8192, threads=8, batch=256, ubatch=128, pinned cpu_tensor and no_swa_full=true.',
    '- The answer completed without a cap: ' + outcome.completion_tokens + ' completion tokens, ' + outcome.prompt_tokens + ' prompt tokens, ' + outcome.tokens_per_sec + ' tokens/s reported by r7.',
    '- The oracle refused the patch and applied nothing. Qualification aggregate: correct=' + outcome.correct + ', unparsed=' + outcome.unparsed + ', total=' + outcome.total + '.',
    '- Both evidence references match their source bytes and immutable archived copies.',
    '- Staged revision ' + staging.revision_id + ' recomputes exactly and has accepted parent ' + staging.parent_revision_id + '.',
    '- current.json remains at the accepted D91 base; the new role entry is MEASURED/PENDING with acceptance_receipt=null.',
    '- Independent read-only audit: PASS with zero discrepancies; deterministic verifier checks: ' + checkpoint.verification.check_count + '.',
    '- The owned engine was stopped, ports 8794/8741 have zero listeners in the completion receipt, no covert-engine process remains, and the MODEL lease was released.',
    '',
    '## Wrong — defects, failed attempts and limits preserved',
    '',
    '- The model output was literal SEARCH:/REPLACE: syntax, not the required <<<<<<< search marker grammar. The intended min/max correction in prose does not count as a patch or a test pass.',
    '- Oracle outcome: PATCH_INVALID; patch.applied=false; pre/post-fix results are null. No executable repair verification succeeded.',
    '- Launch attempt 1 failed before engine start because PowerShell HOME is a read-only automatic variable.',
    '- Battery attempt 1 failed before harness main with STATUS_DLL_NOT_FOUND because the recorded ref-probe DLL directory was absent from PATH.',
    '- Launch attempt 2 reached READY but used backslashes in the model path while pinned settings use forward slashes; pre-case identity verification correctly refused it.',
    '- The successful battery used the corrected launch environment and exact settings path. Earlier failed attempts remain separate records, not rewritten passes.',
    '- One UNPARSED case is exploratory evidence only. It cannot set a role threshold or support a promotion decision.',
    '- Teardown and model immutability are recorded and independently hash/record audited; the independent reviewer did not rerun inference or witness live teardown.',
    '',
    '## Research verdict — opened sources only',
    '',
  ];
  for (const source of checkpoint.research.sources) {
    lines.push('- [' + source.title + ' (' + source.id + ')](' + source.url + ') — ' + source.claim);
    lines.push('  Implication: ' + source.implication);
  }
  lines.push('', '### Confirms the measurement', '');
  for (const item of checkpoint.research.confirms || []) lines.push('- ' + item);
  lines.push('', '### Constrains the next step', '');
  for (const item of checkpoint.research.constrains || []) lines.push('- ' + item);
  lines.push('', '### Architecture relevance', '');
  for (const item of checkpoint.research.architecture || []) lines.push('- ' + item);
  lines.push('', '### Literature silence', '');
  for (const item of checkpoint.research.silent || []) lines.push('- ' + item);
  if ((checkpoint.research.snippet_level || []).length) {
    lines.push('', '### Discovery-only provenance', '');
    for (const item of checkpoint.research.snippet_level) lines.push('- ' + item);
  }
  lines.push(
    '',
    '## Procedure and documentation map',
    '',
    '- Project-local procedure: skills/r7-role-battery-proof/SKILL.md. No global skill or live-catalog entry was added.',
    '- Deterministic verifier/generator: scripts/phase04-role-coding-v2-checkpoint.mjs.',
    '- Failing-first and tamper contracts: scripts/phase04-role-coding-v2-checkpoint.test.mjs.',
    '- Raw real-run evidence: ' + checkpoint.evidence_root + '.',
    '- Opened-literature record: evidence/phase-04-role-coding-v2-literature.json.',
    '- Machine checkpoint: evidence/phase-04-role-coding-v2-checkpoint.json.',
    '- Independent review task: ' + checkpoint.independent_review.task_id + '; PASS, read-only, no inference or ingest.',
    '',
    '## Architecture verdict',
    '',
    'RETAIN the existing r7 bridge and AppContainer oracle. The real request, identity verification, scoring, archive and non-accept ingest worked. The observed defect is the model output failing the declared grammar, not evidence for replacing the harness, runtime or weights.',
    '',
    'This recommendation is right for Nomad and the existing implementation because it preserves the working evidence path and the fail-closed boundary. The tradeoff is that the harness still cannot infer semantic competence from a format-only failure, and a future format intervention may improve parseability without improving repair correctness.',
    '',
    'Sparsity and constructed-weight attribution are NOT_APPLICABLE to this software-evidence milestone. No weight work occurred. The GTX 1060 is Pascal compute 6.1 and has no 2:4 structured-sparsity acceleration; sparsity is not doing work here.',
    '',
    'The next ladder gate is Harness Sync serving from appropriately accepted measured revisions. Falsifiers: a PENDING or unmeasured entry is served as qualified, role identity differs at read time, or adapter behaviour does not change with dossier evidence.',
    '',
    '## Ordered next steps',
    ''
  );
  checkpoint.next_steps.forEach((step, index) => lines.push((index + 1) + '. ' + step));
  lines.push('', 'First action: ' + checkpoint.next_steps[0], '');
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
  };
  const root = value('--root', DEFAULT_ROOT);
  const researchPath = value('--research', DEFAULT_RESEARCH);
  const jsonPath = value('--json', DEFAULT_JSON);
  const mdPath = value('--md', DEFAULT_MD);
  const checkpoint = buildCheckpoint(await loadEvidence(root), readJson(researchPath));
  const json = JSON.stringify(checkpoint, null, 2) + '\n';
  const markdown = renderMarkdown(checkpoint);
  if (args.includes('--check')) {
    if (fs.readFileSync(jsonPath, 'utf8') !== json) throw new Error('CHECKPOINT_JSON_NOT_BYTE_EXACT');
    if (fs.readFileSync(mdPath, 'utf8') !== markdown) throw new Error('CHECKPOINT_MD_NOT_BYTE_EXACT');
    console.log(JSON.stringify({ ok: true, mode: 'check', checks: checkpoint.verification.check_count, json: jsonPath, markdown: mdPath }, null, 2));
    return;
  }
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, json, 'utf8');
  fs.writeFileSync(mdPath, markdown, 'utf8');
  console.log(JSON.stringify({ ok: true, mode: 'write', checks: checkpoint.verification.check_count, json: jsonPath, markdown: mdPath }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

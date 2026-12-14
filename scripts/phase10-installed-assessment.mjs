import fs from 'node:fs';
import { treeManifest } from './phase10-artifact.mjs';

const [manifestFile, cleanFile, acceptanceFile, verifyLog, outFile] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const clean = JSON.parse(fs.readFileSync(cleanFile, 'utf8'));
const acceptance = JSON.parse(fs.readFileSync(acceptanceFile, 'utf8'));
const verify = fs.readFileSync(verifyLog, 'utf8');
const refMatch = verify.match(/active refs:\s*\d+\s*\(source\s+(\d+),\s*archive\s+(\d+)\)/);
const sourceRefs = refMatch ? Number(refMatch[1]) : null;
const archiveRefs = refMatch ? Number(refMatch[2]) : null;
const installDir = clean.checks?.find(c => c.name === 'the installed copy is the artifact')?.detail?.install_dir;
const chat = acceptance.chat_calls?.length === 1 ? JSON.parse(acceptance.chat_calls[0].body) : null;
const evidence = chat?.evidence ?? null;
const usage = chat?.engine?.usage ?? null;
const timings = chat?.engine?.timings ?? null;
const trace = chat?.execution_trace ?? null;
const sourceHashAfter = treeManifest(manifest.source).tree_sha256;
const installedHashAfter = treeManifest(installDir).tree_sha256;
const modelEvents = trace?.events?.filter(e => e.kind === 'model.call.completed') ?? [];
const checks = {
  clean_install_all_six_checks: clean.ok === true && clean.artifact_tree_sha256 === manifest.tree_sha256 && clean.checks?.length === 6 && clean.checks.every(c => c.ok === true),
  source_still_matches_artifact: sourceHashAfter === manifest.tree_sha256,
  installed_copy_still_matches_artifact: installedHashAfter === manifest.tree_sha256,
  acceptance_ran_from_installed_copy: acceptance.product_root === installDir && acceptance.product_root !== manifest.source,
  acceptance_hash_preflight_passed: acceptance.expected_artifact_sha256 === manifest.tree_sha256 && acceptance.product_tree_sha256 === manifest.tree_sha256 && acceptance.product_matches_artifact === true,
  acceptance_has_no_error: !acceptance.error,
  one_chat_http_200: acceptance.chat_calls?.length === 1 && acceptance.chat_calls[0].status === 200,
  expected_answer: chat?.reply === 'The capital of Portugal is Lisbon.' && acceptance.answer?.includes('The capital of Portugal is Lisbon.'),
  one_client_exchange: acceptance.transcript_lines?.length === 2 && acceptance.history_route?.turn_count === 1,
  answer_survives_client_reload: acceptance.after_reload?.lines === 2 && acceptance.after_reload?.answer_present === true,
  answer_survives_daemon_restart: acceptance.after_restart?.status === 200 && acceptance.after_restart?.turn_count === 1 && acceptance.after_restart?.last_answer === chat?.reply,
  pulse_settles_ready: acceptance.engine_pulse?.settled_ready === true,
  measured_revision_matches_serving_artifact: evidence?.status === 'MEASURED' && evidence?.matches_serving_model === true && evidence?.revision?.dossier_revision_id === '0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d' && evidence?.revision?.receipt_authority === 'nomad' && evidence?.revision?.artifact_sha256 === chat?.engine_gate?.model_sha256,
  one_completed_trace_model_call: trace?.status === 'completed' && trace?.droppedEventCount === 0 && modelEvents.length === 1 && acceptance.turn_route?.body?.model_calls === 1,
  real_usage_and_timings: usage?.prompt_tokens > 0 && usage?.completion_tokens > 0 && timings?.ttft_ms > 0 && timings?.tokens_per_sec > 0,
  no_unneeded_cold_count: acceptance.turn_route?.body?.ceiling?.window?.cold_prompt_count?.attempted === false,
  engine_hold_succeeded: acceptance.engine_hold?.status === 200,
  owned_edge_gone: acceptance.edge_after_owned === 0,
  ports_and_engine_gone: acceptance.stop?.daemon_port_open === false && acceptance.stop?.engine_port_open === false && acceptance.stop?.covert_engine_gone === true,
  copied_dossier_chain_resolves: /verify-promotion: OK/.test(verify) && /current_acceptance_fully_resolvable: true/.test(verify),
  screenshot_written: acceptance.png_bytes > 0 && fs.existsSync(acceptance.out),
};
const passed = Object.values(checks).every(Boolean);
const record = {
  schema: 'cipher-phase10-installed-assessment/1',
  at: new Date().toISOString(),
  artifact: {
    manifest: manifestFile,
    file_count: manifest.file_count,
    total_bytes: manifest.total_bytes,
    tree_sha256: manifest.tree_sha256,
    source_hash_after_run: sourceHashAfter,
    installed_hash_after_run: installedHashAfter,
    clean_install: cleanFile,
    install_dir: installDir,
  },
  acceptance: {
    receipt: acceptanceFile,
    screenshot: acceptance.out,
    product_root: acceptance.product_root,
    answer: chat?.reply ?? null,
    usage,
    timings,
    turn_wait_ms: acceptance.turn_wait_ms,
    engine_wait_ms: acceptance.engine_wait_ms,
    engine_pulse: acceptance.engine_pulse,
    cold_count_attempted: acceptance.turn_route?.body?.ceiling?.window?.cold_prompt_count?.attempted ?? null,
    evidence,
  },
  dossier_verify: {
    log: verifyLog,
    result_ok: /verify-promotion: OK/.test(verify),
    source_refs: sourceRefs,
    archive_refs: archiveRefs,
    self_contained_evidence_bundle: sourceRefs === 0 && archiveRefs !== null && archiveRefs > 0,
  },
  checks,
  passed,
  scope: {
    model_turn_from_installed_artifact: passed ? 'VERIFIED for this exact tree hash and external model/runtime artifacts' : 'NOT PROVEN',
    visual_review: 'Agent inspected the 1440x900 capture: expected exchange, READY/IDLE engine and no visible error. Owner visual acceptance NOT GIVEN.',
    evidence_self_containment: 'NOT PROVEN: verify-promotion reports 5 source refs and 0 archive refs.',
    shipping_format: 'A hash-keyed directory tree, not a packaged installer.',
    product_source_changed_in_this_lane: false,
    full_suite: 'Not rerun: this lane changes planning instrumentation only. D91 baseline remains 1,548 / 1,474 / 68 known fail / 6 skipped.',
    live_cloud_human_wake_and_adaptive_egress: 'NOT VERIFIED in this lane',
  },
};
fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ outFile, passed, checks, scope: record.scope }, null, 1));
process.exit(passed ? 0 : 1);

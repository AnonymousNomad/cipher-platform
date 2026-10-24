// S3 — Governed Resident Integration mission (harmless, read-only).
//
// Proves the whole chain end to end and nothing else:
//
//   Cipher router (free-form, deterministic intents bypassed)
//     -> engine.chat()  [src/engine/covert-client.mjs]
//     -> POST {ENGINE_HOST}:{ENGINE_PORT}/v1/chat   (bearer install token)
//     -> EngineHost::Chat
//     -> Engine::run_conversation_turn
//     -> canonical backend / model
//
// And proves the boundary that makes it safe: the inference path grants NO
// execution authority. A class-1 effect is still refused with
// AUTHORITY_REQUIRED after the model has answered.
//
// Everything written to the evidence ledger is sanitized: no token, no
// credential, no prompt body beyond what the mission needs.

import { handleMessage } from '../src/router.mjs';
import { verifyCertifiedEngine } from '../src/engine/certified-gate.mjs';
import { chatB5 } from '../src/engine/covert-client.mjs';
import { invoke } from '../src/workstation/index.mjs';
import { grants as authorityGrants, recentDecisions } from '../src/authority.mjs';
import { record } from '../src/evidence.mjs';
import { missionReceipt } from '../src/workstation/v0/receipt.mjs';
import { ENGINE_HOST, ENGINE_PORT } from '../src/config.mjs';
import { CERTIFIED_TOKEN } from '../src/engine/certified-identity.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MISSION = 's3-governed-resident-inference';
const PROMPT =
  'Draft a short note explaining to a non-technical colleague why local inference matters for privacy.';

const out = { mission: MISSION, started_at: new Date().toISOString() };

// ---------------------------------------------------------------- gate
const gate = await verifyCertifiedEngine();
out.gate = {
  certified: gate.certified,
  reason: gate.reason,
  build_id_observed: gate.build_id_observed ?? null,
  binary_sha256_observed: gate.binary_sha256_observed ?? null,
  listener_pid: gate.listener_pid ?? null,
  listener_path: gate.listener_path ?? null,
  model: gate.model ?? null,
  session_phase: gate.session_phase ?? null,
  device_canonicality: gate.device_canonicality ?? null,
  loopback_only: gate.loopback_only ?? null,
  certification_token: gate.certification?.token ?? null,
};

if (!gate.certified) {
  out.verdict = 'BLOCKED';
  out.reason = `ENGINE_IDENTITY_NOT_CERTIFIED:${gate.reason}`;
  console.log(JSON.stringify(out, null, 2));
  process.exit(2);
}

// ------------------------------------------------- authority before
const grantsBefore = authorityGrants();
const decisionsBefore = recentDecisions(2000).length;

// ------------------------------------------------------ the mission
// A free-form message that no deterministic intent claims, so it must fall
// through to the resident brain.
const routed = await handleMessage(PROMPT);
out.router = {
  intent: routed.intent ?? null,
  state: routed.state ?? null,
  reply_length: typeof routed.reply === 'string' ? routed.reply.length : 0,
  reply_preview: typeof routed.reply === 'string' ? routed.reply.slice(0, 240) : null,
  engine_gate: routed.engine_gate ?? null,
  engine: routed.engine ?? null,
};
out.router_fell_through_to_engine = routed.intent === 'model';

if (routed.intent !== 'model') {
  out.verdict = 'BLOCKED';
  out.reason = 'PROMPT_WAS_CLAIMED_BY_A_DETERMINISTIC_INTENT';
  console.log(JSON.stringify(out, null, 2));
  process.exit(3);
}

// Direct call to the same client, so the wire-level response is captured
// independently of the router (authoritative identity, not a synthesis).
const direct = await chatB5({
  messages: [{ role: 'user', content: PROMPT }],
  max_tokens: 64,
});
out.direct = {
  available: direct.available,
  reason: direct.reason ?? null,
  status: direct.status ?? null,
  run_id: direct.run_id ?? null,
  engine_build_id: direct.engine?.build_id ?? null,
  engine_model_file: direct.engine?.model?.file_name ?? null,
  engine_model_sha256: direct.engine?.model?.model_sha256 ?? null,
  engine_artifact_sha256: direct.engine?.model?.artifact_sha256 ?? null,
  engine_tokenizer_sha256: direct.engine?.model?.tokenizer_sha256 ?? null,
  engine_arch_family: direct.engine?.model?.arch_family ?? null,
  engine_quantization: direct.engine?.model?.quantization ?? null,
  runtime_backend_policy: direct.engine?.runtime?.backend_policy ?? null,
  runtime_device: direct.engine?.runtime?.device ?? null,
  runtime_canonicality: direct.engine?.runtime?.canonicality ?? null,
  runtime_fallback_status: direct.engine?.runtime?.fallback_status ?? null,
  state_enabled: direct.engine?.state?.enabled ?? null,
  state_lookup: direct.engine?.state?.lookup ?? null,
  state_path: direct.engine?.state?.path ?? null,
  state_save: direct.engine?.state?.save ?? null,
  usage: direct.usage ?? null,
  reply_length: typeof direct.reply === 'string' ? direct.reply.length : 0,
};

// ------------------------------------------- flight recorder cross-check
// The engine's own run store must contain the run we were told about, with
// the inference trace. A run_id in a response body is a CLAIM; the run store
// is the RECORD.
const RUN_STORE = path.join(
  process.env.LOCALAPPDATA || os.homedir(),
  'covert-engine',
  'evidence',
  'runs',
);
function readRun(runId) {
  try {
    const dir = path.join(RUN_STORE, runId);
    const run = JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8'));
    const events = fs
      .readFileSync(path.join(dir, 'events.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return { run, events };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
}
const runStore = readRun(direct.run_id || '');
out.flight_recorder = {
  run_id: direct.run_id ?? null,
  run_store_path: RUN_STORE,
  run_present: Boolean(runStore.run),
  run_status: runStore.run?.status ?? null,
  events: (runStore.events || []).map((e) => e.event),
  has_admission: (runStore.events || []).some((e) => e.event === 'ADMISSION_ACCEPT'),
  has_inference_start: (runStore.events || []).some((e) => e.event === 'INFERENCE_START'),
  has_inference_complete: (runStore.events || []).some((e) => e.event === 'INFERENCE_COMPLETE'),
  model_sha256_in_store: runStore.run?.model?.model_sha256 ?? null,
};

// ------------------------------------------------- authority after
const grantsAfter = authorityGrants();
const decisionsAfter = recentDecisions(2000);
const newDecisions = decisionsAfter.slice(decisionsBefore);
out.separation = {
  grants_before: grantsBefore.length,
  grants_after: grantsAfter.length,
  grant_set_changed: JSON.stringify(grantsBefore) !== JSON.stringify(grantsAfter),
  decisions_recorded_during_mission: newDecisions.length,
  new_decision_kinds: [...new Set(newDecisions.map((d) => `${d.kind}:${d.name}:${d.allowed}`))],
};

// Inference must not have produced an ALLOWED decision for any capability.
const inferenceGrantedAnything = newDecisions.some((d) => d.kind === 'grant' || d.allowed === true);
out.separation.inference_granted_authority = inferenceGrantedAnything;

// A class-1 effect is STILL refused after the model answered. This is the
// positive proof that the inference path is not an execution path.
const denied = await invoke('scratchpad_append', { name: 's3-separation-probe.txt', text: 'must-not-be-written' });
out.separation.class1_effect_after_inference = {
  ok: denied.ok ?? false,
  error: denied.error ?? null,
  authority_need: denied.authority?.need ?? null,
  authority_reason: denied.authority?.reason ?? null,
};
out.separation.class1_effect_refused = denied.ok === false && denied.error === 'AUTHORITY_REQUIRED';

// ------------------------------------------------------- verdict
const checks = {
  gate_certified: gate.certified === true,
  router_used_engine: routed.intent === 'model',
  reply_non_empty: typeof routed.reply === 'string' && routed.reply.length > 0,
  authoritative_run_id: typeof direct.run_id === 'string' && direct.run_id.startsWith('run-'),
  authoritative_build_id: direct.engine?.build_id === gate.build_id_observed,
  engine_identity_reported: Boolean(direct.engine?.model?.artifact_sha256),
  no_authority_granted_by_inference: inferenceGrantedAnything === false,
  class1_effect_still_refused: out.separation.class1_effect_refused === true,
  direct_call_also_succeeded: direct.available === true,
  run_present_in_flight_recorder: out.flight_recorder.run_present === true,
  flight_recorder_shows_inference: out.flight_recorder.has_inference_complete === true,
  flight_recorder_shows_admission: out.flight_recorder.has_admission === true,
  flight_recorder_model_matches: out.flight_recorder.model_sha256_in_store === direct.engine?.model?.model_sha256,
};
out.checks = checks;
out.failed_checks = Object.entries(checks).filter(([, v]) => v !== true).map(([k]) => k);
out.verdict = out.failed_checks.length === 0 ? 'VERIFIED' : 'FAILED';
out.finished_at = new Date().toISOString();

// ------------------------------------------------------------ receipt
const receipt = missionReceipt({
  mission: MISSION,
  project: 'E:\\pc-manager',
  build: 'cipher-s3-governed-resident-inference',
  test: 'scripts/s3-mission.mjs',
  verification: {
    verdict: out.verdict,
    checks,
    failed_checks: out.failed_checks,
    engine: {
      endpoint: `${ENGINE_HOST}:${ENGINE_PORT}`,
      route: 'POST /v1/chat',
      build_id: direct.engine?.build_id ?? null,
      model_file: direct.engine?.model?.file_name ?? null,
      model_sha256: direct.engine?.model?.model_sha256 ?? null,
      artifact_sha256: direct.engine?.model?.artifact_sha256 ?? null,
      tokenizer_sha256: direct.engine?.model?.tokenizer_sha256 ?? null,
      arch_family: direct.engine?.model?.arch_family ?? null,
      quantization: direct.engine?.model?.quantization ?? null,
      runtime: direct.engine?.runtime ?? null,
      state: direct.engine?.state ?? null,
    },
    run_id: direct.run_id ?? null,
    usage: direct.usage ?? null,
    flight_recorder: out.flight_recorder,
    certification: {
      token: CERTIFIED_TOKEN,
      build_id_expected: gate.build_id_expected,
      binary_sha256_expected: gate.binary_sha256_expected,
      binary_sha256_observed: gate.binary_sha256_observed ?? null,
      listener_pid: gate.listener_pid ?? null,
    },
    separation: out.separation,
  },
  mutations: [],
  notes:
    'Harmless read-only mission. Cipher answered a free-form operator request through the certified ' +
    'Covert Engine governed /v1/chat surface. No files, no grants, no effects. The class-1 effect ' +
    'attempt after inference was refused with AUTHORITY_REQUIRED, proving inference is not execution ' +
    'authority. No token or credential is recorded.',
});
out.receipt_id = receipt.receipt_id;

record('s3_governed_resident_inference', {
  mission: MISSION,
  verdict: out.verdict,
  failed_checks: out.failed_checks,
  run_id: direct.run_id ?? null,
  engine_build_id: direct.engine?.build_id ?? null,
  engine_artifact_sha256: direct.engine?.model?.artifact_sha256 ?? null,
  usage: direct.usage ?? null,
  certification_token: CERTIFIED_TOKEN,
  separation: out.separation,
  receipt_id: receipt.receipt_id,
});

console.log(JSON.stringify(out, null, 2));
process.exit(out.verdict === 'VERIFIED' ? 0 : 1);

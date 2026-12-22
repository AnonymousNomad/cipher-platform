// Phase 4 L3 live observation proof.
// The verifier is exported for a fixture-free contract test; the live entrypoint
// is added below only after that contract passes. No credential value is ever
// included in the returned evidence.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { sha256Json } from '../src/harness/evidence.mjs';
import { scrubSecretText } from '../src/execution-trace.mjs';

const LONGITUDINAL_SCHEMA = 'cipher-longitudinal-observation/1';
const CREDENTIAL_SHAPE = /(?:sk-[A-Za-z0-9_-]|Bearer\s+\S|api[-_ ]?key|authorization|password|secret|csrf|cookie|operator\.token)/i;

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}

function observationId(observation) {
  const unsigned = { ...observation };
  delete unsigned.observation_id;
  return crypto.createHash('sha256').update(canonical(unsigned), 'utf8').digest('hex');
}

function credentialShape(value) {
  if (typeof value === 'string') return CREDENTIAL_SHAPE.test(value);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => CREDENTIAL_SHAPE.test(key) || credentialShape(child));
}

export function verifyLiveObservation({ missionResponse, observations, receipt }) {
  try {
    const require = (condition, error) => { if (!condition) throw new Error(error); };
    require(missionResponse?.ok === true, 'MISSION_NOT_SUCCESSFUL');
    const run = missionResponse?.run;
    const mission = missionResponse?.mission;
    require(run?.ok === true && typeof run.run_id === 'string' && run.run_id.length > 0, 'RUN_NOT_SUCCESSFUL');
    require(mission?.state === 'COMPLETE' && (mission.error ?? null) === null, 'MISSION_NOT_COMPLETE');
    require(run.requested_model_id === 'cipher' && run.model_id === 'cipher', 'MODEL_ID_MISMATCH');
    require(run.provider === 'local:covert-engine' && run.execution === 'local', 'NOT_REAL_LOCAL_PROVIDER');
    require(run.model_result === 'REAL_MODEL_RESULT', 'NOT_REAL_MODEL_RESULT');
    require(missionResponse.honesty?.provider === 'local:covert-engine', 'HONESTY_PROVIDER_MISMATCH');
    require(missionResponse.honesty?.model_result === 'REAL_MODEL_RESULT', 'HONESTY_MODEL_RESULT_MISMATCH');
    require(missionResponse.honesty?.requested_model === 'cipher', 'HONESTY_REQUESTED_MODEL_MISMATCH');
    require(missionResponse.honesty?.executing_identity === 'cipher', 'HONESTY_EXECUTING_MODEL_MISMATCH');
    require(Array.isArray(run.calls) && run.calls.length > 0, 'MISSION_TOOL_CALL_REQUIRED');
    require(run.calls.every((call) => call?.ok === true
      && call?.tool_id === 'mission_manifest'
      && call?.capability_class === 'read'
      && call?.execution === 'local'
      && call?.policy_decision === 'ALLOW'), 'UNEXPECTED_OR_FAILED_MISSION_CALL');
    require(Array.isArray(observations) && observations.length === 1, 'EXACTLY_ONE_OBSERVATION_REQUIRED');
    const observation = observations[0];
    require(observation?.schema === LONGITUDINAL_SCHEMA, 'OBSERVATION_SCHEMA_MISMATCH');
    require(observation.run_id === run.run_id, 'OBSERVATION_RUN_ID_MISMATCH');
    require(observation.source === 'real-mission', 'OBSERVATION_SOURCE_MISMATCH');
    require(observation.outcome?.class === 'COMPLETE', 'OBSERVATION_NOT_COMPLETE');
    require(observation.outcome?.calls?.failed === 0, 'OBSERVATION_HAS_FAILED_CALLS');
    require(observation.mission?.state === 'COMPLETE' && (observation.mission?.error ?? null) === null, 'OBSERVATION_MISSION_MISMATCH');
    require(observation.requested_model_id === 'cipher' && observation.executing_model_id === 'cipher', 'OBSERVATION_MODEL_ID_MISMATCH');
    require(observation.provider === 'local:covert-engine' && observation.execution === 'local', 'OBSERVATION_PROVIDER_MISMATCH');
    require(observation.model_result === 'REAL_MODEL_RESULT', 'OBSERVATION_NOT_REAL_MODEL_RESULT');
    require(observation.semantic_correctness === 'NOT_EVALUATED', 'SEMANTIC_CORRECTNESS_OVERCLAIM');
    require(observation.eligibility_effect === 'NONE', 'ELIGIBILITY_EFFECT_OVERCLAIM');
    require(observation.previous_observation_id === null, 'FIRST_CHAIN_LINK_NOT_NULL');
    require(observation.observation_id === observationId(observation), 'OBSERVATION_ID_MISMATCH');
    require(observation.run_evidence_sha256 === sha256Json(run), 'RUN_EVIDENCE_HASH_MISMATCH');
    require(receipt?.kind === 'mission' && receipt.id === run.run_id && receipt.status === 'COMPLETE', 'MISSION_RECEIPT_MISMATCH');
    require(receipt.evidence_sha256 === observation.run_evidence_sha256, 'RECEIPT_OBSERVATION_HASH_MISMATCH');
    require(missionResponse.longitudinal?.ok === true, 'LONGITUDINAL_APPEND_FAILED');
    require(missionResponse.longitudinal.observation?.observation_id === observation.observation_id, 'APPEND_OBSERVATION_ID_MISMATCH');
    require(observation.identity?.state === 'NOT_MEASURED', 'UNEXPECTED_SCRATCH_IDENTITY_BINDING');
    require(observation.identity?.reason === 'DOSSIER_BINARY_NOT_CONFIGURED', 'NON_MEASURED_IDENTITY_REASON_MISMATCH');
    require(['artifact_profile_id', 'env_key', 'dossier_revision_id', 'artifact_sha256'].every((key) => observation.identity[key] === null), 'NON_MEASURED_IDENTITY_HAS_MEASURED_ID');
    require(!credentialShape(observation), 'CREDENTIAL_SHAPED_OBSERVATION_CONTENT');
    return {
      ok: true,
      observation_id: observation.observation_id,
      run_evidence_sha256: observation.run_evidence_sha256,
      receipt_evidence_sha256: receipt.evidence_sha256,
      chain_verified: true,
      identity: observation.identity,
    };
  } catch (error) {
    return { ok: false, error: String(error?.message || error || 'LIVE_OBSERVATION_VERIFICATION_FAILED').slice(0, 200) };
  }
}

const PRODUCT = 'E:/pc-manager';
const EVIDENCE_FILE = 'E:/cipher-platform/evidence/l3-live-observation.json';
const HUMAN_FILE = 'E:/cipher-platform/evidence/phase-04-l3-live-proof.md';
const MODEL = 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
const MODEL_SHA = 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc';
const MODEL_CERTS = 'E:/CipherHome/state/model-certifications.json';
const ENGINE_EXE = 'E:/covert-engine-r7/covert-engine.exe';
const PORT = 8772;
const ENGINE_PORT = 8793;
const BASE = 'http://127.0.0.1:' + PORT;
const OBJECTIVE = 'State the mission manifest';
const ACCEPTANCE = ['the manifest names the objective'];

export function missionRequestBody() {
  return { model: 'cipher', objective: OBJECTIVE, acceptance_criteria: [...ACCEPTANCE] };
}

const NAV = { 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'same-origin' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const safe = (value) => scrubSecretText(String(value?.message || value || 'UNKNOWN_FAILURE')).slice(0, 500);

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(1500);
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
    socket.on('timeout', () => done(false));
  });
}

async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(file);
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest('hex');
}

function rawRequest(pathname, { method = 'GET', headers = {}, body = null, timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === null ? null : JSON.stringify(body);
    const req = http.request(BASE + pathname, {
      method,
      headers: {
        ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}),
        ...headers,
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* caller receives the HTTP status only */ }
        resolve({ status: res.statusCode, headers: res.headers, json, text });
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('HTTP_TIMEOUT_' + pathname)));
    req.on('error', reject);
    req.end(payload || undefined);
  });
}

function commandLine(pid) {
  const script = '$p = Get-CimInstance Win32_Process -Filter "ProcessId = ' + Number(pid) + '" -ErrorAction Stop; $p.CommandLine';
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8', timeout: 15000, windowsHide: true,
  });
  if (result.status !== 0) throw new Error('ENGINE_COMMAND_LINE_UNAVAILABLE');
  return String(result.stdout || '').trim();
}

function assertLaunchArguments(command) {
  const required = [
    '--ctx 8192', '--threads 8', '--batch 256', '--ubatch 128',
    '--device vulkan', '--n-gpu-layers 99', '--no-swa-full',
    '--cpu-tensor per_layer_token_embd.weight', MODEL,
  ];
  const missing = required.filter((part) => !command.includes(part));
  if (missing.length) throw new Error('ENGINE_PLACEMENT_ARGUMENT_MISMATCH');
  return {
    device: 'vulkan', n_gpu_layers: 99, ctx: 8192, threads: 8,
    batch: 256, ubatch: 128, cpu_tensor: 'per_layer_token_embd.weight',
    no_swa_full: true, command_line_checked: true,
  };
}

function parseJsonLines(file) {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines.map((line) => JSON.parse(line));
}

function publicMission(missionResponse) {
  const run = missionResponse?.run;
  return {
    ok: missionResponse?.ok === true,
    error: missionResponse?.error ? safe(missionResponse.error) : null,
    run_id: run?.run_id || null,
    mission_state: missionResponse?.mission?.state || null,
    run_ok: run?.ok === true,
    requested_model_id: run?.requested_model_id || null,
    executing_model_id: run?.model_id || null,
    provider: run?.provider || null,
    execution: run?.execution || null,
    model_result: run?.model_result || null,
    summary: run?.summary || null,
    calls: Array.isArray(run?.calls) ? run.calls.map((call) => ({
      seq: call?.seq ?? null, tool: call?.tool_id || null, ok: call?.ok === true,
      capability_class: call?.capability_class || null, execution: call?.execution || null,
      policy_decision: call?.policy_decision || null,
      error: call?.error ? safe(call.error) : null,
    })) : [],
    provider_identity: missionResponse?.honesty?.provider_identity || null,
    usage: missionResponse?.honesty?.usage || null,
    longitudinal: missionResponse?.longitudinal ? {
      ok: missionResponse.longitudinal.ok === true,
      duplicate: missionResponse.longitudinal.duplicate === true,
      observation_id: missionResponse.longitudinal.observation?.observation_id || null,
      error: missionResponse.longitudinal.error ? safe(missionResponse.longitudinal.error) : null,
    } : null,
  };
}

function humanAttempt(record) {
  const lines = [
    '## Attempt ' + record.attempt + ' — ' + record.started_at,
    '',
    '- Verdict: **' + (record.passed ? 'PASS' : 'FAIL') + '**',
    '- Command: `Set-Location E:/pc-manager; node scripts/prove-l3-live.mjs --lease-id <resource-lease-id>`',
    '- Ports: daemon 8772, engine 8793; production 8741 was not called.',
    '- Model: `' + MODEL + '`',
    '- Expected SHA-256: `' + MODEL_SHA + '`',
    '- Before/after SHA-256 match: ' + String(record.model.sha256_unchanged === true),
    '- Mission run id: `' + (record.mission?.run_id || 'NONE') + '`',
    '- Observation id: `' + (record.observation?.observation_id || 'NONE') + '`',
    '- Run evidence SHA-256: `' + (record.observation?.run_evidence_sha256 || 'NONE') + '`',
    '- Mission receipt evidence SHA-256: `' + (record.receipt?.evidence_sha256 || 'NONE') + '`',
    '- Observation outcome: `' + (record.observation?.outcome?.class || 'NONE') + '`; semantic correctness remains NOT_EVALUATED; eligibility effect remains NONE.',
    '- Chain and receipt verification: ' + String(record.verification?.ok === true),
    '- Teardown: ' + JSON.stringify(record.teardown || { completed: false }),
    '- Failure: ' + (record.error || 'NONE'),
    '- Brief correction: the accepted scorer emits COMPLETE; the older ALL_CALLS_COMPLETE wording is stale and was not substituted into the evidence.',
    '',
  ];
  return lines.join('\n');
}

function persist(record) {
  fs.mkdirSync(path.dirname(EVIDENCE_FILE), { recursive: true });
  let attempts = [];
  if (fs.existsSync(EVIDENCE_FILE)) {
    const prior = JSON.parse(fs.readFileSync(EVIDENCE_FILE, 'utf8'));
    if (prior?.schema !== 'cipher-l3-live-proof-log/1' || !Array.isArray(prior.attempts)) throw new Error('EXISTING_EVIDENCE_SCHEMA_UNKNOWN');
    attempts = prior.attempts;
  }
  attempts.push(record);
  const report = {
    schema: 'cipher-l3-live-proof-log/1',
    passed: record.passed,
    latest_attempt: record,
    attempts,
  };
  fs.writeFileSync(EVIDENCE_FILE, JSON.stringify(report, null, 2) + '\n', 'utf8');
  if (!fs.existsSync(HUMAN_FILE)) {
    fs.writeFileSync(HUMAN_FILE, '# Phase 4 — L3 live observation proof\n\nThis log preserves every attempt. PASS requires a real local mission, a verified on-disk observation, exact artifact identity, matching receipt hashes and complete teardown. It is not role qualification or whole-platform acceptance.\n\n', 'utf8');
  }
  fs.appendFileSync(HUMAN_FILE, humanAttempt(record), 'utf8');
}

async function runLiveProof() {
  const started = Date.now();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-l3-live-'));
  const env = {
    ...process.env,
    CIPHER_HOME: home,
    CIPHER_PORT: String(PORT),
    COVERT_PORT: String(ENGINE_PORT),
    COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
    COVERT_ENGINE_EXE: ENGINE_EXE,
    COVERT_ENGINE_MODEL: MODEL,
    COVERT_ENGINE_CTX: '8192',
    COVERT_ENGINE_BATCH: '256',
    COVERT_ENGINE_UBATCH: '128',
    COVERT_ENGINE_CPU_TENSOR: 'per_layer_token_embd.weight',
    COVERT_ENGINE_SWA_FULL: 'false',
  };
  const record = {
    schema: 'cipher-l3-live-observation-attempt/1',
    attempt: 1,
    started_at: new Date().toISOString(),
    finished_at: null,
    passed: false,
    error: null,
    lease_id: process.argv.includes('--lease-id') ? process.argv[process.argv.indexOf('--lease-id') + 1] || null : null,
    objective: OBJECTIVE,
    acceptance_criteria: ACCEPTANCE,
    scratch_home: home,
    ports: { daemon: PORT, engine: ENGINE_PORT, production_not_called: 8741 },
    model: {
      path: MODEL, expected_sha256: MODEL_SHA, bytes: null,
      sha256_before: null, sha256_after: null, sha256_unchanged: false,
      engine_observed_sha256: null,
    },
    placement: null,
    checks: {},
    csrf_negative_control: null,
    mission: null,
    observation: null,
    receipt: null,
    verification: null,
    teardown: null,
    not_claimed: [
      'semantic correctness: NOT_EVALUATED',
      'role eligibility and promotion: NONE',
      'whole-platform completion: not established by this probe',
    ],
  };
  if (fs.existsSync(EVIDENCE_FILE)) {
    try {
      const prior = JSON.parse(fs.readFileSync(EVIDENCE_FILE, 'utf8'));
      record.attempt = Array.isArray(prior?.attempts) ? prior.attempts.length + 1 : 1;
    } catch { record.attempt = 1; }
  }
  let daemon = null;
  let corePassed = false;
  const failures = [];
  try {
    record.checks.preflight_ports_free = !(await portOpen(PORT)) && !(await portOpen(ENGINE_PORT));
    if (!record.checks.preflight_ports_free) throw new Error('PROBE_PORT_IN_USE');
    const stat = fs.statSync(MODEL);
    record.model.bytes = stat.size;
    record.model.sha256_before = await sha256File(MODEL);
    if (record.model.sha256_before !== MODEL_SHA) throw new Error('MODEL_PREFLIGHT_SHA256_MISMATCH');
    record.checks.model_preflight_identity = true;
    fs.mkdirSync(path.join(home, 'state'), { recursive: true });
    fs.copyFileSync(MODEL_CERTS, path.join(home, 'state', 'model-certifications.json'));
    record.checks.model_certification_copied = true;

    daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
      env, cwd: PRODUCT, stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true,
    });
    const healthStart = Date.now();
    let healthy = false;
    while (Date.now() - healthStart < 180000) {
      try {
        const response = await rawRequest('/health', { timeoutMs: 3000 });
        if (response.status === 200) { healthy = true; break; }
      } catch { /* isolated daemon is starting */ }
      await sleep(500);
    }
    if (!healthy) throw new Error('DAEMON_NEVER_HEALTHY');
    record.checks.daemon_healthy = true;

    const document = await rawRequest('/desktop/index.html', { headers: NAV, timeoutMs: 30000 });
    const setCookie = document.headers['set-cookie'];
    if (document.status !== 200 || !Array.isArray(setCookie) || !setCookie[0]) throw new Error('OPERATOR_SESSION_NOT_ISSUED');
    const cookie = setCookie[0].split(';')[0];
    const session = await rawRequest('/api/session', { headers: { cookie }, timeoutMs: 30000 });
    if (session.status !== 200 || session.json?.authenticated !== true || session.json?.role !== 'operator' || !session.json?.csrf) {
      throw new Error('OPERATOR_SESSION_NOT_AUTHENTICATED');
    }
    const csrf = session.json.csrf;
    record.checks.operator_session_and_csrf = true;
    const missionBody = missionRequestBody();
    const csrfRefusal = await rawRequest('/api/local/mission', {
      method: 'POST', headers: { cookie }, body: missionBody, timeoutMs: 30000,
    });
    record.csrf_negative_control = { http_status: csrfRefusal.status, error: csrfRefusal.json?.error || null };
    if (csrfRefusal.status !== 403 || csrfRefusal.json?.error !== 'CSRF_REQUIRED') throw new Error('CSRF_NEGATIVE_CONTROL_FAILED');
    record.checks.csrf_refusal = true;

    const engineStart = Date.now();
    let engine = null;
    while (Date.now() - engineStart < 600000) {
      try {
        const response = await rawRequest('/api/engine', { headers: { cookie }, timeoutMs: 20000 });
        if (response.json?.supervisor?.ready === true) { engine = response.json; break; }
      } catch { /* accepted engine is loading */ }
      await sleep(2000);
    }
    if (!engine) throw new Error('ENGINE_NEVER_READY');
    record.checks.engine_ready = true;
    const supervisor = engine.supervisor;
    if (path.resolve(supervisor.artifact || '') !== path.resolve(ENGINE_EXE)) throw new Error('R7_ENGINE_ARTIFACT_MISMATCH');
    if (path.resolve(supervisor.model || '') !== path.resolve(MODEL)) throw new Error('SERVING_MODEL_PATH_MISMATCH');
    if (supervisor.ctx !== '8192' || supervisor.n_gpu_layers !== 99 || supervisor.cpu_tensor !== 'per_layer_token_embd.weight' || supervisor.swa_full !== false) {
      throw new Error('SUPERVISOR_PLACEMENT_MISMATCH');
    }
    if (!engine.build_id_observed || engine.build_id_observed !== engine.build_id_expected || engine.identity_mismatch !== false) throw new Error('CERTIFIED_BUILD_IDENTITY_MISMATCH');
    if (engine.device?.selected_device !== 'vulkan' || Number(engine.device?.n_gpu_layers) !== 99) throw new Error('VULKAN_PLACEMENT_NOT_OBSERVED');
    record.placement = assertLaunchArguments(commandLine(supervisor.pid));
    record.model.engine_observed_sha256 = engine.model_identity?.sha256_observed || null;
    record.checks.runtime_identity_and_placement = true;

    const response = await rawRequest('/api/local/mission', {
      method: 'POST', headers: { cookie, 'x-cipher-csrf': csrf }, body: missionBody, timeoutMs: 900000,
    });
    if (response.status !== 200 || !response.json) throw new Error('LOCAL_MISSION_HTTP_FAILED_' + response.status);
    const missionResponse = response.json;
    record.mission = publicMission(missionResponse);
    if (missionResponse.ok !== true) throw new Error('LOCAL_MISSION_FAILED_' + safe(missionResponse.error || 'UNKNOWN'));
    if (missionResponse.honesty?.provider_identity?.artifact_sha256 !== MODEL_SHA) throw new Error('MISSION_ARTIFACT_IDENTITY_MISMATCH');
    record.model.engine_observed_sha256 = missionResponse.honesty.provider_identity.artifact_sha256;
    record.checks.mission_success_and_artifact_identity = true;

    const runId = missionResponse.run.run_id;
    const receipts = parseJsonLines(path.join(home, 'state', 'local', 'receipts.jsonl'));
    const receipt = receipts.find((item) => item?.kind === 'mission' && item?.id === runId);
    if (!receipt) throw new Error('MISSION_RECEIPT_NOT_FOUND');
    record.receipt = {
      kind: receipt.kind, id: receipt.id, status: receipt.status,
      requested_model: receipt.requested_model || null,
      model: receipt.model || null,
      model_result: receipt.model_result || null,
      evidence_sha256: receipt.evidence_sha256 || null,
    };
    const observations = parseJsonLines(path.join(home, 'state', 'longitudinal', 'observations.jsonl'));
    const verdict = verifyLiveObservation({ missionResponse, observations, receipt });
    record.verification = verdict;
    if (!verdict.ok) throw new Error(verdict.error || 'LIVE_OBSERVATION_VERIFICATION_FAILED');
    record.observation = observations[0];
    record.checks.observation_chain_identity_and_receipt_hashes = true;
    corePassed = true;
  } catch (error) {
    failures.push(safe(error));
  } finally {
    try {
      record.model.sha256_after = await sha256File(MODEL);
      record.model.sha256_unchanged = record.model.sha256_after === record.model.sha256_before && record.model.sha256_after === MODEL_SHA;
      if (!record.model.sha256_unchanged) failures.push('MODEL_AFTER_SHA256_MISMATCH');
      else record.checks.model_after_identity = true;
    } catch (error) { failures.push(safe(error)); }

    const teardown = { stop_exit_code: null, daemon_port_open: null, engine_port_open: null, fallback_tree_stop: false, owned_daemon_exited: null };
    if (daemon) {
      const stopped = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
        env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
      });
      teardown.stop_exit_code = stopped.status;
      const deadline = Date.now() + 90000;
      while (Date.now() < deadline) {
        if (!(await portOpen(PORT)) && !(await portOpen(ENGINE_PORT))) break;
        await sleep(1000);
      }
      teardown.daemon_port_open = await portOpen(PORT);
      teardown.engine_port_open = await portOpen(ENGINE_PORT);
      if (daemon.exitCode === null && daemon.signalCode === null) {
        await Promise.race([new Promise((resolve) => daemon.once('exit', resolve)), sleep(10000)]);
      }
      if ((teardown.daemon_port_open || teardown.engine_port_open || (daemon.exitCode === null && daemon.signalCode === null)) && daemon.exitCode === null && daemon.signalCode === null) {
        const killed = spawnSync('taskkill.exe', ['/PID', String(daemon.pid), '/T', '/F'], { encoding: 'utf8', timeout: 30000, windowsHide: true });
        teardown.fallback_tree_stop = killed.status === 0;
        await Promise.race([new Promise((resolve) => daemon.once('exit', resolve)), sleep(10000)]);
        teardown.daemon_port_open = await portOpen(PORT);
        teardown.engine_port_open = await portOpen(ENGINE_PORT);
      }
      teardown.owned_daemon_exited = daemon.exitCode !== null || daemon.signalCode !== null;
    } else {
      teardown.daemon_port_open = await portOpen(PORT);
      teardown.engine_port_open = await portOpen(ENGINE_PORT);
    }
    record.teardown = teardown;
    record.checks.teardown = !teardown.daemon_port_open && !teardown.engine_port_open && (daemon ? teardown.owned_daemon_exited : true);
    if (!record.checks.teardown) failures.push('ISOLATED_TEARDOWN_FAILED');
  }
  record.error = failures.length ? failures.join('; ') : null;
  record.passed = corePassed && record.checks.teardown === true && record.model.sha256_unchanged === true && failures.length === 0;
  record.finished_at = new Date().toISOString();
  record.duration_ms = Date.now() - started;
  persist(record);
  console.log(JSON.stringify({
    passed: record.passed, error: record.error,
    run_id: record.mission?.run_id || null,
    observation_id: record.observation?.observation_id || null,
    run_evidence_sha256: record.observation?.run_evidence_sha256 || null,
    receipt_evidence_sha256: record.receipt?.evidence_sha256 || null,
    model_sha256_unchanged: record.model.sha256_unchanged,
    teardown: record.teardown,
    evidence: EVIDENCE_FILE,
  }, null, 2));
  process.exitCode = record.passed ? 0 : 1;
}


export function missionResponseFromReceipt({ receipt, observations }) {
  const run = receipt?.evidence || null;
  const observation = Array.isArray(observations)
    ? observations.find((item) => item?.run_id === run?.run_id) || null
    : null;
  return {
    ok: receipt?.status === 'COMPLETE' && run?.ok === true,
    run,
    mission: { state: receipt?.status || null, error: receipt?.error ?? null },
    honesty: {
      provider: receipt?.provider || null,
      model_result: receipt?.model_result || null,
      requested_model: receipt?.requested_model || null,
      executing_identity: receipt?.model || null,
      provider_identity: receipt?.provider_identity || null,
    },
    longitudinal: {
      ok: Boolean(observation),
      duplicate: false,
      observation: observation ? { observation_id: observation.observation_id } : null,
      error: observation ? null : 'OBSERVATION_NOT_FOUND',
    },
  };
}

async function reverifyStoredMission(home) {
  const require = (condition, error) => { if (!condition) throw new Error(error); };
  require(typeof home === 'string' && home.length > 0, 'REVERIFY_HOME_REQUIRED');
  const receipts = parseJsonLines(path.join(home, 'state', 'local', 'receipts.jsonl'))
    .filter((item) => item?.kind === 'mission');
  require(receipts.length === 1, 'EXACTLY_ONE_STORED_MISSION_RECEIPT_REQUIRED');
  const receipt = receipts[0];
  const observations = parseJsonLines(path.join(home, 'state', 'longitudinal', 'observations.jsonl'));
  const missionResponse = missionResponseFromReceipt({ receipt, observations });
  const verdict = verifyLiveObservation({ missionResponse, observations, receipt });
  const report = JSON.parse(fs.readFileSync(EVIDENCE_FILE, 'utf8'));
  require(report?.schema === 'cipher-l3-live-proof-log/1' && Array.isArray(report.attempts), 'LIVE_PROOF_LOG_REQUIRED');
  const sourceAttempt = report.attempts.find((attempt) =>
    attempt?.mission?.run_id === receipt.id
    && path.resolve(attempt.scratch_home || '') === path.resolve(home));
  require(sourceAttempt, 'SOURCE_ATTEMPT_NOT_FOUND');
  require(sourceAttempt.model?.sha256_before === MODEL_SHA
    && sourceAttempt.model?.sha256_after === MODEL_SHA
    && sourceAttempt.model?.sha256_unchanged === true, 'SOURCE_MODEL_IDENTITY_NOT_VERIFIED');
  require(receipt.provider_identity?.artifact_sha256 === MODEL_SHA, 'RECEIPT_ARTIFACT_IDENTITY_MISMATCH');
  require(sourceAttempt.teardown?.stop_exit_code === 0
    && sourceAttempt.teardown?.daemon_port_open === false
    && sourceAttempt.teardown?.engine_port_open === false
    && sourceAttempt.teardown?.owned_daemon_exited === true, 'SOURCE_TEARDOWN_NOT_VERIFIED');
  const currentPortsClosed = !(await portOpen(PORT)) && !(await portOpen(ENGINE_PORT));
  const closure = {
    schema: 'cipher-l3-live-evidence-closure/1',
    at: new Date().toISOString(),
    passed: verdict.ok && currentPortsClosed,
    error: verdict.ok ? (currentPortsClosed ? null : 'ISOLATED_PORTS_STILL_OPEN') : verdict.error,
    source_attempt: sourceAttempt.attempt,
    no_model_rerun: true,
    run_id: receipt.id,
    observation: observations.length === 1 ? observations[0] : null,
    receipt: {
      kind: receipt.kind,
      id: receipt.id,
      status: receipt.status,
      requested_model: receipt.requested_model,
      model: receipt.model,
      model_result: receipt.model_result,
      evidence_sha256: receipt.evidence_sha256,
    },
    verification: verdict,
    model: sourceAttempt.model,
    placement: sourceAttempt.placement,
    teardown: { ...sourceAttempt.teardown, current_ports_closed: currentPortsClosed },
    corrections: [
      'The live mission request now uses acceptance_criteria.',
      'The verifier now requires the actual tool_id/read/local/ALLOW call schema.',
      'The unconfigured dossier projection is explicitly NOT_MEASURED with null measured identifiers.',
      'The original failed live attempts are unchanged; this closure verifies their real stored mission evidence.',
    ],
    not_claimed: sourceAttempt.not_claimed,
  };
  report.closures = [...(Array.isArray(report.closures) ? report.closures : []), closure];
  report.closure = closure;
  report.passed = closure.passed;
  fs.writeFileSync(EVIDENCE_FILE, JSON.stringify(report, null, 2) + '\n', 'utf8');
  const human = [
    '',
    '## Evidence closure for attempt ' + sourceAttempt.attempt + ' — ' + closure.at,
    '',
    '- Verdict: **' + (closure.passed ? 'PASS' : 'FAIL') + '**',
    '- Method: offline re-verification of the real stored mission; no model rerun.',
    '- Run id: ' + receipt.id,
    '- Observation id: ' + (closure.observation?.observation_id || 'NONE'),
    '- Run and receipt evidence SHA-256: ' + receipt.evidence_sha256,
    '- Chain verified: ' + String(verdict.chain_verified === true),
    '- Identity: NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED; all measured revision identifiers are null.',
    '- Current isolated ports closed: ' + String(currentPortsClosed),
    '- Error: ' + (closure.error || 'NONE'),
    '- The original attempt records remain unchanged; this is a separate verification closure, not a rewritten live result.',
    '',
  ].join('\n');
  fs.appendFileSync(HUMAN_FILE, human, 'utf8');
  console.log(JSON.stringify({
    passed: closure.passed,
    source_attempt: closure.source_attempt,
    run_id: closure.run_id,
    observation_id: closure.observation?.observation_id || null,
    run_evidence_sha256: closure.observation?.run_evidence_sha256 || null,
    receipt_evidence_sha256: closure.receipt.evidence_sha256,
    current_ports_closed: currentPortsClosed,
    evidence: EVIDENCE_FILE,
  }, null, 2));
  process.exitCode = closure.passed ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const reverifyIndex = process.argv.indexOf('--reverify-home');
  if (reverifyIndex >= 0) await reverifyStoredMission(process.argv[reverifyIndex + 1]);
  else await runLiveProof();
}

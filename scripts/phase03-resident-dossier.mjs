// PHASE 3 - real staged dossier evidence for the certified resident model.
// No acceptance: DossierStore::accept is an owner/operator ceremony.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const DOSSIER = 'E:/covert-engine/target/debug/covert-dossier.exe';
const MODEL = 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
const MODEL_SHA = 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc';
const TOKENIZER_SHA = 'a5a6b2886a2d1ccb33ba3c5ba62b32066be33c29c1d67fea478891721883e808';
const TEMPLATE_SHA = '0804bd223716dd5a4477db2e93defc112630c8acb8b1e1c62322df40c0f3f432';
const ROOT = 'E:/cipher-platform/evidence/dossier-resident-20261213';
const STORE = path.join(ROOT, 'store');
const REPORT = path.join(ROOT, 'engine-report.json');
const SETTINGS = path.join(ROOT, 'settings.json');
const REFS = path.join(ROOT, 'evidence-refs.json');
const BUILD = path.join(ROOT, 'build.json');
const RECEIPT = path.join(ROOT, 'receipt.json');
const MODEL_IR = 'E:/cipher-platform/evidence/phase-03-resident-model-ir-20261213.json';
const R7_CERT = 'E:/covert-engine-r7/CERTIFICATION.json';
const MODEL_CERTS = 'E:/CipherHome/state/model-certifications.json';
const ACCEPTANCE = 'E:/cipher-platform/evidence/phase-10-acceptance-run-20261213-v2.json';
const port = 8772;
const enginePort = 8793;
const base = 'http://127.0.0.1:' + port;
let engineBase = 'http://127.0.0.1:' + enginePort;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-resident-dossier-'));
const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
fs.mkdirSync(ROOT, { recursive: true });
const record = {
  schema: 'cipher-phase03-resident-staged-dossier/1',
  at: new Date().toISOString(),
  acceptance: 'NOT_REQUESTED_AND_NOT_PERFORMED',
  store: STORE,
  checks: {},
};
let daemon = null;
let daemonLog = '';
let auth = null;
let engineToken = null;
let failure = null;

function portOpen(p) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: p });
    const done = (value) => { try { sock.destroy(); } catch { /* closed */ } resolve(value); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

async function daemonApi(pathname, options = {}) {
  const response = await fetch(base + pathname, {
    method: options.method || 'GET',
    headers: {
      'content-type': 'application/json',
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      ...(options.csrf ? { 'x-cipher-csrf': options.csrf } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeoutMs || 30000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 500) }; }
  return { status: response.status, json };
}

async function engineApi(pathname, options = {}) {
  const response = await fetch(engineBase + pathname, {
    method: options.method || 'GET',
    headers: {
      'content-type': 'application/json',
      ...(engineToken ? { Authorization: 'Bearer ' + engineToken } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeoutMs || 180000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 500) }; }
  return { status: response.status, json };
}

function processMetrics() {
  const script = [
    "$c = Get-NetTCPConnection -LocalPort " + enginePort + " -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1",
    "if ($null -eq $c) { exit 3 }",
    "$p = Get-Process -Id $c.OwningProcess -ErrorAction Stop",
    "[pscustomobject]@{ process_id = [int64]$p.Id; working_set_bytes = [int64]$p.WorkingSet64; peak_working_set_bytes = [int64]$p.PeakWorkingSet64 } | ConvertTo-Json",
  ].join('; ');
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8', timeout: 15000, windowsHide: true,
  });
  if (result.status !== 0) throw new Error('ENGINE_PROCESS_METRICS_UNAVAILABLE');
  const parsed = JSON.parse(String(result.stdout || '{}'));
  if (!Number.isFinite(parsed.peak_working_set_bytes) || parsed.peak_working_set_bytes <= 0) {
    throw new Error('ENGINE_PEAK_RSS_NOT_MEASURED');
  }
  return parsed;
}

function findNumber(value, keys) {
  const stack = [value];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    for (const [key, child] of Object.entries(current)) {
      if (keys.includes(key) && typeof child === 'number' && Number.isFinite(child)) return child;
      if (child && typeof child === 'object') stack.push(child);
    }
  }
  return null;
}

function requireNumber(value, name, allowZero = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || (!allowZero && value <= 0) || (allowZero && value < 0)) {
    throw new Error('REPORT_MEASUREMENT_MISSING_' + name);
  }
  return value;
}

try {
  record.checks.preflight_ports_free = !(await portOpen(port)) && !(await portOpen(enginePort));
  if (!record.checks.preflight_ports_free) throw new Error('PROBE_PORT_IN_USE');
  try {
    const bytes = fs.readFileSync(MODEL_CERTS);
    fs.mkdirSync(path.join(home, 'state'), { recursive: true });
    fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
  } catch { /* the certified gate reports its own refusal */ }

  daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
    env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  daemon.stdout.on('data', (chunk) => { daemonLog += String(chunk); });
  daemon.stderr.on('data', (chunk) => { daemonLog += String(chunk); });

  const healthStart = Date.now();
  let healthy = false;
  while (Date.now() - healthStart < 180000) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (response.status === 200) { healthy = true; break; }
    } catch { /* still starting */ }
    await sleep(500);
  }
  if (!healthy) throw new Error('DAEMON_NEVER_HEALTHY');
  const authStart = Date.now();
  while (Date.now() - authStart < 60000 && !auth) {
    try {
      const value = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
      if (value) auth = value;
    } catch { /* not written */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NOT_WRITTEN');

  const engineStart = Date.now();
  let ready = false;
  while (Date.now() - engineStart < 600000) {
    try {
      const response = await daemonApi('/api/engine', { timeoutMs: 20000 });
      if (response.json?.supervisor?.ready === true) {
        ready = true;
        engineBase = response.json.supervisor.endpoint || engineBase;
        record.engine_route = { phase: response.json.supervisor.phase, model: response.json.supervisor.model };
        break;
      }
    } catch { /* loading */ }
    await sleep(2000);
  }
  record.checks.engine_ready = ready;
  record.engine_wait_ms = Date.now() - engineStart;
  if (!ready) throw new Error('ENGINE_NEVER_READY');
  engineToken = fs.readFileSync(path.join(home, 'state', 'engine-token'), 'utf8').trim();

  const system = await engineApi('/v1/system');
  if (system.status !== 200) throw new Error('SYSTEM_ROUTE_FAILED');
  const chat = await engineApi('/v1/chat', {
    method: 'POST',
    body: {
      messages: [{ role: 'user', content: 'In one sentence, what is the capital of Portugal?' }],
      max_tokens: 8,
      stream: false,
    },
  });
  if (chat.status !== 200) throw new Error('MEASURED_CHAT_FAILED_' + (chat.json?.error?.code || chat.status));
  const memory = await engineApi('/v1/memory');
  if (memory.status !== 200) throw new Error('MEMORY_ROUTE_FAILED');
  const processInfo = processMetrics();
  record.live = { system: system.json, chat: chat.json, memory: memory.json, process: processInfo };

  const engineModel = chat.json?.engine?.model || {};
  const runtime = chat.json?.engine?.runtime || {};
  const cache = chat.json?.engine?.state || {};
  const usage = chat.json?.usage || {};
  const timings = chat.json?.timings || {};
  const observedDigest = engineModel.artifact_sha256 || engineModel.model_sha256 || null;
  if (observedDigest !== MODEL_SHA) throw new Error('SERVING_DIGEST_MISMATCH');
  const kvBytes = findNumber(memory.json, ['kv_bytes', 'kv_size_bytes', 'context_kv_bytes', 'kv_memory_bytes']);
  record.kv_measurement = kvBytes === null ? {
    value: null,
    class: 'NOT_MEASURED',
    reason: 'engine /v1/memory exposes model_bytes and rss_bytes, not KV bytes; state_bytes_measured is null',
  } : { value: kvBytes, class: 'MEASURED', reason: null };
  const measurement = {
    ttft_ms: requireNumber(timings.ttft_ms, 'TTFT_MS'),
    prefill_ms: requireNumber(timings.prompt_ms, 'PREFILL_MS'),
    decode_ms: requireNumber(timings.decode_ms, 'DECODE_MS'),
    decode_tokens: requireNumber(usage.completion_tokens, 'COMPLETION_TOKENS'),
    prefill_tokens: requireNumber(usage.prompt_tokens, 'PROMPT_TOKENS'),
    reused_tokens: requireNumber(cache.reused_tokens, 'REUSED_TOKENS', true),
    rss_peak_bytes: requireNumber(processInfo.peak_working_set_bytes, 'RSS_PEAK_BYTES'),
    kv_bytes: kvBytes,
  };
  const modelIr = JSON.parse(fs.readFileSync(MODEL_IR, 'utf8'));
  const templateRaw = modelIr?.generation?.chat_template?.sha256 || null;
  if (modelIr?.generation?.tokenizer?.tokens_sha256 !== TOKENIZER_SHA) throw new Error('TOKENIZER_IDENTITY_MISMATCH');
  if (modelIr?.ir_version !== '0.1.0-p0') throw new Error('MODEL_IR_VERSION_MISMATCH');
  if (runtime.backend_policy !== 'covert-engine-inprocess') throw new Error('BACKEND_POLICY_MISMATCH');
  if (runtime.selected_device !== 'vulkan') throw new Error('BACKEND_NOT_VULKAN');
  if (engineModel.template_identity !== TEMPLATE_SHA) throw new Error('RUNTIME_TEMPLATE_MISMATCH');

  const report = {
    model_sha256: observedDigest,
    arch_family: engineModel.arch_family,
    quantization: 'Q4_K',
    tokenizer_sha256: TOKENIZER_SHA,
    template_identity: TEMPLATE_SHA,
    model_ir_version: modelIr.ir_version,
    exec_ir_version: '1',
    backend_abi_version: '1',
    engine_version: chat.json?.engine?.build_id,
    backend_policy: runtime.backend_policy,
    backend_revision: runtime.backend_revision,
    runtime_kind: 'own-runtime',
    backend: runtime.selected_device,
    placement: 'HYBRID_CPU_GPU',
    cache_mode: cache.enabled === false ? 'disabled' : (cache.cache_mode || 'unknown'),
    ...measurement,
    inspector: {
      status: modelIr.status,
      architecture_supported: modelIr?.compat?.architecture_supported ?? null,
      tokenizer_supported: modelIr?.compat?.tokenizer_supported ?? null,
      model_ir_valid: modelIr?.compat?.model_ir_valid ?? null,
      raw_gguf_chat_template_sha256: templateRaw,
      runtime_template_identity: TEMPLATE_SHA,
      identities_are_distinct: templateRaw !== TEMPLATE_SHA,
    },
    evidence_paths: { model: MODEL, model_ir: MODEL_IR, r7_certification: R7_CERT, acceptance: ACCEPTANCE },
  };
  for (const key of ['arch_family', 'engine_version', 'backend_revision']) {
    if (typeof report[key] !== 'string' || !report[key]) throw new Error('REPORT_FIELD_MISSING_' + key);
  }
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n', 'utf8');

  const settings = {
    model: MODEL,
    ctx: 8192,
    threads: 8,
    batch: 256,
    ubatch: 128,
    device: 'vulkan',
    n_gpu_layers: 99,
    cpu_tensor: 'per_layer_token_embd.weight',
    swa_full: false,
    request: { max_tokens: 8, stream: false },
  };
  fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  const refs = [REPORT, MODEL_IR, R7_CERT, MODEL_CERTS, ACCEPTANCE].map((file, index) => ({
    ref_id: ['live-engine-report', 'resident-model-ir', 'r7-certification', 'model-certifications', 'source-tree-acceptance'][index],
    path: file,
    kind: file === R7_CERT || file === MODEL_CERTS ? 'certification_record' : 'run_report',
  }));
  for (const ref of refs) if (!fs.existsSync(ref.path)) throw new Error('EVIDENCE_FILE_MISSING_' + ref.ref_id);
  fs.writeFileSync(REFS, JSON.stringify({ refs }, null, 2) + '\n', 'utf8');

  const built = spawnSync(DOSSIER, [
    'build', '--report', REPORT, '--store', STORE, '--evidence', REFS, '--settings', SETTINGS, '--out', BUILD,
  ], { encoding: 'utf8', timeout: 120000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (built.status !== 0) {
    record.build_error = String(built.stderr || built.stdout || '').slice(0, 3000);
    throw new Error('DOSSIER_BUILD_FAILED');
  }
  const build = JSON.parse(fs.readFileSync(BUILD, 'utf8'));
  record.build = build;
  if (build.accepted !== false) throw new Error('UNEXPECTED_ACCEPTANCE');
  if (!Array.isArray(build.evidence_unresolved) || build.evidence_unresolved.length !== 0) {
    throw new Error('UNRESOLVED_EVIDENCE');
  }
  if (!build.staging_path || !fs.existsSync(build.staging_path)) throw new Error('STAGED_REVISION_MISSING');
  const staged = JSON.parse(fs.readFileSync(build.staging_path, 'utf8'));
  if (staged?.identity?.artifact_sha256 !== MODEL_SHA) throw new Error('STAGED_MODEL_DIGEST_MISMATCH');
  if (staged?.identity?.tokenizer_sha256 !== TOKENIZER_SHA) throw new Error('STAGED_TOKENIZER_MISMATCH');
  if (staged?.identity?.template_identity !== TEMPLATE_SHA) throw new Error('STAGED_TEMPLATE_MISMATCH');
  if (staged?.acceptance_receipt !== null) throw new Error('STAGED_ACCEPTANCE_RECEIPT_PRESENT');

  const { describeServingModel } = await import(pathToFileURL(path.join(PRODUCT, 'src', 'harness', 'dossier.mjs')).href);
  record.serving = await describeServingModel({ binary: DOSSIER, store: STORE, observedModelSha256: MODEL_SHA });
  record.checks.staged_revision_durable = true;
  record.checks.build_not_accepted = build.accepted === false;
  record.checks.all_evidence_resolved = build.evidence_unresolved.length === 0;
  record.checks.pending_owner_acceptance = record.serving.status === 'NOT_MEASURED'
    && record.serving.reason === 'DOSSIER_STORE_HAS_NO_ACCEPTED_REVISION'
    && record.serving.matches_serving_model === false;
  record.checks.template_identities_preserved = templateRaw !== TEMPLATE_SHA;
  const kvRow = staged?.environment_qualification?.[0]?.measurements?.find((row) => row.key === 'kv_bytes');
  record.kv_row = kvRow ?? null;
  record.checks.kv_absence_is_not_zero = kvBytes === null && kvRow?.value === null && kvRow?.class === 'NOT_MEASURED';
  record.checks.real_zero_stays_measured = staged?.environment_qualification?.[0]?.measurements?.find((row) => row.key === 'reused_tokens')?.value === 0
    && staged?.environment_qualification?.[0]?.measurements?.find((row) => row.key === 'reused_tokens')?.class === 'MEASURED';
  record.passed = Object.values(record.checks).every(Boolean);
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
  record.passed = false;
} finally {
  if (daemon) {
    try {
      const session = await daemonApi('/api/session');
      const csrf = session.json?.csrf ?? session.json?.body?.csrf ?? null;
      record.engine_hold = await daemonApi('/api/engine/hold', {
        method: 'POST', body: {}, csrf, timeoutMs: 60000,
      });
    } catch (error) {
      record.engine_hold = { error: String(error?.message ?? error) };
    }
    const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
      env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
    });
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      if (!(await portOpen(port)) && !(await portOpen(enginePort))) break;
      await sleep(1000);
    }
    const tasks = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], {
      encoding: 'utf8', timeout: 15000, windowsHide: true,
    });
    record.stop = {
      exit_code: stop.status,
      daemon_port_open: await portOpen(port),
      engine_port_open: await portOpen(enginePort),
      covert_engine_processes: String(tasks.stdout || '').trim() || 'none',
    };
    if (record.stop.daemon_port_open || record.stop.engine_port_open || !/No tasks are running/.test(record.stop.covert_engine_processes)) {
      record.passed = false;
      record.teardown_failed = true;
    }
  }
  record.finished_at = new Date().toISOString();
  record.daemon_log_tail = daemonLog.slice(-800);
  record.not_claimed = [
    'owner acceptance: not requested or performed by this instrument',
    'MEASURED serving status: still false until the owner accepts the staged revision',
    'inspector runtime compatibility: architecture_supported and tokenizer_supported are false; R7 certification is separate',
    'model turn from an installed artifact: not measured here',
  ];
  fs.writeFileSync(RECEIPT, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    checks: record.checks,
    build: record.build ? {
      accepted: record.build.accepted,
      staging_path: record.build.staging_path,
      evidence_unresolved: record.build.evidence_unresolved,
      artifact_profile_id: record.build.artifact_profile_id,
      env_key: record.build.env_key,
    } : null,
    serving: record.serving ?? null,
    stop: record.stop ?? null,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);

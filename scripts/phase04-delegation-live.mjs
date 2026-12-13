// PHASE 4d - a real local turn with fixture-only delegation review.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-delegation-live.json';
const port = 8767;
const enginePort = 8787;
const base = 'http://127.0.0.1:' + port;
const message = 'Answer with exactly one short sentence about local evidence.';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const { MODEL_REGISTRY } = await import(pathToFileURL(path.join(PRODUCT, 'src/models/registry.mjs')).href);
const RESIDENT_SHA256 = (MODEL_REGISTRY.find((row) => row.id === 'cipher') || {}).sha256 || null;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-live-'));
const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
  CIPHER_COMPACTION: '0',
  CIPHER_CONTEXT_WINDOW: '8191',
  CIPHER_LEAN_PROJECTION: '1',
  CIPHER_DELEGATION_MODE: 'ASK',
};
const record = {
  schema: 'cipher-phase04-delegation-live/1',
  at: new Date().toISOString(),
  home,
  message,
  scope: {
    reviewer: 'fixture/cloud-tier only; no hosted model and no credential',
    no_network_call: 'NOT VERIFIED for the resident turn; fixture receipts declare NONE and are not a packet-level proof',
    real_cloud_model_result: false,
  },
  steps: {},
};
let auth = null;
let csrf = null;
let daemon = null;
let daemonExited = false;
let daemonLog = '';
let failure = null;

function portOpen(p) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: p });
    const done = (value) => { try { socket.destroy(); } catch { /* closed */ } resolve(value); };
    socket.setTimeout(1500);
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
    socket.on('timeout', () => done(false));
  });
}
function ownedProcesses() {
  const command = "$scratchPath = $env:CIPHER_PROBE_SCRATCH; @(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(covert-engine|node)(\.exe)?$' -and $_.CommandLine -and $_.CommandLine.Contains($scratchPath) } | Select-Object ProcessId,Name) | ConvertTo-Json -Compress";
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8', timeout: 20000, windowsHide: true,
    env: { ...process.env, CIPHER_PROBE_SCRATCH: home },
  });
  if (result.status !== 0) return { query_error: String(result.stderr || result.stdout || '').slice(0, 500), processes: [] };
  const text = String(result.stdout || '').trim();
  if (!text) return { processes: [] };
  try {
    const parsed = JSON.parse(text);
    return { processes: Array.isArray(parsed) ? parsed : [parsed] };
  } catch { return { query_error: 'UNPARSED_PROCESS_INVENTORY', processes: [] }; }
}
async function api(pathname, { method = 'GET', body, timeout = 300000 } = {}) {
  const response = await fetch(base + pathname, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      ...(csrf ? { 'x-cipher-csrf': csrf } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1200) }; }
  return { status: response.status, json };
}

try {
  if (await portOpen(port) || await portOpen(enginePort)) throw new Error('REQUESTED_PORT_ALREADY_OPEN');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.copyFileSync('E:/CipherHome/state/model-certifications.json', path.join(home, 'state', 'model-certifications.json'));
  daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
    env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  record.steps.daemon_pid = daemon.pid;
  daemon.once('exit', () => { daemonExited = true; });
  daemon.stdout.on('data', (chunk) => { daemonLog = (daemonLog + String(chunk)).slice(-4000); });
  daemon.stderr.on('data', (chunk) => { daemonLog = (daemonLog + String(chunk)).slice(-4000); });

  const healthStart = Date.now();
  let up = false;
  while (Date.now() - healthStart < 180000) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (response.status === 200) { up = true; break; }
    } catch { /* not up */ }
    await sleep(500);
  }
  if (!up) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');
  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try {
      const value = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
      if (value) auth = value;
    } catch { /* not written */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');
  const session = await api('/api/session');
  csrf = session.json?.csrf ?? session.json?.body?.csrf ?? null;
  record.steps.csrf_present = Boolean(csrf);

  const engineStart = Date.now();
  let engine = null;
  while (Date.now() - engineStart < 600000) {
    try {
      const response = await api('/api/engine', { timeout: 15000 });
      engine = response.json;
      if (engine?.supervisor?.ready === true && engine?.model_identity?.sha256_observed === RESIDENT_SHA256) break;
    } catch { /* wait */ }
    await sleep(2000);
  }
  record.steps.engine = {
    ready: engine?.supervisor?.ready ?? null,
    sha256_observed: engine?.model_identity?.sha256_observed ?? null,
    ctx: engine?.supervisor?.ctx ?? null,
  };
  if (!record.steps.engine.ready || record.steps.engine.sha256_observed !== RESIDENT_SHA256) throw new Error('RESIDENT_NEVER_READY');

  const turn = await api('/api/chat', { method: 'POST', body: { message }, timeout: 600000 });
  const body = turn.json?.result ?? turn.json ?? null;
  record.steps.chat = {
    status: turn.status,
    intent: body?.intent ?? null,
    reply: body?.reply ?? null,
    state: body?.state ?? null,
    failure: body?.failure ?? null,
    data_failure: body?.data?.failure ?? null,
    delegation: body?.delegation ?? null,
    model_calls: body?.data?.timings?.model_calls ?? null,
  };
  const after = await api('/api/engine');
  record.steps.engine_after = { sha256_observed: after.json?.model_identity?.sha256_observed ?? null };

  const reviews = record.steps.chat.delegation?.reviews || [];
  record.checks = {
    turn_answered: record.steps.chat.status === 200
      && record.steps.chat.failure === null
      && record.steps.chat.data_failure === null
      && String(record.steps.chat.reply || '').trim().length > 0,
    ask_mode: record.steps.chat.delegation?.mode === 'ASK',
    exact_outer_triggers: reviews.length >= 2
      && reviews[0]?.trigger === 'before_acting'
      && reviews[reviews.length - 1]?.trigger === 'work_believed_done',
    reviews_succeeded: reviews.every((review) => review.ok === true && review.verdict === 'FIXTURE_VERDICT'),
    main_model_unchanged: record.steps.chat.delegation?.main_model_unchanged === true
      && record.steps.engine_after.sha256_observed === RESIDENT_SHA256,
    fixture_provenance: reviews.every((review) => review.delegation?.honesty?.real_model_gate === 'NOT_RUN'
      && review.delegation?.honesty?.model_result === 'NOT_A_MODEL_RESULT'
      && review.delegation?.honesty?.network_egress === 'NONE'
      && review.delegation?.honesty?.executing_identity === 'fixture/cloud-tier'),
    receipts_have_no_prompt_text: !JSON.stringify(reviews).includes(message),
  };
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
} finally {
  if (daemon) {
    const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
      env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
    });
    record.steps.stop_command_exit = stop.status;
    const stopStart = Date.now();
    while (Date.now() - stopStart < 90000) {
      if (daemonExited && !(await portOpen(port)) && !(await portOpen(enginePort))) break;
      await sleep(1000);
    }
  }
  const ownedBefore = ownedProcesses();
  if (ownedBefore.processes.length) {
    for (const processInfo of ownedBefore.processes) {
      try { process.kill(processInfo.ProcessId); } catch { /* already gone */ }
    }
    await sleep(500);
  }
  const ownedAfter = ownedProcesses();
  record.steps.stop = {
    daemon_exited: daemonExited,
    daemon_port_open: await portOpen(port),
    engine_port_open: await portOpen(enginePort),
    owned_processes_before_final_kill: ownedBefore,
    owned_processes_after: ownedAfter,
  };
  if (record.checks) {
    record.checks.teardown_clean = daemonExited
      && record.steps.stop.daemon_port_open === false
      && record.steps.stop.engine_port_open === false
      && !ownedAfter.query_error
      && ownedAfter.processes.length === 0;
  }
  record.steps.daemon_log_tail = daemonLog.slice(-1200);
  record.passed = !failure && Boolean(record.checks) && Object.values(record.checks).every(Boolean);
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    checks: record.checks ?? null,
    reply: record.steps.chat?.reply ?? null,
    delegation: record.steps.chat?.delegation ?? null,
    stop: record.steps.stop,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);

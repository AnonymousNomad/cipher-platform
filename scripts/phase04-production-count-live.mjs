// PHASE 4 - exact one-token count versus the REAL resident request body.
// Test-only NODE_OPTIONS interceptor; no production source is changed and no
// message text, authorization value or generated reply text is recorded.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-production-count-live.json';
const port = Number(process.argv[3] || 8771);
const enginePort = Number(process.argv[4] || 8791);
const base = 'http://127.0.0.1:' + port;
const engineBase = 'http://127.0.0.1:' + enginePort;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-production-count-'));
const eventsFile = path.join(home, 'count-events.jsonl');
const hook = pathToFileURL('E:/cipher-platform/scripts/phase04-one-token-interceptor.mjs').href;
const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
  CIPHER_COUNT_PROBE_FILE: eventsFile,
  CIPHER_COUNT_PROBE_ENGINE_PORT: String(enginePort),
  NODE_OPTIONS: String(process.env.NODE_OPTIONS || '') + ' --import=' + hook,
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const record = {
  schema: 'cipher-phase04-production-count-live/1',
  at: new Date().toISOString(),
  home,
  daemon_port: port,
  engine_port: enginePort,
  scope: {
    production_source_changed: false,
    transcript_text_recorded: false,
    authorization_values_recorded: false,
    extra_generation: 'one max_tokens=1 call before each intercepted real model call; not shown to the operator',
    exactness_claim: 'NOT_VERIFIED',
    cold_prefit_solution: 'NOT_VERIFIED',
  },
  steps: {},
};
let auth = null;
let daemon = null;
let failure = null;

function portOpen(p) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: p });
    const done = (v) => { try { sock.destroy(); } catch { /* ignore */ } resolve(v); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

async function api(pathname, { method = 'GET', body = null, timeoutMs = 300000 } = {}) {
  const response = await fetch(base + pathname, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { unparsed_response: true }; }
  return { status: response.status, json };
}

function events() {
  try {
    return fs.readFileSync(eventsFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
  } catch {
    return [];
  }
}

function turnAssessment(label, apiResult, newEvents) {
  const body = apiResult.json?.result ?? apiResult.json ?? {};
  const calls = body?.data?.timings?.model_calls ?? body?.timings?.model_calls ?? [];
  const comparisons = newEvents.map((event, index) => {
    const actual = Number.isFinite(calls[index]?.prompt_tokens)
      ? calls[index].prompt_tokens
      : (newEvents.length === 1 ? body?.engine?.usage?.prompt_tokens ?? null : null);
    return {
      index,
      count_status: event.count?.status ?? null,
      count_prompt_tokens: event.count?.prompt_tokens ?? null,
      count_completion_tokens: event.count?.completion_tokens ?? null,
      count_latency_ms: event.count?.latency_ms ?? null,
      count_finish_reason: event.count?.finish_reason ?? null,
      count_content_chars: event.count?.content_chars ?? null,
      count_reasoning_chars: event.count?.reasoning_chars ?? null,
      real_engine_status: event.real_status ?? null,
      actual_prompt_tokens: actual ?? null,
      exact_match: Number(event.count?.prompt_tokens) > 0 && event.count?.prompt_tokens === actual,
      thinking: event.thinking === true,
      message_count: event.message_count ?? null,
      prompt_sha256_present: typeof event.prompt_sha256 === 'string' && event.prompt_sha256.length === 64,
    };
  });
  return {
    api_status: apiResult.status,
    reply_present: Boolean(String(body?.reply || '').trim()),
    failure_kind: body?.failure?.kind ?? null,
    model_call_count: calls.length || null,
    interceptor_event_count: newEvents.length,
    comparisons,
    exact_match: newEvents.length > 0 && comparisons.every((c) => c.exact_match && c.real_engine_status === 200),
  };
}

async function directOverContextCount() {
  const token = fs.readFileSync(path.join(home, 'state', 'engine-token'), 'utf8').trim();
  const unit = 'Cipher keeps evidence, receipts and verdicts separate. ';
  const content = unit.repeat(Math.ceil(70000 / unit.length)).slice(0, 70000);
  const started = Date.now();
  const response = await fetch(engineBase + '/v1/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ messages: [{ role: 'user', content }], max_tokens: 1, stream: false }),
    signal: AbortSignal.timeout(180000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* status is still evidence */ }
  return {
    content_chars: content.length,
    status: response.status,
    latency_ms: Date.now() - started,
    error_code: json?.error?.code ?? null,
    prompt_tokens: json?.usage?.prompt_tokens ?? null,
    completion_tokens: json?.usage?.completion_tokens ?? null,
    exact_count_available: response.status === 200 && Number(json?.usage?.prompt_tokens) > 0,
  };
}

try {
  record.steps.preflight = {
    daemon_port_open: await portOpen(port),
    engine_port_open: await portOpen(enginePort),
  };
  if (record.steps.preflight.daemon_port_open || record.steps.preflight.engine_port_open) {
    throw new Error('PROBE_PORT_ALREADY_IN_USE');
  }
  daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
    env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let daemonLog = '';
  daemon.stdout.on('data', (c) => { daemonLog += String(c); });
  daemon.stderr.on('data', (c) => { daemonLog += String(c); });
  daemon.on('exit', (code) => { record.steps.daemon_exit_observed = code; });

  const started = Date.now();
  let up = false;
  while (Date.now() - started < 180000) {
    try {
      const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (r.status === 200) { up = true; break; }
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

  const engineStart = Date.now();
  let ready = false;
  while (Date.now() - engineStart < 600000) {
    try {
      const response = await api('/api/engine', { timeoutMs: 20000 });
      if (response.json?.supervisor?.ready === true) {
        ready = true;
        record.steps.engine = {
          phase: response.json.supervisor.phase,
          model: response.json.supervisor.model,
          thinking_capability: response.json?.system?.capabilities?.thinking ?? null,
        };
        break;
      }
    } catch { /* loading */ }
    await sleep(2000);
  }
  record.steps.engine_ready = ready;
  record.steps.engine_wait_ms = Date.now() - engineStart;
  if (!ready) throw new Error('ENGINE_NEVER_BECAME_READY');

  record.steps.cold_calibration_file_present = fs.existsSync(path.join(home, 'state', 'prompt-estimate.json'));
  const thinkingOff = await api('/api/thinking', { method: 'POST', body: { enabled: false } });
  record.steps.thinking_off_status = thinkingOff.status;

  let priorEvents = events().length;
  const cold = await api('/api/chat', {
    method: 'POST',
    body: { message: 'In one short sentence, what is the capital of Portugal?' },
  });
  const allAfterCold = events();
  record.steps.cold_turn = turnAssessment('cold', cold, allAfterCold.slice(priorEvents));
  const coldReceipt = await api('/api/turn');
  record.steps.cold_window = coldReceipt.json?.result?.ceiling?.window ?? coldReceipt.json?.ceiling?.window ?? null;

  const thinkingOn = await api('/api/thinking', { method: 'POST', body: { enabled: true } });
  record.steps.thinking_on = {
    status: thinkingOn.status,
    enabled: thinkingOn.json?.enabled ?? null,
    available: thinkingOn.json?.available ?? null,
  };
  if (thinkingOn.status === 200 && thinkingOn.json?.enabled === true) {
    priorEvents = allAfterCold.length;
    const thinking = await api('/api/chat', {
      method: 'POST',
      body: { message: 'In one short sentence, why is a measured prompt count useful?' },
    });
    record.steps.thinking_turn = turnAssessment('thinking', thinking, events().slice(priorEvents));
  } else {
    record.steps.thinking_turn = { exact_match: false, not_run: 'THINKING_RUNTIME_UNAVAILABLE' };
  }

  record.steps.over_context_count = await directOverContextCount();
  record.scope.exactness_claim = record.steps.cold_turn.exact_match && record.steps.thinking_turn.exact_match
    ? 'VERIFIED_FOR_THE_MEASURED_RESIDENT_CALLS_ONLY'
    : 'NOT_VERIFIED';
  record.scope.cold_prefit_solution = record.steps.over_context_count.exact_count_available
    ? 'COUNT_AVAILABLE_FOR_THE_MEASURED_OVER_CONTEXT_INPUT; PRE-FIT INTEGRATION STILL NOT IMPLEMENTED'
    : 'NOT_UNIVERSAL; THE OVER_CONTEXT_COUNT_FAILED SO THE ESTIMATOR FALLBACK REMAINS REQUIRED';
  record.passed = record.steps.cold_turn.exact_match === true
    && record.steps.thinking_turn.exact_match === true;
  record.interceptor_events = events();
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
  record.passed = false;
} finally {
  let stop = { status: null };
  if (daemon) {
    stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
      env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
    });
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      if (!(await portOpen(port)) && !(await portOpen(enginePort))) break;
      await sleep(1000);
    }
  }
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], {
    encoding: 'utf8', timeout: 15000, windowsHide: true,
  });
  record.stop = {
    exit_code: stop.status,
    daemon_port_open: daemon ? await portOpen(port) : false,
    engine_port_open: daemon ? await portOpen(enginePort) : false,
    covert_engine_processes: String(tl.stdout || '').trim() || 'none',
  };
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    cold_turn: record.steps.cold_turn ?? null,
    thinking_turn: record.steps.thinking_turn ?? null,
    over_context_count: record.steps.over_context_count ?? null,
    scope: record.scope,
    stop: record.stop,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);

// PHASE 4e - manual Compact on the REAL resident, across a daemon restart.
// Two identical scratch homes produce one control turn and one compacted turn.
// The compact is written by a separate process BEFORE the compacted daemon
// starts, so the measured model turn uses the restored checkpoint, not memory.
// Everything started here is stopped here; the live Cipher home is never used.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-manual-compact-live.json';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const message = 'Write one short sentence summarising our cipher project discussion.';
const { MODEL_REGISTRY } = await import(pathToFileURL(path.join(PRODUCT, 'src/models/registry.mjs')).href);
const RESIDENT_SHA256 = (MODEL_REGISTRY.find((row) => row.id === 'cipher') || {}).sha256 || null;

const record = {
  schema: 'cipher-phase04-manual-compact-live/1',
  at: new Date().toISOString(),
  message,
  resident_sha256: RESIDENT_SHA256,
  steps: {},
};
let failure = null;

function digest(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function makeHome(label) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-manual-compact-live-' + label + '-'));
  const state = path.join(home, 'state');
  fs.mkdirSync(state, { recursive: true });
  const rows = [];
  for (let i = 0; i < 6; i += 1) {
    rows.push({
      id: 'turn-' + i,
      ts: new Date(Date.parse('2026-12-12T08:00:00.000Z') + i * 1000).toISOString(),
      operator: 'cipher project question ' + i + ' ' + 'operator-detail-'.repeat(10),
      reply: 'cipher project answer ' + i + ' ' + 'answer-detail-'.repeat(10),
      intent: 'model',
      state: 'observant',
      mark: null,
      execution_trace: null,
    });
  }
  const chat = path.join(state, 'chat-session.jsonl');
  fs.writeFileSync(chat, rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
  const certSource = 'E:/CipherHome/state/model-certifications.json';
  fs.copyFileSync(certSource, path.join(state, 'model-certifications.json'));
  return { home, chat, durable_before: digest(chat), certification_bytes: fs.statSync(certSource).size };
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (value) => { try { socket.destroy(); } catch { /* closed */ } resolve(value); };
    socket.setTimeout(1500);
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
    socket.on('timeout', () => done(false));
  });
}

function ownedEngineProcesses(home) {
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
  } catch {
    return { query_error: 'UNPARSED_PROCESS_INVENTORY', processes: [] };
  }
}

async function runDaemon(label, home, port, enginePort) {
  const base = 'http://127.0.0.1:' + port;
  const env = {
    ...process.env,
    CIPHER_HOME: home,
    CIPHER_PORT: String(port),
    COVERT_PORT: String(enginePort),
    COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
    CIPHER_COMPACTION: '0',
    // Isolate MANUAL Compact from the separate window-fit path. At the default
    // 6,144 policy this fixture trimmed six items in BOTH runs (measured).
    // 8,191 is a supported non-maximum window whose usable budget holds both.
    CIPHER_CONTEXT_WINDOW: '8191',
    // This is the launcher's supported production projection, not a test-only
    // prompt patch. It leaves headroom for an untrimmed first-call comparison.
    CIPHER_LEAN_PROJECTION: '1',
  };
  const steps = { port, engine_port: enginePort };
  let auth = null;
  let csrf = null;
  let daemon = null;
  let daemonExited = false;
  let daemonLog = '';
  let runError = null;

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
    daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
      env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    steps.daemon_pid = daemon.pid;
    daemon.once('exit', () => { daemonExited = true; });
    daemon.stdout.on('data', (chunk) => { daemonLog = (daemonLog + String(chunk)).slice(-4000); });
    daemon.stderr.on('data', (chunk) => { daemonLog = (daemonLog + String(chunk)).slice(-4000); });

    const healthStart = Date.now();
    let up = false;
    while (Date.now() - healthStart < 180000) {
      try {
        const response = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
        if (response.status === 200) { up = true; break; }
      } catch { /* not up yet */ }
      await sleep(500);
    }
    if (!up) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');

    const tokenStart = Date.now();
    while (Date.now() - tokenStart < 60000 && !auth) {
      try {
        const value = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
        if (value) auth = value;
      } catch { /* not written yet */ }
      if (!auth) await sleep(500);
    }
    if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');
    const session = await api('/api/session');
    csrf = session.json?.csrf ?? session.json?.body?.csrf ?? null;
    steps.csrf_present = Boolean(csrf);

    const engineStart = Date.now();
    let engine = null;
    while (Date.now() - engineStart < 600000) {
      try {
        const response = await api('/api/engine', { timeout: 15000 });
        engine = response.json;
        if (engine?.supervisor?.ready === true && engine?.model_identity?.sha256_observed === RESIDENT_SHA256) break;
      } catch { /* keep waiting */ }
      await sleep(2000);
    }
    steps.engine = {
      ready: engine?.supervisor?.ready ?? null,
      matches_roster: engine?.model_identity?.sha256_observed === RESIDENT_SHA256,
      ctx: engine?.supervisor?.ctx ?? null,
      phase: engine?.supervisor?.phase ?? null,
    };
    steps.engine_wait_ms = Date.now() - engineStart;
    if (!steps.engine.matches_roster) throw new Error('RESIDENT_NEVER_READY');

    const affordancesBefore = await api('/api/session/affordances');
    steps.affordances_before = affordancesBefore.json?.result ?? affordancesBefore.json;
    const turn = await api('/api/chat', { method: 'POST', body: { message }, timeout: 600000 });
    const body = turn.json?.result ?? turn.json ?? null;
    steps.chat = {
      status: turn.status,
      intent: body?.intent ?? null,
      reply: body?.reply ?? null,
      state: body?.state ?? null,
      failure: body?.failure ?? null,
      usage: body?.engine?.usage ?? null,
      model_calls: body?.data?.timings?.model_calls ?? null,
    };
    const receipt = await api('/api/turn');
    const turnBody = receipt.json?.result ?? receipt.json ?? null;
    steps.turn_receipt = {
      outcome: turnBody?.outcome ?? null,
      reason: turnBody?.reason ?? null,
      window: turnBody?.ceiling?.window ?? null,
    };
    const affordancesAfter = await api('/api/session/affordances');
    steps.affordances_after = affordancesAfter.json?.result ?? affordancesAfter.json;
  } catch (error) {
    runError = String(error?.message ?? error);
    steps.error = runError;
  } finally {
    if (daemon) {
      const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
        env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
      });
      steps.stop_command_exit = stop.status;
      const stopStart = Date.now();
      while (Date.now() - stopStart < 90000) {
        if (daemonExited && !(await portOpen(port)) && !(await portOpen(enginePort))) break;
        await sleep(1000);
      }
    }
    const ownedBefore = ownedEngineProcesses(home);
    if (ownedBefore.processes.length) {
      for (const processInfo of ownedBefore.processes) {
        try { process.kill(processInfo.ProcessId); } catch { /* already gone */ }
      }
      await sleep(500);
    }
    const ownedAfter = ownedEngineProcesses(home);
    steps.stop = {
      daemon_exited: daemonExited,
      daemon_port_open: await portOpen(port),
      engine_port_open: await portOpen(enginePort),
      owned_processes_before_final_kill: ownedBefore,
      owned_processes_after: ownedAfter,
    };
    steps.daemon_log_tail = daemonLog.slice(-1200);
  }
  return steps;
}

try {
  const control = makeHome('control');
  const compacted = makeHome('compacted');
  record.steps.control_home = { durable_before: control.durable_before, certification_bytes: control.certification_bytes };
  record.steps.compacted_home = { durable_before: compacted.durable_before, certification_bytes: compacted.certification_bytes };

  const routerUrl = pathToFileURL(path.join(PRODUCT, 'src/router.mjs')).href;
  const routeSource = "import { namesLegalCapability, matchIntent } from " + JSON.stringify(routerUrl) + "; console.log(JSON.stringify({ namedCapability: namesLegalCapability(process.env.ROUTE_MESSAGE), intent: matchIntent(process.env.ROUTE_MESSAGE) }));";
  const routeProcess = spawnSync(process.execPath, ['--input-type=module', '-e', routeSource], {
    cwd: PRODUCT,
    env: { ...process.env, CIPHER_HOME: control.home, ROUTE_MESSAGE: message },
    encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  record.steps.route = {
    status: routeProcess.status,
    value: routeProcess.status === 0 ? JSON.parse(String(routeProcess.stdout).trim()) : null,
    stderr: String(routeProcess.stderr || '').slice(0, 800),
  };

  const moduleUrl = pathToFileURL(path.join(PRODUCT, 'src/harness/conversation-affordances.mjs')).href;
  const compactSource = "import { compactFor } from " + JSON.stringify(moduleUrl) + "; const result = compactFor({ requestedBy: 'operator' }); console.log(JSON.stringify(result));";
  const compactProcess = spawnSync(process.execPath, ['--input-type=module', '-e', compactSource], {
    cwd: PRODUCT,
    env: { ...process.env, CIPHER_HOME: compacted.home, CIPHER_COMPACTION: '0' },
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
  });
  record.steps.compact_process = {
    status: compactProcess.status,
    stderr: String(compactProcess.stderr || '').slice(0, 1200),
    result: null,
  };
  if (compactProcess.status === 0) record.steps.compact_process.result = JSON.parse(String(compactProcess.stdout).trim());
  record.steps.compacted_home.durable_after_compact = digest(compacted.chat);
  record.steps.compacted_home.durable_unchanged = record.steps.compacted_home.durable_after_compact === compacted.durable_before;
  const archivePath = record.steps.compact_process.result?.conversation_archived?.[0]?.path ?? null;
  record.steps.archive = archivePath && fs.existsSync(archivePath)
    ? { path: archivePath, value: JSON.parse(fs.readFileSync(archivePath, 'utf8')) }
    : { path: archivePath, missing: true };
  if (compactProcess.status !== 0) throw new Error('COMPACT_PROCESS_FAILED');

  record.steps.control = await runDaemon('control', control.home, 8764, 8784);
  if (record.steps.control.error) throw new Error('CONTROL_' + record.steps.control.error);
  record.steps.compacted = await runDaemon('compacted', compacted.home, 8765, 8785);
  if (record.steps.compacted.error) throw new Error('COMPACTED_' + record.steps.compacted.error);

  // The FIRST call is the only like-for-like comparison. A tool detour changes
  // later calls by adding observed output and calibration, so both turns must
  // close in one call before this measurement is accepted.
  const controlUsage = record.steps.control.chat?.model_calls?.[0]?.prompt_tokens;
  const compactedUsage = record.steps.compacted.chat?.model_calls?.[0]?.prompt_tokens;
  const compactResult = record.steps.compact_process.result;
  const restoredCheckpoint = record.steps.compacted.affordances_before?.checkpoint;
  const cleanStop = (run) => run.stop?.daemon_exited === true
    && run.stop?.daemon_port_open === false
    && run.stop?.engine_port_open === false
    && !run.stop?.owned_processes_after?.query_error
    && run.stop?.owned_processes_after?.processes?.length === 0;
  record.checks = {
    route_allows_durable_history: record.steps.route.value?.namedCapability === null
      && record.steps.route.value?.intent === null
      && record.steps.control.chat?.intent === 'model'
      && record.steps.compacted.chat?.intent === 'model',
    one_model_call_each: record.steps.control.chat?.model_calls?.length === 1
      && record.steps.compacted.chat?.model_calls?.length === 1,
    no_unrelated_window_trimming: record.steps.control.turn_receipt?.window?.trimmed_items === 0
      && record.steps.compacted.turn_receipt?.window?.trimmed_items === 0,
    compact_ok: compactResult?.ok === true,
    one_archive: compactResult?.conversation_archived_count === 1,
    four_archived_rounds: record.steps.archive?.value?.rounds?.length === 4,
    durable_chat_unchanged: record.steps.compacted_home.durable_unchanged === true,
    cursor_archived_through_turn_3: compactResult?.checkpoint?.compacted_through_source_id === 'turn-3',
    checkpoint_restored_in_fresh_daemon: restoredCheckpoint?.id === compactResult?.checkpoint?.id
      && restoredCheckpoint?.compacted_through_source_id === 'turn-3',
    compacted_projection_restored: record.steps.compacted.affordances_before?.items === 5,
    control_answered: record.steps.control.chat?.status === 200
      && !record.steps.control.chat?.failure
      && String(record.steps.control.chat?.reply || '').trim().length > 0,
    compacted_answered: record.steps.compacted.chat?.status === 200
      && !record.steps.compacted.chat?.failure
      && String(record.steps.compacted.chat?.reply || '').trim().length > 0,
    engine_prompt_tokens_present: Number(controlUsage) > 0 && Number(compactedUsage) > 0,
    compacted_prompt_is_smaller: Number(compactedUsage) < Number(controlUsage),
    control_teardown_clean: cleanStop(record.steps.control),
    compacted_teardown_clean: cleanStop(record.steps.compacted),
  };
  record.measurements = {
    control_prompt_tokens: controlUsage ?? null,
    compacted_prompt_tokens: compactedUsage ?? null,
    prompt_tokens_reduced_by: Number(controlUsage) > 0 && Number(compactedUsage) > 0 ? controlUsage - compactedUsage : null,
  };
  record.passed = Object.values(record.checks).every(Boolean);
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
  record.passed = false;
} finally {
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    checks: record.checks ?? null,
    measurements: record.measurements ?? null,
    control_reply: record.steps.control?.chat?.reply ?? null,
    compacted_reply: record.steps.compacted?.chat?.reply ?? null,
    control_stop: record.steps.control?.stop ?? null,
    compacted_stop: record.steps.compacted?.stop ?? null,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);

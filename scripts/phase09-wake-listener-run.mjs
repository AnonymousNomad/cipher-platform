// PHASE 9 - the always-on wake listener, measured.
//
// It starts the real daemon, arms LIVE, and lets the REAL listener run: the
// capture boundary, the local keyword spotter, the wake turn and the speech.
// The property under test is the one the goal names: LIVE produces a SPOKEN
// ANSWER with no network call, and every stage timing is recorded.
//
// TWO MODES, and the difference is stated in the receipt:
//   wake - the capture boundary is pointed at a WAV file (CIPHER_WAKE_SOURCE_FILE),
//          so the wake word, the transcription, the model turn and the speech are
//          all real, and the AUDIO SOURCE is a file rather than the microphone;
//   mic  - the real microphone, for the control: the capture must work on this
//          machine and the detector must NOT fire on room noise.
//
// The egress instruments are the ones phase 8 proved: a netsh capture and a
// socket-table sampler, each with its own control.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const mode = process.argv[2] || 'wake';
const outFile = process.argv[3] || ('E:/cipher-platform/evidence/phase-09-wake-listener-' + mode + '.json');
const analysisFile = outFile.replace(/\.json$/, '-egress.json');
const port = Number(process.env.CIPHER_WAKE_PORT || 8766);
const enginePort = Number(process.env.CIPHER_WAKE_ENGINE_PORT || 8798);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-wake-'));
const traceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-wake-trace-'));
const etl = path.join(traceDir, 'wake.etl');
const pidsFile = path.join(traceDir, 'watched-pids.txt');
const stopFile = path.join(traceDir, 'sampler.stop');
const samplesFile = path.join(traceDir, 'socket-samples.json');
const wakeWav = path.join(home, 'wake-question.wav');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
if (mode === 'wake') env.CIPHER_WAKE_SOURCE_FILE = wakeWav;
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

const record = { schema: 'cipher-phase09-wake-listener-run/1', mode, at: new Date().toISOString(), home, trace_dir: traceDir, etl, daemon_port: port, engine_port: enginePort, steps: {} };
let auth = null;

async function api(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(180000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1200) }; }
  return { status: res.status, json };
}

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

function processTable() {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId),$($_.ParentProcessId),$($_.Name)" }'], { encoding: 'utf8', timeout: 90000, windowsHide: true });
  const rows = [];
  for (const line of String(r.stdout || '').split(/\r?\n/)) {
    const m = line.trim().match(/^(\d+),(\d+),(.+)$/);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), name: m[3].trim() });
  }
  return rows;
}

function descendants(rootPid, rows) {
  const children = new Map();
  for (const row of rows) { if (!children.has(row.ppid)) children.set(row.ppid, []); children.get(row.ppid).push(row.pid); }
  const seen = new Set([rootPid]);
  const queue = [rootPid];
  while (queue.length) { const pid = queue.shift(); for (const child of children.get(pid) || []) { if (!seen.has(child)) { seen.add(child); queue.push(child); } } }
  return [...seen].sort((a, b) => a - b);
}

function namesFor(pids, rows) {
  const out = {};
  for (const pid of pids) { const row = rows.find((r) => r.pid === pid); out[pid] = row ? row.name : null; }
  return out;
}

function startControl() {
  const child = spawn('curl.exe', ['-s', '-I', '-m', '8', 'https://example.com/'], { windowsHide: true });
  const pid = child.pid;
  let stdout = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true, stdout: stdout.slice(0, 200) }); }, 30000);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code, stdout: stdout.slice(0, 200) }); });
  });
  return { pid, finished };
}

const HOLD_CODE = "const net=require('net');const s=net.connect(443,'example.com',()=>{setTimeout(()=>{try{s.end()}catch{}process.exit(0)},5000)});s.on('error',()=>process.exit(1));";
function startHoldControl() {
  const child = spawn(process.execPath, ['-e', HOLD_CODE], { windowsHide: true });
  const pid = child.pid;
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true }); }, 30000);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code }); });
  });
  return { pid, finished };
}

const SAMPLER = 'E:/cipher-platform/scripts/phase08-socket-sampler.ps1';
function startSampler() {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SAMPLER, '-PidsFile', pidsFile, '-StopFile', stopFile, '-OutFile', samplesFile, '-IntervalMs', '200'], { windowsHide: true });
  const pid = child.pid;
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true }); }, 300000);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code }); });
  });
  return { pid, finished };
}

function synthesiseWakeQuestion() {
  const dir = 'C:/CipherModels/tts/piper';
  const r = spawnSync(path.join(dir, 'piper.exe'), ['--model', 'en_US-amy-medium.onnx', '--output_file', wakeWav], {
    input: 'Hey Cipher, what is the capital of Portugal?\n', cwd: dir, encoding: 'utf8', timeoutMs: 120000, windowsHide: true,
  });
  return { ok: fs.existsSync(wakeWav) && fs.statSync(wakeWav).size > 1000, exit_code: r.status, bytes: fs.existsSync(wakeWav) ? fs.statSync(wakeWav).size : 0, file: wakeWav };
}

const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let daemonLog = '';
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });

let failure = null;
try {
  if (mode === 'wake') {
    record.steps.synthesis = synthesiseWakeQuestion();
    if (!record.steps.synthesis.ok) throw new Error('THE WAKE QUESTION WAS NOT SYNTHESISED');
  }
  const started = Date.now();
  let up = false;
  while (Date.now() - started < 180000) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) }); if (r.status === 200) { up = true; break; } } catch { /* not up */ }
    await sleep(500);
  }
  if (!up) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');
  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try { const t = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim(); if (t) auth = t; } catch { /* not written yet */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');
  const engineStart = Date.now();
  // A COLD ENGINE LOAD SATURATES THE MACHINE and the daemon drops the
  // connection while it does. A dropped connection is a retry, not a verdict.
  let engineProbes = 0;
  let engineProbeError = null;
  while (Date.now() - engineStart < 300000) {
    try {
      const e = await api('/api/engine');
      engineProbeError = null;
      if (e.json && e.json.supervisor && e.json.supervisor.ready === true) { record.steps.engine = e.json.supervisor; break; }
    } catch (error) {
      engineProbes += 1;
      engineProbeError = String(error && error.message ? error.message : error);
    }
    await sleep(2000);
  }
  record.steps.engine_probe_failures = engineProbes;
  record.steps.engine_probe_last_error = engineProbeError;

  const tableBefore = processTable();
  record.tree_before = descendants(daemon.pid, tableBefore);
  fs.writeFileSync(pidsFile, record.tree_before.join('\n') + '\n', 'utf8');
  const sampler = startSampler();
  const traceStart = spawnSync('netsh.exe', ['trace', 'start', 'scenario=InternetClient', 'capture=no', 'report=no', 'overwrite=yes', 'traceFile=' + etl], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  record.steps.trace_start = { exit_code: traceStart.status, stdout: String(traceStart.stdout || '').slice(-200) };
  const headControl = startControl();
  const holdControl = startHoldControl();
  fs.appendFileSync(pidsFile, headControl.pid + '\n' + holdControl.pid + '\n', 'utf8');

  try {
    record.steps.live_on = await api('/api/voice/live', { method: 'POST', body: { on: true } });
  } catch (error) {
    record.steps.live_on = { status: 0, error: String(error && error.message ? error.message : error) };
  }
  record.steps.live_on_status = (record.steps.live_on.json?.result ?? record.steps.live_on.json ?? null);

  if (mode === 'wake') {
    const waitStart = Date.now();
    let status = null;
    while (Date.now() - waitStart < 240000) {
      try {
        const s = await api('/api/voice/live');
        status = s.json?.result ?? s.json ?? null;
        const turn = status?.listener?.last_turn ?? null;
        if (turn) break;
      } catch (error) {
        record.steps.poll_error = String(error && error.message ? error.message : error);
      }
      await sleep(1000);
    }
    record.steps.listener = status?.listener ?? null;
    record.steps.turn_receipt = status?.listener?.last_turn ?? null;
    record.steps.capture = status?.capture ?? null;
  } else {
    const waitStart = Date.now();
    let status = null;
    while (Date.now() - waitStart < 60000) {
      try {
        const s = await api('/api/voice/live');
        status = s.json?.result ?? s.json ?? null;
        if ((status?.listener?.windows ?? 0) >= 3) break;
      } catch (error) {
        record.steps.poll_error = String(error && error.message ? error.message : error);
      }
      await sleep(1000);
    }
    record.steps.listener = status?.listener ?? null;
    record.steps.capture = status?.capture ?? null;
  }

  record.steps.live_off = await api('/api/voice/live', { method: 'POST', body: { on: false } });
  record.control = await headControl.finished;
  record.hold_control = await holdControl.finished;
  fs.writeFileSync(stopFile, 'stop\n', 'utf8');
  record.sampler = await sampler.finished;
  record.socket_samples_file = samplesFile;
  const tableAfter = processTable();
  record.tree_after = descendants(daemon.pid, tableAfter);
  record.tree_pids = [...new Set([...record.tree_before, ...record.tree_after])].sort((a, b) => a - b);
  record.tree_names = namesFor(record.tree_pids, tableAfter);
  const traceStop = spawnSync('netsh.exe', ['trace', 'stop'], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  record.steps.trace_stop = { exit_code: traceStop.status, stdout: String(traceStop.stdout || '').slice(-200) };
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
  try { spawnSync('netsh.exe', ['trace', 'stop'], { encoding: 'utf8', timeout: 120000, windowsHide: true }); } catch { /* nothing to stop */ }
} finally {
  try { await api('/api/voice/live', { method: 'POST', body: { on: false } }); } catch { /* the daemon may be gone */ }
  try { await api('/api/engine/hold', { method: 'POST', body: {} }); } catch { /* the engine may be gone */ }
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop = { exit_code: stop.status, daemon_port_open: await portOpen(port), engine_port_open: await portOpen(enginePort) };
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  record.stop.covert_engine_processes = String(tl.stdout || '').trim() || 'none';
  record.etl_bytes = fs.existsSync(etl) ? fs.statSync(etl).size : 0;
  record.daemon_log_tail = daemonLog.slice(-1500);
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  if (!failure) {
    const analysis = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'E:/cipher-platform/scripts/phase08-egress-analyse.ps1', '-RunRecord', outFile, '-OutFile', analysisFile], { encoding: 'utf8', timeout: 280000, windowsHide: true });
    record.analysis = { exit_code: analysis.status, stdout_tail: String(analysis.stdout || '').slice(-800), stderr_tail: String(analysis.stderr || '').slice(-400) };
    fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify({ error: failure, listener: record.steps.listener ?? null, turn_receipt: record.steps.turn_receipt ?? null, capture: record.steps.capture ?? null, stop: record.stop, analysis: record.analysis ?? null }, null, 1));
}
process.exit(failure ? 1 : 0);
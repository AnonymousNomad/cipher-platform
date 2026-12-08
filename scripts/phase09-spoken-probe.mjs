// PHASE 9 - a spoken answer under capture: does speaking touch the network?
//
// The full LIVE turn cannot be produced on this host: the wake-word runtime is
// missing, so LIVE refuses, and the turn receipt records CAPTURE and STT as not
// run. What CAN run is the speech output stage, and the property under test is
// that it makes no network call.
//
// The two instruments are the ones phase 8 proved: an ETW capture attributed by
// process id, and a socket-table sampler, each with its own control.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const outFile = 'E:/cipher-platform/evidence/phase-09-spoken-run.json';
const analysisFile = 'E:/cipher-platform/evidence/phase-09-spoken-egress.json';
const port = Number(process.argv[2] || 8742);
const enginePort = Number(process.argv[3] || 8792);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-spoken-'));
const traceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-trace-'));
const etl = path.join(traceDir, 'spoken.etl');
const pidsFile = path.join(traceDir, 'watched-pids.txt');
const stopFile = path.join(traceDir, 'sampler.stop');
const samplesFile = path.join(traceDir, 'socket-samples.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let daemonLog = '';
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });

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

function startControl() {
  const child = spawn('curl.exe', ['-s', '-I', '-m', '8', 'https://example.com/'], { windowsHide: true });
  const pid = child.pid;
  let stdout = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true, exit_code: null, stdout: stdout.slice(0, 200) }); }, 30000);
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
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true }); }, 180000);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code }); });
  });
  return { pid, finished };
}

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
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1500) }; }
  return { status: res.status, json };
}

const record = { schema: 'cipher-phase09-spoken-run/1', at: new Date().toISOString(), home, trace_dir: traceDir, etl, daemon_port: port, engine_port: enginePort, steps: {} };
let failure = null;

try {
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

  const tableBefore = processTable();
  record.tree_before = descendants(daemon.pid, tableBefore);
  fs.writeFileSync(pidsFile, record.tree_before.join('\n') + '\n', 'utf8');
  const sampler = startSampler();

  const traceStart = spawnSync('netsh.exe', ['trace', 'start', 'scenario=InternetClient', 'capture=no', 'report=no', 'overwrite=yes', 'traceFile=' + etl], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  record.steps.trace_start = { exit_code: traceStart.status, stdout: String(traceStart.stdout || '').slice(-200) };

  const headControl = startControl();
  const holdControl = startHoldControl();
  fs.appendFileSync(pidsFile, headControl.pid + '\n' + holdControl.pid + '\n', 'utf8');

  record.steps.turn = await api('/api/voice/turn', { method: 'POST', body: { text: 'what is this machine running' } });
  record.steps.speak = await api('/api/voice/speak', { method: 'POST', body: { text: 'Cipher is speaking locally.' } });
  record.steps.tts_backend = await api('/api/voice/profile');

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
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop = { exit_code: stop.status, daemon_port_open: await portOpen(port), engine_port_open: await portOpen(enginePort) };
  record.etl_bytes = fs.existsSync(etl) ? fs.statSync(etl).size : 0;
  record.mission = { turn: record.steps.turn ?? null, speak: record.steps.speak ?? null };
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');

  if (!failure) {
    const analysis = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'E:/cipher-platform/scripts/phase08-egress-analyse.ps1', '-RunRecord', outFile, '-OutFile', analysisFile], { encoding: 'utf8', timeout: 280000, windowsHide: true });
    record.analysis = { exit_code: analysis.status, stdout_tail: String(analysis.stdout || '').slice(-600), stderr_tail: String(analysis.stderr || '').slice(-300) };
    fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify({ error: failure, turn: record.steps.turn?.json?.result ?? record.steps.turn ?? null, speak: record.steps.speak?.json?.result ?? record.steps.speak ?? null, stop: record.stop, analysis: record.analysis ?? null }, null, 1));
}
process.exit(failure ? 1 : 0);

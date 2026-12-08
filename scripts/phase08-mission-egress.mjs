/**
 * PHASE 8 - a full local mission under network capture.
 *
 * The plan's exit gate has a second half: a full mission under network capture
 * shows zero external connections. A machine-wide capture cannot show that while
 * this agent is itself making model calls, so this run records the daemon's
 * PROCESS TREE and the analysis keeps only the events whose process id is in it.
 *
 * THE POSITIVE CONTROL RUNS IN THE SAME CAPTURE. A control process makes one
 * known external connection and is added to the watched set. If the control's
 * external destination is found and the daemon tree's is not, the zero is real;
 * if neither is found, the zero is an instrument failure and not a result.
 *
 * Everything it starts, it stops: the trace, the daemon and the engine.
 *
 * argv: [outFile] [daemonPort] [enginePort]
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { createHash } from 'node:crypto';

const PRODUCT = 'E:/pc-manager';
const [outArg, portArg, enginePortArg] = process.argv.slice(2);
const outFile = outArg || 'E:/cipher-platform/evidence/phase-08-mission-egress-run.json';
const port = Number(portArg || 8742);
const enginePort = Number(enginePortArg || 8792);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase08-egress-home-'));
const traceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase08-egress-trace-'));
const etl = path.join(traceDir, 'mission.etl');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MISSION = {
  objective: 'In one sentence, say what this machine is currently running.',
  acceptance_criteria: ['The answer is one sentence.', 'No file is written and no process is started.'],
  model: 'cipher',
};

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};

// The certification record lives in the operator's home; a scratch home without
// it refuses a model the record certifies. Copied, never authored, and hashed.
let certCopy;
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
  certCopy = { source: 'E:/CipherHome/state/model-certifications.json', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
} catch (e) {
  certCopy = { error: String(e && e.message ? e.message : e) };
}

const log = fs.createWriteStream(outFile.replace(/\.json$/, '.daemon.log'), { flags: 'a' });
const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
daemon.stdout.pipe(log);
daemon.stderr.pipe(log);
let daemonExit = null;
daemon.on('exit', (code, signal) => { daemonExit = { code, signal, at: new Date().toISOString() }; });

function processTable() {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId),$($_.ParentProcessId),$($_.Name)" }'],
  { encoding: 'utf8', timeout: 90000, windowsHide: true });
  const rows = [];
  for (const line of String(r.stdout || '').split(/\r?\n/)) {
    const m = line.trim().match(/^(\d+),(\d+),(.+)$/);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), name: m[3].trim() });
  }
  return rows;
}

function descendants(rootPid, rows) {
  const children = new Map();
  for (const row of rows) {
    if (!children.has(row.ppid)) children.set(row.ppid, []);
    children.get(row.ppid).push(row.pid);
  }
  const seen = new Set([rootPid]);
  const queue = [rootPid];
  while (queue.length) {
    const pid = queue.shift();
    for (const child of children.get(pid) || []) {
      if (!seen.has(child)) { seen.add(child); queue.push(child); }
    }
  }
  return [...seen].sort((a, b) => a - b);
}

function namesFor(pids, rows) {
  const out = {};
  for (const pid of pids) {
    const row = rows.find((r) => r.pid === pid);
    out[pid] = row ? row.name : null;
  }
  return out;
}

function traceStart() {
  const r = spawnSync('netsh.exe', ['trace', 'start', 'scenario=InternetClient', 'capture=no', 'report=no', 'overwrite=yes', 'traceFile=' + etl], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  return { exit_code: r.status, stdout: String(r.stdout || '').slice(-300), stderr: String(r.stderr || '').slice(-200) };
}

function traceStop() {
  const r = spawnSync('netsh.exe', ['trace', 'stop'], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  return { exit_code: r.status, stdout: String(r.stdout || '').slice(-300), stderr: String(r.stderr || '').slice(-200) };
}

// THE HEAD CONTROL: one short request to a known external host. It hands back its
// process id immediately, because the sampler has to be watching it before the
// connection opens.
function control() {
  const child = spawn('curl.exe', ['-s', '-I', '-m', '8', 'https://example.com/'], { windowsHide: true });
  const pid = child.pid;
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      resolve({ pid, timed_out: true, exit_code: null, stdout: stdout.slice(0, 200), stderr: stderr.slice(0, 200) });
    }, 30000);
    child.on('close', (code) => {
      clearTimeout(deadline);
      resolve({ pid, timed_out: false, exit_code: code, stdout: stdout.slice(0, 200), stderr: stderr.slice(0, 200) });
    });
  });
  return { pid, finished };
}

// THE HOLD CONTROL: one TCP connection to a known external host, held open for
// five seconds. The ETW instrument does not need it, but a sampler reading the
// socket table needs a connection that outlives one poll.
const HOLD_CODE = "const net=require('net');const s=net.connect(443,'example.com',()=>{setTimeout(()=>{try{s.end()}catch{}process.exit(0)},5000)});s.on('error',()=>process.exit(1));";
function startHoldControl() {
  const child = spawn(process.execPath, ['-e', HOLD_CODE], { windowsHide: true });
  const pid = child.pid;
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      resolve({ pid, timed_out: true, exit_code: null, stderr: stderr.slice(0, 200) });
    }, 30000);
    child.on('close', (code) => {
      clearTimeout(deadline);
      resolve({ pid, timed_out: false, exit_code: code, stderr: stderr.slice(0, 200) });
    });
  });
  return { pid, finished };
}

// THE SOCKET SAMPLER. It reads the socket table for the process ids named in a
// file it re-reads on every pass, so a control spawned after it starts is
// watched too. It stops when the stop file exists.
const SAMPLER = 'E:/cipher-platform/scripts/phase08-socket-sampler.ps1';
function startSampler({ pidsFile, stopFile, outFile }) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SAMPLER, '-PidsFile', pidsFile, '-StopFile', stopFile, '-OutFile', outFile, '-IntervalMs', '200'], { windowsHide: true });
  const pid = child.pid;
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      resolve({ pid, timed_out: true, exit_code: null, stdout: stdout.slice(-300), stderr: stderr.slice(-300) });
    }, 180000);
    child.on('close', (code) => {
      clearTimeout(deadline);
      resolve({ pid, exit_code: code, timed_out: false, stdout: stdout.slice(-300), stderr: stderr.slice(-300) });
    });
  });
  return { pid, finished };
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

let auth = null;
async function api(pathname, { method = 'GET', body, timeout = 60000 } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 2000) }; }
  return { status: res.status, json };
}

function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = /token|authorization|secret|key_value/i.test(k) ? '[WITHHELD]' : scrub(v);
    return out;
  }
  return value;
}

const record = {
  schema: 'cipher-phase08-mission-egress-run/1',
  started_at: new Date().toISOString(),
  home,
  trace_dir: traceDir,
  etl,
  daemon_port: port,
  engine_port: enginePort,
  certification_record: certCopy,
  mission_request: MISSION,
  steps: {},
};

let failure = null;
try {
  const healthStart = Date.now();
  let up = false;
  while (Date.now() - healthStart < 180000) {
    try {
      const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (r.status === 200) { up = true; break; }
    } catch { /* not up yet */ }
    await sleep(500);
  }
  record.steps.daemon_health = { ok: up, waited_ms: Date.now() - healthStart };
  if (!up) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');

  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try { const t = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim(); if (t) auth = t; } catch { /* not written yet */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');

  const engineStart = Date.now();
  let engine = null;
  while (Date.now() - engineStart < 480000) {
    try {
      const r = await api('/api/engine', { timeout: 15000 });
      engine = r.json;
      if (engine && engine.supervisor && engine.supervisor.ready === true) break;
    } catch { /* not yet */ }
    await sleep(2000);
  }
  record.steps.engine = {
    waited_ms: Date.now() - engineStart,
    ready: engine && engine.supervisor ? engine.supervisor.ready : null,
    phase: engine && engine.supervisor ? engine.supervisor.phase : null,
    pid: engine && engine.supervisor ? engine.supervisor.pid : null,
    serving_sha256: engine && engine.model_identity ? engine.model_identity.sha256_observed : null,
  };
  if (!record.steps.engine.ready) throw new Error('RESIDENT_NEVER_READY');

  // THE CAPTURE WINDOW OPENS AROUND THE MISSION, not around the engine's load.
  record.steps.trace_start = traceStart();
  if (record.steps.trace_start.exit_code !== 0) throw new Error('TRACE_DID_NOT_START: ' + JSON.stringify(record.steps.trace_start));

  const tableBefore = processTable();
  record.tree_before = descendants(daemon.pid, tableBefore);
  record.tree_before_names = namesFor(record.tree_before, tableBefore);

  // THE SAMPLER STARTS BEFORE ANY CONTROL EXISTS, and re-reads its watched
  // process ids on every pass, so a control spawned after it is watched too.
  const pidsFile = path.join(traceDir, 'watched-pids.txt');
  const stopFile = path.join(traceDir, 'sampler.stop');
  const samplesFile = path.join(traceDir, 'socket-samples.json');
  fs.writeFileSync(pidsFile, record.tree_before.join('\n') + '\n', 'utf8');
  const sampler = startSampler({ pidsFile, stopFile, outFile: samplesFile });

  const headControl = control();
  const holdControl = startHoldControl();
  fs.appendFileSync(pidsFile, headControl.pid + '\n' + holdControl.pid + '\n', 'utf8');
  record.control_pids = [headControl.pid, holdControl.pid];

  const missionStart = Date.now();
  const mission = await api('/api/local/mission', { method: 'POST', body: MISSION, timeout: 600000 });
  const missionMs = Date.now() - missionStart;
  record.control = await headControl.finished;
  record.hold_control = await holdControl.finished;

  fs.writeFileSync(stopFile, 'stop\n', 'utf8');
  record.sampler = await sampler.finished;
  record.socket_samples_file = samplesFile;
  record.socket_samples_bytes = fs.existsSync(samplesFile) ? fs.statSync(samplesFile).size : 0;

  const tableAfter = processTable();
  record.tree_after = descendants(daemon.pid, tableAfter);
  record.tree_after_names = namesFor(record.tree_after, tableAfter);
  record.tree_pids = [...new Set([...record.tree_before, ...record.tree_after])].sort((a, b) => a - b);

  record.mission = {
    ms: missionMs,
    status: mission.status,
    ok: mission.json && mission.json.ok === true,
    error: mission.json ? mission.json.error ?? null : null,
    run: mission.json && mission.json.run ? scrub(mission.json.run) : null,
    receipts: mission.json && Array.isArray(mission.json.receipts) ? mission.json.receipts.length : null,
    honesty: mission.json && mission.json.honesty ? scrub(mission.json.honesty) : null,
    response_bytes: JSON.stringify(mission.json || {}).length,
  };

  record.steps.trace_stop = traceStop();
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
  try { record.steps.trace_stop = traceStop(); } catch { /* nothing to stop */ }
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  record.stop = { exit_code: stop.status, stdout: String(stop.stdout || '').slice(-300), stderr: String(stop.stderr || '').slice(-300) };
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (!(await portOpen(port)) && !(await portOpen(enginePort))) break;
    await sleep(1000);
  }
  record.stop.daemon_port_open = await portOpen(port);
  record.stop.engine_port_open = await portOpen(enginePort);
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  record.stop.covert_engine_processes = String(tl.stdout || '').trim() || 'none';
  record.stop.daemon_exit = daemonExit;
  record.etl_bytes = fs.existsSync(etl) ? fs.statSync(etl).size : 0;
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    etl: record.etl,
    etl_bytes: record.etl_bytes,
    tree_pids: record.tree_pids ?? null,
    control: record.control ?? null,
    mission: record.mission ?? null,
    stop: record.stop,
  }, null, 1));
}
process.exit(failure ? 1 : 0);

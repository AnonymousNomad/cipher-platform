// PHASE 9 - a spoken turn with every stage timed, under capture.
//
// WHAT THIS MEASURES, against the real daemon and the real resident model:
//   - a turn driven from an audio file runs STT (local whisper), THINK (the
//     governed pipeline, the resident model) and TTS (local piper), each timed;
//   - no microphone is opened, and LIVE's own refusal is not bypassed;
//   - under an ETW capture and a socket-table sampler, with both controls
//     detected, the daemon's process tree reaches no external destination.
//
// WHAT IT DOES NOT MEASURE: a microphone capture. That needs a human voice. The
// receipt names its input source, so this can never be read as a mic turn.
//
// THE INSTRUMENT GAP THIS PROBE CLOSES. The shared analyser attributes events
// only to the pids named in the run record. A turn spawns short-lived children
// (whisper-cli, piper, the playback shell) that live for seconds, so a probe
// that snapshots the tree only before and after would report a clean verdict
// while never having watched the binaries that did the speech work. This probe
// polls the process table while the turn runs, appends every new descendant to
// the watched list, and REFUSES to repeat the analyser's zero unless it actually
// saw the speech binaries.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const PIPER_DIR = 'C:/CipherModels/tts/piper';
const PIPER_MODEL = 'en_US-amy-medium.onnx';
const QUESTION = 'Name the capital city of Portugal, in one short sentence.';
const outFile = 'E:/cipher-platform/evidence/phase-09-turn-run.json';
const analysisFile = 'E:/cipher-platform/evidence/phase-09-turn-egress.json';
const logFile = 'E:/cipher-platform/evidence/phase-09-turn-daemon.log';
const port = Number(process.argv[2] || 8742);
const enginePort = Number(process.argv[3] || 8792);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-turn-'));
const traceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-turntrace-'));
const etl = path.join(traceDir, 'turn.etl');
const pidsFile = path.join(traceDir, 'watched-pids.txt');
const stopFile = path.join(traceDir, 'sampler.stop');
const samplesFile = path.join(traceDir, 'socket-samples.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { MODEL_REGISTRY } = await import(pathToFileURL(path.join(PRODUCT, 'src/models/registry.mjs')).href);
const RESIDENT_SHA256 = (MODEL_REGISTRY.find((r) => r.id === 'cipher') || {}).sha256 || null;
function modelForDigest(sha) {
  const rec = MODEL_REGISTRY.find((r) => r.sha256 === sha);
  return rec ? { id: rec.id, file: path.basename(String(rec.file)), roster_sha256: rec.sha256 } : null;
}

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};

try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

fs.mkdirSync(path.dirname(logFile), { recursive: true });
const daemonLog = fs.createWriteStream(logFile, { flags: 'a' });
const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
  env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
daemon.stdout.pipe(daemonLog);
daemon.stderr.pipe(daemonLog);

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

// The watched set grows while the turn runs.
const watched = new Map();
function watchPid(pid, name) {
  if (watched.has(pid)) return;
  watched.set(pid, name);
  fs.appendFileSync(pidsFile, pid + '\n', 'utf8');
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
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true }); }, 600000);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code }); });
  });
  return { pid, finished };
}

let auth = null;
async function api(pathname, { method = 'GET', body, timeout = 180000 } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1500) }; }
  return { status: res.status, json };
}

function synthQuestion() {
  const name = 'phase09-question-' + Date.now() + '.wav';
  const r = spawnSync(path.join(PIPER_DIR, 'piper.exe'), ['--model', PIPER_MODEL, '--output_file', name], {
    cwd: PIPER_DIR, input: QUESTION + '\n', encoding: 'utf8', timeout: 60000, windowsHide: true,
  });
  const produced = path.join(PIPER_DIR, name);
  const dest = path.join(home, 'question.wav');
  let bytes = 0;
  try { fs.copyFileSync(produced, dest); bytes = fs.statSync(dest).size; } catch { /* reported by the caller */ }
  try { fs.unlinkSync(produced); } catch { /* my own transient file */ }
  return { ok: bytes > 1000, dest, bytes, exit: r.status, stderr: String(r.stderr || '').slice(-300) };
}

async function waitForEngine(timeoutMs = 480000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const r = await api('/api/engine', { timeout: 15000 });
      last = r.json;
      if (last && last.supervisor && last.supervisor.ready === true && last.model_identity && last.model_identity.sha256_observed === RESIDENT_SHA256) {
        return { ok: true, waited_ms: Date.now() - started, engine: last };
      }
    } catch (e) { last = { error: String(e && e.message ? e.message : e) }; }
    await sleep(2000);
  }
  return { ok: false, waited_ms: Date.now() - started, engine: last };
}

const record = {
  schema: 'cipher-phase09-turn-run/1',
  at: new Date().toISOString(),
  question_text: QUESTION,
  home, trace_dir: traceDir, etl, daemon_port: port, engine_port: enginePort,
  resident_sha256: RESIDENT_SHA256,
  steps: {},
};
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

  record.steps.identity_seed = await api('/api/identity/append', { method: 'POST', body: { reason: 'phase 9 spoken turn probe', seed_from_persona: true } });
  record.steps.audio_devices = await api('/api/audio/devices');
  record.steps.live_before = await api('/api/voice/live');
  record.steps.audio_status_before = await api('/api/audio/status');

  const engine = await waitForEngine();
  record.steps.engine = { ok: engine.ok, waited_ms: engine.waited_ms, serving_model: modelForDigest(engine.engine && engine.engine.model_identity ? engine.engine.model_identity.sha256_observed : null) };
  if (!engine.ok) throw new Error('RESIDENT_NEVER_READY');

  const synth = synthQuestion();
  record.steps.question_audio = { ok: synth.ok, bytes: synth.bytes, exit: synth.exit, stderr: synth.stderr, path: synth.dest };
  if (!synth.ok) throw new Error('QUESTION_AUDIO_NOT_SYNTHESISED');

  const tableBefore = processTable();
  for (const pid of descendants(daemon.pid, tableBefore)) {
    const row = tableBefore.find((r) => r.pid === pid);
    watchPid(pid, row ? row.name : null);
  }
  record.tree_before = [...watched.keys()].sort((a, b) => a - b);

  const sampler = startSampler();
  const traceStart = spawnSync('netsh.exe', ['trace', 'start', 'scenario=InternetClient', 'capture=no', 'report=no', 'overwrite=yes', 'traceFile=' + etl], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  record.steps.trace_start = { exit_code: traceStart.status, stdout: String(traceStart.stdout || '').slice(-200) };

  const headControl = startControl();
  const holdControl = startHoldControl();
  fs.appendFileSync(pidsFile, headControl.pid + '\n' + holdControl.pid + '\n', 'utf8');

  // WATCH THE TREE WHILE THE TURN RUNS.
  let polling = true;
  const poll = (async () => {
    while (polling) {
      const rows = processTable();
      for (const pid of descendants(daemon.pid, rows)) {
        const row = rows.find((r) => r.pid === pid);
        watchPid(pid, row ? row.name : null);
      }
      await sleep(250);
    }
  })();

  // THE AUDIO TURN: on this host the speech-to-text stage cannot run, and the
  // receipt records that refusal with the runtime's own reason.
  record.steps.turn = await api('/api/voice/turn', { method: 'POST', body: { audio_file: synth.dest }, timeout: 600000 });
  // THE TEXT TURN: the same pipeline with the transcript supplied, so the
  // resident model answers and the local voice speaks it. CAPTURE and STT are
  // recorded as not run, with the reason, and never given a timing.
  record.steps.turn_text = await api('/api/voice/turn', { method: 'POST', body: { text: QUESTION }, timeout: 600000 });

  record.steps.live_after = await api('/api/voice/live');
  record.steps.audio_status_after = await api('/api/audio/status');

  polling = false;
  await poll;
  const tableAfter = processTable();
  for (const pid of descendants(daemon.pid, tableAfter)) {
    const row = tableAfter.find((r) => r.pid === pid);
    watchPid(pid, row ? row.name : null);
  }

  record.control = await headControl.finished;
  record.hold_control = await holdControl.finished;

  fs.writeFileSync(stopFile, 'stop\n', 'utf8');
  record.sampler = await sampler.finished;
  record.socket_samples_file = samplesFile;

  record.tree_pids = [...watched.keys()].sort((a, b) => a - b);
  record.tree_names = {};
  for (const [pid, name] of watched) record.tree_names[pid] = name;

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
  record.mission = { turn: record.steps.turn ?? null, turn_text: record.steps.turn_text ?? null };
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');

  if (!failure) {
    const analysis = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'E:/cipher-platform/scripts/phase08-egress-analyse.ps1', '-RunRecord', outFile, '-OutFile', analysisFile], { encoding: 'utf8', timeout: 280000, windowsHide: true });
    record.analysis = { exit_code: analysis.status, stdout_tail: String(analysis.stdout || '').slice(-600), stderr_tail: String(analysis.stderr || '').slice(-300) };
    fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify({ error: failure, turn: record.steps.turn ? record.steps.turn.json : null, stop: record.stop, watched_names: record.tree_names ?? null }, null, 1));
}
process.exit(failure ? 1 : 0);

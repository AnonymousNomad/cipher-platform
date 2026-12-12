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
// THE TREE IS WATCHED, NOT SNAPSHOTTED. The wake listener spawns a keyword
// spotter PER WINDOW and reaps it, so the children that do the work never
// appear in a start-of-run snapshot. The socket instrument watched only that
// start-of-run list, so it could not see a child's socket even when one
// existed. A watcher now walks the subtree through the mission, and both the
// watch list and the receipt are built from it.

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
const treeSamplesFile = path.join(traceDir, 'tree-samples.txt');
const treeStopFile = path.join(traceDir, 'tree.stop');
const wakeWav = path.join(home, 'wake-question.wav');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
if (mode === 'wake') env.CIPHER_WAKE_SOURCE_FILE = wakeWav;
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

const record = { schema: 'cipher-phase09-wake-listener-run/2', mode, at: new Date().toISOString(), home, trace_dir: traceDir, etl, daemon_port: port, engine_port: enginePort, security_audit_requested: process.env.CIPHER_SECURITY_AUDIT === '1', steps: {} };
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

const TABLE_PROBE = 'E:/cipher-platform/scripts/phase09-process-table.ps1';

function parseRows(text) {
  const rows = [];
  const rejected = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const t = line.trim().replace(/^\uFEFF/, '');
    if (!t) continue;
    const parts = t.split('|');
    if (parts.length < 4) { rejected.push(t); continue; }
    const pid = Number(parts[0]);
    const ppid = Number(parts[1]);
    const name = parts[2].trim();
    const created = parts[3].trim();
    // PID 0 IS THE SYSTEM IDLE PROCESS, not a malformed row. It is excluded
    // from attribution but must not invalidate the whole machine table.
    if (pid === 0 && name === 'System Idle Process') continue;
    if (!Number.isFinite(pid) || pid <= 0 || !name || !created || Number.isNaN(Date.parse(created))) { rejected.push(t); continue; }
    rows.push({ pid, ppid, name, created });
  }
  return { rows, rejected };
}

function processTable() {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', TABLE_PROBE], { encoding: 'utf8', timeout: 120000, windowsHide: true });
  return parseRows(String(r.stdout || ''));
}

// THE PROBE IS VALIDATED BEFORE THE DAEMON STARTS. A run that cannot name a
// process cannot attribute anything, and it must not cost a four minute run
// to discover that.
function validateTable(parsed) {
  const problems = [];
  if (!parsed.rows.length) problems.push('the process table is empty');
  if (parsed.rows.length < 20) problems.push('the process table holds ' + parsed.rows.length + ' rows, which is not a machine');
  if (parsed.rejected.length) problems.push(parsed.rejected.length + ' rows did not parse, first: ' + parsed.rejected[0]);
  return problems;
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

// THE TREE, AS THE WATCHER SAW IT. Every holder of a pid is recorded with its
// creation time, so a pid that changed hands inside the run is visible as two
// different creation times instead of being taken for one process.
function assembleTree(samples, finalRows, rootPid) {
  const holders = new Map();
  for (const s of samples) {
    const prev = holders.get(s.pid);
    if (!prev) {
      holders.set(s.pid, { pid: s.pid, ppid: s.ppid, name: s.name, created: s.created, first_seen: s.at, last_seen: s.at, creation_times: [s.created] });
    } else {
      prev.last_seen = s.at;
      if (!prev.creation_times.includes(s.created)) { prev.creation_times.push(s.created); prev.name = s.name; prev.ppid = s.ppid; }
    }
  }
  const finalByPid = new Map(finalRows.map((r) => [r.pid, r]));
  const pids = [...holders.keys()].sort((a, b) => a - b);
  const created = {};
  const names = {};
  const aliveAtEnd = [];
  const reused = [];
  for (const pid of pids) {
    const h = holders.get(pid);
    created[pid] = h.creation_times[0];
    names[pid] = h.name;
    if (h.creation_times.length > 1) reused.push(pid);
    if (finalByPid.has(pid)) aliveAtEnd.push(pid);
  }
  return { pids, created, names, aliveAtEnd, reused, holders, rootPid };
}

function readTreeSamples() {
  let text = '';
  try { text = fs.readFileSync(treeSamplesFile, 'utf8'); } catch { return []; }
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim().replace(/^\uFEFF/, '');
    if (!t) continue;
    const parts = t.split('|');
    if (parts.length < 5 || parts[5] === 'GONE') continue;
    const pid = Number(parts[1]);
    const ppid = Number(parts[2]);
    const name = parts[3].trim();
    const created = parts[4].trim();
    if (!Number.isFinite(pid) || pid <= 0 || !name || !created) continue;
    out.push({ at: parts[0], pid, ppid, name, created });
  }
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

const UDP_CODE = "const d=require('dgram').createSocket('udp4');const m=Buffer.from('cipher-egress-control');d.send(m,53,'1.1.1.1',()=>{setTimeout(()=>{try{d.close()}catch{}process.exit(0)},500)});d.on('error',()=>process.exit(1));";
function startUdpControl() {
  const child = spawn(process.execPath, ['-e', UDP_CODE], { windowsHide: true });
  const pid = child.pid;
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true }); }, 30000);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code }); });
  });
  return { pid, finished };
}

const SAMPLER = 'E:/cipher-platform/scripts/phase08-socket-sampler.ps1';
const WATCHER = 'E:/cipher-platform/scripts/phase09-tree-watcher.ps1';
function startInstrument(file, args, timeout = 300000) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, ...args], { windowsHide: true });
  const pid = child.pid;
  const finished = new Promise((resolve) => {
    const deadline = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ pid, timed_out: true }); }, timeout);
    child.on('close', (code) => { clearTimeout(deadline); resolve({ pid, timed_out: false, exit_code: code }); });
  });
  return { pid, finished };
}

function synthesiseWakeQuestion() {
  const dir = 'C:/CipherModels/tts/piper';
  const r = spawnSync(path.join(dir, 'piper.exe'), ['--model', 'en_US-amy-medium.onnx', '--output_file', wakeWav], {
    input: 'Hey Cipher, what is the capital of Portugal?\n', cwd: dir, encoding: 'utf8', timeout: 120000, windowsHide: true,
  });
  return { ok: fs.existsSync(wakeWav) && fs.statSync(wakeWav).size > 1000, exit_code: r.status, bytes: fs.existsSync(wakeWav) ? fs.statSync(wakeWav).size : 0, file: wakeWav };
}

function resourceProbe() {
  const command = "$o=Get-CimInstance Win32_OperatingSystem; $d=Get-PSDrive -Name E; $g=@(Get-Process -Name 'Godot*' -ErrorAction SilentlyContinue); Write-Output ('RAM_FREE_MIB=' + [math]::Round($o.FreePhysicalMemory/1024,1)); Write-Output ('E_FREE_GIB=' + [math]::Round($d.Free/1GB,2)); Write-Output ('GODOT_COUNT=' + $g.Count)";
  const osr = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', timeout: 30000, windowsHide: true });
  const gpu = spawnSync('nvidia-smi', ['--query-gpu=memory.free,memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  return { machine: String(osr.stdout || '').trim(), gpu_mib_free_used: String(gpu.stdout || '').trim() || null, gpu_probe_exit: gpu.status };
}

record.steps.resources_before = resourceProbe();
const initialProbe = processTable();
record.steps.process_table_validation = { rows: initialProbe.rows.length, rejected: initialProbe.rejected.length, problems: validateTable(initialProbe) };
if (record.steps.process_table_validation.problems.length) {
  console.error(JSON.stringify({ error: 'PROCESS_TABLE_INVALID_BEFORE_RUN', detail: record.steps.process_table_validation }));
  process.exit(2);
}

const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let daemonLog = '';
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });
let watcher = null;
let basePids = [daemon.pid];
let controlPids = [];
function syncWatchFile() {
  // APPEND ONLY. Rewriting this file could erase a child that the watcher has
  // just published, which is exactly the coverage this instrument must prove.
  const current = new Set();
  try { for (const line of fs.readFileSync(pidsFile, 'utf8').split(/\r?\n/)) { const pid = Number(line.trim()); if (pid > 0) current.add(pid); } } catch { /* first write */ }
  const wanted = new Set([...basePids, ...controlPids]);
  for (const sample of readTreeSamples()) wanted.add(sample.pid);
  const additions = [...wanted].filter((p) => Number.isFinite(p) && p > 0 && !current.has(p)).sort((a, b) => a - b);
  if (additions.length) fs.appendFileSync(pidsFile, additions.join('\n') + '\n', 'utf8');
  return [...new Set([...current, ...additions])].sort((a, b) => a - b);
}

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
  record.tree_before = descendants(daemon.pid, tableBefore.rows);
  basePids = record.tree_before.slice();
  syncWatchFile();
  watcher = startInstrument(WATCHER, ['-RootPid', String(daemon.pid), '-OutFile', treeSamplesFile, '-StopFile', treeStopFile, '-PidsFile', pidsFile, '-IntervalMs', '100']);
  const sampler = startInstrument(SAMPLER, ['-PidsFile', pidsFile, '-StopFile', stopFile, '-OutFile', samplesFile, '-IntervalMs', '100']);
  const traceStart = spawnSync('netsh.exe', ['trace', 'start', 'scenario=InternetClient', 'capture=no', 'report=no', 'overwrite=yes', 'traceFile=' + etl], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  record.steps.trace_start = { exit_code: traceStart.status, stdout: String(traceStart.stdout || '').slice(-200) };
  if (traceStart.status !== 0) throw new Error('ETW_TRACE_DID_NOT_START');
  const headControl = startControl();
  const holdControl = startHoldControl();
  const udpControl = startUdpControl();
  controlPids = [headControl.pid, holdControl.pid, udpControl.pid];
  syncWatchFile();
  const controlTable = processTable();
  record.control_created = {};
  for (const pid of controlPids) { const row = controlTable.rows.find((r) => r.pid === pid); if (row) record.control_created[pid] = row.created; }

  try {
    record.steps.live_on = await api('/api/voice/live', { method: 'POST', body: { on: true } });
  } catch (error) {
    record.steps.live_on = { status: 0, error: String(error && error.message ? error.message : error) };
  }
  record.steps.live_on_status = (record.steps.live_on.json?.result ?? record.steps.live_on.json ?? null);

  const waitStart = Date.now();
  const limit = mode === 'wake' ? 240000 : 60000;
  let status = null;
  while (Date.now() - waitStart < limit) {
    syncWatchFile();
    try {
      const s = await api('/api/voice/live');
      status = s.json?.result ?? s.json ?? null;
      if (mode === 'wake' && status?.listener?.last_turn) break;
      if (mode === 'mic' && (status?.listener?.windows ?? 0) >= 3) break;
    } catch (error) {
      record.steps.poll_error = String(error && error.message ? error.message : error);
    }
    await sleep(1000);
  }
  syncWatchFile();
  record.steps.listener = status?.listener ?? null;
  record.steps.turn_receipt = status?.listener?.last_turn ?? null;
  record.steps.capture = status?.capture ?? null;

  if (mode === 'wake') {
    const turn = record.steps.turn_receipt;
    const think = turn?.stages?.find((s) => s.stage === 'THINK');
    const tts = turn?.stages?.find((s) => s.stage === 'TTS');
    const capture = turn?.stages?.find((s) => s.stage === 'CAPTURE');
    const vad = capture?.vad ?? null;
    record.live_turn_checks = {
      answer_present: typeof turn?.answer === 'string' && turn.answer.trim().length > 0,
      think_governed: turn?.pipeline === 'governed' && think?.ran === true && Number(think?.ms) > 0,
      tts_ran: tts?.ran === true && Number(tts?.ms) > 0,
      spoken_output: turn?.spoken?.ok === true && turn?.spoken?.speaking === true && Boolean(turn?.spoken?.backend),
      capture_stop_coherent: Boolean(vad) && (vad.stopped_by !== 'max_duration' || Number(capture.duration_s) >= Number(vad.max_s) - 0.05),
      file_source_truthful: turn?.input_source === 'audio_file' && turn?.microphone_opened === false,
    };
    record.live_turn_passed = Object.values(record.live_turn_checks).every(Boolean);
  }

  record.steps.live_off = await api('/api/voice/live', { method: 'POST', body: { on: false } });
  // LIVE OFF lets the current capture finish and its detector child exit. The
  // final table is taken afterwards, so absence is a measured absence.
  await sleep(3500);
  record.control = await headControl.finished;
  record.hold_control = await holdControl.finished;
  record.udp_control = await udpControl.finished;
  record.control_pids = controlPids;
  const tableAfter = processTable();
  record.tree_after = descendants(daemon.pid, tableAfter.rows);
  fs.writeFileSync(treeStopFile, 'stop\n', 'utf8');
  record.tree_watcher = watcher ? await watcher.finished : null;
  fs.writeFileSync(stopFile, 'stop\n', 'utf8');
  record.sampler = await sampler.finished;
  record.socket_samples_file = samplesFile;
  const samples = readTreeSamples();
  for (const row of tableBefore.rows) {
    if (record.tree_before.includes(row.pid)) samples.push({ at: record.at, pid: row.pid, ppid: row.ppid, name: row.name, created: row.created });
  }
  for (const row of tableAfter.rows) {
    if (record.tree_after.includes(row.pid)) samples.push({ at: new Date().toISOString(), pid: row.pid, ppid: row.ppid, name: row.name, created: row.created });
  }
  const tree = assembleTree(samples, tableAfter.rows, daemon.pid);
  record.tree_sample_count = samples.length;
  record.tree_samples_file = treeSamplesFile;
  record.tree_created = tree.created;
  record.tree_alive_at_end = tree.aliveAtEnd;
  record.tree_reused_pids = tree.reused;
  record.tree_pids = tree.pids;
  record.tree_names = tree.names;
  record.tree_holders = [...tree.holders.values()];
  record.short_lived_tree_pids = tree.pids.filter((pid) => !tree.aliveAtEnd.includes(pid));
  // COVERAGE IS MEASURED WHILE THE CHILD IS ALIVE. A watch pass must carry the
  // pid between the watcher's first observation and the GONE observation (or
  // the end of the run for a survivor). The final watch list is not evidence.
  const goneEvents = [];
  try {
    for (const line of fs.readFileSync(treeSamplesFile, 'utf8').split(/\r?\n/)) {
      const parts = line.trim().replace(/^\uFEFF/, '').split('|');
      if (parts.length >= 6 && parts[5] === 'GONE') goneEvents.push({ at: parts[0], pid: Number(parts[1]), name: parts[3], created: parts[4] });
    }
  } catch { /* no watcher output */ }
  let socketRecords = [];
  try { socketRecords = JSON.parse(fs.readFileSync(samplesFile, 'utf8').replace(/^\uFEFF/, '')); } catch { socketRecords = []; }
  const watchPasses = socketRecords.filter((s) => s && s.type === 'watch');
  record.socket_watch_passes = watchPasses.length;
  record.tree_socket_coverage = [...tree.holders.values()].map((h) => {
    const gone = goneEvents.find((g) => g.pid === h.pid && g.created === h.created);
    const firstMs = Date.parse(h.first_seen);
    const endAt = gone ? gone.at : new Date().toISOString();
    const endMs = Date.parse(endAt);
    const pass = watchPasses.find((p) => {
      const atMs = Date.parse(p.at);
      return Array.isArray(p.watched_pids) && p.watched_pids.includes(h.pid) && atMs >= firstMs && atMs <= endMs;
    });
    return { pid: h.pid, name: h.name, created: h.created, first_seen: h.first_seen, last_seen: h.last_seen, gone_at: gone ? gone.at : null, watched_at: pass ? pass.at : null, watched_while_alive: Boolean(pass) };
  });
  const kwsCoverage = record.tree_socket_coverage.filter((h) => h.name === 'sherpa-onnx-keyword-spotter.exe');
  record.socket_coverage_gate = {
    requirement: 'at least one keyword-spotter child is observed, and EVERY observed keyword-spotter child appears in a socket-sampler watch pass while it is alive',
    kws_children_observed: kwsCoverage.length,
    kws_children_covered: kwsCoverage.filter((h) => h.watched_while_alive).length,
    passed: kwsCoverage.length > 0 && kwsCoverage.every((h) => h.watched_while_alive),
  };
  const traceStop = spawnSync('netsh.exe', ['trace', 'stop'], { encoding: 'utf8', timeout: 180000, windowsHide: true });
  record.steps.trace_stop = { exit_code: traceStop.status, stdout: String(traceStop.stdout || '').slice(-200) };
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
  try { spawnSync('netsh.exe', ['trace', 'stop'], { encoding: 'utf8', timeout: 120000, windowsHide: true }); } catch { /* nothing to stop */ }
} finally {
  try { await api('/api/voice/live', { method: 'POST', body: { on: false } }); } catch { /* the daemon may be gone */ }
  try { await api('/api/engine/hold', { method: 'POST', body: {} }); } catch { /* the engine may be gone */ }
  try { fs.writeFileSync(treeStopFile, 'stop\n', 'utf8'); } catch { /* no watcher */ }
  try { fs.writeFileSync(stopFile, 'stop\n', 'utf8'); } catch { /* no sampler */ }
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
    const analysis = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'E:/cipher-platform/scripts/phase08-egress-analyse.ps1', '-RunRecord', outFile, '-OutFile', analysisFile], { encoding: 'utf8', timeout: 600000, windowsHide: true });
    record.analysis = { exit_code: analysis.status, stdout_tail: String(analysis.stdout || '').slice(-1200), stderr_tail: String(analysis.stderr || '').slice(-800) };
    fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify({ error: failure, live_turn_checks: record.live_turn_checks ?? null, live_turn_passed: record.live_turn_passed ?? null, listener: record.steps.listener ?? null, turn_receipt: record.steps.turn_receipt ?? null, capture: record.steps.capture ?? null, tree_pids: record.tree_pids ?? null, short_lived_tree_pids: record.short_lived_tree_pids ?? null, stop: record.stop, analysis: record.analysis ?? null }, null, 1));
}
process.exit(failure || (mode === 'wake' && record.live_turn_passed !== true) ? 1 : 0);

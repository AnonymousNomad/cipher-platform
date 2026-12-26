// BACKGROUND JOBS (slice 3) - long-running commands the model starts and polls.
//
// A PTY session (pty-sessions.mjs) is interactive; a job is fire-and-poll:
// start an argv vector, keep working, then read its output by cursor, check its
// status, or stop it. Output streams to a full log on disk
// (CipherHome/state/terminal/jobs/job-<id>.log) and into a bounded ring buffer
// with a MONOTONIC seq. A read that has fallen behind the retained ring says so
// (missed: true) and names the log path - never a silent cut. When a job ends,
// the run is recorded through recordTerminalRun so the AGENT feed shows it like
// any other terminal run.
//
// Jobs belong to the model: this module has one owner and its capabilities are
// the only callers. Storage admission (terminalPreflight) is applied at start,
// the same matrix that gates terminal_execute / build_execute / test_execute.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import { homePath } from '../home.mjs';
import { terminalPreflight } from '../workstation/v0/storage.mjs';
import { recordTerminalRun } from '../workstation/v0/terminal-runs.mjs';

export const JOBS_SCHEMA = 'cipher-terminal-jobs/1';
export const MAX_JOBS = 16;
export const MAX_RUNNING_JOBS = 6;
export const MAX_JOB_BUFFER_CHARS = 262144;
export const JOB_CHUNK_CHARS = 8192;
export const JOB_READ_MAX_CHARS = 8192;
export const JOB_TAIL_CHARS = 4096;
export const JOB_TIMEOUT_MAX_MS = 3600000;
export const MAX_JOB_LOG_FILES = 50;

const jobs = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const jobsDir = () => {
  const d = path.resolve(homePath('state', 'terminal', 'jobs'));
  fs.mkdirSync(d, { recursive: true });
  return d;
};

function pruneJobLogs(keep = MAX_JOB_LOG_FILES) {
  try {
    const d = jobsDir();
    const files = fs.readdirSync(d).filter((f) => f.endsWith('.log'))
      .map((f) => { const p = path.join(d, f); let m = 0; try { m = fs.statSync(p).mtimeMs; } catch { /* vanished */ } return { p, m }; })
      .sort((a, b) => b.m - a.m);
    for (const f of files.slice(keep)) { try { fs.unlinkSync(f.p); } catch { /* best effort */ } }
  } catch { /* pruning is hygiene, never fatal */ }
}

function pushChunk(j, text) {
  if (!text) return;
  j.chunks.push({ seq: j.nextSeq++, text });
  j.bufferChars += text.length;
  while (j.bufferChars > MAX_JOB_BUFFER_CHARS && j.chunks.length) {
    const first = j.chunks[0];
    const excess = j.bufferChars - MAX_JOB_BUFFER_CHARS;
    if (first.text.length <= excess) {
      j.chunks.shift();
      j.bufferChars -= first.text.length;
    } else {
      first.text = first.text.slice(excess);
      j.bufferChars -= excess;
    }
  }
}

function appendText(j, text) {
  if (!text) return;
  for (let i = 0; i < text.length; i += JOB_CHUNK_CHARS) pushChunk(j, text.slice(i, i + JOB_CHUNK_CHARS));
}

function killTree(j) {
  const pid = j.pid;
  if (!pid) { try { if (j.child) j.child.kill(); } catch { /* gone */ } return; }
  try {
    // /T kills the whole tree; a job may have spawned children of its own.
    const r = spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 5000 });
    if (r.status === 0) return;
  } catch { /* fall through to the direct kill */ }
  try { if (j.child) j.child.kill(); } catch { /* gone */ }
}

function finish(j, status, code, signal) {
  if (j.finished) return;
  j.finished = true;
  try { const rest = j.decOut.end(); if (rest) appendText(j, rest); } catch { /* nothing left */ }
  try { const rest = j.decErr.end(); if (rest) appendText(j, rest); } catch { /* nothing left */ }
  j.signal = signal || null;
  if (typeof code === 'number') j.exit_code = code;
  j.ended_at = new Date().toISOString();
  j.ms = Date.now() - j.startedMs;
  if (j.timer) { clearTimeout(j.timer); j.timer = null; }
  // THE FULL LOG BEFORE THE VERDICT: the terminal status is published only
  // after the spool stream has flushed everything to disk. Publishing first
  // let a reader observe 'exited' while the spool file was still short - the
  // CI run 52010491956 failure ('the full log holds everything'). The job
  // stays 'running' for those few ticks; the ring already holds the output.
  const publish = () => {
    j.status = status;
    const tailText = j.chunks.map((c) => c.text).join('').slice(-JOB_TAIL_CHARS);
    try {
      recordTerminalRun({
        argv: j.argv, env: 'windows', cwd: j.cwd, layer: 'host',
        code: j.exit_code, ms: j.ms, timed_out: j.timed_out === true,
        error: j.error || (status === 'stopped' ? 'JOB_STOPPED' : (status === 'failed' ? 'JOB_FAILED' : null)),
        stdout: tailText, out_bytes: j.out_bytes, truncated: j.out_bytes > JOB_TAIL_CHARS, log: j.log,
      });
    } catch { /* the feed record is best effort; the job result stands */ }
  };
  if (j.logStream) {
    try { j.logStream.end(() => publish()); } catch { publish(); }
  } else {
    publish();
  }
}

export async function startJob({ argv, cwd, env = 'windows', timeoutMs = 0, approval = false } = {}) {
  if (env !== 'windows') return { ok: false, error: 'UNKNOWN_ENV', env };
  if (!Array.isArray(argv) || argv.length === 0 || argv.some((a) => typeof a !== 'string')) return { ok: false, error: 'EMPTY_ARGV' };
  const dir = cwd === undefined || cwd === null ? process.cwd() : String(cwd);
  try { if (!fs.statSync(dir).isDirectory()) return { ok: false, error: 'INVALID_CWD', cwd: dir }; } catch { return { ok: false, error: 'INVALID_CWD', cwd: dir }; }
  if (jobs.size >= MAX_JOBS) {
    for (const [id, j] of jobs) { if (j.status !== 'running') { jobs.delete(id); break; } }
    if (jobs.size >= MAX_JOBS) return { ok: false, error: 'TOO_MANY_JOBS', max: MAX_JOBS };
  }
  const running = [...jobs.values()].filter((j) => j.status === 'running').length;
  if (running >= MAX_RUNNING_JOBS) return { ok: false, error: 'TOO_MANY_RUNNING_JOBS', max: MAX_RUNNING_JOBS };
  const storage = await terminalPreflight({ cwd: dir, argv, env: 'windows', approval: !!approval });
  if (!storage.allowed) return { ok: false, error: 'STORAGE_RESTRICTED', storage_preflight: storage };

  const id = 'job-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
  const logAbs = path.join(jobsDir(), id + '.log');
  const logRel = 'state/terminal/jobs/' + id + '.log';
  let logStream = null;
  try { logStream = fs.createWriteStream(logAbs, { flags: 'a' }); } catch { logStream = null; }
  const ms = Math.max(0, Math.min(JOB_TIMEOUT_MAX_MS, Number(timeoutMs) || 0));
  const startedMs = Date.now();
  let child;
  try {
    child = spawn(argv[0], argv.slice(1), { cwd: dir, env: process.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (logStream) { try { logStream.end(); } catch { /* closed */ } }
    return { ok: false, error: 'JOB_SPAWN_FAILED', detail: e && e.message ? e.message : String(e) };
  }
  const j = {
    schema: JOBS_SCHEMA, id, argv: argv.map(String), cwd: dir, pid: typeof child.pid === 'number' ? child.pid : null,
    child, logStream, log: logRel, logAbs, status: 'running', exit_code: null, signal: null, error: null,
    startedMs, started_at: new Date(startedMs).toISOString(), ended_at: null, ms: null,
    out_bytes: 0, chunks: [], bufferChars: 0, nextSeq: 1, decOut: new StringDecoder('utf8'), decErr: new StringDecoder('utf8'),
    stopped: false, timed_out: false, finished: false, timer: null, _code: null, _signal: null,
  };
  jobs.set(id, j);

  const onStream = (dec) => (buf) => {
    if (!buf || buf.length === 0) return;
    j.out_bytes += buf.length;
    if (j.logStream) { try { j.logStream.write(buf); } catch { /* log write failed; the ring still has it */ } }
    appendText(j, dec.write(buf));
  };
  child.stdout.on('data', onStream(j.decOut));
  child.stderr.on('data', onStream(j.decErr));
  child.on('error', () => { j.error = 'JOB_SPAWN_FAILED'; finish(j, 'failed', null, null); });
  child.on('exit', (code, signal) => { j._code = code; j._signal = signal; });
  child.on('close', (code, signal) => {
    const c = typeof code === 'number' ? code : j._code;
    const s = signal || j._signal;
    let status;
    if (j.stopped || j.timed_out) status = 'stopped';
    else if (j.error) status = 'failed';
    else if (typeof c === 'number') status = 'exited';
    else status = 'failed';
    finish(j, status, c, s);
  });
  if (ms > 0) {
    j.timer = setTimeout(() => { if (j.status === 'running') { j.timed_out = true; j.stopped = true; killTree(j); } }, ms);
    if (typeof j.timer.unref === 'function') j.timer.unref();
  }
  pruneJobLogs();
  return { ok: true, job_id: id, pid: j.pid, argv: j.argv, cwd: dir, log: logRel, started_at: j.started_at };
}

function jobOrNull(id) { return jobs.get(String(id || '')) || null; }

export function statusJob(id) {
  const j = jobOrNull(id);
  if (!j) return { ok: false, error: 'JOB_NOT_FOUND' };
  return {
    ok: true, job_id: j.id, status: j.status, exit_code: j.exit_code, signal: j.signal, pid: j.pid,
    argv: j.argv, cwd: j.cwd, log: j.log, out_bytes: j.out_bytes, started_at: j.started_at,
    ended_at: j.ended_at, ms: j.ms, timed_out: j.timed_out === true, error: j.error,
  };
}

export function readJob(id, { after = 0, maxChars = JOB_READ_MAX_CHARS } = {}) {
  const j = jobOrNull(id);
  if (!j) return { ok: false, error: 'JOB_NOT_FOUND' };
  const afterN = Number.isFinite(Number(after)) ? Math.max(0, Math.floor(Number(after))) : 0;
  const capN = Number.isFinite(Number(maxChars)) ? Math.max(1, Math.min(65536, Math.floor(Number(maxChars)))) : JOB_READ_MAX_CHARS;
  const chunks = [];
  let cursor = afterN;
  let used = 0;
  for (const c of j.chunks) {
    if (c.seq <= afterN) continue;
    if (chunks.length > 0 && used + c.text.length > capN) break;
    chunks.push({ seq: c.seq, text: c.text });
    used += c.text.length;
    cursor = c.seq;
  }
  const firstSeq = j.chunks.length ? j.chunks[0].seq : null;
  const missed = chunks.length > 0 && afterN > 0 && firstSeq !== null && firstSeq > afterN + 1;
  return { ok: true, job_id: j.id, chunks, cursor, missed, status: j.status, exit_code: j.exit_code, log: j.log, out_bytes: j.out_bytes };
}

// The capability-facing shape: the new text as one string plus the cursor.
export function readJobText(id, opts = {}) {
  const r = readJob(id, opts);
  if (!r.ok) return r;
  return {
    ok: true, job_id: r.job_id, text: r.chunks.map((c) => c.text).join(''), cursor: r.cursor,
    missed: r.missed, status: r.status, exit_code: r.exit_code, log: r.log, out_bytes: r.out_bytes,
  };
}

export async function stopJob(id) {
  const j = jobOrNull(id);
  if (!j) return { ok: false, error: 'JOB_NOT_FOUND' };
  if (j.status !== 'running') return { ok: true, job_id: j.id, status: j.status, already_ended: true, exit_code: j.exit_code };
  j.stopped = true;
  killTree(j);
  const t0 = Date.now();
  while (j.status === 'running' && Date.now() - t0 < 3000) await sleep(40);
  return { ok: true, job_id: j.id, status: j.status, exit_code: j.exit_code, alive: j.status === 'running' };
}

export function listJobs() {
  return {
    ok: true,
    jobs: [...jobs.values()].map((j) => ({
      job_id: j.id, argv: j.argv, cwd: j.cwd, status: j.status, exit_code: j.exit_code, pid: j.pid,
      started_at: j.started_at, ended_at: j.ended_at, log: j.log, out_bytes: j.out_bytes,
    })),
  };
}

export function jobCount() { return jobs.size; }

function emergencyStopAll() {
  for (const j of jobs.values()) if (j.status === 'running') { j.stopped = true; killTree(j); }
}
process.once('exit', emergencyStopAll);

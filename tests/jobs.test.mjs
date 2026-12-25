// BACKGROUND JOBS (slice 3) - contracts.
//
// A job is started as an argv vector, streams to a full log and a bounded ring,
// can be read by cursor (missed + log when cut), stopped as a process tree, and
// is recorded as a terminal run when it ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startJob, statusJob, readJob, readJobText, stopJob, listJobs, MAX_RUNNING_JOBS } from '../src/terminal/jobs.mjs';
import { listTerminalRuns } from '../src/workstation/v0/terminal-runs.mjs';

const HOME = process.env.CIPHER_HOME;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(pred, ms = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (pred()) return true;
    await sleep(75);
  }
  return false;
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-job-'));

test('a job starts, streams to its log, exits and is recorded in the AGENT feed', async () => {
  const dir = tmp();
  const started = await startJob({ argv: ['cmd.exe', '/d', '/c', 'echo JOB-RUN-OK'], cwd: dir });
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.ok(started.job_id.startsWith('job-'));
  assert.equal(started.log, 'state/terminal/jobs/' + started.job_id + '.log');
  const ended = await waitFor(() => statusJob(started.job_id).status !== 'running', 8000);
  assert.equal(ended, true, 'job finished');
  const st = statusJob(started.job_id);
  assert.equal(st.status, 'exited');
  assert.equal(st.exit_code, 0);
  assert.ok(st.ended_at && typeof st.ms === 'number');
  const read = readJobText(started.job_id, { after: 0 });
  assert.equal(read.ok, true);
  assert.match(read.text, /JOB-RUN-OK/);
  assert.ok(read.cursor >= 1);
  const logFile = path.join(HOME, read.log);
  assert.equal(fs.existsSync(logFile), true, 'full log exists: ' + logFile);
  assert.match(fs.readFileSync(logFile, 'utf8'), /JOB-RUN-OK/);
  const runs = listTerminalRuns({ after: 0, limit: 100 }).runs;
  const rec = runs.find((r) => (r.argv || []).join(' ').includes('JOB-RUN-OK'));
  assert.ok(rec, 'recorded as a terminal run: ' + JSON.stringify(runs.map((r) => r.argv)));
  assert.equal(rec.code, 0);
  assert.equal(rec.cwd, dir);
  assert.equal(rec.log, read.log);
  assert.match(rec.out_tail, /JOB-RUN-OK/);
});

test('a running job streams live, reads by cursor, and stops as a process tree', async () => {
  const dir = tmp();
  const started = await startJob({ argv: [process.execPath, '-e', 'console.log("JOB-ALIVE"); setInterval(() => {}, 1000)'], cwd: dir });
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.ok(started.pid > 0);
  assert.equal(statusJob(started.job_id).status, 'running');
  const arrived = await waitFor(() => readJob(started.job_id, { after: 0 }).chunks.length > 0, 8000);
  assert.equal(arrived, true, 'output arrived while the job is still running');
  const first = readJobText(started.job_id, { after: 0 });
  assert.match(first.text, /JOB-ALIVE/);
  assert.equal(first.status, 'running');
  assert.equal(first.missed, false);
  const none = readJob(started.job_id, { after: first.cursor });
  assert.equal(none.chunks.length, 0);
  assert.equal(none.cursor, first.cursor);
  const stopped = await stopJob(started.job_id);
  assert.equal(stopped.ok, true, JSON.stringify(stopped));
  assert.equal(stopped.status, 'stopped');
  const st = statusJob(started.job_id);
  assert.equal(st.status, 'stopped');
  assert.ok(st.ended_at);
  let alive = true;
  try { process.kill(st.pid, 0); alive = true; } catch { alive = false; }
  assert.equal(alive, false, 'the job process is gone');
  assert.ok(listJobs().jobs.some((j) => j.job_id === started.job_id));
  const rec = listTerminalRuns({ after: 0, limit: 100 }).runs.find((r) => (r.argv || []).join(' ').includes('setInterval(() => {}, 1000)'));
  assert.ok(rec, 'stopped job recorded');
  assert.equal(rec.error, 'JOB_STOPPED');
});

test('large job output stays bounded in memory, says missed + log when cut, and the record keeps the true size', async () => {
  const dir = tmp();
  const script = 'const line = "0123456789".repeat(10); for (let i = 0; i < 3000; i++) process.stdout.write(line + "\\n");';
  const started = await startJob({ argv: [process.execPath, '-e', script], cwd: dir });
  assert.equal(started.ok, true, JSON.stringify(started));
  const ended = await waitFor(() => statusJob(started.job_id).status !== 'running', 20000);
  assert.equal(ended, true);
  const st = statusJob(started.job_id);
  assert.equal(st.status, 'exited');
  assert.equal(st.exit_code, 0);
  assert.ok(st.out_bytes > 262144, 'out_bytes is the true size: ' + st.out_bytes);
  let cursor = 0, seen = 0, guard = 0;
  while (guard++ < 200) {
    const r = readJobText(started.job_id, { after: cursor, maxChars: 8192 });
    if (!r.ok || !r.text) break;
    seen += r.text.length;
    cursor = r.cursor;
  }
  assert.ok(seen <= 262144 + 8192, 'retained ring is bounded: ' + seen);
  assert.ok(seen >= 200000, 'most of the ring is retained: ' + seen);
  const behind = readJobText(started.job_id, { after: 1, maxChars: 8192 });
  assert.equal(behind.missed, true, 'missed is set when the ring has rolled past the cursor');
  assert.equal(behind.log, 'state/terminal/jobs/' + started.job_id + '.log');
  const logFile = path.join(HOME, behind.log);
  assert.ok(fs.statSync(logFile).size > 262144, 'the full log holds everything');
  const rec = listTerminalRuns({ after: 0, limit: 100 }).runs.find((r) => r.cwd === dir && (r.argv || []).includes('-e'));
  assert.ok(rec, 'recorded');
  assert.ok(rec.out_bytes > 262144);
  assert.equal(rec.truncated, true);
  assert.ok(rec.out_tail.length <= 4096);
  assert.equal(rec.log, behind.log);
});

test('a job timeout stops it and marks it timed out', async () => {
  const dir = tmp();
  const s = await startJob({ argv: [process.execPath, '-e', 'setInterval(() => {}, 1000)'], cwd: dir, timeoutMs: 500 });
  assert.equal(s.ok, true, JSON.stringify(s));
  const ended = await waitFor(() => statusJob(s.job_id).status !== 'running', 8000);
  assert.equal(ended, true, 'timeout ended the job');
  const st = statusJob(s.job_id);
  assert.equal(st.status, 'stopped');
  assert.equal(st.timed_out, true);
});

test('job refusals are named and the concurrent cap holds', async () => {
  const dir = tmp();
  assert.equal((await startJob({ argv: [] })).error, 'EMPTY_ARGV');
  assert.equal((await startJob({ argv: ['cmd.exe'], cwd: path.join(dir, 'no-such-dir') })).error, 'INVALID_CWD');
  assert.equal((await startJob({ argv: ['cmd.exe'], cwd: dir, env: 'wsl' })).error, 'UNKNOWN_ENV');
  assert.equal(statusJob('job-nope').error, 'JOB_NOT_FOUND');
  assert.equal(readJob('job-nope').error, 'JOB_NOT_FOUND');
  assert.equal(readJobText('job-nope').error, 'JOB_NOT_FOUND');
  assert.equal((await stopJob('job-nope')).error, 'JOB_NOT_FOUND');
  const ids = [];
  try {
    for (let i = 0; i < MAX_RUNNING_JOBS; i++) {
      const s = await startJob({ argv: [process.execPath, '-e', 'setInterval(() => {}, 1000)'], cwd: dir });
      assert.equal(s.ok, true, 'start #' + i + ': ' + JSON.stringify(s));
      ids.push(s.job_id);
    }
    const over = await startJob({ argv: [process.execPath, '-e', '0'], cwd: dir });
    assert.equal(over.ok, false);
    assert.equal(over.error, 'TOO_MANY_RUNNING_JOBS');
    assert.equal(over.max, MAX_RUNNING_JOBS);
  } finally {
    for (const id of ids) await stopJob(id);
  }
});

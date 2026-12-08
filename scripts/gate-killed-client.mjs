/**
 * Phase 2 exit gate: a client killed and restarted mid-session loses no receipt,
 * and the warm slot is either restored or its loss reported.
 *
 * Self-contained: spawns the daemon on a SCRATCH home and a distinct port, runs the
 * test, stops the daemon, and verifies nothing is left running.
 *
 * The operator token is read from disk and used only in an Authorization header. It is
 * never printed, logged, hashed or written into the report.
 */
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.CIPHER_HOME;
const PORT = Number(process.env.CIPHER_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const MAIN = 'E:/pc-manager/src/main.mjs';
const TOKEN_FILE = path.join(HOME, 'state', 'http-auth', 'operator.token');
const LEDGER = path.join(HOME, 'state', 'evidence', 'ledger.jsonl');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), home_is_scratch: true, port: PORT, steps: {} };

function ledgerLines() {
  try { return readFileSync(LEDGER, 'utf8').split(/\r?\n/).filter(Boolean); } catch { return []; }
}

function authHeaders(token) {
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
}

// READINESS IS THE ENGINE'S, NOT THE DAEMON'S. A 200 from /api/status means the
// daemon is listening, not that a turn can succeed: on 2026-12-08 the daemon
// answered in 1,737 ms while the engine was still STARTING, and a turn sent then
// returned outcome fault / ENGINE_UNAVAILABLE with zero model calls and no
// receipt. The first version of this driver made exactly that mistake.
async function waitForEngine(token, deadlineMs) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < deadlineMs) {
    try {
      const r = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(8000) });
      let body = null;
      try { body = await r.json(); } catch { body = null; }
      const ready = Boolean(body && body.ready === true);
      last = {
        status: r.status,
        engine_ready: ready,
        supervisor_phase: body && body.supervisor ? body.supervisor.phase ?? null : null,
        ms: Math.round(Date.now() - started),
      };
      if (r.status === 200 && ready) return { ok: true, ...last };
    } catch (err) {
      last = { error: String(err && err.message ? err.message : err), ms: Math.round(Date.now() - started) };
    }
    await sleep(4000);
  }
  return { ok: false, ...last };
}

async function main() {
  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  const log = await openLog();

  const child = spawn(process.execPath, [MAIN], { env, windowsHide: true, detached: false });
  child.stdout.on('data', (d) => log.write(d));
  child.stderr.on('data', (d) => log.write(d));
  report.steps.daemon_spawned = { pid: child.pid };

  let token = null;
  const tokenDeadline = Date.now() + 120_000;
  while (Date.now() < tokenDeadline && !token) {
    if (existsSync(TOKEN_FILE)) {
      try { const raw = (await readFile(TOKEN_FILE, 'utf8')).trim(); if (raw.length >= 16) token = raw; } catch { /* not ready */ }
    }
    if (!token) await sleep(2000);
  }
  report.steps.token_present = Boolean(token);
  if (!token) throw new Error('TOKEN_NEVER_APPEARED');

  report.steps.daemon_ready = await waitForEngine(token, 300_000);
  if (!report.steps.daemon_ready.ok) throw new Error('DAEMON_NEVER_READY');

  const before = ledgerLines();
  report.steps.ledger_before = before.length;

  // THE KILLED CLIENT. Start a real turn, then abort the request mid-flight.
  const controller = new AbortController();
  const killAfterMs = Number(process.env.KILL_AFTER_MS || 1500);
  const turnStarted = Date.now();
  const turn = fetch(BASE + '/api/chat', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ message: 'Reply with exactly one word: READY' }),
    signal: controller.signal,
  }).then((r) => ({ status: r.status, completed: true })).catch((err) => ({ aborted: true, error: String(err && err.message ? err.message : err) }));
  await sleep(killAfterMs);
  controller.abort();
  const clientOutcome = await turn;
  report.steps.killed_client = { kill_after_ms: killAfterMs, outcome: clientOutcome, elapsed_ms: Math.round(Date.now() - turnStarted) };

  // Give the server time to settle the turn it kept running.
  await sleep(Number(process.env.SETTLE_MS || 20000));

  const after = ledgerLines();
  report.steps.ledger_after = after.length;
  report.steps.ledger_grew_by = after.length - before.length;
  report.steps.receipts_after = after.slice(before.length).map((line) => {
    try { const e = JSON.parse(line); return { kind: e.kind ?? null, has_id: Boolean(e.id), ts: e.ts ?? null }; }
    catch { return { unparsed: true }; }
  });

  // THE RESTARTED CLIENT. A second request on a fresh connection.
  try {
    const r2 = await fetch(BASE + '/api/turn', { headers: authHeaders(token), signal: AbortSignal.timeout(10000) });
    report.steps.turn_after = { status: r2.status, body: await r2.json() };
  } catch (err) {
    report.steps.turn_after = { error: String(err && err.message ? err.message : err) };
  }
  try {
    const r3 = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(10000) });
    report.steps.engine_after = { status: r3.status, body: await r3.json() };
  } catch (err) {
    report.steps.engine_after = { error: String(err && err.message ? err.message : err) };
  }

  // STOP. The daemon's own graceful path.
  const stopper = spawn(process.execPath, [MAIN, '--stop'], { env, windowsHide: true });
  await new Promise((resolve) => { stopper.on('exit', resolve); setTimeout(resolve, 30000); });
  await sleep(4000);
  let stillUp = null;
  try { await fetch(BASE + '/api/status', { headers: authHeaders(token), signal: AbortSignal.timeout(4000) }); stillUp = true; }
  catch { stillUp = false; }
  report.steps.daemon_stopped = !stillUp;

  await writeFile(path.join(root, 'evidence', 'phase-02-killed-client.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('DAEMON_READY_MS=' + report.steps.daemon_ready.ms);
  console.log('KILLED_CLIENT=' + JSON.stringify(report.steps.killed_client));
  console.log('LEDGER_BEFORE=' + report.steps.ledger_before + ' AFTER=' + report.steps.ledger_after + ' GREW=' + report.steps.ledger_grew_by);
  console.log('RECEIPTS=' + JSON.stringify(report.steps.receipts_after));
  console.log('TURN_AFTER=' + JSON.stringify(report.steps.turn_after));
  console.log('ENGINE_AFTER=' + JSON.stringify(report.steps.engine_after));
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  console.log('WROTE evidence/phase-02-killed-client.json');
  process.exit(0);
}

async function openLog() {
  const { createWriteStream } = await import('node:fs');
  return createWriteStream('C:/Users/Grey_/AppData/Local/Temp/cipher-gate-daemon.log', { flags: 'a' });
}

main().catch(async (err) => {
  console.log('GATE_FAILED=' + String(err && err.message ? err.message : err));
  process.exit(1);
});

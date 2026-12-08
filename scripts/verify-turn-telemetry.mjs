/**
 * Phase 2 telemetry, verified end to end against a live engine.
 *
 * The unit tests prove the record's rules. This proves the wiring: that a real
 * turn through POST /api/chat carries the new measurements, and that a turn
 * which performs a governed action carries that action's receipt id.
 *
 * Two turns, because they answer different questions:
 *   1. "jot: ..." hits the deterministic scratchpad route, which performs a
 *      class-1 action. No model call, so no stream - the platform TTFT must
 *      stay null rather than becoming a zero.
 *   2. A plain question reaches the model and streams, so the platform TTFT
 *      must be measured and must sit beside the engine's own number.
 *
 * The operator token is read from disk and used only in an Authorization header.
 */
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.CIPHER_HOME;
const PORT = Number(process.env.CIPHER_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const MAIN = 'E:/pc-manager/src/main.mjs';
const TOKEN_FILE = path.join(HOME, 'state', 'http-auth', 'operator.token');
const LEDGER = path.join(HOME, 'state', 'evidence', 'ledger.jsonl');
const OUT = path.join(root, 'evidence', 'phase-02-turn-telemetry.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), home_is_scratch: true, port: PORT, steps: {} };

function authHeaders(token) {
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
}

function ledgerEntries() {
  try {
    return readFileSync(LEDGER, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return { unparsed: true }; }
    });
  } catch { return []; }
}

async function engineReady(token, deadlineMs) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < deadlineMs) {
    try {
      const r = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(8000) });
      const body = await r.json().catch(() => null);
      last = { status: r.status, ready: body ? body.ready === true : false, ms: Math.round(Date.now() - started) };
      if (r.status === 200 && last.ready) return { ok: true, ...last };
    } catch (err) { last = { error: String(err && err.message ? err.message : err) }; }
    await sleep(4000);
  }
  return { ok: false, ...(last || {}) };
}

async function turn(token, message) {
  const started = Date.now();
  let status = null;
  let body = null;
  let error = null;
  try {
    const r = await fetch(BASE + '/api/chat', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(240000),
    });
    status = r.status;
    body = await r.json().catch(() => null);
  } catch (err) { error = String(err && err.message ? err.message : err); }
  return { status, error, wall_ms: Math.round(Date.now() - started), body };
}

async function turnSnapshot(token) {
  const r = await fetch(BASE + '/api/turn', { headers: authHeaders(token), signal: AbortSignal.timeout(10000) });
  const b = await r.json().catch(() => null);
  return {
    status: r.status,
    live: b?.live ?? null,
    outcome: b?.outcome ?? null,
    reason: b?.reason ?? null,
    exit_code: b?.exit_code ?? null,
    tokens: b?.tokens ?? null,
    tps: b?.tps ?? null,
    tps_source: b?.tps_source ?? null,
    ttft_ms: b?.ttft_ms ?? null,
    platform_ttft_ms: b?.platform_ttft_ms ?? null,
    receipt_ids: b?.receipt_ids ?? null,
    model_calls: b?.model_calls ?? null,
    turn_id: b?.turn_id ?? null,
  };
}

async function main() {
  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  const { createWriteStream } = await import('node:fs');
  const log = createWriteStream('C:/Users/Grey_/AppData/Local/Temp/cipher-telemetry-daemon.log', { flags: 'a' });
  const child = spawn(process.execPath, [MAIN], { env, windowsHide: true });
  child.stdout.on('data', (d) => log.write(d));
  child.stderr.on('data', (d) => log.write(d));
  report.steps.daemon_pid = child.pid;

  try {
    let token = null;
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline && !token) {
      if (existsSync(TOKEN_FILE)) {
        try { const raw = (await readFile(TOKEN_FILE, 'utf8')).trim(); if (/^[a-f0-9]{64}$/.test(raw)) token = raw; } catch { /* not ready */ }
      }
      if (!token) await sleep(2000);
    }
    if (!token) throw new Error('TOKEN_NEVER_APPEARED');

    report.steps.engine_ready = await engineReady(token, 300_000);
    if (!report.steps.engine_ready.ok) throw new Error('ENGINE_NEVER_READY');

    // ---- TURN 1: a governed action inside the turn.
    const marker = randomUUID();
    const before = ledgerEntries().length;
    const t1 = await turn(token, 'jot: telemetry verification ' + marker);
    const s1 = await turnSnapshot(token);
    const after = ledgerEntries();
    const newReceipts = after.slice(before).filter((e) => e.kind === 'action_receipt');
    report.steps.turn_with_governed_action = {
      message_shape: 'jot: <text> - the deterministic scratchpad route',
      http_status: t1.status,
      error: t1.error,
      wall_ms: t1.wall_ms,
      state: t1.body?.state ?? null,
      reply: typeof t1.body?.reply === 'string' ? t1.body.reply.slice(0, 200) : null,
      snapshot: s1,
      ledger_receipts_written: newReceipts.map((e) => ({
        receipt_id: e.receipt_id ?? null,
        capability: e.capability ?? null,
        ok: e.ok ?? null,
        class: e.class ?? null,
        via: e.via ?? null,
      })),
      turn_receipt_ids_match_ledger: Array.isArray(s1.receipt_ids) && s1.receipt_ids.length > 0
        ? s1.receipt_ids.every((id) => newReceipts.some((e) => e.receipt_id === id))
        : false,
      platform_ttft_is_null_without_a_model_call: s1.platform_ttft_ms === null,
    };

    // ---- TURN 2: a plain question that reaches the model and streams.
    const t2 = await turn(token, 'In one short paragraph, explain what a hash map is.');
    const s2 = await turnSnapshot(token);
    report.steps.turn_with_model_call = {
      message_shape: 'a plain question, no tool intent',
      http_status: t2.status,
      error: t2.error,
      wall_ms: t2.wall_ms,
      state: t2.body?.state ?? null,
      snapshot: s2,
      platform_ttft_measured: Number.isFinite(s2.platform_ttft_ms),
      platform_minus_engine_ttft_ms: (Number.isFinite(s2.platform_ttft_ms) && Number.isFinite(s2.ttft_ms))
        ? Math.round((s2.platform_ttft_ms - s2.ttft_ms) * 10) / 10 : null,
      no_receipts_without_a_governed_action: Array.isArray(s2.receipt_ids) && s2.receipt_ids.length === 0,
    };

    report.steps.engine_after = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(8000) })
      .then((r) => r.json()).then((b) => ({ ready: b?.ready ?? null })).catch(() => null);
  } finally {
    const stopper = spawn(process.execPath, [MAIN, '--stop'], { env, windowsHide: true });
    await new Promise((resolve) => { stopper.on('exit', resolve); setTimeout(resolve, 60000); });
    await sleep(5000);
    let stillUp = null;
    try {
      const t = await readFile(TOKEN_FILE, 'utf8').then((s) => s.trim()).catch(() => null);
      await fetch(BASE + '/api/status', { headers: t ? { Authorization: 'Bearer ' + t } : {}, signal: AbortSignal.timeout(4000) });
      stillUp = true;
    } catch { stillUp = false; }
    report.steps.daemon_stopped = !stillUp;
  }

  await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('TURN1=' + JSON.stringify(report.steps.turn_with_governed_action));
  console.log('TURN2=' + JSON.stringify(report.steps.turn_with_model_call));
  console.log('ENGINE_READY_MS=' + report.steps.engine_ready?.ms);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  console.log('WROTE ' + OUT);
  process.exit(0);
}

main().catch(async (err) => {
  report.error = String(err && err.message ? err.message : err);
  try { await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch { /* nothing more to do */ }
  console.log('TELEMETRY_FAILED=' + report.error);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  process.exit(1);
});

/**
 * Phase 2 telemetry, the receipt case.
 *
 * The first live run proved platform_ttft_ms and exit_code, but its governed
 * action was REFUSED by Authority (AUTHORITY_REQUIRED), so no receipt existed
 * and the turn's receipt_ids was correctly empty. That verified the empty case
 * only. This run grants the capability a standing grant on a scratch home and
 * proves the non-empty case: a turn that performs a governed action carries that
 * action's receipt id, and the id matches the ledger.
 *
 * No engine readiness wait: the scratchpad route is deterministic and never
 * calls the model, so this verifies the wiring without a model turn.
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
const OUT = path.join(root, 'evidence', 'phase-02-turn-receipt.json');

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

async function waitForDaemon(deadlineMs) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < deadlineMs) {
    try {
      const r = await fetch(BASE + '/health', { signal: AbortSignal.timeout(3000) });
      last = { status: r.status, ms: Math.round(Date.now() - started) };
      if (r.status === 200) return { ok: true, ...last };
    } catch (err) { last = { error: String(err && err.message ? err.message : err), ms: Math.round(Date.now() - started) }; }
    await sleep(1500);
  }
  return { ok: false, ...(last || {}) };
}

async function main() {
  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  const { createWriteStream } = await import('node:fs');
  const log = createWriteStream('C:/Users/Grey_/AppData/Local/Temp/cipher-receipt-daemon.log', { flags: 'a' });
  const child = spawn(process.execPath, [MAIN], { env, windowsHide: true });
  child.stdout.on('data', (d) => log.write(d));
  child.stderr.on('data', (d) => log.write(d));
  report.steps.daemon_pid = child.pid;

  try {
    report.steps.daemon_answering = await waitForDaemon(120_000);
    if (!report.steps.daemon_answering.ok) throw new Error('DAEMON_NEVER_ANSWERED');

    let token = null;
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline && !token) {
      if (existsSync(TOKEN_FILE)) {
        try { const raw = (await readFile(TOKEN_FILE, 'utf8')).trim(); if (/^[a-f0-9]{64}$/.test(raw)) token = raw; } catch { /* not ready */ }
      }
      if (!token) await sleep(1000);
    }
    if (!token) throw new Error('TOKEN_NEVER_APPEARED');

    // The standing grant that makes the deterministic route's class-1 action
    // executable. Scoped to this scratch home.
    const g = await fetch(BASE + '/api/authority/grant', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ name: 'scratchpad_append', scope: 'standing', note: 'phase-2 telemetry verification' }),
      signal: AbortSignal.timeout(15000),
    });
    report.steps.grant = { status: g.status, body: await g.json().catch(() => null) };

    const marker = randomUUID();
    const before = ledgerEntries().length;
    const r = await fetch(BASE + '/api/chat', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ message: 'jot: receipt verification ' + marker }),
      signal: AbortSignal.timeout(120000),
    });
    const body = await r.json().catch(() => null);
    const snap = await fetch(BASE + '/api/turn', { headers: authHeaders(token), signal: AbortSignal.timeout(10000) })
      .then((x) => x.json()).catch(() => null);

    const after = ledgerEntries();
    const receipts = after.slice(before).filter((e) => e.kind === 'action_receipt');
    report.steps.turn = {
      http_status: r.status,
      state: body?.state ?? null,
      reply: typeof body?.reply === 'string' ? body.reply.slice(0, 200) : null,
      snapshot: {
        live: snap?.live ?? null,
        outcome: snap?.outcome ?? null,
        reason: snap?.reason ?? null,
        exit_code: snap?.exit_code ?? null,
        platform_ttft_ms: snap?.platform_ttft_ms ?? null,
        receipt_ids: snap?.receipt_ids ?? null,
        model_calls: snap?.model_calls ?? null,
        turn_id: snap?.turn_id ?? null,
      },
      ledger_receipts: receipts.map((e) => ({
        receipt_id: e.receipt_id ?? null,
        capability: e.capability ?? null,
        ok: e.ok ?? null,
        class: e.class ?? null,
        via: e.via ?? null,
        args_name: e.args_summary?.name ?? null,
      })),
      turn_carries_a_receipt: Array.isArray(snap?.receipt_ids) && snap.receipt_ids.length > 0,
      turn_receipt_ids_match_ledger: Array.isArray(snap?.receipt_ids) && snap.receipt_ids.length > 0
        && snap.receipt_ids.every((id) => receipts.some((e) => e.receipt_id === id)),
      platform_ttft_null_without_a_model_call: snap?.platform_ttft_ms === null,
    };

    const note = await fetch(BASE + '/api/scratchpad/read?name=notes.md', { headers: authHeaders(token), signal: AbortSignal.timeout(10000) })
      .then((x) => x.json()).catch(() => null);
    const text = note?.result?.text ?? null;
    report.steps.note_written = {
      ok: note?.result?.ok ?? null,
      contains_marker: typeof text === 'string' ? text.includes(marker) : false,
    };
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
  console.log('GRANT=' + JSON.stringify(report.steps.grant));
  console.log('TURN=' + JSON.stringify(report.steps.turn));
  console.log('NOTE=' + JSON.stringify(report.steps.note_written));
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  console.log('WROTE ' + OUT);
  process.exit(0);
}

main().catch(async (err) => {
  report.error = String(err && err.message ? err.message : err);
  try { await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch { /* nothing more to do */ }
  console.log('RECEIPT_FAILED=' + report.error);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  process.exit(1);
});

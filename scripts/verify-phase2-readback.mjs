/**
 * Phase 2 gate, follow-up verification.
 *
 * The gate run's case C compared `body.text` with the expected note text, but
 * the capability envelope carries the payload under `body.result`. That made
 * `note_text_matches: false` in the evidence even though the read returned 200
 * with ok: true - an instrument defect in this agent's driver, not a product
 * behaviour. This script re-reads the SAME scratch home through a FRESH daemon
 * process and compares the right field, which also shows the note and the
 * receipts survived a daemon restart (a second process boundary).
 *
 * Two defects in the first version of this script, both fixed here:
 *  1. It waited for the operator TOKEN FILE, which already exists from the gate
 *     run, so it fetched before the new daemon had bound its port (`fetch
 *     failed`). It now waits for the daemon to answer /health.
 *  2. It exited without stopping the daemon it spawned. The stop now runs in a
 *     finally block on every path.
 *
 * The operator token is read from disk and used only in an Authorization header.
 */
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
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
const GATE_EVIDENCE = path.join(root, 'evidence', 'phase-02-killed-client-governed.json');
const OUT = path.join(root, 'evidence', 'phase-02-readback.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), home: HOME, port: PORT, steps: {} };

function authHeaders(token) {
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
}

function ledgerCount() {
  try { return readFileSync(LEDGER, 'utf8').split(/\r?\n/).filter(Boolean).length; } catch { return 0; }
}

// The daemon is ready when it ANSWERS, not when a file from an earlier run
// happens to exist on disk.
async function waitForDaemon(deadlineMs) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < deadlineMs) {
    try {
      const r = await fetch(BASE + '/health', { signal: AbortSignal.timeout(3000) });
      last = { status: r.status, ms: Math.round(Date.now() - started) };
      if (r.status === 200) return { ok: true, ...last };
    } catch (err) {
      last = { error: String(err && err.message ? err.message : err), ms: Math.round(Date.now() - started) };
    }
    await sleep(1500);
  }
  return { ok: false, ...(last || {}) };
}

async function stopDaemon(env) {
  const stopper = spawn(process.execPath, [MAIN, '--stop'], { env, windowsHide: true });
  await new Promise((resolve) => { stopper.on('exit', resolve); setTimeout(resolve, 60000); });
  await sleep(5000);
}

async function main() {
  const gate = JSON.parse(await readFile(GATE_EVIDENCE, 'utf8'));
  const b2 = gate.steps.case_b2_hard_killed_after_request;
  const expectedText = b2.text;
  const name = b2.name;

  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  const { createWriteStream } = await import('node:fs');
  const log = createWriteStream('C:/Users/Grey_/AppData/Local/Temp/cipher-gate-readback-daemon.log', { flags: 'a' });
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
    report.steps.token_present = true;

    // The scratchpad read is a deterministic class-0 capability: it does not
    // need the engine, so this verification does not wait for engine readiness.
    const before = ledgerCount();
    report.steps.ledger_before = before;

    const r = await fetch(BASE + '/api/scratchpad/read?name=' + encodeURIComponent(name), {
      headers: authHeaders(token), signal: AbortSignal.timeout(15000),
    });
    const body = await r.json().catch(() => null);
    const result = body && body.result ? body.result : null;
    report.steps.read = {
      status: r.status,
      envelope_ok: body ? body.ok === true : null,
      capability: body?.name ?? null,
      result_ok: result ? result.ok === true : null,
      result_name: result?.name ?? null,
      result_bytes: result?.bytes ?? null,
      text_matches_expected: result ? result.text === expectedText : false,
      expected_bytes: Buffer.byteLength(expectedText, 'utf8'),
      shape_note: 'the payload rides under body.result; body.ok is the envelope verdict',
    };

    const e = await fetch(BASE + '/api/evidence?limit=50', { headers: authHeaders(token), signal: AbortSignal.timeout(15000) });
    const eb = await e.json().catch(() => null);
    const list = eb && Array.isArray(eb.receipts) ? eb.receipts : [];
    const gateIds = [
      gate.steps.case_b1_killed_before_response.receipt?.receipt_id,
      ...gate.steps.case_b2_hard_killed_after_request.receipts.map((x) => x.receipt_id),
    ].filter(Boolean);
    report.steps.receipts_visible = {
      status: e.status,
      scratchpad_write_receipts: list.filter((x) => x.capability === 'scratchpad_write').length,
      gate_receipt_ids: gateIds,
      all_gate_receipt_ids_visible: gateIds.every((id) => list.some((x) => x.receipt_id === id)),
    };

    report.steps.ledger_after_reads = ledgerCount();
    report.steps.reads_added_ledger_entries = report.steps.ledger_after_reads - before;
  } finally {
    await stopDaemon(env);
    let stillUp = null;
    try {
      const t = await readFile(TOKEN_FILE, 'utf8').then((s) => s.trim()).catch(() => null);
      await fetch(BASE + '/api/status', {
        headers: t ? { Authorization: 'Bearer ' + t } : {},
        signal: AbortSignal.timeout(4000),
      });
      stillUp = true;
    } catch { stillUp = false; }
    report.steps.daemon_stopped = !stillUp;
    report.steps.ledger_after_stop = ledgerCount();
  }

  await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('DAEMON_ANSWERING=' + JSON.stringify(report.steps.daemon_answering));
  console.log('READ=' + JSON.stringify(report.steps.read));
  console.log('RECEIPTS=' + JSON.stringify(report.steps.receipts_visible));
  console.log('READS_ADDED_LEDGER_ENTRIES=' + report.steps.reads_added_ledger_entries);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  console.log('WROTE ' + OUT);
  process.exit(0);
}

main().catch(async (err) => {
  report.error = String(err && err.message ? err.message : err);
  try { await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch { /* nothing more to do */ }
  console.log('READBACK_FAILED=' + report.error);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  process.exit(1);
});

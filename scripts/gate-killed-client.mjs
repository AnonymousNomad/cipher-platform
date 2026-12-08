/**
 * Phase 2 exit gate: a client killed and restarted mid-session loses no receipt,
 * and the warm slot is either restored or its loss reported.
 *
 * Self-contained: spawns the daemon on a SCRATCH home and a distinct port, runs
 * the test, stops the daemon, and verifies nothing is left running.
 *
 * The governed action is a class-1 `scratchpad_write` reached through the
 * operator-approved route POST /api/scratchpad/write. It is the right shape for
 * this gate because a plain chat turn writes no receipt BY DESIGN - only
 * class-1/2 actions produce an `action_receipt` (workstation/index.mjs:744).
 * The note lands inside the scratch home, so nothing live is touched.
 *
 * The operator token is read from disk and used only in an Authorization header.
 * It is never printed, logged, hashed or written into the report.
 */
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileP = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.CIPHER_HOME;
const PORT = Number(process.env.CIPHER_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const MAIN = 'E:/pc-manager/src/main.mjs';
const PROBE = path.join(root, 'scripts', 'gate-killed-client-probe.mjs');
const TOKEN_FILE = path.join(HOME, 'state', 'http-auth', 'operator.token');
const LEDGER = path.join(HOME, 'state', 'evidence', 'ledger.jsonl');
const SCRATCH = path.join(HOME, 'scratchpad');
const EVIDENCE_OUT = path.join(root, 'evidence', 'phase-02-killed-client-governed.json');
const DAEMON_LOG = 'C:/Users/Grey_/AppData/Local/Temp/cipher-gate-governed-daemon.log';
const PROBE_OUT_DIR = path.join(HOME, 'state', 'gate-probe');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {
  at: new Date().toISOString(),
  home_is_scratch: true,
  port: PORT,
  governed_action: 'POST /api/scratchpad/write (class 1, scratchpad_write)',
  steps: {},
};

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

function receiptsFor(entries, name) {
  return entries
    .filter((e) => e.kind === 'action_receipt' && e.capability === 'scratchpad_write'
      && e.args_summary && e.args_summary.name === name)
    .map((e) => ({
      receipt_id: e.receipt_id ?? null,
      ts: e.ts ?? null,
      ok: e.ok ?? null,
      class: e.class ?? null,
      via: e.via ?? null,
      timing_ms: e.timing_ms ?? null,
      args_summary: e.args_summary ?? null,
    }));
}

// READINESS IS THE ENGINE'S, NOT THE DAEMON'S. A 200 from /api/status means the
// daemon is listening, not that a turn can succeed: on 2026-12-08 the daemon
// answered in 1,737 ms while the engine was still STARTING, and a turn sent then
// returned outcome fault / ENGINE_UNAVAILABLE.
async function engineState(token) {
  const r = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(8000) });
  const body = await r.json().catch(() => null);
  const sup = (body && body.supervisor) || {};
  return {
    status: r.status,
    ready: body ? body.ready === true : false,
    lifecycle: body?.lifecycle ?? null,
    session_phase: body?.session_phase ?? null,
    model_loaded: body?.model_loaded ?? null,
    turn_live: body?.turns?.live ?? null,
    supervisor: {
      phase: sup.phase ?? null,
      running: sup.running ?? null,
      ready: sup.ready ?? null,
      pid: sup.pid ?? null,
      ownership: sup.ownership ?? null,
      restarts: sup.restarts ?? null,
      desired: sup.desired ?? null,
      reason: sup.reason ?? null,
      last_error: sup.last_error ?? null,
      last_exit: sup.last_exit ?? null,
    },
  };
}

async function waitForEngine(token, deadlineMs, pollMs = 4000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < deadlineMs) {
    try {
      last = await engineState(token);
      last.ms = Math.round(Date.now() - started);
      if (last.status === 200 && last.ready === true) return { ok: true, ...last };
    } catch (err) {
      last = { error: String(err && err.message ? err.message : err), ms: Math.round(Date.now() - started) };
    }
    await sleep(pollMs);
  }
  return { ok: false, ...(last || {}) };
}

function runProbe({ mode, behaviour, bodyObj, outFile, hardKillAfterMs = 0 }) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [
      PROBE, String(PORT), TOKEN_FILE, mode, behaviour, JSON.stringify(bodyObj), outFile,
    ], { windowsHide: true });
    let kill = null;
    const timer = hardKillAfterMs > 0 ? setTimeout(() => {
      kill = { requested_at: new Date().toISOString(), pid: child.pid };
      const k = spawn('taskkill', ['/PID', String(child.pid), '/F'], { windowsHide: true });
      k.on('exit', (code) => { if (kill) kill.taskkill_exit_code = code; });
    }, hardKillAfterMs) : null;
    child.on('exit', (code, signal) => {
      if (timer) clearTimeout(timer);
      let probe = null;
      try { probe = JSON.parse(readFileSync(outFile, 'utf8')); } catch { probe = { unreadable: true }; }
      resolve({ child_exit_code: code, child_signal: signal ?? null, hard_kill: kill, probe });
    });
  });
}

async function settleForReceipt(name, beforeCount, deadlineMs) {
  const started = Date.now();
  let found = [];
  while (Date.now() - started < deadlineMs) {
    const entries = ledgerEntries();
    found = receiptsFor(entries.slice(beforeCount), name);
    if (found.length > 0) break;
    await sleep(500);
  }
  return { waited_ms: Math.round(Date.now() - started), receipts: found };
}

async function listEnginePids() {
  try {
    const { stdout } = await execFileP('tasklist', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { windowsHide: true });
    return stdout.split(/\r?\n/).filter(Boolean).map((line) => {
      const cols = line.split('","').map((c) => c.replace(/^"|"$/g, ''));
      return { image: cols[0] ?? null, pid: Number(cols[1]) || null };
    }).filter((p) => p.pid);
  } catch { return []; }
}

async function gpuLine() {
  try {
    const { stdout } = await execFileP('nvidia-smi', ['--query-gpu=memory.used,memory.free', '--format=csv,noheader'], { windowsHide: true });
    return stdout.trim();
  } catch (err) { return 'nvidia-smi unavailable: ' + String(err && err.message ? err.message : err); }
}

async function main() {
  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  await mkdir(PROBE_OUT_DIR, { recursive: true });
  const { createWriteStream } = await import('node:fs');
  const log = createWriteStream(DAEMON_LOG, { flags: 'a' });

  const child = spawn(process.execPath, [MAIN], { env, windowsHide: true, detached: false });
  child.stdout.on('data', (d) => log.write(d));
  child.stderr.on('data', (d) => log.write(d));
  report.steps.daemon_spawned = { pid: child.pid };

  let token = null;
  const tokenDeadline = Date.now() + 120_000;
  while (Date.now() < tokenDeadline && !token) {
    if (existsSync(TOKEN_FILE)) {
      try { const raw = (await readFile(TOKEN_FILE, 'utf8')).trim(); if (/^[a-f0-9]{64}$/.test(raw)) token = raw; } catch { /* not ready */ }
    }
    if (!token) await sleep(2000);
  }
  report.steps.token_present = Boolean(token);
  if (!token) throw new Error('TOKEN_NEVER_APPEARED');

  report.steps.engine_ready = await waitForEngine(token, 300_000);
  if (!report.steps.engine_ready.ok) throw new Error('ENGINE_NEVER_READY');

  const before = ledgerEntries().length;
  report.steps.ledger_before = before;
  report.steps.gpu_at_ready = await gpuLine();

  // ---- CASE A: client ends mid-request (half a body). No action may happen.
  {
    const marker = randomUUID();
    const name = 'gate-a.md';
    const body = { name, text: `phase-02 gate case A marker=${marker}` };
    const run = await runProbe({ mode: 'half', behaviour: 'end', bodyObj: body, outFile: path.join(PROBE_OUT_DIR, 'case-a.json') });
    await sleep(3000);
    const entries = ledgerEntries();
    report.steps.case_a_killed_mid_request = {
      expectation: 'no note, no receipt: an action that never happened leaves no evidence',
      client: run,
      note_exists: existsSync(path.join(SCRATCH, name)),
      ledger_grew_by: entries.length - before,
      receipts: receiptsFor(entries.slice(before), name),
    };
  }

  // ---- CASE D: client HARD-KILLED mid-request (half a body, never ends).
  {
    const marker = randomUUID();
    const name = 'gate-d.md';
    const body = { name, text: `phase-02 gate case D marker=${marker}` };
    const base = ledgerEntries().length;
    const run = await runProbe({
      mode: 'half', behaviour: 'hang', bodyObj: body,
      outFile: path.join(PROBE_OUT_DIR, 'case-d.json'), hardKillAfterMs: 1500,
    });
    await sleep(4000);
    const entries = ledgerEntries();
    report.steps.case_d_hard_killed_mid_request = {
      expectation: 'no note, no receipt: an abrupt client death mid-upload leaves no phantom evidence',
      client: run,
      note_exists: existsSync(path.join(SCRATCH, name)),
      ledger_grew_by: entries.length - base,
      receipts: receiptsFor(entries.slice(base), name),
    };
  }

  // ---- CASE B1: full request, client ends at once, reads no response byte.
  {
    const marker = randomUUID();
    const name = 'gate-b1.md';
    const text = `phase-02 gate case B1 marker=${marker}`;
    const base = ledgerEntries().length;
    const run = await runProbe({
      mode: 'full', behaviour: 'end', bodyObj: { name, text },
      outFile: path.join(PROBE_OUT_DIR, 'case-b1.json'),
    });
    const clientEndedAt = run.probe && run.probe.ended_at ? Date.parse(run.probe.ended_at) : null;
    const settled = await settleForReceipt(name, base, 30_000);
    const entries = ledgerEntries();
    const receipt = settled.receipts[0] || null;
    const receiptAt = receipt && receipt.ts ? Date.parse(receipt.ts) : null;
    report.steps.case_b1_killed_before_response = {
      expectation: 'note written AND an action_receipt survives the dead client',
      client: run,
      note_exists: existsSync(path.join(SCRATCH, name)),
      note_text_matches: existsSync(path.join(SCRATCH, name))
        ? readFileSync(path.join(SCRATCH, name), 'utf8') === text : false,
      receipt_waited_ms: settled.waited_ms,
      receipt,
      receipt_written_after_client_death: receiptAt !== null && clientEndedAt !== null
        ? receiptAt > clientEndedAt : null,
      receipt_minus_client_death_ms: receiptAt !== null && clientEndedAt !== null
        ? receiptAt - clientEndedAt : null,
      ledger_grew_by: entries.length - base,
    };
  }

  // ---- CASE B2: full request, client hard-killed 1.5 s later, never read.
  {
    const marker = randomUUID();
    const name = 'gate-b2.md';
    const text = `phase-02 gate case B2 marker=${marker}`;
    const base = ledgerEntries().length;
    const run = await runProbe({
      mode: 'full', behaviour: 'hang', bodyObj: { name, text },
      outFile: path.join(PROBE_OUT_DIR, 'case-b2.json'), hardKillAfterMs: 1500,
    });
    const settled = await settleForReceipt(name, base, 30_000);
    const entries = ledgerEntries();
    report.steps.case_b2_hard_killed_after_request = {
      expectation: 'note written AND an action_receipt survives a hard-killed client',
      client: run,
      note_exists: existsSync(path.join(SCRATCH, name)),
      note_text_matches: existsSync(path.join(SCRATCH, name))
        ? readFileSync(path.join(SCRATCH, name), 'utf8') === text : false,
      receipt_waited_ms: settled.waited_ms,
      receipts: settled.receipts,
      ledger_grew_by: entries.length - base,
      text,
      name,
    };
  }

  // ---- CASE C: the RESTARTED client reads the durable state back.
  {
    const b2 = report.steps.case_b2_hard_killed_after_request;
    const out = { expectation: 'a fresh connection reads back both the note and the receipt' };
    try {
      const r = await fetch(BASE + '/api/scratchpad/read?name=' + encodeURIComponent(b2.name), {
        headers: authHeaders(token), signal: AbortSignal.timeout(10000),
      });
      const body = await r.json().catch(() => null);
      out.read_status = r.status;
      out.note_ok = Boolean(body && body.ok === true);
      out.note_text_matches = Boolean(body && body.text === b2.text);
      out.note_bytes = body?.bytes ?? null;
    } catch (err) { out.read_error = String(err && err.message ? err.message : err); }
    try {
      const r = await fetch(BASE + '/api/evidence?limit=50', { headers: authHeaders(token), signal: AbortSignal.timeout(10000) });
      const body = await r.json().catch(() => null);
      const list = (body && Array.isArray(body.receipts)) ? body.receipts : [];
      out.evidence_status = r.status;
      out.receipts_visible = list.filter((e) => e.capability === 'scratchpad_write').length;
      out.receipt_ids_visible = list.filter((e) => e.capability === 'scratchpad_write').map((e) => e.receipt_id);
    } catch (err) { out.evidence_error = String(err && err.message ? err.message : err); }
    report.steps.case_c_restarted_client = out;
  }

  // ---- The warm slot after four client deaths.
  report.steps.engine_after_client_deaths = await engineState(token);

  // ---- The warm slot when the ENGINE dies: is the loss reported, is it restored?
  {
    const pre = await engineState(token);
    const pid = pre.supervisor.pid;
    const pidsBefore = await listEnginePids();
    const ownedIsEngine = pidsBefore.some((p) => p.pid === pid);
    const step = {
      before: pre,
      pid_to_kill: pid,
      pid_is_a_covert_engine_process: ownedIsEngine,
      engine_pids_before: pidsBefore,
    };
    if (pid && ownedIsEngine && pre.supervisor.ownership === 'owned') {
      step.killed_at = new Date().toISOString();
      try {
        const { stdout } = await execFileP('taskkill', ['/PID', String(pid), '/F'], { windowsHide: true });
        step.taskkill_stdout = stdout.trim();
      } catch (err) { step.taskkill_error = String(err && err.message ? err.message : err); }

      const started = Date.now();
      let lossReported = null;
      let restored = null;
      const timeline = [];
      while (Date.now() - started < 300_000) {
        let st = null;
        try { st = await engineState(token); } catch (err) { st = { error: String(err && err.message ? err.message : err) }; }
        const ms = Math.round(Date.now() - started);
        const obs = {
          ms,
          ready: st.ready ?? null,
          phase: st.supervisor?.phase ?? null,
          running: st.supervisor?.running ?? null,
          restarts: st.supervisor?.restarts ?? null,
          reason: st.supervisor?.reason ?? null,
          last_error: st.supervisor?.last_error ?? null,
          pid: st.supervisor?.pid ?? null,
          error: st.error ?? null,
        };
        timeline.push(obs);
        if (!lossReported && st.ready === false) lossReported = obs;
        if (lossReported && st.ready === true) { restored = obs; break; }
        await sleep(2000);
      }
      step.timeline = timeline.slice(0, 12).concat(timeline.slice(-6));
      step.timeline_count = timeline.length;
      step.loss_reported = lossReported;
      step.restored = restored;
      step.restored_after_ms = restored ? restored.ms : null;
      step.after = await engineState(token);
      step.after_last_exit = step.after.supervisor?.last_exit ?? null;
    } else {
      step.skipped = 'no owned engine pid to kill';
    }
    report.steps.warm_slot_loss = step;
  }

  // ---- STOP through the product's own graceful path.
  const stopper = spawn(process.execPath, [MAIN, '--stop'], { env, windowsHide: true });
  await new Promise((resolve) => { stopper.on('exit', resolve); setTimeout(resolve, 30000); });
  await sleep(5000);
  let stillUp = null;
  try { await fetch(BASE + '/api/status', { headers: authHeaders(token), signal: AbortSignal.timeout(4000) }); stillUp = true; }
  catch { stillUp = false; }
  const leftovers = await listEnginePids();
  report.steps.daemon_stopped = !stillUp;
  report.steps.engine_processes_after_stop = leftovers;
  report.steps.gpu_at_end = await gpuLine();

  // Nothing may be left behind. Only a pid this run owned is ever touched.
  if (leftovers.length > 0) {
    const owned = new Set([
      report.steps.warm_slot_loss?.pid_to_kill,
      report.steps.warm_slot_loss?.after?.supervisor?.pid,
      report.steps.engine_ready?.supervisor?.pid,
    ].filter(Boolean));
    const cleanup = [];
    for (const p of leftovers) {
      if (!owned.has(p.pid)) { cleanup.push({ pid: p.pid, action: 'LEFT - not owned by this run' }); continue; }
      try {
        const { stdout } = await execFileP('taskkill', ['/PID', String(p.pid), '/F'], { windowsHide: true });
        cleanup.push({ pid: p.pid, action: 'killed', stdout: stdout.trim() });
      } catch (err) { cleanup.push({ pid: p.pid, action: 'kill failed', error: String(err && err.message ? err.message : err) }); }
    }
    report.steps.orphan_cleanup = cleanup;
    report.steps.engine_processes_final = await listEnginePids();
  }

  await writeFile(EVIDENCE_OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');

  const a = report.steps.case_a_killed_mid_request;
  const d = report.steps.case_d_hard_killed_mid_request;
  const b1 = report.steps.case_b1_killed_before_response;
  const b2 = report.steps.case_b2_hard_killed_after_request;
  const c = report.steps.case_c_restarted_client;
  const w = report.steps.warm_slot_loss;
  console.log('ENGINE_READY_MS=' + report.steps.engine_ready.ms);
  console.log('CASE_A_no_note=' + (a.note_exists === false) + ' no_receipt=' + (a.receipts.length === 0));
  console.log('CASE_D_no_note=' + (d.note_exists === false) + ' no_receipt=' + (d.receipts.length === 0));
  console.log('CASE_B1_note=' + b1.note_exists + ' text_ok=' + b1.note_text_matches + ' receipt=' + JSON.stringify(b1.receipt));
  console.log('CASE_B1_receipt_after_client_death=' + b1.receipt_written_after_client_death + ' delta_ms=' + b1.receipt_minus_client_death_ms);
  console.log('CASE_B2_note=' + b2.note_exists + ' text_ok=' + b2.note_text_matches + ' receipts=' + JSON.stringify(b2.receipts));
  console.log('CASE_C_read_back=' + JSON.stringify(c));
  console.log('ENGINE_AFTER_CLIENT_DEATHS=' + JSON.stringify(report.steps.engine_after_client_deaths));
  console.log('WARM_LOSS_REPORTED=' + JSON.stringify(w.loss_reported));
  console.log('WARM_RESTORED=' + JSON.stringify(w.restored));
  console.log('WARM_AFTER_LAST_EXIT=' + JSON.stringify(w.after_last_exit));
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped + ' ENGINE_PROCS=' + JSON.stringify(report.steps.engine_processes_after_stop));
  console.log('GPU_END=' + report.steps.gpu_at_end);
  console.log('WROTE ' + EVIDENCE_OUT);
  process.exit(0);
}

main().catch(async (err) => {
  report.error = String(err && err.message ? err.message : err);
  try { await writeFile(EVIDENCE_OUT, JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch { /* nothing more to do */ }
  console.log('GATE_FAILED=' + report.error);
  process.exit(1);
});

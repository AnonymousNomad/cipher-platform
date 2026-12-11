// PHASE 4 - the loss-aware compaction, observed firing LIVE.
//
// The compaction is built and trigger-tested (D54, D66) but no live turn has
// ever crossed the checkpoint. This drives a real turn against the real daemon
// and the real resident model with enough context to cross it, and reads the
// turn's own receipt for what the compaction actually did.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-compaction-live.json';
const port = Number(process.argv[3] || 8768);
const enginePort = Number(process.argv[4] || 8799 - 1);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase04-compaction-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

const record = { schema: 'cipher-phase04-compaction-live/1', at: new Date().toISOString(), home, daemon_port: port, engine_port: enginePort, steps: {} };
let auth = null;
let csrf = null;

async function api(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}), ...(csrf ? { 'x-cipher-csrf': csrf } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(300000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1500) }; }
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

// Enough text to push the prompt past the checkpoint (4,377 tokens at the
// derived window), without pretending to be a real document.
function longMessage(chars) {
  const unit = 'Cipher keeps the receipt, the evidence and the verdict apart, and never presents an unfinished thing as finished. ';
  let out = 'Summarise the following note in one sentence.\n\n';
  while (out.length < chars) out += unit;
  return out.slice(0, chars);
}

const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let daemonLog = '';
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });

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
  const session = await api('/api/session');
  csrf = session.json?.csrf ?? session.json?.body?.csrf ?? null;
  record.steps.csrf_present = Boolean(csrf);
  const engineStart = Date.now();
  let engineProbes = 0;
  let engineState = null;
  while (Date.now() - engineStart < 900000) {
    try {
      const e = await api('/api/engine');
      engineState = e.json?.supervisor ? { ready: e.json.supervisor.ready, phase: e.json.supervisor.phase, reason: e.json.supervisor.reason, restarts: e.json.supervisor.restarts } : null;
      if (engineState && engineState.ready === true) { record.steps.engine = engineState; break; }
    } catch { engineProbes += 1; }
    await sleep(2000);
  }
  record.steps.engine_probe_failures = engineProbes;
  record.steps.engine_last_state = engineState;
  record.steps.engine_wait_ms = Date.now() - engineStart;

  const message = longMessage(Number(process.env.CIPHER_COMPACTION_CHARS || 9000));
  record.steps.message_chars = message.length;
  // THE ROUTE ACCEPTS ONLY 'message' (and 'delivery' while a turn is live).
  const turn = await api('/api/chat', { method: 'POST', body: { message } });
  record.steps.chat_status = turn.status;
  const body = turn.json?.result ?? turn.json ?? null;
  record.steps.reply = body?.reply ?? null;
  record.steps.usage = body?.engine?.usage ?? null;
  record.steps.mark = body?.mark ? { fingerprint: body.mark.fingerprint, summary: body.mark.summary } : null;
  const after = await api('/api/turn');
  const turnBody = after.json?.result ?? after.json ?? null;
  record.steps.receipt = turnBody?.ceiling ?? null;
  record.steps.window = turnBody?.ceiling?.window ?? null;

  // THE SECOND TURN IS THE MEASUREMENT. The first turn had no measured
  // predecessor, so its estimate stands uncalibrated. The second turn follows
  // the engine's own count of the first, so its estimate is calibrated - and a
  // SHORT question is used on purpose: the true prompt still fits, so a false
  // rot crossing is visible if the calibration does not hold.
  const shortQuestion = 'And what is its population?';
  const turn2 = await api('/api/chat', { method: 'POST', body: { message: shortQuestion } });
  record.steps.second_turn_status = turn2.status;
  const body2 = turn2.json?.result ?? turn2.json ?? null;
  record.steps.second_reply = body2?.reply ?? null;
  record.steps.second_usage = body2?.engine?.usage ?? null;
  const after2 = await api('/api/turn');
  const turnBody2 = after2.json?.result ?? after2.json ?? null;
  record.steps.second_window = turnBody2?.ceiling?.window ?? null;
  record.steps.second_prompt_estimate = turnBody2?.ceiling?.window?.prompt_estimate ?? null;
  try {
    record.steps.calibration_file = JSON.parse(fs.readFileSync(path.join(home, 'state', 'prompt-estimate.json'), 'utf8'));
  } catch { record.steps.calibration_file = null; }
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop = { exit_code: stop.status, daemon_port_open: await portOpen(port), engine_port_open: await portOpen(enginePort) };
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  record.stop.covert_engine_processes = String(tl.stdout || '').trim() || 'none';
  record.daemon_log_tail = daemonLog.slice(-1200);
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ error: failure, chat_status: record.steps.chat_status, reply: record.steps.reply, usage: record.steps.usage, window: record.steps.window, receipt: record.steps.receipt, stop: record.stop }, null, 1));
}
process.exit(failure ? 1 : 0);
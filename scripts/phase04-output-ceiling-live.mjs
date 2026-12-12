// PHASE 4c - the thinking-inclusive output ceiling, enforced LIVE.
// A 256-token window reserves 64 for output. Enable REAL reasoning through
// the product route, ask for a proof, and require the turn to refuse an
// incomplete answer and the receipt to show WHY the ceiling was exhausted.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-output-ceiling-live.json';
const port = Number(process.argv[3] || 8770);
const enginePort = Number(process.argv[4] || 8795);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase04-ceiling-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'), CIPHER_CONTEXT_WINDOW: '256', CIPHER_COMPACTION: '0' };
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate reports what it could not admit */ }
const record = { schema: 'cipher-phase04-output-ceiling-live/1', at: new Date().toISOString(), home, daemon_port: port, engine_port: enginePort, requested_window: 256, expected_ceiling: 64, steps: {} };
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
  let engineState = null;
  let engineProbes = 0;
  while (Date.now() - engineStart < 900000) {
    try {
      const e = await api('/api/engine');
      engineState = e.json?.supervisor ? { ready: e.json.supervisor.ready, phase: e.json.supervisor.phase, reason: e.json.supervisor.reason, restarts: e.json.supervisor.restarts } : null;
      if (engineState?.ready === true) { record.steps.engine = engineState; break; }
    } catch { engineProbes += 1; }
    await sleep(2000);
  }
  record.steps.engine_probe_failures = engineProbes;
  record.steps.engine_wait_ms = Date.now() - engineStart;
  if (!record.steps.engine) throw new Error('ENGINE_NEVER_BECAME_READY');
  record.steps.thinking_enable = await api('/api/thinking', { method: 'POST', body: { enabled: true } });
  const message = 'Give a detailed step-by-step proof of whether 131071 is prime, checking every possible factor, and only then give the final answer.';
  record.steps.message = message;
  const turn = await api('/api/chat', { method: 'POST', body: { message } });
  record.steps.chat_status = turn.status;
  record.steps.chat_body = turn.json;
  const body = turn.json?.result ?? turn.json ?? null;
  record.steps.reply = body?.reply ?? null;
  record.steps.failure = body?.failure ?? null;
  record.steps.usage = body?.engine?.usage ?? null;
  const after = await api('/api/turn');
  const turnBody = after.json?.result ?? after.json ?? null;
  record.steps.turn_body = turnBody;
  record.steps.receipt = turnBody?.ceiling ?? null;
  record.steps.turn_outcome = turnBody?.outcome ?? null;
  const receipt = record.steps.receipt;
  record.checks = {
    thinking_enabled: record.steps.thinking_enable.json?.enabled === true,
    ceiling_is_64: receipt?.ceiling_tokens === 64,
    reasoning_volume_present: Number(receipt?.thinking_tokens) > 0,
    ceiling_marked_exceeded: receipt?.over_ceiling === true && receipt?.reason === 'OUTPUT_CEILING_EXCEEDED',
    incomplete_answer_refused: body?.failure?.kind === 'THINKING_INCOMPLETE',
    no_fake_success: body?.state === 'concerned' && typeof body?.reply === 'string' && body.reply.trim().length > 0,
  };
  record.passed = Object.values(record.checks).every(Boolean);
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
  console.log(JSON.stringify({ error: failure, passed: record.passed ?? false, checks: record.checks ?? null, reply: record.steps.reply ?? null, failure_kind: record.steps.failure?.kind ?? null, receipt: record.steps.receipt ?? null, stop: record.stop }, null, 1));
}
process.exit(failure || !record.passed ? 1 : 0);

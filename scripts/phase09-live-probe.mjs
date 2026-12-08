// PHASE 9 - the LIVE control, measured against the real daemon.
//
// D27: LIVE is a visible operator control bound to the existing always-ready
// voice mode; push-to-talk stays the default and the microphone stays OFF until
// the operator turns LIVE on. The precondition is the runtime, measured.
//
// This probe starts the product's own daemon on a scratch home and asks three
// questions of the real routes: what LIVE reports, what turning it on does when
// the wake-word runtime is missing, and whether the microphone stayed closed.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const outFile = 'E:/cipher-platform/evidence/phase-09-live-probe.json';
const port = Number(process.argv[2] || 8742);
const enginePort = Number(process.argv[3] || 8792);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-home-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};

try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let daemonLog = '';
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });

const record = { schema: 'cipher-phase09-live-probe/1', at: new Date().toISOString(), home, daemon_port: port, steps: {} };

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

let auth = null;
async function api(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1000) }; }
  return { status: res.status, json };
}

let failure = null;
try {
  const started = Date.now();
  let up = false;
  while (Date.now() - started < 180000) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) }); if (r.status === 200) { up = true; break; } } catch { /* not up */ }
    await sleep(500);
  }
  record.steps.daemon_health = { ok: up, waited_ms: Date.now() - started };
  if (!up) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');

  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try { const t = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim(); if (t) auth = t; } catch { /* not written yet */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');

  record.steps.status_before = await api('/api/voice/live');
  record.steps.turn_on = await api('/api/voice/live', { method: 'POST', body: { on: true } });
  record.steps.audio_status_after_refusal = await api('/api/audio/status');
  record.steps.status_after_refusal = await api('/api/voice/live');
  record.steps.turn_off = await api('/api/voice/live', { method: 'POST', body: { on: false } });
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (!(await portOpen(port)) && !(await portOpen(enginePort))) break;
    await sleep(1000);
  }
  record.stop = {
    exit_code: stop.status,
    daemon_port_open: await portOpen(port),
    engine_port_open: await portOpen(enginePort),
    daemon_log_tail: daemonLog.slice(-400),
  };
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(record, null, 1));
}
process.exit(failure ? 1 : 0);

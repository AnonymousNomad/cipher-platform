// PHASE 3 - prove the accepted dossier in the real daemon's evidence surfaces.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const DOSSIER = 'E:/covert-engine/target/debug/covert-dossier.exe';
const STORE = 'E:/pc-manager/artifacts/dossier-resident-20261213/store';
const outFile = 'E:/cipher-platform/evidence/phase-03-serving-measured-live.json';
const port = 8772;
const enginePort = 8793;
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-serving-measured-'));
const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
  CIPHER_DOSSIER_BIN: DOSSIER,
  CIPHER_DOSSIER_STORE: STORE,
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const record = { schema: 'cipher-phase03-serving-measured-live/1', at: new Date().toISOString(), checks: {} };
let daemon = null;
let auth = null;
let failure = null;
let daemonLog = '';

function portOpen(p) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: p });
    const done = (v) => { try { sock.destroy(); } catch { /* closed */ } resolve(v); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

async function api(pathname, options = {}) {
  const response = await fetch(base + pathname, {
    method: options.method || 'GET',
    headers: { 'content-type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}), ...(options.csrf ? { 'x-cipher-csrf': options.csrf } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeoutMs || 180000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 400) }; }
  return { status: response.status, json };
}

try {
  record.checks.ports_free = !(await portOpen(port)) && !(await portOpen(enginePort));
  if (!record.checks.ports_free) throw new Error('PROBE_PORT_IN_USE');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.copyFileSync('E:/CipherHome/state/model-certifications.json', path.join(home, 'state', 'model-certifications.json'));
  daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  daemon.stdout.on('data', (chunk) => { daemonLog += String(chunk); });
  daemon.stderr.on('data', (chunk) => { daemonLog += String(chunk); });

  const healthStart = Date.now();
  let healthy = false;
  while (Date.now() - healthStart < 180000) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (response.status === 200) { healthy = true; break; }
    } catch { /* starting */ }
    await sleep(500);
  }
  if (!healthy) throw new Error('DAEMON_NEVER_HEALTHY');
  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try {
      const value = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
      if (value) auth = value;
    } catch { /* not written */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NOT_WRITTEN');

  const engineStart = Date.now();
  let ready = false;
  while (Date.now() - engineStart < 600000) {
    try {
      const response = await api('/api/engine', { timeoutMs: 20000 });
      if (response.json?.supervisor?.ready === true) { ready = true; record.engine = response.json; break; }
    } catch { /* loading */ }
    await sleep(2000);
  }
  record.checks.engine_ready = ready;
  if (!ready) throw new Error('ENGINE_NEVER_READY');
  record.checks.engine_dossier_measured = record.engine?.dossier?.status === 'MEASURED'
    && record.engine?.dossier?.matches_serving_model === true
    && record.engine?.dossier?.revision?.artifact_sha256 === 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc';
  record.checks.receipt_authority_nomad = record.engine?.dossier?.revision?.receipt_authority === 'nomad';

  const chat = await api('/api/chat', {
    method: 'POST',
    body: { message: 'In one sentence, what is the capital of Portugal?' },
  });
  record.chat = {
    status: chat.status,
    reply: chat.json?.reply ?? null,
    evidence: chat.json?.evidence ?? null,
  };
  record.checks.chat_http_200 = chat.status === 200;
  record.checks.chat_evidence_measured = chat.json?.evidence?.status === 'MEASURED'
    && chat.json?.evidence?.matches_serving_model === true
    && chat.json?.evidence?.revision?.artifact_sha256 === 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc';
  record.passed = Object.values(record.checks).every(Boolean);
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
  record.passed = false;
} finally {
  if (daemon) {
    try {
      const session = await api('/api/session');
      const csrf = session.json?.csrf ?? session.json?.body?.csrf ?? null;
      record.engine_hold = await api('/api/engine/hold', { method: 'POST', body: {}, csrf, timeoutMs: 60000 });
    } catch (error) {
      record.engine_hold = { error: String(error?.message ?? error) };
    }
    const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      if (!(await portOpen(port)) && !(await portOpen(enginePort))) break;
      await sleep(1000);
    }
    const tasks = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    record.stop = {
      exit_code: stop.status,
      daemon_port_open: await portOpen(port),
      engine_port_open: await portOpen(enginePort),
      covert_engine_processes: String(tasks.stdout || '').trim() || 'none',
    };
    if (record.stop.daemon_port_open || record.stop.engine_port_open || !/No tasks are running/.test(record.stop.covert_engine_processes)) {
      record.passed = false;
      record.teardown_failed = true;
    }
  }
  record.finished_at = new Date().toISOString();
  record.daemon_log_tail = daemonLog.slice(-800);
  record.not_claimed = ['production daemon restart: not performed by this instrument', 'role qualification: none accepted by this evidence revision'];
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    checks: record.checks,
    engine_dossier: record.engine?.dossier ?? null,
    chat: record.chat ?? null,
    stop: record.stop ?? null,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);

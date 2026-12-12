// PHASE 4 - does the engine expose a token-count path to the platform?
//
// The compaction trigger reads a character-based estimate. The platform's own
// prompt count would be a measured number, but nothing so far says the engine
// exposes one. This starts the daemon (which starts the engine the way the
// product does) and probes the engine's HTTP surface for a tokenizer route,
// with the known routes as controls.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-tokenizer-probe.json';
const port = Number(process.argv[3] || 8769);
const enginePort = Number(process.argv[4] || 8796);
const base = 'http://127.0.0.1:' + port;
let engineBase = 'http://127.0.0.1:' + enginePort;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-tokenizer-probe-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
const record = { schema: 'cipher-phase04-tokenizer-probe/1', at: new Date().toISOString(), daemon_port: port, engine_port: enginePort, probes: {} };
let auth = null;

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
  const engineStart = Date.now();
  let ready = false;
  while (Date.now() - engineStart < 900000) {
    try {
      const res = await fetch(base + '/api/engine', { headers: auth ? { Authorization: 'Bearer ' + auth } : {}, signal: AbortSignal.timeout(20000) });
      const body = await res.json();
      if (body && body.supervisor && body.supervisor.ready === true) {
        ready = true;
        engineBase = body.supervisor.endpoint || engineBase;
        record.engine = { phase: body.supervisor.phase, model: body.supervisor.model };
        record.engine_endpoint_recorded = Boolean(body.supervisor.endpoint);
        record.engine_endpoint = engineBase;
        break;
      }
    } catch { /* the daemon drops a connection while the engine loads */ }
    await sleep(2000);
  }
  record.engine_ready = ready;
  record.engine_wait_ms = Date.now() - engineStart;
  if (!ready) throw new Error('ENGINE_NEVER_BECAME_READY');
  const engineToken = fs.existsSync(path.join(home, 'state', 'engine-token')) ? fs.readFileSync(path.join(home, 'state', 'engine-token'), 'utf8').trim() : '';
  record.engine_token_present = Boolean(engineToken);
  const call = async (route, body) => {
    try {
      const res = await fetch(engineBase + route, {
        method: body ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', ...(engineToken ? { Authorization: 'Bearer ' + engineToken } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000),
      });
      const text = await res.text();
      return { status: res.status, body: text.slice(0, 500) };
    } catch (error) {
      return { status: 0, body: String(error && error.message ? error.message : error) };
    }
  };
  const sample = 'The capital of Portugal is Lisbon.';
  // THE CONTROLS ARE GET ROUTES. The first probe POSTed them and read the
  // resulting 404s as a wrong base; that was a METHOD defect in the probe.
  for (const route of ['/v1/system', '/v1/models', '/v1/memory', '/v1/sessions']) {
    record.probes['GET ' + route] = await call(route, null);
  }
  for (const route of ['/tokenize', '/v1/tokenize', '/count_tokens', '/v1/count_tokens', '/detokenize', '/v1/apply-template']) {
    record.probes['POST ' + route] = await call(route, { content: sample });
  }
  const controls = Object.entries(record.probes).filter(([name]) => name.startsWith('GET '));
  const candidates = Object.entries(record.probes).filter(([name]) => name.startsWith('POST '));
  record.verdict = controls.every(([, r]) => r.status === 200) && candidates.every(([, r]) => r.status === 404)
    ? 'MEASURED: all four GET controls answered 200 on the supervisor endpoint; every candidate tokenize/count POST route answered 404. No exposed exact pre-call token-count route was found in the probed route set.'
    : 'MEASURED WITH EXCEPTIONS: inspect the individual route receipts; this is not a clean route-absence result.';
  record.next_step = 'Calibration is per model/home, not per conversation. Only a cold model/home first turn needs an uncalibrated estimate; no tokenizer dependency is added by this probe.';
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop = { exit_code: stop.status, daemon_port_open: await portOpen(port), engine_port_open: await portOpen(enginePort) };
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  record.covert_engine_processes = String(tl.stdout || '').trim() || 'none';
  record.daemon_log_tail = daemonLog.slice(-600);
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ engine_ready: record.engine_ready, engine_wait_ms: record.engine_wait_ms, engine_token_present: record.engine_token_present, probes: Object.fromEntries(Object.entries(record.probes || {}).map(([k, v]) => [k, { status: v.status, body: String(v.body).slice(0, 200) }])), stop: record.stop, error: failure }, null, 1));
}
process.exit(0);
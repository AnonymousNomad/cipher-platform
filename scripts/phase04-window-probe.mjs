// PHASE 4 - the context-window policy on a LIVE turn.
//
// WHAT THIS MEASURES, against the product's own daemon and the real resident
// model: that the window policy the turn path now builds reaches the turn
// receipt, that an ordinary turn fits inside the usable prompt budget without
// being trimmed or compacted, and that the engine's own prompt_tokens agree
// with the platform's estimate.
//
// IT STARTS AND STOPS EVERYTHING IT OPENS. The live home is never touched: the
// certification record is COPIED, never authored.
//
// argv: [outFile] [daemonPort] [enginePort]

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-window-live.json';
const port = Number(process.argv[3] || 8752);
const enginePort = Number(process.argv[4] || 8794);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-window-live-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { MODEL_REGISTRY } = await import(pathToFileURL(path.join(PRODUCT, 'src/models/registry.mjs')).href);
const RESIDENT_SHA256 = (MODEL_REGISTRY.find((r) => r.id === 'cipher') || {}).sha256 || null;

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};

let certCopy = null;
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
  certCopy = { source: 'E:/CipherHome/state/model-certifications.json', bytes: bytes.length };
} catch (e) { certCopy = { error: String(e && e.message ? e.message : e) }; }

const daemonLog = fs.createWriteStream(outFile.replace(/\.json$/, '.daemon.log'), { flags: 'a' });
const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
  env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
daemon.stdout.pipe(daemonLog);
daemon.stderr.pipe(daemonLog);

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
async function api(pathname, { method = 'GET', body, timeout = 600000 } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1200) }; }
  return { status: res.status, json };
}

const record = {
  schema: 'cipher-phase04-window-live/1',
  at: new Date().toISOString(),
  home, daemon_port: port, engine_port: enginePort,
  resident_sha256: RESIDENT_SHA256,
  certification_record: certCopy,
  steps: {},
};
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

  const engineStart = Date.now();
  let engine = null;
  while (Date.now() - engineStart < 480000) {
    try {
      const r = await api('/api/engine', { timeout: 15000 });
      engine = r.json;
      if (engine?.supervisor?.ready === true && engine?.model_identity?.sha256_observed === RESIDENT_SHA256) break;
    } catch { /* keep waiting */ }
    await sleep(2000);
  }
  record.steps.engine = {
    ready: engine?.supervisor?.ready ?? null,
    observed_sha256: engine?.model_identity?.sha256_observed ?? null,
    matches_roster: engine?.model_identity?.sha256_observed === RESIDENT_SHA256,
    ctx: engine?.supervisor?.ctx ?? engine?.ctx ?? null,
  };
  if (!record.steps.engine.matches_roster) throw new Error('RESIDENT_NEVER_READY');

  for (const [label, message] of [
    ['turn1', 'In one short sentence, what is a durable ledger?'],
    ['turn2', 'In one short sentence, why would a second process be refused?'],
  ]) {
    const t0 = Date.now();
    const res = await api('/api/chat', { method: 'POST', body: { message } });
    record.steps[label] = {
      ms: Date.now() - t0,
      status: res.status,
      reply_head: String(res.json?.reply ?? '').slice(0, 300),
      state: res.json?.state ?? null,
      failure: res.json?.failure ?? null,
      mark: res.json?.mark ?? null,
    };
    const turn = await api('/api/turn');
    record.steps[label].turn_truth = turn.json;
  }
} catch (error) {
  failure = String(error && error.message ? error.message : error);
  record.error = failure;
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
    env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
  });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop = {
    exit_code: stop.status,
    stdout: String(stop.stdout || '').slice(-400),
    daemon_port_open: await portOpen(port),
    engine_port_open: await portOpen(enginePort),
  };
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    engine: record.steps.engine ?? null,
    turn1: record.steps.turn1 ?? null,
    turn2: record.steps.turn2 ?? null,
    stop: record.stop,
  }, null, 1));
}
process.exit(failure ? 1 : 0);

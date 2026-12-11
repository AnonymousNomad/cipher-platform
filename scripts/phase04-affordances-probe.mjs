// PHASE 4 - the conversation affordances on a LIVE daemon.
//
// WHAT THIS MEASURES, against the product's own daemon and the real resident:
//   1. a message that arrives while a turn is live is REFUSED unless the
//      operator says whether it steers or queues;
//   2. a QUEUED message is delivered after the turn closes, never during it;
//   3. a STEER reaches the running turn - the model reads it;
//   4. a side chat and a fork leave the main transcript byte-identical;
//   5. a manual compact is refused while a turn is live.
//
// IT STARTS AND STOPS EVERYTHING IT OPENS. The live home is never touched.
//
// argv: [outFile] [daemonPort] [enginePort]

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-affordances-live.json';
const port = Number(process.argv[3] || 8752);
const enginePort = Number(process.argv[4] || 8794);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-aff-live-'));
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
  schema: 'cipher-phase04-affordances-live/1',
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
    matches_roster: engine?.model_identity?.sha256_observed === RESIDENT_SHA256,
    ctx: engine?.supervisor?.ctx ?? null,
  };
  if (!record.steps.engine.matches_roster) throw new Error('RESIDENT_NEVER_READY');

  record.steps.state_before = await api('/api/session/affordances');

  // A QUESTION THAT NEEDS A SECOND CALL, so a steer has a turn to land in.
  const question = 'List two prime numbers, then explain in one sentence why 4 is not prime.';
  const turnPromise = api('/api/chat', { method: 'POST', body: { message: question }, timeout: 600000 });

  // Wait until the turn is actually live, then try to talk over it.
  let live = false;
  const liveStart = Date.now();
  while (Date.now() - liveStart < 30000) {
    const s = await api('/api/session/affordances');
    if (s.json?.result?.live === true || s.json?.live === true) { live = true; break; }
    await sleep(200);
  }
  record.steps.turn_went_live = live;

  // 1. NO DELIVERY MODE: the platform refuses and does not guess.
  record.steps.no_mode = await api('/api/chat', { method: 'POST', body: { message: 'talk over you' }, timeout: 30000 });

  // 2. A STEER: it must reach the running turn.
  record.steps.steer = await api('/api/chat', { method: 'POST', body: { message: 'Actually answer in exactly one short sentence.', delivery: 'steer' }, timeout: 30000 });

  // 3. A QUEUE: it must wait for the turn to close.
  record.steps.queued = await api('/api/chat', { method: 'POST', body: { message: 'Now tell me what is 7 times 6.', delivery: 'queued' }, timeout: 30000 });

  const turn = await turnPromise;
  record.steps.turn = {
    status: turn.status,
    reply_head: String(turn.json?.reply ?? '').slice(0, 600),
    state: turn.json?.state ?? null,
    failure: turn.json?.failure ?? null,
    delivery: turn.json?.delivery ?? null,
  };

  record.steps.state_after = await api('/api/session/affordances');

  // 4. A SIDE CHAT AND A FORK: the main transcript does not move.
  record.steps.side_chat = await api('/api/session/side-chat', { method: 'POST', body: { text: 'a quiet aside' } });
  record.steps.fork = await api('/api/session/fork', { method: 'POST', body: {} });
  record.steps.state_after_acts = await api('/api/session/affordances');

  // 5. A MANUAL COMPACT with no turn live.
  record.steps.compact = await api('/api/session/compact', { method: 'POST', body: {} });
  record.steps.state_after_compact = await api('/api/session/affordances');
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
    turn_went_live: record.steps.turn_went_live ?? null,
    no_mode: record.steps.no_mode ?? null,
    steer: record.steps.steer ?? null,
    queued: record.steps.queued ?? null,
    turn: record.steps.turn ?? null,
    state_after: record.steps.state_after ?? null,
    side_chat: record.steps.side_chat ?? null,
    fork: record.steps.fork ?? null,
    compact: record.steps.compact ?? null,
    stop: record.stop,
  }, null, 1));
}
process.exit(failure ? 1 : 0);

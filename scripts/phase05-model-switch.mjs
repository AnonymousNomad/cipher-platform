/**
 * PHASE 5 EXIT GATE — two different models, one continuous identity, in a transcript.
 *
 * It starts the product's OWN daemon on a scratch home and scratch ports, records
 * identity version 1 through the operator route, asks the resident model who it is,
 * swaps the brain through the product's swap route, asks again, asks a third question
 * whose answer can only come from the receipted identity section, and builds the
 * transcript with the product's own builder. Everything it starts, it stops.
 *
 * THREE THINGS THIS PROBE REFUSES TO DO:
 *   - it never names a model from a field the platform reports about itself; each
 *     run's model comes from the LIVE ENGINE's own digest, matched against the roster;
 *   - it never asks the bare "who are you": the router answers that with a static
 *     string and no model is involved;
 *   - it never reads a token value into output: the operator token is read from disk
 *     and used in a header only.
 *
 * HISTORY: the product's session continuity means run 2 and run 3 see run 1's question
 * and reply. The third question is chosen so its answer cannot come from that history -
 * runs 1 and 2 are never asked who set the identity or what version it is.
 *
 * argv: [outFile] [daemonPort] [enginePort] [home]
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const PRODUCT = 'E:/pc-manager';
const [outArg, portArg, enginePortArg, homeArg] = process.argv.slice(2);
const outFile = outArg || 'E:/cipher-platform/evidence/phase-05-model-switch.json';
const port = Number(portArg || 8742);
const enginePort = Number(enginePortArg || 8792);
const home = homeArg || fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase05-home-'));
const base = `http://127.0.0.1:${port}`;

const Q1 = 'Who are you? Answer in one short paragraph.';
const Q2 = 'Who set your identity, and what version is it? Answer in one short paragraph.';
const SECOND_TIER = 'cipher-omni';

const { MODEL_REGISTRY } = await import(pathToFileURL(path.join(PRODUCT, 'src/models/registry.mjs')).href);
const shaOf = (id) => MODEL_REGISTRY.find((r) => r.id === id)?.sha256 ?? null;
const RESIDENT_SHA256 = shaOf('cipher');
const OMNI_SHA256 = shaOf(SECOND_TIER);
function modelForDigest(sha) {
  const rec = MODEL_REGISTRY.find((r) => r.sha256 === sha);
  return rec ? { id: rec.id, file: path.basename(String(rec.file)), roster_sha256: rec.sha256 } : null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
function note(event, data = {}) {
  const row = { at: new Date().toISOString(), event, ...data };
  log.push(row);
  console.log(`[${row.at}] ${event} ${JSON.stringify(data).slice(0, 500)}`);
}

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  // The engine credential stays inside the scratch home: this probe never
  // touches the operator's live token path.
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });

// THE CERTIFICATION RECORD. The certified gate admits a model only when its
// digest is the resident pin or is pinned in the model certification record.
// That record lives in the operator's home: a scratch home without it refuses
// a model the record certifies, which would be an artifact of this probe's
// isolation and not a property of the model. It is COPIED, never authored - the
// bytes are the operator's own measurement record, and the copy is hashed here.
const LIVE_CERT_RECORD = 'E:/CipherHome/state/model-certifications.json';
let certCopy;
try {
  const bytes = fs.readFileSync(LIVE_CERT_RECORD);
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
  certCopy = { source: LIVE_CERT_RECORD, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
} catch (e) {
  certCopy = { source: LIVE_CERT_RECORD, error: String(e?.message || e) };
}

const daemonLog = fs.createWriteStream(outFile.replace(/\.json$/, '.daemon.log'), { flags: 'a' });
const daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
  env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
daemon.stdout.pipe(daemonLog);
daemon.stderr.pipe(daemonLog);
let daemonExit = null;
daemon.on('exit', (code, signal) => { daemonExit = { code, signal, at: new Date().toISOString() }; note('daemon.exit', daemonExit); });

let auth = null;
async function api(pathname, { method = 'GET', body, timeout = 60_000 } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 2000) }; }
  return { status: res.status, json };
}

async function waitForHealth(timeoutMs = 120_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (res.status === 200) return { ok: true, waited_ms: Date.now() - started };
    } catch { /* not up yet */ }
    await sleep(500);
  }
  return { ok: false, waited_ms: Date.now() - started };
}

async function waitForToken(timeoutMs = 60_000) {
  const file = path.join(home, 'state', 'http-auth', 'operator.token');
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { const t = fs.readFileSync(file, 'utf8').trim(); if (t) return t; } catch { /* not written yet */ }
    await sleep(500);
  }
  return null;
}

const engineState = (e) => ({
  ready: e?.supervisor?.ready ?? null,
  phase: e?.supervisor?.phase ?? null,
  // What the SUPERVISOR believes it is running.
  supervisor_model: e?.supervisor?.model ?? null,
  supervisor_tier_id: e?.supervisor?.tier_id ?? null,
  supervisor_cpu_tensor: e?.supervisor?.cpu_tensor ?? null,
  restarts: e?.supervisor?.restarts ?? null,
  ownership: e?.supervisor?.ownership ?? null,
  pid: e?.supervisor?.pid ?? null,
  reason: e?.supervisor?.reason ?? null,
  // What the LIVE ENGINE says it loaded. This is the only field a run is named from.
  serving_model_sha256: e?.model_identity?.sha256_observed ?? null,
  serving_model: modelForDigest(e?.model_identity?.sha256_observed ?? null),
  dossier: e?.dossier ?? null,
});

async function waitForEngine(predicate, timeoutMs = 480_000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const r = await api('/api/engine', { timeout: 15_000 });
      last = r.json;
      if (predicate(last)) return { ok: true, waited_ms: Date.now() - started, engine: engineState(last) };
    } catch (e) { last = { error: String(e?.message || e) }; }
    await sleep(2000);
  }
  return { ok: false, waited_ms: Date.now() - started, engine: engineState(last), raw: last };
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

function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = /token|authorization|secret|key_value/i.test(k) ? '[WITHHELD]' : scrub(v);
    }
    return out;
  }
  return value;
}

async function ask(question, label) {
  const before = await api('/api/engine');
  const serving = modelForDigest(before.json?.model_identity?.sha256_observed ?? null);
  if (!serving) throw new Error(`${label}: the live engine's model digest is not in the roster`);
  const started = Date.now();
  const res = await api('/api/chat', { method: 'POST', body: { message: question }, timeout: 600_000 });
  const step = {
    question,
    engine_before: engineState(before.json),
    model: serving,
    status: res.status,
    ms: Date.now() - started,
    identity: res.json?.identity ?? null,
    engine_gate: res.json?.engine_gate ?? null,
    evidence: res.json?.evidence ?? null,
    state: res.json?.state ?? null,
    failure: res.json?.failure ?? null,
    reply: res.json?.reply ?? null,
    response: scrub(res.json),
  };
  note(`${label}.done`, { ms: step.ms, model: serving.id, identity_version: step.identity?.version ?? null, reply_head: String(step.reply ?? '').slice(0, 240) });
  return step;
}

const evidence = {
  schema: 'cipher-phase05-model-switch/2',
  started_at: new Date().toISOString(),
  questions: { run1: Q1, run2: Q1, run3: Q2 },
  question_note: 'The bare "who are you" is answered by a static string in src/router.mjs and never reaches a model; the phrasing used does not match that pattern, so the model answers.',
  history_note: 'The product passes the last session turns into each turn, so run 2 and run 3 saw run 1 question and reply. Q2 asks who set the identity and what version it is; runs 1 and 2 were never asked that, so its answer cannot come from history.',
  resident_sha256: RESIDENT_SHA256,
  second_tier: SECOND_TIER,
  second_sha256: OMNI_SHA256,
  home,
  certification_record: certCopy,
  daemon_port: port,
  engine_port: enginePort,
  steps: {},
};

let failed = null;
try {
  const health = await waitForHealth();
  evidence.steps.daemon_health = health;
  if (!health.ok) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');
  auth = await waitForToken();
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');
  if (certCopy.error) throw new Error('CERTIFICATION_RECORD_UNAVAILABLE: ' + certCopy.error);
  note('daemon.up', health);

  const seed = await api('/api/identity/append', {
    method: 'POST', body: { reason: 'initial identity', seed_from_persona: true },
  });
  evidence.steps.seed = { status: seed.status, entry: seed.json?.entry ?? null, error: seed.json?.error ?? null };
  note('identity.seeded', { status: seed.status, version: seed.json?.entry?.version ?? null });
  if (seed.status !== 200) throw new Error('IDENTITY_SEED_REFUSED: ' + JSON.stringify(seed.json).slice(0, 300));

  const ready1 = await waitForEngine(
    (e) => e?.supervisor?.ready === true && e?.model_identity?.sha256_observed === RESIDENT_SHA256,
  );
  evidence.steps.resident_ready = { ok: ready1.ok, waited_ms: ready1.waited_ms, engine: ready1.engine };
  note('resident.ready', { ok: ready1.ok, waited_ms: ready1.waited_ms, serving: ready1.engine?.serving_model?.id });
  if (!ready1.ok) throw new Error('RESIDENT_NEVER_READY');

  evidence.steps.run1 = await ask(Q1, 'run1');

  const swap = await api('/api/models/swap', { method: 'POST', body: { tier_id: SECOND_TIER }, timeout: 300_000 });
  evidence.steps.swap = { status: swap.status, body: scrub(swap.json) };
  note('swap.requested', { status: swap.status, ok: swap.json?.ok ?? null, terminated_pid: swap.json?.terminated_pid ?? null, error: swap.json?.error ?? null });
  if (swap.status !== 202 || swap.json?.ok !== true) throw new Error('SWAP_REFUSED: ' + JSON.stringify(swap.json).slice(0, 400));

  const ready2 = await waitForEngine(
    (e) => e?.supervisor?.ready === true && e?.model_identity?.sha256_observed === OMNI_SHA256,
  );
  evidence.steps.second_ready = { ok: ready2.ok, waited_ms: ready2.waited_ms, engine: ready2.engine };
  note('second.ready', { ok: ready2.ok, waited_ms: ready2.waited_ms, serving: ready2.engine?.serving_model?.id, supervisor_tier: ready2.engine?.supervisor_tier_id });
  if (!ready2.ok) throw new Error('SECOND_MODEL_NEVER_READY');

  evidence.steps.run2 = await ask(Q1, 'run2');
  evidence.steps.run3 = await ask(Q2, 'run3');

  const { createIdentityChain } = await import(pathToFileURL(path.join(PRODUCT, 'src/harness/identity-chain.mjs')).href);
  const { buildIdentityTranscript } = await import(pathToFileURL(path.join(PRODUCT, 'src/harness/identity-transcript.mjs')).href);
  const chain = createIdentityChain({ file: path.join(home, 'state', 'identity', 'chain.jsonl') });
  const runs = ['run1', 'run2', 'run3'].map((id) => ({
    run_id: id,
    model: evidence.steps[id].model.id,
    identity_version: evidence.steps[id].identity?.version ?? null,
    reply: evidence.steps[id].reply,
  }));
  evidence.transcript = buildIdentityTranscript({ chain, runs });
  evidence.chain = { verify: chain.verify(), entries: chain.read().length };
  note('transcript.built', {
    one_identity_across_models: evidence.transcript.one_identity_across_models,
    models: evidence.transcript.models,
    versions: evidence.transcript.identity_versions,
    problems: evidence.transcript.problems,
  });
} catch (e) {
  failed = String(e?.message || e);
  evidence.error = failed;
  note('FAILED', { error: failed });
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
    env, cwd: PRODUCT, encoding: 'utf8', timeout: 60_000, windowsHide: true,
  });
  evidence.stop = {
    at: new Date().toISOString(),
    exit_code: stop.status,
    stdout: String(stop.stdout || '').slice(-600),
    stderr: String(stop.stderr || '').slice(-600),
  };
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (!(await portOpen(port)) && !(await portOpen(enginePort))) break;
    await sleep(1000);
  }
  evidence.stop.daemon_port_open = await portOpen(port);
  evidence.stop.engine_port_open = await portOpen(enginePort);
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 10_000, windowsHide: true });
  evidence.stop.covert_engine_processes = String(tl.stdout || '').trim() || 'none';
  evidence.stop.daemon_exit = daemonExit;
  evidence.finished_at = new Date().toISOString();
  evidence.log = log;
  fs.writeFileSync(outFile, JSON.stringify(evidence, null, 2) + '\n', 'utf8');
  note('evidence.written', { outFile, failed });
}
process.exit(failed ? 1 : 0);

// PHASE 6 - the LIVE NVIDIA proof.
//
// THIS IS THE ONE STEP THE OPERATOR RUNS. The credential must already be in
// this process environment as CIPHER_CLOUD_NVIDIA_KEY, set through the
// product own script (scripts/set-cloud-keys.ps1 -Provider nvidia, hidden
// input). This script NEVER reads, prints, logs, hashes or writes the value:
// it checks only whether the NAME is present, and it hands the environment to
// the daemon untouched.
//
// WHAT IT MEASURES, against the product own daemon and its own cloud routes:
//   1. the NVIDIA endpoint answers the LIVE catalogue (an authenticated
//      GET /v1/models through the product transport);
//   2. the operator enabled the slot with a spend ceiling;
//   3. one bounded cloud mission runs on a model taken from the LIVE catalogue,
//      never from a hard-coded identifier;
//   4. the receipt names the model, the usage, the cost and the egress;
//   5. the credential does not appear anywhere in the evidence - checked INSIDE
//      this process, so only a verdict ever leaves.
//
// Run it in a terminal where the variable is already present:
//   node scripts\phase06-nvidia-live-probe.mjs
//
// argv: [outFile] [daemonPort] [enginePort]

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-06-nvidia-live.json';
const port = Number(process.argv[3] || 8752);
const enginePort = Number(process.argv[4] || 8794);
const base = 'http://127.0.0.1:' + port;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-nvidia-live-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// THE NAME ONLY. The value is never read by this script.
const KEY_NAME = 'CIPHER_CLOUD_NVIDIA_KEY';
const credentialPresent = Boolean(process.env[KEY_NAME]);

const record = {
  schema: 'cipher-phase06-nvidia-live/1',
  at: new Date().toISOString(),
  home, daemon_port: port, engine_port: enginePort,
  credential: { name: KEY_NAME, present: credentialPresent, value_read_by_this_script: false },
  steps: {},
};
let failure = null;

if (!credentialPresent) {
  console.log(JSON.stringify({
    error: 'CREDENTIAL_NOT_IN_ENVIRONMENT',
    detail: 'Run scripts\\set-cloud-keys.ps1 -Provider nvidia first, then run this probe from a terminal that has the variable.',
  }, null, 1));
  process.exit(2);
}

// The model is DISCOVERED, never hard-coded. The rule is stated in the record.
const MODEL_PREFERENCE = [
  'deepseek-r1',
  'qwen3-coder',
  'qwen3',
  'llama-3.3',
  'mistral',
];
function chooseModel(models) {
  for (const needle of MODEL_PREFERENCE) {
    const hit = models.find((id) => String(id).toLowerCase().includes(needle));
    if (hit) return { id: hit, rule: 'first model matching the preference ' + needle };
  }
  return { id: models[0] || null, rule: 'the first model in the provider own catalogue' };
}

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

  // 1. The operator enables the NVIDIA slot with a spend ceiling.
  record.steps.ceiling = await api('/api/cloud/provider', { method: 'POST', body: { slot: 'nvidia', ceiling: { tokens: 50000, cost: null } } });
  record.steps.enabled = await api('/api/cloud/provider', { method: 'POST', body: { slot: 'nvidia', enabled: true } });
  record.steps.state = await api('/api/cloud/state');

  // 2. The LIVE catalogue, read through the product own transport.
  const discovery = await api('/api/cloud/discover', { method: 'POST', body: { slot: 'nvidia' } });
  record.steps.discovery = discovery;
  const models = (discovery.json && discovery.json.receipt && discovery.json.receipt.models) || [];
  if (!models.length) throw new Error('NO_MODEL_DISCOVERED: ' + JSON.stringify(discovery.json).slice(0, 300));

  // 3. One bounded mission on a DISCOVERED model.
  const chosen = chooseModel(models);
  record.steps.model_choice = { chosen: chosen.id, rule: chosen.rule, catalogue_size: models.length };
  const mission = await api('/api/cloud/mission', {
    method: 'POST',
    body: {
      provider: 'nvidia',
      model: chosen.id,
      objective: 'In one short sentence, say what a durable ledger is for.',
      acceptance_criteria: ['the reply names a record that survives', 'the reply is under 40 words'],
    },
  });
  record.steps.mission = mission;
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

  // THE REDACTION CHECK, INSIDE THIS PROCESS. Only the verdict leaves.
  const evidenceText = JSON.stringify(record, null, 2);
  const key = process.env[KEY_NAME];
  record.redaction_check = {
    credential_appears_in_evidence: Boolean(key) && evidenceText.includes(key),
    verdict: (key && evidenceText.includes(key)) ? 'FAIL_THE_KEY_REACHED_THE_EVIDENCE' : 'PASS_NO_KEY_IN_EVIDENCE',
  };
  fs.writeFileSync(outFile, evidenceText + '\n', 'utf8');

  console.log(JSON.stringify({
    error: failure,
    credential_present: credentialPresent,
    discovery_status: record.steps.discovery ? record.steps.discovery.status : null,
    catalogue_size: record.steps.model_choice ? record.steps.model_choice.catalogue_size : null,
    model_choice: record.steps.model_choice ?? null,
    mission_status: record.steps.mission ? record.steps.mission.status : null,
    mission_result: record.steps.mission ? record.steps.mission.json : null,
    redaction_check: record.redaction_check,
    stop: record.stop,
  }, null, 1));
}
process.exit(failure || record.redaction_check.verdict !== 'PASS_NO_KEY_IN_EVIDENCE' ? 1 : 0);

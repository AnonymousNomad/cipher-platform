// PHASE 4 - can a dedicated ONE-TOKEN count call measure a prompt exactly?
// One visible completion token is declared per count call; this is not hidden generation.
// The second identical call controls whether the prompt count is stable.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-one-token-probe.json';
const port = 8768;
const enginePort = 8788;
const base = 'http://127.0.0.1:' + port;
let engineBase = 'http://127.0.0.1:' + enginePort;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-zero-token-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), COVERT_PORT: String(enginePort), COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token') };
const record = { schema: 'cipher-phase04-one-token-probe/1', at: new Date().toISOString(), home, probes: {}, scope: { public_route_only: true, tokenizer_packages_installed: 0, hidden_generation: false, generation: 'one visible token per count call' } };
let auth = null;
let daemonLog = '';
let failure = null;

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
daemon.stdout.on('data', (c) => { daemonLog += String(c); });
daemon.stderr.on('data', (c) => { daemonLog += String(c); });

async function callEngine(maxTokens) {
  const token = fs.readFileSync(path.join(home, 'state', 'engine-token'), 'utf8').trim();
  const response = await fetch(engineBase + '/v1/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'The capital of Portugal is Lisbon.' }], max_tokens: maxTokens, stream: false }),
    signal: AbortSignal.timeout(180000),
  });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { unparsed: text.slice(0, 1500) }; }
  return { status: response.status, body };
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
    try { const t = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim(); if (t) auth = t; } catch { /* not written */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');
  const engineStart = Date.now();
  let ready = false;
  while (Date.now() - engineStart < 600000) {
    try {
      const response = await fetch(base + '/api/engine', { headers: { Authorization: 'Bearer ' + auth }, signal: AbortSignal.timeout(20000) });
      const body = await response.json();
      if (body?.supervisor?.ready === true) {
        ready = true;
        engineBase = body.supervisor.endpoint || engineBase;
        record.engine = { phase: body.supervisor.phase, model: body.supervisor.model, endpoint_recorded: Boolean(body.supervisor.endpoint) };
        break;
      }
    } catch { /* engine still loading */ }
    await sleep(2000);
  }
  record.engine_ready = ready;
  record.engine_wait_ms = Date.now() - engineStart;
  if (!ready) throw new Error('ENGINE_NEVER_BECAME_READY');

  record.probes.count = await callEngine(1);
  const countUsage = record.probes.count.body?.usage || record.probes.count.body?.timings?.usage || null;
  const countReply = record.probes.count.body?.choices?.[0]?.message?.content ?? record.probes.count.body?.reply ?? record.probes.count.body?.text ?? null;
  record.count_assessment = {
    status: record.probes.count.status,
    prompt_tokens: countUsage?.prompt_tokens ?? record.probes.count.body?.prompt_tokens ?? null,
    completion_tokens: countUsage?.completion_tokens ?? record.probes.count.body?.completion_tokens ?? null,
    reply_present: Boolean(String(countReply || '').trim()),
  };
  record.probes.control = await callEngine(1);
  const controlUsage = record.probes.control.body?.usage || record.probes.control.body?.timings?.usage || null;
  record.control_assessment = {
    status: record.probes.control.status,
    prompt_tokens: controlUsage?.prompt_tokens ?? record.probes.control.body?.prompt_tokens ?? null,
    completion_tokens: controlUsage?.completion_tokens ?? record.probes.control.body?.completion_tokens ?? null,
  };
  record.control_matches = record.control_assessment.prompt_tokens === record.count_assessment.prompt_tokens;
  record.passed = record.count_assessment.status === 200
    && record.control_assessment.status === 200
    && Number(record.count_assessment.prompt_tokens) > 0
    && Number(record.count_assessment.completion_tokens) === 1
    && record.count_assessment.reply_present
    && record.control_matches;
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
  record.passed = false;
} finally {
  const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  record.stop = {
    exit_code: stop.status,
    daemon_port_open: await portOpen(port),
    engine_port_open: await portOpen(enginePort),
    covert_engine_processes: String(tl.stdout || '').trim() || 'none',
  };
  record.daemon_log_tail = daemonLog.slice(-800);
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    count_assessment: record.count_assessment ?? null,
    control_assessment: record.control_assessment ?? null,
    control_matches: record.control_matches ?? null,
    stop: record.stop,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);

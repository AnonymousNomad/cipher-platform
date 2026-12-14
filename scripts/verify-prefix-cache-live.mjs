import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { registryEntry } from '../src/models/registry.mjs';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const CACHE_MISSION = 'prefix-cache-measurement-20261128';
const MODEL = 'E:/models/lfm2-2.6b-distill/LFM-2.6B-Claude4.8-GPT-5.6-Sol-Grok-4.6_Fable5-Distilled.i1-Q4_K_M.gguf';
const TOKENIZER = 'E:/models/lfm2-2.6b-distill/tokenizer.json';
const DLL_DIR = 'E:/covert-engine/build/llama-cpu/bin/Release';
const PAD = Array.from({ length: 1200 }, (_, i) => `token${i}`).join(' ');
const SYSTEM = `You are a cache measurement probe. Answer with one word.\n\nContext:\n${PAD}\n\nQuestion: what is 2 + 2? Answer with the number only.`;
const MESSAGES = [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: 'what is 2 + 2?' },
];

export function assertCacheLease(lease, { now = new Date() } = {}) {
  const fail = (code) => { throw new Error(code); };
  if (lease?.granted !== true || typeof lease?.lease_id !== 'string' || !lease.lease_id) fail('CACHE_LEASE_REQUIRED');
  if (lease.project !== 'pc-manager' || lease.resource_class !== 'MODEL') fail('CACHE_LEASE_SCOPE');
  if (lease.mission_id !== CACHE_MISSION) fail('CACHE_LEASE_MISSION');
  const raw = lease.raw?.lease;
  if (lease.raw?.granted !== true || raw?.lease_id !== lease.lease_id) fail('CACHE_LEASE_ENVELOPE');
  if (raw.worker_id !== 'minimax' || raw.project !== lease.project
    || raw.resource_class !== lease.resource_class || raw.mission_id !== lease.mission_id) fail('CACHE_LEASE_SCOPE');
  if (raw.status !== 'ACTIVE' || raw.released_at !== null) fail('CACHE_LEASE_NOT_ACTIVE');
  const expires = Date.parse(raw.expires_at);
  if (!Number.isFinite(expires)) fail('CACHE_LEASE_EXPIRY_UNKNOWN');
  if (expires <= now.getTime()) fail('CACHE_LEASE_EXPIRED');
  return lease;
}

export function smallArtifactIdentity(file) {
  const resolved = path.resolve(file);
  const bytes = fs.readFileSync(resolved);
  return {
    path: resolved,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  };
}

export function buildChatBody(messages) {
  return { messages, max_tokens: 8 };
}

export function summarizeTurn({ label, status, wall_ms, json, requestBody = null }) {
  const usage = json?.usage || {};
  const state = json?.engine?.state || json?.state || {};
  const timings = json?.timings || {};
  const reply = json?.choices?.[0]?.message?.content ?? json?.reply ?? json?.text ?? '';
  return {
    label,
    http: status,
    wall_ms,
    prompt_tokens: usage.prompt_tokens ?? null,
    completion_tokens: usage.completion_tokens ?? null,
    reused_tokens: state.reused_tokens ?? null,
    enabled: state.enabled ?? null,
    lookup: state.lookup ?? null,
    path: state.path ?? null,
    cache_mode: state.cache_mode ?? null,
    save: state.save ?? null,
    state_digest: state.state_digest ?? null,
    state_bytes: state.state_bytes ?? null,
    ttft_ms: timings.ttft_ms ?? null,
    prompt_ms: timings.prompt_ms ?? null,
    decode_ms: timings.decode_ms ?? null,
    reply: String(reply).slice(0, 80),
    request: requestBody,
    response: json ?? null,
  };
}

export function analyzeBuild(turns) {
  const first = turns.find((turn) => turn.label === 'turn1') || {};
  const second = turns.find((turn) => turn.label === 'turn2') || {};
  const appended = turns.find((turn) => turn.label === 'turn3-appended') || {};
  const identical = typeof second.reused_tokens === 'number' && Number.isFinite(second.reused_tokens) ? second.reused_tokens : null;
  const growing = typeof appended.reused_tokens === 'number' && Number.isFinite(appended.reused_tokens) ? appended.reused_tokens : null;
  const prompt = Number(second.prompt_tokens || 0);
  const growingPrompt = Number(appended.prompt_tokens || 0);
  let conclusion = 'NO_REUSE_OBSERVED';
  if (identical === null || growing === null) conclusion = 'REUSE_NOT_REPORTED';
  else if (growing > 0) conclusion = 'PREFIX_REUSE_CONFIRMED';
  else if (identical > 0) conclusion = 'WHOLE_PROMPT_IDENTITY_CONFIRMED';
  return {
    identical_reused_tokens: identical,
    growing_reused_tokens: growing,
    identical_hit_rate_pct: identical !== null && prompt > 0 ? Number((identical / prompt * 100).toFixed(1)) : null,
    growing_hit_rate_pct: growing !== null && growingPrompt > 0 ? Number((growing / growingPrompt * 100).toFixed(1)) : null,
    identical_speedup_x: Number(first.wall_ms) > 0 && Number(second.wall_ms) > 0
      ? Number((Number(first.wall_ms) / Number(second.wall_ms)).toFixed(2))
      : null,
    conclusion,
  };
}

export function rescoreMeasurementReport(report) {
  return {
    ...report,
    runs: (report.runs || []).map((run) => {
      const turns = (run.turns || []).map((turn) => summarizeTurn({
        label: turn.label,
        status: turn.http,
        wall_ms: turn.wall_ms,
        json: turn.response,
        requestBody: turn.request,
      }));
      return { ...run, turns, analysis: analyzeBuild(turns) };
    }),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(port, pathname, { token, method = 'GET', body = null, timeoutMs = 10000 } = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* retained as text */ }
  return { status: response.status, json, text };
}

async function waitReady(spec, child, token) {
  const started = Date.now();
  while (Date.now() - started < 360000) {
    if (child.exitCode !== null || child.signalCode) {
      throw new Error(`${spec.label} exited before READY (code=${child.exitCode}, signal=${child.signalCode})`);
    }
    try {
      const response = await request(spec.port, '/v1/models', { token, timeoutMs: 5000 });
      const loaded = response.json?.loaded;
      if (response.status === 200 && loaded && String(loaded.file_name || '').toLowerCase() === path.basename(MODEL).toLowerCase()) {
        return loaded;
      }
    } catch { /* not ready yet */ }
    await sleep(2000);
  }
  throw new Error(`${spec.label} did not reach READY within 360s`);
}

async function stopEngine(spec, child, token) {
  if (!child) return { port_closed: true, forced: false };
  let forced = false;
  try { await request(spec.port, '/shutdown', { token, method: 'POST', body: {}, timeoutMs: 5000 }); } catch { /* process may already be gone */ }
  if (child.exitCode === null && !child.signalCode) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    const deadline = sleep(10000).then(() => false);
    const clean = await Promise.race([exited.then(() => true), deadline]);
    if (!clean) {
      forced = true;
      spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 15000 });
      await Promise.race([exited.catch(() => false), sleep(5000).then(() => false)]);
    }
  }
  let closed = false;
  for (let i = 0; i < 20; i += 1) {
    try {
      await request(spec.port, '/v1/system', { token, timeoutMs: 1000 });
    } catch {
      closed = true;
      break;
    }
    await sleep(250);
  }
  return { port_closed: closed, forced };
}

async function startEngine(spec, root, owner = {}) {
  fs.mkdirSync(root, { recursive: true });
  const tokenFile = path.join(root, `${spec.label}.token`);
  const token = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(tokenFile, token, { mode: 0o600 });
  const args = [
    'serve', '--bind', '127.0.0.1', '--port', String(spec.port),
    '--model', MODEL, '--ctx', '4096', '--threads', '8', '--device', 'cpu', '--token-file', tokenFile,
  ];
  if (spec.kind === 'r7') args.push('--llama-dll', 'E:/covert-engine-r7/llama.dll');
  if (spec.kind === 'thinking') {
    args.push('--tokenizer', TOKENIZER, '--state-store', path.join(root, 'state'), '--state-min-prompt-tokens', '64', '--load-timeout-ms', '300000');
  }
  const logFile = path.join(root, `${spec.label}.log`);
  const log = fs.createWriteStream(logFile, { flags: 'a' });
  const child = spawn(spec.exe, args, {
    cwd: path.dirname(spec.exe),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PATH: `${DLL_DIR};${process.env.PATH || ''}` },
  });
  child.stdout.on('data', (chunk) => log.write(chunk));
  child.stderr.on('data', (chunk) => log.write(chunk));
  Object.assign(owner, { child, token, logFile });
  await waitReady(spec, child, token);
  return owner;
}

async function chat(port, token, body) {
  const started = Date.now();
  const response = await request(port, '/v1/chat', {
    token,
    method: 'POST',
    body,
    timeoutMs: 240000,
  });
  return { status: response.status, wall_ms: Date.now() - started, json: response.json };
}

export async function runBuild(spec, root, runtime = {}) {
  const start = runtime.start || startEngine;
  const converse = runtime.converse || chat;
  const stop = runtime.stop || stopEngine;
  const engine = {};
  const turns = [];
  let cleanup = { port_closed: true, forced: false };
  let result;
  try {
    await start(spec, root, engine);
    for (const [label, messages] of [
      ['turn1', MESSAGES],
      ['turn2', MESSAGES],
      ['turn3-appended', [...MESSAGES, { role: 'assistant', content: '4' }, { role: 'user', content: 'and what is 3 + 3?' }]],
    ]) {
      const body = buildChatBody(messages);
      const result = await converse(spec.port, engine.token, body);
      if (result.status !== 200) throw new Error(`${spec.label} ${label} returned HTTP ${result.status}: ${String(result.text || '').slice(0, 300)}`);
      turns.push(summarizeTurn({ label, ...result, requestBody: body }));
    }
    result = { ...spec, turns, analysis: analyzeBuild(turns) };
  } catch (error) {
    result = { ...spec, turns, error: String(error?.stack || error?.message || error), analysis: null };
  } finally {
    if (engine.child) {
      try {
        cleanup = await stop(spec, engine.child, engine.token);
      } catch (error) {
        cleanup = { port_closed: false, forced: false, error: String(error?.stack || error?.message || error) };
      }
    }
  }
  if (cleanup.port_closed !== true && !result.error) {
    result.error = `${spec.label} cleanup did not close port ${spec.port}`;
    result.analysis = null;
  }
  return { ...result, cleanup };
}

function logTail(file) {
  try { return fs.readFileSync(file, 'utf8').slice(-5000); } catch { return null; }
}

async function main() {
  const leaseFile = process.argv[2];
  if (!leaseFile) throw new Error('usage: node scripts/verify-prefix-cache-live.mjs <granted-lease.json>');
  const lease = assertCacheLease(JSON.parse(fs.readFileSync(leaseFile, 'utf8')));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const root = process.env.CIPHER_CACHE_SCRATCH || `L:/CipherScratch/prefix-cache-${stamp}`;
  const modelReceipt = registryEntry('cipher-forge-distill');
  const modelBytes = fs.existsSync(MODEL) ? fs.statSync(MODEL).size : null;
  const codeIdentity = {
    harness: smallArtifactIdentity(fileURLToPath(import.meta.url)),
    tests: smallArtifactIdentity(path.join(REPO, 'tests', 'prefix-cache-probe.test.mjs')),
  };
  const runs = [];
  let failure = null;
  try {
    runs.push(await runBuild({
      label: 'r7-disabled-control', kind: 'r7', exe: 'E:/covert-engine-r7/covert-engine.exe', port: 8798,
      binary_identity: smallArtifactIdentity('E:/covert-engine-r7/covert-engine.exe'),
    }, path.join(root, 'r7')));
    runs.push(await runBuild({
      label: 'thinking-state-store', kind: 'thinking', exe: 'E:/covert-engine-thinking-20261103/target/debug/covert-engine.exe', port: 8797,
      binary_identity: smallArtifactIdentity('E:/covert-engine-thinking-20261103/target/debug/covert-engine.exe'),
    }, path.join(root, 'thinking')));
  } catch (error) {
    failure = String(error?.stack || error?.message || error);
  }
  failure = failure || runs.find((run) => run.error)?.error || null;
  const report = {
    schema: 'cipher-prefix-cache-measurement/1',
    at: new Date().toISOString(),
    verdict: failure ? 'FAIL_CACHE_MEASUREMENT' : 'PASS_CACHE_MEASUREMENT',
    failure,
    lease_id: lease.lease_id,
    mission_id: lease.mission_id,
    model: MODEL,
    model_identity: {
      ...modelReceipt,
      bytes_on_disk: modelBytes,
      size_matches_receipt: modelBytes === modelReceipt?.bytes,
      digest_state: 'RECEIPT_SHA256_NOT_REFRESHED_ON_DEGRADED_E_VOLUME',
    },
    code_identity: codeIdentity,
    placement: 'CPU, ctx 4096, threads 8',
    scratch: root,
    runs,
    cleanup: runs.map((run) => ({ label: run.label, port: run.port, ...run.cleanup })),
  };
  const output = path.join(REPO, 'artifacts', `prefix-cache-measurement-${stamp}.json`);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ verdict: report.verdict, output, analyses: runs.map((run) => run.analysis), cleanup: report.cleanup }, null, 2));
  if (failure) {
    const tail = runs.length ? logTail(path.join(root, 'r7', 'r7-disabled-control.log')) : null;
    if (tail) console.error(tail);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await main();
}

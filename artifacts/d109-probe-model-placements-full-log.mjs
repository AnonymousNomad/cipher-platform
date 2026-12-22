// MODEL PLACEMENT PROBE - one model, one placement, two real answers, measured.
//
// WHAT THIS MEASURES
//   For every placement in the series: whether the certified engine loads that
//   model at all, how long the load takes, what the host and the card look like
//   while it runs, and what a real answer costs in tokens per second.
// WHY IT EXISTS
//   A lineup cannot be designed from file sizes. A 5.67 GB model either fits
//   beside the resident or it does not, and only a load proves which.
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted, restarted, read or
//   written. Every probe runs in one scratch home on L: with its own engine
//   token and its own port, and NO HTTP REQUEST IS MADE until the probe has
//   proven that its own port is listening and is owned by its own child
//   process. The engine token is never read here: the product's own
//   ensureEngineToken() provisions it and the product's own client presents it.
//
// The probes run one at a time. Two engines at once would compete for the same
// card and the same RAM, and the measurement would describe the contention
// instead of the placement.

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const RUN_STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'placement-series-' + RUN_STAMP);
const TOKEN_FILE = path.join(HOME, 'state', 'engine-token');
const ENGINE_EXE = 'E:\\covert-engine-r7\\covert-engine.exe';
const ENGINE_DLL = 'E:\\covert-engine-r7\\llama.dll';
const NVIDIA_SMI = 'C:\\Windows\\System32\\nvidia-smi.exe';
const ENGINE_PORT = Number(process.env.PROBE_ENGINE_PORT || 8791);

// CIPHER_HOME MUST be scratch before any src import (master handoff item 9).
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_PORT = String(ENGINE_PORT);
process.env.COVERT_TOKEN_FILE = TOKEN_FILE;

const MIN_FREE_RAM_GB = Number(process.env.PROBE_MIN_FREE_RAM_GB || 2.5);
const STOP_BELOW_FREE_RAM_GB = Number(process.env.PROBE_STOP_BELOW_FREE_RAM_GB || 3.0);
const READY_TIMEOUT_MS = Number(process.env.PROBE_READY_TIMEOUT_MS || 420000);
const CHAT_TIMEOUT_MS = Number(process.env.PROBE_CHAT_TIMEOUT_MS || 300000);

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });

// The series is ordered from the safest placement to the most demanding one, so
// a machine that cannot hold the last entry still produces every earlier
// measurement. Each entry states the ROLE it is being measured for.
const DEFAULT_SERIES = [
  {
    label: 'omni-cpu',
    role: 'everyday assistant and router, CPU seat',
    registry_id: 'cipher-omni',
    model: 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf',
    ngl: 0, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: '', no_swa_full: false,
  },
  {
    label: 'omni-gpu',
    role: 'everyday assistant and router, GPU seat',
    registry_id: 'cipher-omni',
    model: 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf',
    ngl: 99, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: '', no_swa_full: false,
  },
  {
    label: 'distill-cpu',
    role: 'background sidecar for completion and extraction, CPU seat',
    registry_id: 'cipher-forge-distill',
    model: 'E:/models/lfm2-2.6b-distill/LFM-2.6B-Claude4.8-GPT-5.6-Sol-Grok-4.6_Fable5-Distilled.i1-Q4_K_M.gguf',
    ngl: 0, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: '', no_swa_full: false,
  },
  {
    label: 'coder-gpu',
    role: 'coding seat, GPU only',
    registry_id: 'qwen25-coder-3b',
    model: 'E:/models/qwen25-coder-3b/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf',
    ngl: 99, ctx: 2048, threads: 8, batch: 256, ubatch: 128, cpu_tensor: '', no_swa_full: false,
  },
  {
    label: 'coder-hybrid',
    role: 'coding seat, split GPU and CPU',
    registry_id: 'qwen25-coder-3b',
    model: 'E:/models/qwen25-coder-3b/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf',
    ngl: 24, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: '', no_swa_full: false,
  },
  {
    label: 'forge-hybrid',
    role: 'planning and second opinion, split GPU and CPU',
    registry_id: 'cipher-forge',
    model: 'E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf',
    ngl: 16, ctx: 4096, threads: 8, batch: 256, ubatch: 128, cpu_tensor: '', no_swa_full: false,
  },
  {
    label: 'deep-hybrid',
    role: 'research and long reasoning, split GPU and CPU',
    registry_id: 'cipher-deep',
    model: 'E:/models/gemma4-12b/gemma4-v2-Q3_K_M.gguf',
    ngl: 10, ctx: 2048, threads: 8, batch: 256, ubatch: 128, cpu_tensor: 'token_embd.weight', no_swa_full: true,
  },
];

// One prompt pair for every model, so the numbers are comparable. The CODE
// prompt is the same one the R7 certification used as its correctness
// spotcheck, which makes the answer directly comparable to the resident's.
const SYSTEM_PROMPT = 'You are a precise assistant. Answer directly.';
const TURNS = [
  { id: 'FACT', prompt: 'What is the capital of France? Answer in one word.', max_tokens: 24 },
  {
    id: 'CODE',
    prompt: 'Write a Godot 4 GDScript enemy spawner that uses a Timer, a typed array, removes enemies on death and enforces a wave budget. Reply with code only.',
    max_tokens: 220,
  },
];

const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function ram() {
  return {
    total_gb: Number((os.totalmem() / 1073741824).toFixed(2)),
    free_gb: Number((os.freemem() / 1073741824).toFixed(2)),
  };
}

function vram() {
  try {
    const out = execFileSync(
      NVIDIA_SMI,
      ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', timeout: 8000, windowsHide: true },
    );
    const parts = String(out).trim().split(',').map((piece) => Number(String(piece).trim()));
    return { used_mib: parts[0] ?? null, total_mib: parts[1] ?? null, util_pct: parts[2] ?? null };
  } catch (error) {
    return { error: String(error && error.message ? error.message : error) };
  }
}

const portAccepts = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port: Number(port) });
  const done = (value) => { try { socket.destroy(); } catch { /* already gone */ } resolve(value); };
  socket.setTimeout(1500);
  socket.on('connect', () => done(true));
  socket.on('error', () => done(false));
  socket.on('timeout', () => done(false));
});

function portOwner(port) {
  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', '(Get-NetTCPConnection -LocalPort ' + Number(port) + ' -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess)'],
      { encoding: 'utf8', timeout: 20000, windowsHide: true },
    );
    const value = Number(String(out).trim());
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

// Digest fields are evidence, not secrets, so they are lifted out BEFORE the
// generic 64-hex redaction runs. Everything else is redacted.
function extractDigests(node, found = {}, prefix = '') {
  if (!node || typeof node !== 'object') return found;
  for (const [key, value] of Object.entries(node)) {
    const where = prefix ? prefix + '.' + key : key;
    if (typeof value === 'string' && /^[0-9a-fA-F]{64}$/.test(value) && /(sha|digest|hash)/i.test(key)) {
      found[where] = value;
    } else if (value && typeof value === 'object') {
      extractDigests(value, found, where);
    }
  }
  return found;
}

const { ensureEngineToken } = await import('../src/engine/supervisor.mjs');
const { health, chatB5 } = await import('../src/engine/covert-client.mjs');
const { registryEntry } = await import('../src/models/registry.mjs');

async function probe(entry) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(REPO, 'artifacts', 'placement-' + entry.label + '-' + stamp);
  fs.mkdirSync(outDir, { recursive: true });

  const result = {
    schema: 'cipher-placement-probe/1',
    label: entry.label,
    role: entry.role,
    at: new Date().toISOString(),
    model: entry.model,
    model_bytes: (() => { try { return fs.statSync(entry.model).size; } catch { return null; } })(),
    placement: {
      n_gpu_layers: entry.ngl,
      ctx: entry.ctx,
      threads: entry.threads,
      batch: entry.batch,
      ubatch: entry.ubatch,
      cpu_tensor: entry.cpu_tensor || null,
      no_swa_full: Boolean(entry.no_swa_full),
      device: 'vulkan',
    },
    port: ENGINE_PORT,
    argv: null,
    pid: null,
    ready: false,
    ready_after_ms: null,
    load_ms_reported: null,
    engine_system: null,
    digests: null,
    identity: null,
    tail: [],
    full_log: path.join(outDir, 'engine-raw.log'),
    turns: [],
    host_before: null,
    host_at_ready: null,
    host_after: null,
    port_owner_is_child: null,
    port_closed_after: null,
    failure: null,
    verdict: null,
  };

  result.host_before = { ram: ram(), vram: vram(), cpus: os.cpus().length };

  if (result.host_before.ram.free_gb < MIN_FREE_RAM_GB) {
    result.failure = 'INSUFFICIENT_FREE_RAM free_gb=' + result.host_before.ram.free_gb + ' required=' + MIN_FREE_RAM_GB;
    result.verdict = 'SKIPPED_INSUFFICIENT_FREE_RAM';
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(result, null, 2), 'utf8');
    return result;
  }

  if (await portAccepts(ENGINE_PORT)) {
    result.failure = 'PROBE_PORT_ALREADY_LISTENING port=' + ENGINE_PORT;
    result.verdict = 'SKIPPED_PORT_BUSY';
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(result, null, 2), 'utf8');
    return result;
  }

  // A series entry may override the system message and the turn list, so one
  // instrument can measure a placement AND diagnose a model behaviour without
  // a second script. system: null means NO system message at all.
  const systemPrompt = entry.system === undefined ? SYSTEM_PROMPT : entry.system;
  const turns = Array.isArray(entry.turns) && entry.turns.length > 0 ? entry.turns : TURNS;

  let child = null;
  const tail = [];
  const fullLog = fs.createWriteStream(path.join(outDir, 'engine-raw.log'), { flags: 'w' });
  const push = (chunk) => { const text = redact(String(chunk)); fullLog.write(text); tail.push(text); if (tail.length > 60) tail.shift(); };

  try {
    const token = ensureEngineToken();
    if (!token.ok) throw new Error('ENGINE_TOKEN_UNAVAILABLE ' + token.reason);

    const argv = [
      'serve', '--bind', '127.0.0.1', '--port', String(ENGINE_PORT), '--model', entry.model,
      '--ctx', String(entry.ctx), '--threads', String(entry.threads),
      '--batch', String(entry.batch), '--ubatch', String(entry.ubatch),
      '--device', 'vulkan', '--n-gpu-layers', String(entry.ngl),
    ];
    if (entry.cpu_tensor) argv.push('--cpu-tensor', entry.cpu_tensor);
    if (entry.no_swa_full) argv.push('--no-swa-full');
    argv.push('--token-file', TOKEN_FILE, '--llama-dll', ENGINE_DLL);
    result.argv = argv;

    const startedAt = Date.now();
    child = spawn(ENGINE_EXE, argv, { cwd: path.dirname(ENGINE_EXE), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', push);
    child.stderr.on('data', push);
    result.pid = child.pid;

    // No HTTP until this port is proven to be MINE. A misconfigured client that
    // pointed at 8788 would otherwise probe production.
    let owned = false;
    while (Date.now() - startedAt < READY_TIMEOUT_MS) {
      if (child.exitCode !== null) throw new Error('ENGINE_EXITED code=' + child.exitCode + ' tail=' + tail.slice(-4).join(' | '));
      if (await portAccepts(ENGINE_PORT)) {
        const owner = portOwner(ENGINE_PORT);
        if (owner === child.pid) { owned = true; result.port_owner_is_child = true; break; }
        if (owner !== null) throw new Error('PORT_OWNER_MISMATCH owner=' + owner + ' child=' + child.pid);
      }
      await sleep(2000);
    }
    if (!owned) throw new Error('ENGINE_PORT_NEVER_OPENED tail=' + tail.slice(-4).join(' | '));

    let readyBody = null;
    while (Date.now() - startedAt < READY_TIMEOUT_MS) {
      const h = await health();
      const body = h && h.system ? h.system : null;
      const engine = body && body.engine ? body.engine : null;
      if (h && h.reachable && engine && engine.model_loaded === true && engine.session_phase === 'READY') { readyBody = body; break; }
      if (child.exitCode !== null) throw new Error('ENGINE_EXITED code=' + child.exitCode + ' tail=' + tail.slice(-4).join(' | '));
      await sleep(2000);
    }
    result.ready = Boolean(readyBody);
    result.ready_after_ms = Date.now() - startedAt;
    if (!readyBody) throw new Error('ENGINE_NOT_READY tail=' + tail.slice(-6).join(' | '));

    result.host_at_ready = { ram: ram(), vram: vram() };
    result.digests = extractDigests(readyBody);
    result.engine_system = redact(JSON.stringify(readyBody)).slice(0, 6000);
    const loadMatch = /load_ms[=:]\s*(\d+)/.exec(tail.join(' '));
    result.load_ms_reported = loadMatch ? Number(loadMatch[1]) : null;

    const registry = entry.registry_id ? registryEntry(entry.registry_id) : null;
    const observed = Object.entries(result.digests || {}).find(([key]) => /model/i.test(key));
    result.identity = {
      registry_id: entry.registry_id || null,
      registry_present: Boolean(registry),
      expected_sha256: registry ? registry.sha256 || null : null,
      expected_bytes: registry ? registry.bytes || null : null,
      observed_sha256: observed ? observed[1] : null,
      observed_key: observed ? observed[0] : null,
      match: Boolean(registry && registry.sha256 && observed && observed[1] === registry.sha256),
    };

    for (const turn of turns) {
      const sentAt = Date.now();
      const messages = [];
      if (typeof systemPrompt === 'string' && systemPrompt.length > 0) {
        messages.push({ role: 'system', content: systemPrompt });
      }
      messages.push({ role: 'user', content: turn.prompt });
      const reply = await chatB5({
        messages,
        max_tokens: turn.max_tokens,
        timeoutMs: CHAT_TIMEOUT_MS,
        stream: false,
        thinking: false,
      });
      const wallMs = Date.now() - sentAt;
      const usage = reply.usage || null;
      const completionTokens = Number(
        usage?.completion_tokens ?? usage?.output_tokens ?? usage?.generated_tokens ?? NaN,
      );
      result.turns.push({
        id: turn.id,
        prompt: turn.prompt,
        max_tokens: turn.max_tokens,
        available: reply.available === true,
        reason: reply.reason ?? null,
        wall_ms: wallMs,
        reply: reply.available ? redact(reply.reply).slice(0, 4000) : null,
        usage,
        timings: reply.timings ?? null,
        completion_tokens: Number.isFinite(completionTokens) ? completionTokens : null,
        wall_tokens_per_sec: Number.isFinite(completionTokens) && wallMs > 0
          ? Number(((completionTokens / wallMs) * 1000).toFixed(2))
          : null,
        provider: reply.provider ?? null,
        engine_build_id: reply.engine_build_id ?? null,
      });
    }
    result.host_after = { ram: ram(), vram: vram() };
  } catch (error) {
    result.failure = redact(String(error && error.message ? error.message : error));
  } finally {
    result.tail = tail.slice(-24);
    fullLog.end();
    if (child && child.exitCode === null) { try { child.kill(); } catch { /* best effort */ } }
    let closed = false;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      closed = !(await portAccepts(ENGINE_PORT));
      if (closed) break;
      await sleep(1000);
    }
    result.port_closed_after = closed;
  }

  const answered = result.turns.filter((turn) => turn.available && typeof turn.reply === 'string' && turn.reply.trim().length > 0).length;
  result.verdict = !result.failure && result.ready && answered === result.turns.length
    ? 'PASS_PLACEMENT_PROBE'
    : (result.failure ? 'FAIL_PLACEMENT_PROBE' : 'FAIL_NO_ANSWER');
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(result, null, 2), 'utf8');
  result.report = path.join(outDir, 'report.json');
  return result;
}

const only = String(process.env.PROBE_ONLY || '').split(',').map((piece) => piece.trim()).filter(Boolean);
// A series may be supplied inline (PROBE_SERIES_JSON) or as a file
// (PROBE_SERIES), so a diagnosis run never has to edit this file.
let baseSeries = DEFAULT_SERIES;
if (process.env.PROBE_SERIES_JSON) {
  baseSeries = JSON.parse(process.env.PROBE_SERIES_JSON);
} else if (process.env.PROBE_SERIES) {
  baseSeries = JSON.parse(fs.readFileSync(process.env.PROBE_SERIES, 'utf8'));
}
const series = baseSeries.filter((entry) => only.length === 0 || only.includes(entry.label));
const results = [];
let stopped = null;

for (const entry of series) {
  const result = await probe(entry);
  results.push(result);
  const seriesPath = path.join(REPO, 'artifacts', 'placement-series-' + RUN_STAMP + '.json');
  fs.writeFileSync(seriesPath, JSON.stringify({
    schema: 'cipher-placement-series/1',
    at: new Date().toISOString(),
    engine: { exe: ENGINE_EXE, dll: ENGINE_DLL, port: ENGINE_PORT },
    scratch_home: HOME,
    min_free_ram_gb: MIN_FREE_RAM_GB,
    stop_below_free_ram_gb: STOP_BELOW_FREE_RAM_GB,
    stopped,
    results,
  }, null, 2), 'utf8');
  const free = ram().free_gb;
  if (free < STOP_BELOW_FREE_RAM_GB) {
    stopped = { reason: 'FREE_RAM_BELOW_STOP_THRESHOLD', free_gb: free, after: entry.label };
    break;
  }
  await sleep(4000);
}

console.log(JSON.stringify({
  series_report: path.join(REPO, 'artifacts', 'placement-series-' + RUN_STAMP + '.json'),
  stopped,
  summary: results.map((result) => ({
    label: result.label,
    role: result.role,
    verdict: result.verdict,
    ready_after_ms: result.ready_after_ms,
    load_ms_reported: result.load_ms_reported,
    identity_match: result.identity ? result.identity.match : null,
    vram_at_ready: result.host_at_ready ? result.host_at_ready.vram : null,
    ram_free_at_ready: result.host_at_ready ? result.host_at_ready.ram.free_gb : null,
    turns: result.turns.map((turn) => ({
      id: turn.id,
      available: turn.available,
      reason: turn.reason,
      wall_ms: turn.wall_ms,
      completion_tokens: turn.completion_tokens,
      wall_tokens_per_sec: turn.wall_tokens_per_sec,
      timings: turn.timings,
    })),
    failure: result.failure,
    port_closed_after: result.port_closed_after,
  })),
}, null, 2));

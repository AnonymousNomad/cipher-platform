// IMAGE GENERATION - a local diffusion runtime as a bounded child process.
//
// The text engine never loads a diffusion model (the artifact is DO_NOT_SERVE
// there). This capability runs stable-diffusion.cpp's sd-cli as a child process
// with a hard timeout, writes the PNG under the Cipher home, and returns its
// path together with the settings that produced it.
//
// Laws this module keeps:
//   * argv vector, never a shell string. The prompt travels in a FILE, so it
//     is neither on the command line nor in the process list.
//   * the PRODUCT owns the output path; the model cannot name one.
//   * success is a file that exists with bytes. A zero exit with no file is
//     IMAGE_OUTPUT_MISSING, never a success.
//   * one generation at a time: the card is shared with the resident engine.
//   * a missing runtime, a missing component or a bad argument is refused with
//     a named error. Nothing is fabricated.
//   * THE CARD LEASE. MEASURED 2026-12-25 on this host: the Z-Image stack is
//     6.39 GB of weights managed from host RAM against a 6.14 GB card, and the
//     resident holds about 3.9 GB of the card and most of the free RAM. The
//     two cannot run at the same time in 16 GB. A generation that cannot fit
//     beside the resident PAUSES it, runs, and RESUMES it - and says so in the
//     result. A resume that fails is reported as a failure of the whole call,
//     because the platform's brain is down.
//
// The runtime record lives at <CIPHER_HOME>/state/image-runtime.json and is
// written by configure() only after every component is found on disk.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { CIPHER_HOME, ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE } from '../config.mjs';

export const IMAGE_RUNTIME_SCHEMA = 'cipher-image-runtime/1';

const DEFAULT_TIMEOUT_MS = 600000;
const MIN_SIDE = 256;
const MAX_SIDE = 1536;
const SIDE_STEP = 64;
const MAX_STEPS = 30;
const MAX_CFG = 20;
const MAX_PROMPT_CHARS = 4000;
const MAX_SEED = 2147483647;
const DEFAULT_SIDE = 1024;
const DEFAULT_STEPS = 8;
const DEFAULT_CFG = 1.0;
// The lease: host RAM the managed weights need beyond their own bytes, and how
// long a pause or a resume may take before the call says so.
const LEASE_RAM_RESERVE_BYTES = 1024 * 1024 * 1024;
const LEASE_PAUSE_TIMEOUT_MS = 60000;
const LEASE_RESUME_TIMEOUT_MS = 300000;

const COMPONENT_ROLES = ['diffusion_model', 'llm', 'vae'];

// One generation at a time. The resident engine holds most of the card; two
// diffusion runs beside it would thrash the same 6 GB.
let inFlight = false;

export function runtimeConfigPath() {
  return path.join(CIPHER_HOME, 'state', 'image-runtime.json');
}

function defaultOutputDir() {
  return path.join(CIPHER_HOME, 'images');
}

function refuse(error, detail) {
  return { ok: false, error, detail };
}

export function loadRuntimeConfig({ configPath } = {}) {
  const file = configPath || runtimeConfigPath();
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return { ok: false, error: 'IMAGE_RUNTIME_NOT_CONFIGURED', detail: 'no runtime record at ' + file, config_path: file };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: 'IMAGE_RUNTIME_RECORD_INVALID', detail: 'not JSON: ' + String(err && err.message ? err.message : err), config_path: file };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.schema !== IMAGE_RUNTIME_SCHEMA) {
    return { ok: false, error: 'IMAGE_RUNTIME_RECORD_INVALID', detail: 'schema must be ' + IMAGE_RUNTIME_SCHEMA, config_path: file };
  }
  const missing = ['exe', ...COMPONENT_ROLES].filter((key) => typeof parsed[key] !== 'string' || !parsed[key].trim());
  if (missing.length) {
    return { ok: false, error: 'IMAGE_RUNTIME_RECORD_INVALID', detail: 'missing field(s): ' + missing.join(', '), config_path: file };
  }
  return { ok: true, config: parsed, config_path: file };
}

function fileFact(file) {
  try {
    const st = fs.statSync(file);
    return { exists: true, bytes: st.size };
  } catch {
    return { exists: false, bytes: null };
  }
}

function defaultsOf(config) {
  const d = config && config.defaults && typeof config.defaults === 'object' ? config.defaults : {};
  const num = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);
  return {
    width: num(d.width, DEFAULT_SIDE),
    height: num(d.height, DEFAULT_SIDE),
    steps: num(d.steps, DEFAULT_STEPS),
    cfg_scale: Number.isFinite(Number(d.cfg_scale)) ? Number(d.cfg_scale) : DEFAULT_CFG,
  };
}

// ---- THE CARD LEASE --------------------------------------------------------

function portAccepts(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: ENGINE_HOST, port: Number(port) });
    const done = (value) => { try { sock.destroy(); } catch { /* gone */ } resolve(value); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

// The live engine supervisor, as this capability sees it. A test injects its
// own; nothing here reaches a real engine when one is supplied.
async function defaultSupervisor() {
  const sup = await import('../engine/supervisor.mjs');
  return {
    state: () => sup.supervisorState(),
    // The engine's own truth: session_phase is ACTIVE while a request is in
    // flight. A lease never interrupts one, and an unreadable answer counts as
    // busy - a pause on a guess is worse than a refusal.
    busy: async () => {
      try {
        const token = fs.readFileSync(ENGINE_TOKEN_FILE, 'utf8').trim();
        const res = await fetch('http://' + ENGINE_HOST + ':' + ENGINE_PORT + '/v1/system', {
          headers: { Authorization: 'Bearer ' + token },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return true;
        const j = await res.json();
        return String((j && j.engine && j.engine.session_phase) || '') !== 'READY';
      } catch {
        return true;
      }
    },
    pause: () => sup.stopSupervisor(),
    resume: () => { sup.startSupervisor(); },
  };
}

// Can the stack run BESIDE the resident? The managed weights live in host RAM,
// so the question is host RAM, measured - never assumed.
export function cardNeed(config, deps = {}) {
  const free = typeof deps.freeRamBytes === 'number' ? deps.freeRamBytes : os.freemem();
  let weights = 0;
  for (const role of COMPONENT_ROLES) {
    const fact = fileFact(config[role]);
    weights += fact.exists && fact.bytes ? fact.bytes : 0;
  }
  const required = weights + LEASE_RAM_RESERVE_BYTES;
  return { needs_lease: free < required, free_bytes: free, weights_bytes: weights, required_bytes: required };
}

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs, sleep = defaultSleep) {
  const started = Date.now();
  for (;;) {
    if (await predicate()) return { ok: true, ms: Date.now() - started };
    if (Date.now() - started >= timeoutMs) return { ok: false, ms: Date.now() - started };
    await sleep(500);
  }
}

// Take the card if the run cannot fit beside the resident. Returns
// { ok: true, report, release } or { ok: false, refusal }.
async function acquireCard(config, deps) {
  const report = { paused_resident: false, resumed: null, pause_ms: null, resume_ms: null, reason: null, detail: null };
  const need = cardNeed(config, deps);
  if (!need.needs_lease) return { ok: true, report, release: async () => report };

  const supervisor = deps.supervisor || (await defaultSupervisor());
  let state = null;
  try { state = supervisor.state(); } catch { state = null; }
  if (!state || state.running !== true) {
    report.reason = 'RESIDENT_NOT_RUNNING';
    return { ok: true, report, release: async () => report };
  }
  if (config.pause_resident === false) {
    return {
      ok: false,
      refusal: {
        ok: false,
        error: 'IMAGE_RUNTIME_NEEDS_THE_CARD',
        detail: 'the resident holds the card and ' + Math.round(need.required_bytes / 1048576) + ' MiB of host RAM are needed; this record forbids pausing the resident',
        card_need: need,
      },
    };
  }
  if (await supervisor.busy()) {
    return {
      ok: false,
      refusal: {
        ok: false,
        error: 'IMAGE_RUNTIME_ENGINE_BUSY',
        detail: 'the resident is answering a request; a lease never interrupts one',
        card_need: need,
      },
    };
  }
  const accepts = typeof deps.portAccepts === 'function' ? deps.portAccepts : portAccepts;
  const pauseTimeoutMs = Number(deps.pauseTimeoutMs) > 0 ? Number(deps.pauseTimeoutMs) : LEASE_PAUSE_TIMEOUT_MS;
  const resumeTimeoutMs = Number(deps.resumeTimeoutMs) > 0 ? Number(deps.resumeTimeoutMs) : LEASE_RESUME_TIMEOUT_MS;
  const pausedAt = Date.now();
  let paused = null;
  try { paused = supervisor.pause(); } catch (err) { paused = { ok: false, reason: String(err && err.message ? err.message : err) }; }
  // The card is free when the supervisor says the engine is stopped AND the
  // engine's port no longer answers.
  const closed = await waitFor(async () => {
    let s = null;
    try { s = supervisor.state(); } catch { s = null; }
    if (s && s.running === true) return false;
    return !(await accepts(ENGINE_PORT));
  }, pauseTimeoutMs, deps.sleep);
  if (!closed.ok) {
    // The engine is still holding the port. Put it back and refuse: a run
    // beside a live resident is the thing this lease exists to prevent.
    try { supervisor.resume(); } catch { /* reported by the state below */ }
    return {
      ok: false,
      refusal: {
        ok: false,
        error: 'IMAGE_RUNTIME_LEASE_FAILED',
        detail: 'the resident did not release the card within ' + Math.round(pauseTimeoutMs / 1000) + ' s; it was asked to resume',
        card_need: need,
      },
    };
  }
  report.paused_resident = true;
  report.pause_ms = Date.now() - pausedAt;
  report.reason = 'RESIDENT_PAUSED_FOR_THE_CARD';
  report.detail = paused && paused.reason ? String(paused.reason) : null;

  const release = async () => {
    const resumedAt = Date.now();
    let resumed = null;
    try { resumed = supervisor.resume(); } catch (err) { resumed = { ok: false, reason: String(err && err.message ? err.message : err) }; }
    const ready = await waitFor(async () => {
      let s = null;
      try { s = supervisor.state(); } catch { s = null; }
      return !!(s && s.ready === true);
    }, resumeTimeoutMs, deps.sleep);
    report.resumed = ready.ok;
    report.resume_ms = Date.now() - resumedAt;
    if (!ready.ok) report.detail = 'THE RESIDENT DID NOT COME BACK READY within ' + Math.round(resumeTimeoutMs / 1000) + ' s' + (resumed && resumed.reason ? ' (' + String(resumed.reason) + ')' : '');
    return report;
  };
  return { ok: true, report, release };
}

// Read-only: what is configured, what is actually on disk, and whether a run
// would have to pause the resident. Never spawns.
export async function status(args = {}, deps = {}) {
  const loaded = loadRuntimeConfig(deps);
  if (!loaded.ok) {
    return { ok: true, configured: false, ready: false, reason: loaded.error, detail: loaded.detail, config_path: loaded.config_path, busy: inFlight };
  }
  const config = loaded.config;
  const runtime = { exe: config.exe, ...fileFact(config.exe) };
  const digests = config.digests && typeof config.digests === 'object' ? config.digests : {};
  const components = COMPONENT_ROLES.map((role) => ({
    role,
    path: config[role],
    sha256: typeof digests[role] === 'string' ? digests[role] : null,
    ...fileFact(config[role]),
  }));
  const ready = runtime.exists && components.every((c) => c.exists);
  const need = cardNeed(config, deps);
  let resident = null;
  if (deps.supervisor) {
    try { const s = deps.supervisor.state(); resident = { running: s.running === true, ready: s.ready === true }; } catch { resident = null; }
  } else {
    try {
      const sup = await import('../engine/supervisor.mjs');
      const s = sup.supervisorState();
      resident = { running: s.running === true, ready: s.ready === true };
    } catch { resident = null; }
  }
  return {
    ok: true,
    configured: true,
    ready,
    config_path: loaded.config_path,
    runtime,
    components,
    output_dir: config.output_dir || defaultOutputDir(),
    defaults: defaultsOf(config),
    memory: {
      offload_to_cpu: config.offload_to_cpu !== false,
      vae_tiling: config.vae_tiling !== false,
      backend: typeof config.backend === 'string' && config.backend ? config.backend : null,
      max_vram_gb: Number.isFinite(Number(config.max_vram_gb)) ? Number(config.max_vram_gb) : null,
      max_ram_gb: Number.isFinite(Number(config.max_ram_gb)) ? Number(config.max_ram_gb) : null,
    },
    timeout_ms: Number.isFinite(Number(config.timeout_ms)) && Number(config.timeout_ms) > 0 ? Number(config.timeout_ms) : DEFAULT_TIMEOUT_MS,
    resident,
    card: {
      ...need,
      would_pause_resident: need.needs_lease && !!(resident && resident.running) && config.pause_resident !== false,
      pause_allowed: config.pause_resident !== false,
    },
    busy: inFlight,
  };
}

function sideOf(value, fallback, name) {
  const raw = value === undefined || value === null || value === '' ? fallback : Number(value);
  if (!Number.isFinite(raw) || !Number.isInteger(raw)) return { error: 'IMAGE_SIZE_INVALID', detail: name + ' must be a whole number of pixels' };
  if (raw < MIN_SIDE || raw > MAX_SIDE) {
    return { error: 'IMAGE_SIZE_OUT_OF_RANGE', detail: name + ' must be between ' + MIN_SIDE + ' and ' + MAX_SIDE + ' pixels' };
  }
  return { value: Math.round(raw / SIDE_STEP) * SIDE_STEP };
}

// Validate the model's request against the configured defaults. Pure.
export function normaliseJob(args = {}, config = {}, { seed } = {}) {
  const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : '';
  if (!prompt) return refuse('PROMPT_REQUIRED', 'prompt must be a non-empty string');
  if (prompt.length > MAX_PROMPT_CHARS) {
    return refuse('PROMPT_TOO_LONG', 'prompt is ' + prompt.length + ' characters; the limit is ' + MAX_PROMPT_CHARS);
  }
  const negative = typeof args.negative_prompt === 'string' ? args.negative_prompt.trim() : '';
  if (negative.length > MAX_PROMPT_CHARS) {
    return refuse('NEGATIVE_PROMPT_TOO_LONG', 'negative_prompt is ' + negative.length + ' characters; the limit is ' + MAX_PROMPT_CHARS);
  }
  const defaults = defaultsOf(config);
  const width = sideOf(args.width, defaults.width, 'width');
  if (width.error) return refuse(width.error, width.detail);
  const height = sideOf(args.height, defaults.height, 'height');
  if (height.error) return refuse(height.error, height.detail);

  const stepsRaw = args.steps === undefined || args.steps === null || args.steps === '' ? defaults.steps : Number(args.steps);
  if (!Number.isInteger(stepsRaw) || stepsRaw < 1 || stepsRaw > MAX_STEPS) {
    return refuse('IMAGE_STEPS_OUT_OF_RANGE', 'steps must be a whole number between 1 and ' + MAX_STEPS);
  }
  const cfgRaw = args.cfg_scale === undefined || args.cfg_scale === null || args.cfg_scale === '' ? defaults.cfg_scale : Number(args.cfg_scale);
  if (!Number.isFinite(cfgRaw) || cfgRaw < 0 || cfgRaw > MAX_CFG) {
    return refuse('IMAGE_CFG_OUT_OF_RANGE', 'cfg_scale must be a number between 0 and ' + MAX_CFG);
  }
  let seedValue;
  if (seed !== undefined) {
    seedValue = Number(seed);
  } else if (args.seed === undefined || args.seed === null || args.seed === '' || Number(args.seed) === -1) {
    seedValue = randomInt(0, MAX_SEED + 1);
  } else {
    seedValue = Number(args.seed);
  }
  if (!Number.isInteger(seedValue) || seedValue < 0 || seedValue > MAX_SEED) {
    return refuse('IMAGE_SEED_OUT_OF_RANGE', 'seed must be a whole number between 0 and ' + MAX_SEED + ' (or -1 for a random one)');
  }
  return {
    ok: true,
    job: {
      prompt,
      negative_prompt: negative,
      width: width.value,
      height: height.value,
      steps: stepsRaw,
      cfg_scale: cfgRaw,
      seed: seedValue,
      tileable: args.tileable === true,
    },
  };
}

// The exact argv vector. Pure, so a test can pin the shape.
export function buildArgs(config, job) {
  const argv = [
    '--diffusion-model', config.diffusion_model,
    '--llm', config.llm,
    '--vae', config.vae,
    '--prompt-file', job.prompt_path,
    '-o', job.output_path,
    '-W', String(job.width),
    '-H', String(job.height),
    '--steps', String(job.steps),
    '--cfg-scale', String(job.cfg_scale),
    '-s', String(job.seed),
    '--log-level', 'info',
  ];
  if (job.negative_path) argv.push('--negative-prompt-file', job.negative_path);
  if (job.tileable) argv.push('--circular');
  if (config.offload_to_cpu !== false) argv.push('--offload-to-cpu');
  if (config.vae_tiling !== false) argv.push('--vae-tiling');
  if (typeof config.backend === 'string' && config.backend) argv.push('--backend', config.backend);
  if (Number.isFinite(Number(config.max_vram_gb)) && Number(config.max_vram_gb) !== 0) argv.push('--max-vram', String(config.max_vram_gb));
  if (Number.isFinite(Number(config.max_ram_gb)) && Number(config.max_ram_gb) > 0) argv.push('--max-ram', String(config.max_ram_gb));
  if (Number.isInteger(config.threads) && config.threads > 0) argv.push('-t', String(config.threads));
  return argv;
}

function stampOf(date) {
  const p = (n) => String(n).padStart(2, '0');
  return String(date.getFullYear()) + p(date.getMonth() + 1) + p(date.getDate()) + '-' + p(date.getHours()) + p(date.getMinutes()) + p(date.getSeconds());
}

function readTail(file, maxChars = 1200) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const want = Math.min(size, 64 * 1024);
    const buf = Buffer.alloc(want);
    fs.readSync(fd, buf, 0, want, size - want);
    return buf.toString('utf8').slice(-maxChars).trim();
  } catch {
    return '';
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* ignore */ } }
  }
}

// The real spawn: argv vector, hidden window, log to a file, hard timeout.
function runRuntime({ exe, argv, logPath, timeoutMs }) {
  return new Promise((resolve) => {
    const started = Date.now();
    let fd;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* ignore */ } }
      resolve({ ...result, ms: Date.now() - started });
    };
    try {
      fd = fs.openSync(logPath, 'a');
    } catch (err) {
      finish({ code: -1, error: 'LOG_NOT_WRITABLE', detail: String(err && err.message ? err.message : err) });
      return;
    }
    let child;
    try {
      child = spawn(exe, argv, { windowsHide: true, stdio: ['ignore', fd, fd] });
    } catch (err) {
      finish({ code: -1, error: 'SPAWN_FAILED', detail: String(err && err.message ? err.message : err) });
      return;
    }
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish({ code: -1, error: 'TIMEOUT' });
    }, timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      finish({ code: -1, error: err && err.code === 'ENOENT' ? 'RUNTIME_NOT_FOUND' : 'SPAWN_FAILED', detail: String(err && err.message ? err.message : err) });
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      finish({ code: typeof code === 'number' ? code : -1, signal: signal || null, error: null });
    });
  });
}

export async function generate(args = {}, deps = {}) {
  if (inFlight) {
    return refuse('IMAGE_GENERATION_BUSY', 'one generation at a time: the card is shared with the resident engine');
  }
  inFlight = true;
  try {
    const loaded = loadRuntimeConfig(deps);
    if (!loaded.ok) return loaded;
    const config = loaded.config;

    const normalised = normaliseJob(args, config, deps);
    if (!normalised.ok) return normalised;
    const job = normalised.job;

    const missing = ['exe', ...COMPONENT_ROLES].filter((role) => !fileFact(config[role]).exists);
    if (missing.length) {
      return refuse('IMAGE_COMPONENT_MISSING', missing.map((role) => role + '=' + config[role]).join('; '));
    }

    // The card lease is taken BEFORE any file is written, and released in the
    // finally below whether the run succeeded, failed or timed out.
    const lease = await acquireCard(config, deps);
    if (!lease.ok) return lease.refusal;
    try {
      const outDir = config.output_dir || defaultOutputDir();
      try {
        fs.mkdirSync(outDir, { recursive: true });
      } catch (err) {
        return refuse('IMAGE_OUTPUT_DIR_NOT_WRITABLE', String(err && err.message ? err.message : err));
      }
      const base = 'img-' + stampOf(deps.now ? deps.now() : new Date()) + '-s' + job.seed;
      const imagePath = path.join(outDir, base + '.png');
      const promptPath = path.join(outDir, base + '.prompt.txt');
      const negativePath = job.negative_prompt ? path.join(outDir, base + '.negative.txt') : null;
      const logPath = path.join(outDir, base + '.log');
      fs.writeFileSync(promptPath, job.prompt + '\n', 'utf8');
      if (negativePath) fs.writeFileSync(negativePath, job.negative_prompt + '\n', 'utf8');

      const argv = buildArgs(config, {
        ...job,
        prompt_path: promptPath,
        negative_path: negativePath,
        output_path: imagePath,
      });
      const timeoutMs = Number.isFinite(Number(config.timeout_ms)) && Number(config.timeout_ms) > 0 ? Number(config.timeout_ms) : DEFAULT_TIMEOUT_MS;
      const run = deps.spawnImpl
        ? await deps.spawnImpl({ exe: config.exe, argv, logPath, timeoutMs })
        : await runRuntime({ exe: config.exe, argv, logPath, timeoutMs });

      const reason = readTail(logPath);
      let result;
      if (run && run.error === 'TIMEOUT') {
        result = { ok: false, error: 'IMAGE_GENERATION_TIMEOUT', timeout_ms: timeoutMs, log_path: logPath, reason };
      } else if (run && (run.error === 'RUNTIME_NOT_FOUND' || run.error === 'SPAWN_FAILED' || run.error === 'LOG_NOT_WRITABLE')) {
        result = { ok: false, error: 'IMAGE_RUNTIME_NOT_STARTED', detail: run.detail || run.error, log_path: logPath };
      } else {
        const code = run && typeof run.code === 'number' ? run.code : -1;
        if (code !== 0) {
          result = { ok: false, error: 'IMAGE_GENERATION_FAILED', exit_code: code, log_path: logPath, reason };
        } else {
          const fact = fileFact(imagePath);
          if (!fact.exists || !fact.bytes) {
            result = { ok: false, error: 'IMAGE_OUTPUT_MISSING', exit_code: code, log_path: logPath, reason };
          } else {
            result = {
              ok: true,
              image_path: imagePath,
              bytes: fact.bytes,
              width: job.width,
              height: job.height,
              steps: job.steps,
              cfg_scale: job.cfg_scale,
              seed: job.seed,
              tileable: job.tileable,
              seconds: Math.round(((run && run.ms) || 0) / 100) / 10,
              log_path: logPath,
              prompt_path: promptPath,
              model: path.basename(config.diffusion_model),
              text_encoder: path.basename(config.llm),
              vae: path.basename(config.vae),
              runtime: 'stable-diffusion.cpp',
            };
          }
        }
      }
      // The lease is released here, so its outcome belongs to THIS result.
      const card = await lease.release();
      const withLease = { ...result, card_lease: card };
      // A resume that failed is a failure of the whole call: the platform's
      // brain is down and the caller must not read a successful image as a
      // successful turn.
      if (card.paused_resident && card.resumed === false) {
        return {
          ok: false,
          error: 'IMAGE_RUNTIME_RESIDENT_NOT_RESUMED',
          detail: card.detail,
          card_lease: card,
          image_path: result.ok ? result.image_path : null,
          log_path: result.log_path ?? null,
        };
      }
      return withLease;
    } catch (err) {
      await lease.release();
      throw err;
    }
  } finally {
    inFlight = false;
  }
}

// Write the runtime record. Every named file must already exist on disk; the
// record never carries a path the product has not seen.
export function configure(args = {}, deps = {}) {
  const configPath = deps.configPath || runtimeConfigPath();
  const record = { schema: IMAGE_RUNTIME_SCHEMA };
  for (const key of ['exe', ...COMPONENT_ROLES]) {
    const value = args && typeof args[key] === 'string' ? args[key].trim() : '';
    if (!value) return refuse('IMAGE_RUNTIME_FIELD_REQUIRED', key + ' is required');
    if (!fileFact(value).exists) return refuse('IMAGE_COMPONENT_MISSING', key + '=' + value);
    record[key] = value;
  }
  if (typeof args.output_dir === 'string' && args.output_dir.trim()) record.output_dir = args.output_dir.trim();
  for (const key of ['offload_to_cpu', 'vae_tiling', 'pause_resident']) {
    if (typeof args[key] === 'boolean') record[key] = args[key];
  }
  if (typeof args.backend === 'string' && args.backend.trim()) record.backend = args.backend.trim();
  for (const key of ['max_vram_gb', 'max_ram_gb']) {
    if (Number.isFinite(Number(args[key]))) record[key] = Number(args[key]);
  }
  if (Number.isInteger(args.threads) && args.threads > 0) record.threads = args.threads;
  if (Number.isFinite(Number(args.timeout_ms)) && Number(args.timeout_ms) > 0) record.timeout_ms = Number(args.timeout_ms);
  if (args.defaults && typeof args.defaults === 'object') record.defaults = { ...args.defaults };
  if (args.digests && typeof args.digests === 'object') {
    const digests = {};
    for (const role of COMPONENT_ROLES) {
      if (typeof args.digests[role] === 'string' && /^[0-9a-f]{64}$/i.test(args.digests[role])) digests[role] = String(args.digests[role]).toLowerCase();
    }
    if (Object.keys(digests).length) record.digests = digests;
  }
  if (typeof args.build === 'string' && args.build.trim()) record.build = args.build.trim();
  if (typeof args.licence === 'string' && args.licence.trim()) record.licence = args.licence.trim();
  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(record, null, 2) + '\n', 'utf8');
  } catch (err) {
    return refuse('IMAGE_RUNTIME_RECORD_NOT_WRITTEN', String(err && err.message ? err.message : err));
  }
  return { ok: true, config_path: configPath };
}

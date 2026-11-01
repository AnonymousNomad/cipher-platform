import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { exec } from '../../workstation/v0/proc.mjs';
import { health, props } from './llama-client.mjs';
import { llamaAdmission } from './llama-admission.mjs';
import { CIPHER_HOME } from '../../config.mjs';
import {
  LLAMA_HOST,
  LLAMA_PORT,
  LLAMA_SERVER_EXE,
  LLAMA_MODEL_PATH,
  LLAMA_TEMPLATE_PATH,
  LLAMA_CTX,
  LLAMA_NGL,
  LLAMA_THREADS,
  LLAMA_API_KEY_FILE,
  LLAMA_BUILD_INFO,
  llamaEndpoint,
} from './llama-identity.mjs';

// Supervisor for the separately certified llama.cpp provider.
//
// One pinned server, one slot, one loopback port. It adopts an already-healthy
// pinned listener, refuses to start without Resource Admission, and reports
// readiness honestly. It never starts a second server while the port is held.

const LOG = path.join(CIPHER_HOME, 'state', 'llama-server.log');
const ERR = path.join(CIPHER_HOME, 'state', 'llama-server.err.log');
const RETRY_MS = 15_000;
const READY_TIMEOUT_MS = 120_000;
const POLL_MS = 2_000;

function initialState() {
  return {
    provider: 'llama-server',
    desired: 'running',
    running: false,
    ready: false,
    phase: 'STOPPED',
    busy: false,
    pid: null,
    reason: null,
    last_error: null,
    last_start: null,
    restarts: 0,
    load_ms: null,
    adopted: false,
    model: LLAMA_MODEL_PATH,
    ctx: LLAMA_CTX,
    ngl: LLAMA_NGL,
    build_info: LLAMA_BUILD_INFO,
    endpoint: llamaEndpoint(),
    admission: null,
  };
}

let state = initialState();
let child = null;
let timer = null;
let stopping = false;
let starting = false;

function ensureApiKey() {
  try {
    const existing = fs.readFileSync(LLAMA_API_KEY_FILE, 'utf8');
    if (existing.split(/\r?\n/).some((l) => l.trim() && !l.trim().startsWith('#') && l.trim().length >= 16)) return true;
  } catch { /* create below */ }
  try {
    fs.mkdirSync(path.dirname(LLAMA_API_KEY_FILE), { recursive: true });
    const key = crypto.randomBytes(32).toString('hex') + '\n';
    try {
      fs.writeFileSync(LLAMA_API_KEY_FILE, key, { flag: 'wx', mode: 0o600 });
    } catch (e) {
      if (e?.code !== 'EEXIST') throw e;
    }
    return true;
  } catch (e) {
    state = { ...state, last_error: `API_KEY_FILE: ${e?.message || e}` };
    return false;
  }
}

function serverArgs() {
  const args = [
    '-m', LLAMA_MODEL_PATH,
    '--host', LLAMA_HOST,
    '--port', String(LLAMA_PORT),
    '-c', String(LLAMA_CTX),
    '-np', '1',
    '-t', String(LLAMA_THREADS),
    '-ngl', String(LLAMA_NGL),
    '--jinja',
  ];
  // R3n: the Qwen3.5 chat template is EMBEDDED in the GGUF, so no external
  // template file is passed and none is pinned: the model's own template is
  // the template, and its identity is pinned by the model SHA-256. Passing an
  // empty --chat-template-file would override the embedded template with
  // nothing.
  if (LLAMA_TEMPLATE_PATH) args.push('--chat-template-file', LLAMA_TEMPLATE_PATH);
  args.push(
    '--api-key-file', LLAMA_API_KEY_FILE,
    '--no-reasoning-preserve',
    '--no-webui',
  );
  return args;
}

async function portPid(port) {
  const script = `$ErrorActionPreference='SilentlyContinue'
$c = Get-NetTCPConnection -State Listen -LocalPort ${port}
if ($c) { $c | Select-Object -First 1 -ExpandProperty OwningProcess }`;
  const r = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeoutMs: 15000 });
  const pid = Number((r.stdout || '').trim().split(/\s+/)[0]);
  return Number.isFinite(pid) && pid > 0 ? pid : null;
}

async function probe() {
  const h = await health();
  if (!h.ready) {
    return { ready: false, reachable: h.reachable, reason: h.reason || 'NOT_READY', health: h };
  }
  const p = await props();
  if (!p.ok || !p.body) {
    return { ready: false, reachable: true, reason: 'PROPS_UNAVAILABLE', health: h, props: p };
  }
  if (String(p.body.build_info) !== String(LLAMA_BUILD_INFO)) {
    return { ready: false, reachable: true, reason: `BUILD_MISMATCH:${p.body.build_info}`, health: h, props: p };
  }
  const ctx = Number(p.body.n_ctx ?? p.body.default_generation_settings?.n_ctx);
  if (ctx !== Number(LLAMA_CTX)) {
    return { ready: false, reachable: true, reason: `CTX_MISMATCH:${p.body.n_ctx ?? p.body.default_generation_settings?.n_ctx ?? 'unknown'}`, health: h, props: p };
  }
  if (p.body.model_path && String(p.body.model_path).toLowerCase() !== String(LLAMA_MODEL_PATH).toLowerCase().replace(/\\/g, '/')) {
    // Normalize both for comparison; path case is not meaningful on Windows.
    const a = String(p.body.model_path).toLowerCase().replace(/\\/g, '/');
    const b = String(LLAMA_MODEL_PATH).toLowerCase().replace(/\\/g, '/');
    if (a !== b) return { ready: false, reachable: true, reason: `MODEL_PATH_MISMATCH:${p.body.model_path}`, health: h, props: p };
  }
  return { ready: true, reachable: true, reason: null, health: h, props: p };
}

async function startServer() {
  if (starting) return;
  starting = true;
  try {
    // The port is the authority. If a listener is already present, this
    // supervisor must wait for and adopt it; spawning a second server produces
    // an EADDRINUSE child that can never serve, while the adopted listener is
    // misreported under the child's PID.
    const heldPid = await portPid(LLAMA_PORT);
    if (heldPid) {
      state = {
        ...state,
        running: true,
        ready: false,
        phase: 'ADOPT_PENDING',
        pid: heldPid,
        adopted: true,
        reason: 'PORT_HELD_NOT_READY',
      };
      return;
    }
    const admission = await llamaAdmission({ forStart: true });
    state = { ...state, admission, phase: 'ADMISSION' };
    if (!admission.allowed) {
      state = { ...state, running: false, ready: false, phase: 'RESOURCE_REFUSED', reason: 'RESOURCE_ADMISSION_REFUSED', last_error: admission.detail };
      return;
    }
    if (!ensureApiKey()) {
      state = { ...state, running: false, ready: false, phase: 'NOT_READY', reason: 'API_KEY_FILE_ERROR' };
      return;
    }
    try {
      fs.mkdirSync(path.dirname(LOG), { recursive: true });
    } catch { /* log is best-effort */ }
    const out = fs.openSync(LOG, 'a');
    const err = fs.openSync(ERR, 'a');
    const startedAt = Date.now();
    child = spawn(LLAMA_SERVER_EXE, serverArgs(), {
      cwd: path.dirname(LLAMA_SERVER_EXE),
      windowsHide: true,
      detached: true,
      stdio: ['ignore', out, err],
    });
    child.unref();
    const spawned = child;
    // The child owns its inherited stdio handles; close the parent's copies.
    try { fs.closeSync(out); } catch { /* already closed */ }
    try { fs.closeSync(err); } catch { /* already closed */ }
    state = {
      ...state,
      running: true,
      ready: false,
      phase: 'STARTING',
      pid: child.pid,
      last_start: new Date().toISOString(),
      last_error: null,
      reason: 'STARTING',
      adopted: false,
      load_ms: null,
      restarts: state.last_start ? state.restarts + 1 : state.restarts,
    };
    child.on('exit', (code) => {
      if (child !== spawned) return;
      child = null;
      state = { ...state, running: false, ready: false, phase: 'EXITED', pid: null, reason: `EXITED:${code}` };
    });
    child.on('error', (e) => {
      if (child !== spawned) return;
      child = null;
      state = { ...state, running: false, ready: false, phase: 'SPAWN_FAILED', pid: null, reason: 'SPAWN_FAILED', last_error: String(e?.message || e) };
    });

    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline && !stopping) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      const p = await probe();
      if (p.ready) {
        const ownerPid = await portPid(LLAMA_PORT);
        if (spawned && ownerPid && ownerPid !== spawned.pid) {
          // A foreign listener won the port; the spawned child is a duplicate
          // that cannot serve. Remove it and report the actual owner.
          child = null;
          try { process.kill(spawned.pid); } catch { /* already gone */ }
          try {
            spawnSync('taskkill.exe', ['/PID', String(spawned.pid), '/T', '/F'], { windowsHide: true, timeout: 10000 });
          } catch { /* already gone */ }
        }
        const pid = ownerPid || (child ? spawned.pid : null);
        state = {
          ...state,
          running: true,
          ready: true,
          phase: 'READY',
          pid,
          reason: null,
          last_error: null,
          load_ms: Date.now() - startedAt,
          adopted: Boolean(ownerPid && spawned && ownerPid !== spawned.pid),
          admission,
        };
        return;
      }
      if (!child) break;
    }
    if (!state.ready) {
      state = { ...state, ready: false, phase: 'NOT_READY', reason: `NOT_READY:${state.reason || 'timeout'}` };
    }
  } finally {
    starting = false;
  }
}

async function maintain() {
  if (stopping) return;
  const p = await probe();
  if (p.ready) {
    if (!state.ready) {
      const ownerPid = await portPid(LLAMA_PORT);
      if (child && ownerPid && ownerPid !== child.pid) {
        const duplicate = child;
        child = null;
        try { process.kill(duplicate.pid); } catch { /* already gone */ }
        try {
          spawnSync('taskkill.exe', ['/PID', String(duplicate.pid), '/T', '/F'], { windowsHide: true, timeout: 10000 });
        } catch { /* already gone */ }
      }
      const pid = ownerPid || child?.pid || null;
      state = {
        ...state,
        running: true,
        ready: true,
        phase: 'READY',
        pid,
        reason: null,
        last_error: null,
        adopted: !child || (ownerPid != null && ownerPid !== child.pid),
        admission: state.admission || (await llamaAdmission({ forStart: false })),
      };
    }
    schedule(10_000);
    return;
  }

  if (state.ready) {
    state = { ...state, ready: false, phase: 'NOT_READY', reason: p.reason || 'LOST' };
  }

  if (p.reachable) {
    state = { ...state, running: true, ready: false, phase: 'NOT_READY', reason: p.reason || 'PORT_HELD_NOT_READY' };
    schedule(5_000);
    return;
  }

  // A listener can exist before /health is ready (model load). Do not spawn a
  // second server while any PID owns the port; wait and adopt instead.
  const heldPid = await portPid(LLAMA_PORT);
  if (heldPid) {
    state = {
      ...state,
      running: true,
      ready: false,
      phase: 'ADOPT_PENDING',
      pid: heldPid,
      adopted: !child || heldPid !== child.pid,
      reason: 'PORT_HELD_NOT_READY',
    };
    schedule(5_000);
    return;
  }

  if (!child && !starting) {
    await startServer();
  }
  schedule(state.ready ? 10_000 : RETRY_MS);
}

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    maintain().catch((e) => {
      state = { ...state, last_error: String(e?.message || e) };
      schedule(RETRY_MS);
    });
  }, ms);
}

export function startLlamaSupervisor() {
  if (timer) return state;
  stopping = false;
  state = { ...state, desired: 'running' };
  maintain().catch((e) => {
    state = { ...state, last_error: String(e?.message || e) };
    schedule(RETRY_MS);
  });
  return state;
}

export function stopLlamaSupervisor() {
  stopping = true;
  clearTimeout(timer);
  timer = null;
  const pid = child?.pid ?? state.pid;
  if (pid) {
    // The server may be an adopted listener (child is null). Kill by the
    // recorded pinned PID synchronously; an async taskkill can be lost when
    // the daemon immediately calls process.exit(), leaving a resident model.
    try { process.kill(Number(pid)); } catch { /* already gone */ }
    try {
      spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000,
      });
    } catch { /* already gone */ }
  }
  child = null;
  state = { ...state, desired: 'stopped', running: false, ready: false, phase: 'STOPPED', pid: null, reason: 'STOPPED' };
  return state;
}

export function llamaSupervisorState() {
  return { ...state };
}

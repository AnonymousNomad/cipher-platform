import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { ENGINE_HOST, ENGINE_PORT, CIPHER_HOME } from '../config.mjs';
import { health } from './covert-client.mjs';

// Engine supervisor.
//
// The certified Covert Engine is Cipher's brain. A brain that is not running
// is not a degraded feature — it is a missing capability, and it must be
// visible as such. The supervisor keeps exactly ONE certified engine alive
// and reports its state honestly.
//
// Rules:
//   - it only ever starts the CERTIFIED artifact, never a dirty build;
//   - it never starts a second engine if one is already healthy;
//   - it never fabricates readiness: `ready` is only true after /v1/system
//     answered and the identity gate passed;
//   - the model load on this machine takes ~20 s, so readiness is polled with
//     a generous window, not a tight one.

export const CERTIFIED_ENGINE_EXE =
  process.env.COVERT_ENGINE_EXE ||
  'E:\\covert-engine-first-inference\\certified\\covert-engine-afc9898d86ce.exe';

// Production Resident binding (qualified 2026-10-28): Qwen2.5-Coder-3B-Instruct
// Q4_K_M, SHA-256 3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460.
// The certified engine binary and build id are unchanged; only the model/tokenizer
// paths change. Rollback: set COVERT_ENGINE_MODEL / COVERT_ENGINE_TOKENIZER to the
// certified LFM2.5 paths and change/remove CIPHER_MODEL_SHA256 in the launcher:
//   model     E:/models/lfm2.5-1.2b-instruct/LFM2.5-1.2B-Instruct-Q8_0.gguf
//   tokenizer E:/covert-engine/out/lfm2_1.2b/tokenizer.json
//   sha256    f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a
//
// Runtime path is the identical C: copy. The canonical store is
// E:\models\qwen25-coder-3b\ (same SHA-256), but the degraded E: volume exceeded
// the engine's 60 s load timeout on the 1.93 GB read (LOAD_TIMEOUT). The C: copy
// is the same verified artifact and loads in ~1.2 s; the hash pin prevents drift.
export const CERTIFIED_ENGINE_MODEL =
  process.env.COVERT_ENGINE_MODEL ||
  'C:/CipherModels/qwen25-coder-3b/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf';

export const CERTIFIED_ENGINE_TOKENIZER =
  process.env.COVERT_ENGINE_TOKENIZER ||
  'E:/models/qwen2.5-coder-3b/tokenizer.json';

// The resident projection (live machine/project/tool/authority state) plus the
// operator's turn needs more than the old 2048-token window; 2048 produced a
// hard CONTEXT_EXCEEDED before the model could answer. 8192 costs ~100 MB of
// KV for the 1.2B incumbent and leaves room for the tool loop. Overridable so
// a constrained host can fall back without a code edit.
export const ENGINE_CTX = String(process.env.COVERT_ENGINE_CTX || '8192');

const READY_TIMEOUT_MS = 120_000;
const POLL_INTERVAL_MS = 4000;
const RESTART_BACKOFF_MS = 15_000;
// How long a listening-but-unready engine is tolerated before it is
// recycled. The model takes ~20 s to load on this CPU, so the grace period
// must clear that comfortably before declaring a wedge.
const WEDGE_GRACE_MS = 90_000;
// A legitimate CPU generation of a few hundred tokens can exceed the wedge
// grace by minutes. ACTIVE is the engine's in-flight session phase; recycling
// it as "wedged" killed 52 generations before this distinction existed.
const BUSY_GRACE_MS = 15 * 60_000;

export function engineState() {
  return {
    desired: 'running',
    running: false,
    ready: false,
    pid: null,
    reason: null,
    last_error: null,
    last_start: null,
    restarts: 0,
    phase: null,
    busy: false,
    busy_since: null,
    artifact: CERTIFIED_ENGINE_EXE,
    model: CERTIFIED_ENGINE_MODEL,
    ctx: ENGINE_CTX,
    endpoint: `http://${ENGINE_HOST}:${ENGINE_PORT}`,
  };
}

let state = engineState();
let child = null;
let timer = null;
let stopping = false;

function artifactPresent() {
  try {
    return fs.existsSync(CERTIFIED_ENGINE_EXE);
  } catch {
    return false;
  }
}

async function probeEngine() {
  const h = await health();
  if (!h || !h.reachable) {
    return { ready: false, reachable: false, reason: h?.reason || 'UNREACHABLE', phase: null, busy: false, fatal: false };
  }
  const body = h.system || {};
  const loaded = body?.engine?.model_loaded === true;
  const phase = body?.engine?.session_phase || null;
  const busy = phase === 'ACTIVE';
  const fatal = phase === 'INVALID_REQUIRES_RESET' || phase === 'CLOSED';
  if (!loaded) {
    return { ready: false, reachable: true, reason: phase ? `session_phase=${phase}` : 'model not loaded', phase, busy: false, fatal, system: body };
  }
  if (phase === 'READY') {
    return { ready: true, reachable: true, reason: null, phase, busy: false, fatal: false, system: body };
  }
  return { ready: false, reachable: true, reason: `session_phase=${phase}`, phase, busy, fatal, system: body };
}

function startEngine() {
  if (!artifactPresent()) {
    state = { ...state, reason: 'CERTIFIED_ARTIFACT_MISSING', last_error: `not found: ${CERTIFIED_ENGINE_EXE}` };
    return;
  }
  const args = [
    'serve',
    '--bind', ENGINE_HOST,
    '--port', String(ENGINE_PORT),
    '--model', CERTIFIED_ENGINE_MODEL,
    '--tokenizer', CERTIFIED_ENGINE_TOKENIZER,
    '--ctx', ENGINE_CTX,
    '--threads', '12',
    '--chunk', '256',
    '--device', 'cpu',
  ];
  try {
    // The engine's own diagnostics are captured. A daemon that dies without
    // saying why is indistinguishable from one that was never started, and
    // the engine's load errors are exactly the thing worth keeping.
    let logStream = null;
    try {
      fs.mkdirSync(path.join(CIPHER_HOME, 'state'), { recursive: true });
      logStream = fs.createWriteStream(path.join(CIPHER_HOME, 'state', 'engine.log'), { flags: 'a' });
      logStream.write(`\n--- engine start ${new Date().toISOString()} ---\n`);
    } catch {
      logStream = null;
    }

    child = spawn(CERTIFIED_ENGINE_EXE, args, {
      cwd: path.dirname(CERTIFIED_ENGINE_EXE),
      windowsHide: true,
      // Detached: the engine is a long-lived service, not a child of the
      // daemon's shell. If the daemon's own launcher is killed, the brain
      // must survive; and if the daemon dies, the engine must be reaped
      // deliberately rather than by a job object.
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.unref();
    if (logStream) {
      child.stdout?.pipe(logStream);
      child.stderr?.pipe(logStream);
    }
    state = { ...state, running: true, pid: child.pid, last_start: new Date().toISOString(), reason: 'STARTING', phase: 'STARTING', busy: false, busy_since: null, wedge_since: null };
    child.on('exit', (code) => {
      child = null;
      state = { ...state, running: false, ready: false, pid: null, reason: `EXITED:${code}`, phase: null, busy: false, busy_since: null };
    });
    child.on('error', (err) => {
      child = null;
      state = { ...state, running: false, ready: false, pid: null, reason: 'SPAWN_FAILED', last_error: String(err?.message || err), phase: null, busy: false, busy_since: null };
    });
  } catch (err) {
    state = { ...state, running: false, reason: 'SPAWN_FAILED', last_error: String(err?.message || err) };
  }
}

async function tick() {
  if (stopping) return;
  const probe = await probeEngine();

  if (probe.ready) {
    if (!state.ready || state.phase !== 'READY') {
      state = {
        ...state,
        running: true,
        ready: true,
        reason: null,
        last_error: null,
        phase: probe.phase,
        busy: false,
        busy_since: null,
        wedge_since: null,
      };
    }
    schedule();
    return;
  }

  if (state.ready) {
    // It was ready and now is not. That is a real failure, not a blip.
    state = { ...state, ready: false, reason: probe.reason || 'LOST' };
  }

  // A healthy engine is already listening: do not start a second one.
  const listening = await portOpen();
  if (listening) {
    if (!probe.reachable) {
      state = { ...state, running: true, ready: false, reason: 'PORT_HELD_BY_OTHER_PROCESS', phase: probe.phase, busy: false, busy_since: null, wedge_since: null };
      schedule();
      return;
    }

    // ACTIVE is the engine's in-flight session phase. It is healthy work, not
    // a wedge; only a genuinely stuck ACTIVE (BUSY_GRACE_MS) is recycled.
    if (probe.busy) {
      const busySince = state.busy_since || Date.now();
      const busyMs = Date.now() - busySince;
      if (busyMs > BUSY_GRACE_MS) {
        state = { ...state, reason: 'ENGINE_BUSY_TOO_LONG — recycling', busy_since: null, phase: probe.phase, busy: false, restarts: state.restarts + 1 };
        recycleEngine();
      } else {
        state = {
          ...state,
          running: true,
          ready: false,
          reason: 'BUSY — inference in flight',
          phase: probe.phase,
          busy: true,
          busy_since: busySince,
          wedge_since: null,
        };
      }
      schedule();
      return;
    }

    // Reachable, not ready, not busy: a failed load, a fatal phase, or a
    // startup that has not completed. Only this state is wedge-eligible.
    const unhealthySince = state.wedge_since || Date.now();
    const wedgeMs = Date.now() - unhealthySince;
    if (wedgeMs > WEDGE_GRACE_MS) {
      state = { ...state, reason: 'ENGINE_WEDGED — recycling', wedge_since: null, busy_since: null, phase: probe.phase, busy: false, restarts: state.restarts + 1 };
      recycleEngine();
    } else {
      state = {
        ...state,
        running: true,
        ready: false,
        reason: probe.reason || 'NOT_READY',
        phase: probe.phase,
        busy: false,
        busy_since: null,
        wedge_since: unhealthySince,
      };
    }
    schedule();
    return;
  }

  if (!child) {
    startEngine();
    state = { ...state, restarts: state.restarts + (state.last_start ? 1 : 0) };
  }
  schedule();
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(tick, state.ready ? POLL_INTERVAL_MS * 5 : POLL_INTERVAL_MS);
}

// Kill whatever is holding the engine port, so a fresh certified engine can
// take it. The port owner is found by PID, not by name, so the right process
// is the one that dies.
function recycleEngine() {
  const port = ENGINE_PORT;
  try {
    // Find the PID holding the port and terminate THAT tree.
    const probe = spawn('netstat.exe', ['-ano', '-p', 'TCP'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    probe.stdout.on('data', (c) => { out += c.toString(); });
    probe.on('exit', () => {
      const m = out.split(/\r?\n/).find((l) => new RegExp(`:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`).test(l));
      if (!m) return;
      const pid = m.match(/LISTENING\s+(\d+)/)?.[1];
      if (pid) {
        try {
          spawn('taskkill.exe', ['/PID', pid, '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        } catch { /* already gone */ }
      }
    });
  } catch { /* best effort */ }
  child = null;
}

// A plain TCP connect check — the cheapest way to know if the port is held.
function portOpen() {
  return new Promise((resolve) => {
    const sock = net.connect({ host: ENGINE_HOST, port: ENGINE_PORT });
    const done = (v) => {
      try { sock.destroy(); } catch { /* ignore */ }
      resolve(v);
    };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

export function startSupervisor() {
  if (timer) return state;
  stopping = false;
  tick();
  return state;
}

export function stopSupervisor() {
  stopping = true;
  clearTimeout(timer);
  timer = null;
  if (child) {
    // The engine is detached, so a plain kill would not reap it reliably.
    // Use taskkill's tree mode against the exact PID.
    try {
      spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } catch { /* already gone */ }
    child = null;
  }
  state = { ...state, running: false, ready: false, pid: null, reason: 'STOPPED' };
  return state;
}

export function supervisorState() {
  return { ...state };
}

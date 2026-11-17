import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import { ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE, CIPHER_HOME } from '../config.mjs';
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
//
// OWNERSHIP (release blocker, fixed 2026-10-30):
//   A process OCCUPYING PORT 8788 IS NOT AUTOMATICALLY OURS. The engine is
//   ours only when THIS supervisor spawned it and still holds the live child
//   handle, with the process identity unchanged. An engine that was ADOPTED
//   (it outlived a previous daemon), BORROWED (someone else's engine),
//   SHARED or UNIDENTIFIED is NEVER terminated. Uncertain ownership is a
//   REFUSAL, not permission to kill.
//
//   Concretely, this file no longer scans the port for a PID and kills it.
//   The only process this supervisor may terminate is the one it started,
//   proven by the live child handle plus an unchanged process identity
//   (image name and, when available, creation time).

export const CERTIFIED_ENGINE_EXE =
  process.env.COVERT_ENGINE_EXE ||
  'E:\\covert-engine-gemma4-runtime\\covert-engine-lfm3.exe';

// Production Resident binding (R3o): Qwen3.5-4B-Q4_K_M through the Covert
// Engine in-process runtime. The Engine owns model load, context, sampling and
// lifecycle; llama.dll is an in-process compute library, not a server.
// Model SHA-256: 13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983
export const CERTIFIED_ENGINE_MODEL =
  process.env.COVERT_ENGINE_MODEL ||
  'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';

// The chat template is OPTIONAL. The literal value "embedded" means: pass no
// --template at all, so the Engine uses the chat template in the model's own
// GGUF. That template is the model's own artefact; a separate file can drift
// from it, and for Qwen3.5 the GGUF template is the one that carries the
// thinking contract.
//
// To fall back to the certified LFM3 runtime, set COVERT_ENGINE_EXE,
// COVERT_ENGINE_MODEL and COVERT_ENGINE_TEMPLATE to that runtime's values.
export const CERTIFIED_ENGINE_TEMPLATE =
  process.env.COVERT_ENGINE_TEMPLATE ||
  'embedded';

// The resident projection (live machine/project/tool/authority state) plus the
// operator's turn needs more than the old 2048-token window; 2048 produced a
// hard CONTEXT_EXCEEDED before the model could answer. 8192 costs ~100 MB of
// KV for the 1.2B incumbent and leaves room for the tool loop. Overridable so
// a constrained host can fall back without a code edit.
// The placement and the runtime library are part of the binding, not
// optional extras: without them `npm start` puts a 4.97 GiB model on a
// 6 GB card with no headroom, and the engine cannot find its own dll.
export const ENGINE_CPU_TENSOR =
  String(process.env.COVERT_ENGINE_CPU_TENSOR || 'per_layer_token_embd.weight');
export const ENGINE_LLAMA_DLL =
  String(process.env.COVERT_ENGINE_LLAMA_DLL || 'E:\\covert-engine-gemma4-runtime\\llama.dll');

export const ENGINE_CTX = String(process.env.COVERT_ENGINE_CTX || '8192');

const READY_TIMEOUT_MS = 120_000;
const POLL_INTERVAL_MS = 4000;
const RESTART_BACKOFF_MS = 15_000;
// How long a listening-but-unready engine is tolerated before it is
// recycled. The model takes ~20 s to load on this CPU, so the grace period
// must clear that comfortably before declaring a wedge.
const WEDGE_GRACE_MS = Number(process.env.COVERT_WEDGE_GRACE_MS) > 0
  ? Number(process.env.COVERT_WEDGE_GRACE_MS)
  : 90_000;
// A legitimate CPU generation of a few hundred tokens can exceed the wedge
// grace by minutes. ACTIVE is the engine's in-flight session phase; recycling
// it as "wedged" killed 52 generations before this distinction existed.
const BUSY_GRACE_MS = Number(process.env.COVERT_BUSY_GRACE_MS) > 0
  ? Number(process.env.COVERT_BUSY_GRACE_MS)
  : 15 * 60_000;

const POWERSHELL = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';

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
    // Ownership of the engine this supervisor is looking at.
    //   'owned'     — this supervisor spawned it and still holds the handle
    //   'not_owned' — adopted / borrowed / shared / unidentified: never killed
    //   'none'      — no engine observed
    ownership: 'none',
    adopted: false,
    artifact: CERTIFIED_ENGINE_EXE,
    model: CERTIFIED_ENGINE_MODEL,
    ctx: ENGINE_CTX,
    backend: 'covert-engine-lfm3-inprocess',
    endpoint: `http://${ENGINE_HOST}:${ENGINE_PORT}`,
    // The engine bearer token: where it lives, and whether THIS supervisor had
    // to provision it. The value itself is never exposed here.
    token_file: ENGINE_TOKEN_FILE,
    token_reason: null,
    token_provisioned: false,
  };
}

let state = engineState();
let lastStop = null;
let child = null;
let timer = null;
let stopping = false;

// The ownership record for the engine THIS supervisor started. It is the only
// thing that can ever authorise a termination.
let owned = null; // { pid, image, created_at, started_at }

// ---- ownership primitives --------------------------------------------------

/** The live PID of the child we spawned, or null if we have no live child. */
function ownedChildPid() {
  if (!child) return null;
  if (child.exitCode !== null || child.signalCode !== null) return null;
  return child.pid ?? null;
}

/** The ownership record for the engine we started, or null. */
function ownedEngine() {
  const pid = ownedChildPid();
  if (!pid || !owned || owned.pid !== pid) return null;
  return owned;
}

/** The image name of a PID, via tasklist. Empty string when unresolvable. */
function processImageName(pid) {
  try {
    const r = spawnSync('tasklist.exe', ['/FI', 'PID eq ' + pid, '/FO', 'CSV', '/NH'], {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 3000,
    });
    const line = String(r.stdout || '').split(/\r?\n/).find((l) => l.trim().startsWith('"'));
    if (!line) return '';
    const m = line.match(/^"([^"]+)"/);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

/**
 * The creation timestamp of a PID, via WMI. Empty string when it cannot be
 * resolved. Used only to prove that a PID still refers to the SAME process we
 * started (PID-reuse guard).
 */
function processCreatedAt(pid) {
  try {
    if (!fs.existsSync(POWERSHELL)) return '';
    const r = spawnSync(
      POWERSHELL,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' | Select-Object -First 1 -ExpandProperty CreationDate)`,
      ],
      { windowsHide: true, encoding: 'utf8', timeout: 5000 },
    );
    if (r.status !== 0) return '';
    return String(r.stdout || '').trim();
  } catch {
    return '';
  }
}

/**
 * Re-verify that a PID is still the exact process we started.
 * Refuses when the identity cannot be confirmed.
 */
function verifyOwnership(record) {
  if (!record || !record.pid) return { ok: false, reason: 'NO_OWNED_ENGINE' };
  const image = processImageName(record.pid);
  if (!image) {
    return { ok: false, reason: 'OWNED_PID_NOT_RESOLVABLE', detail: `pid ${record.pid} could not be resolved` };
  }
  const expected = path.basename(String(record.exe || CERTIFIED_ENGINE_EXE)).toLowerCase();
  if (expected && image.toLowerCase() !== expected) {
    return {
      ok: false,
      reason: 'PID_IDENTITY_MISMATCH',
      detail: `pid ${record.pid} is "${image}", expected "${expected}"`,
    };
  }
  const created = processCreatedAt(record.pid);
  if (record.created_at && created && created !== record.created_at) {
    return {
      ok: false,
      reason: 'PID_REUSE_SUSPECTED',
      detail: `pid ${record.pid} was created ${created}, not ${record.created_at}`,
    };
  }
  return { ok: true, image, created_at: created };
}

/**
 * The ownership decision, as a pure function, so the rule can be tested
 * without touching a real process.
 *
 *   port free            -> spawn
 *   port held by OUR pid -> ours: wait while busy, recycle-eligible when not
 *   port held by ANYONE else -> REFUSE (never terminate, never recycle)
 */
export function ownershipDecision({ ownedPid = null, portOwner = null, engineReachable = false, engineBusy = false } = {}) {
  if (!portOwner) {
    return { action: 'spawn', ownership: 'none', reason: 'PORT_FREE' };
  }
  if (ownedPid && portOwner === ownedPid) {
    return {
      action: engineBusy ? 'wait' : 'recycle_eligible',
      ownership: 'owned',
      reason: engineBusy ? 'OWNED_ENGINE_BUSY' : 'OWNED_ENGINE_UNREADY',
    };
  }
  return {
    action: 'refuse',
    ownership: 'not_owned',
    reason: engineReachable ? 'ENGINE_NOT_OWNED' : 'PORT_HELD_BY_OTHER_PROCESS',
  };
}

// ---- engine lifecycle ------------------------------------------------------

function artifactPresent() {
  try {
    return fs.existsSync(CERTIFIED_ENGINE_EXE);
  } catch {
    return false;
  }
}

/**
 * The engine's bearer token is CIPHER's credential, and Cipher owns it end to
 * end: it generates the value, hands it to the engine it starts, and presents
 * the same value back on every request. The engine only READS the file
 * (`TOKEN_READ_FAILED`), so a missing token is not a degraded feature - it means
 * the resident has NO brain at all.
 *
 * MEASURED (clean-user verification, 2026-11-01): the freshly packaged backend
 * started its own engine on an isolated port and the engine refused to start
 * with "TOKEN_READ_FAILED", because NOTHING in the install path creates that
 * file. The production token was a leftover written on 2026-10-21 by tooling
 * outside the installer, so a genuinely clean user would have had no engine at
 * all while the installed product still looked installed.
 *
 * The rule:
 *   - an existing VALID token is NEVER rotated - a running engine is holding
 *     that exact value, and rotating it would lock the client out;
 *   - a missing or invalid token is provisioned ONCE, here, before the spawn;
 *   - the value is never logged, never echoed and never returned.
 */
export function ensureEngineToken(tokenFile = ENGINE_TOKEN_FILE) {
  try {
    const existing = fs.readFileSync(tokenFile, 'utf8').trim();
    if (existing.length >= 16) {
      return { ok: true, created: false, reason: 'TOKEN_PRESENT', token_file: tokenFile };
    }
  } catch {
    // Missing or unreadable: provision it below.
  }

  try {
    fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
    // 32 random bytes, hex encoded: 64 characters, the same shape as the
    // existing production token. The engine refuses anything shorter than 16.
    fs.writeFileSync(tokenFile, randomBytes(32).toString('hex'), { encoding: 'utf8', mode: 0o600 });
    return { ok: true, created: true, reason: 'TOKEN_PROVISIONED', token_file: tokenFile };
  } catch (err) {
    return {
      ok: false,
      created: false,
      reason: 'TOKEN_PROVISION_FAILED',
      token_file: tokenFile,
      error: String(err?.message || err),
    };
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
  // The engine will not start without a bearer token, and Cipher owns that
  // credential. It is provisioned HERE, once, before the spawn - never assumed
  // to exist because some earlier tool left a file behind.
  const token = ensureEngineToken();
  state = { ...state, token_reason: token.reason, token_provisioned: token.created };
  if (!token.ok) {
    state = { ...state, reason: 'ENGINE_TOKEN_UNAVAILABLE', last_error: token.error };
    return;
  }
  const args = [
    'serve',
    '--bind', ENGINE_HOST,
    '--port', String(ENGINE_PORT),
    '--model', CERTIFIED_ENGINE_MODEL,
  ];
  // The template argument is OPTIONAL. "embedded" means the model uses the
  // chat template in its own GGUF, so no --template is passed at all. This is
  // the Qwen3.5 path: its GGUF carries the template, and that template carries
  // the thinking contract.
  if (CERTIFIED_ENGINE_TEMPLATE !== 'embedded' && CERTIFIED_ENGINE_TEMPLATE !== '') {
    args.push('--template', CERTIFIED_ENGINE_TEMPLATE);
  }
  args.push(
    '--ctx', ENGINE_CTX,
    '--threads', '8',
    '--chunk', '256',
    '--device', 'vulkan',
    '--n-gpu-layers', '99',
    '--token-file', ENGINE_TOKEN_FILE,
  );
  // MODEL PLACEMENT (R5, 2026-11-16). Gemma 4 E4B carries a 262144-row
  // PER-LAYER EMBEDDING table of 2205 MiB beside only 2290 MiB of transformer
  // layers: offloading everything overflows the 6 GB card. Pinning that one
  // tensor to the host leaves 3.02 GB in VRAM and the model fits. The
  // admission gate charges the host-resident part, so the gate and the
  // loader cannot disagree.
  const cpuTensor = ENGINE_CPU_TENSOR.trim();
  if (cpuTensor) args.push('--cpu-tensor', cpuTensor);
  // The llama.cpp runtime library is named explicitly so the engine never has
  // to guess which copy beside it is the certified one.
  const llamaDll = ENGINE_LLAMA_DLL.trim();
  if (llamaDll) args.push('--llama-dll', llamaDll);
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
    // Ownership record: the ONLY thing that can authorise a termination.
    owned = {
      pid: child.pid ?? null,
      exe: CERTIFIED_ENGINE_EXE,
      image: '',
      created_at: '',
      started_at: new Date().toISOString(),
    };
    captureOwnershipEvidence(child.pid);
    state = { ...state, running: true, pid: child.pid, ownership: 'owned', adopted: false, last_start: new Date().toISOString(), reason: 'STARTING', phase: 'STARTING', busy: false, busy_since: null, wedge_since: null };
    child.on('exit', (code) => {
      child = null;
      owned = null;
      state = { ...state, running: false, ready: false, pid: null, ownership: 'none', adopted: false, reason: `EXITED:${code}`, phase: null, busy: false, busy_since: null };
    });
    child.on('error', (err) => {
      child = null;
      owned = null;
      state = { ...state, running: false, ownership: 'none', adopted: false, reason: 'SPAWN_FAILED', last_error: String(err?.message || err) };
    });
  } catch (err) {
    child = null;
    owned = null;
    state = { ...state, running: false, reason: 'SPAWN_FAILED', last_error: String(err?.message || err) };
  }
}

/** Resolve the identity evidence for the child we just spawned (best effort). */
function captureOwnershipEvidence(pid) {
  if (!pid || !owned || owned.pid !== pid) return;
  const image = processImageName(pid);
  const created = processCreatedAt(pid);
  if (owned && owned.pid === pid) {
    if (image) owned.image = image;
    if (created) owned.created_at = created;
  }
}

async function tick() {
  if (stopping) return;
  const probe = await probeEngine();

  if (probe.ready) {
    // A healthy engine is being tracked. It may be OURS or ADOPTED (started
    // by a previous daemon). Either way it is healthy and is not touched.
    const owner = portOwnerPid();
    const ours = ownedEngine();
    const weOwnIt = Boolean(ours) && owner === ours.pid;
    const adopted = !weOwnIt;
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
      pid: weOwnIt ? ours.pid : (owner ?? state.pid),
      ownership: weOwnIt ? 'owned' : 'not_owned',
      adopted,
    };
    schedule();
    return;
  }

  if (state.ready) {
    // It was ready and now is not. That is a real failure, not a blip.
    state = { ...state, ready: false, reason: probe.reason || 'LOST' };
  }

  const listening = await portOpen();
  if (listening) {
    const owner = portOwnerPid();
    const ours = ownedEngine();
    const decision = ownershipDecision({
      ownedPid: ours?.pid ?? null,
      portOwner: owner,
      engineReachable: probe.reachable,
      engineBusy: probe.busy,
    });

    if (decision.action === 'refuse') {
      // The engine on the port is NOT ours: adopted, borrowed, shared or
      // unidentified. Termination is REFUSED and no recycle is attempted.
      state = {
        ...state,
        running: true,
        ready: false,
        pid: owner,
        ownership: 'not_owned',
        adopted: true,
        reason: `${decision.reason} — not owned by this supervisor; termination refused`,
        phase: probe.phase,
        busy: probe.busy,
        busy_since: probe.busy ? (state.busy_since || Date.now()) : null,
        wedge_since: null,
      };
      schedule();
      return;
    }

    // The engine's OWN verdict that it must be reset. It reports a fatal
    // session phase (INVALID_REQUIRES_RESET / CLOSED). This is the engine
    // saying so, not the supervisor guessing, so it recycles immediately.
    if (probe.fatal) {
      const r = recycleEngine('FATAL_SESSION_PHASE');
      state = { ...state, reason: r.ok ? 'ENGINE_FATAL_PHASE — recycled' : `ENGINE_FATAL_PHASE — ${r.reason}`, busy_since: null, phase: null, restarts: state.restarts + (r.ok ? 1 : 0) };
      schedule();
      return;
    }

    // ACTIVE is the engine's in-flight session phase: it is ALIVE WORK.
    //
    // MEASURED (live Qwen3.5-4B through the certified Covert Engine): the
    // engine answers GET /v1/system in 4-103 ms WHILE it is generating, so a
    // busy engine is provably responsive - the supervisor reached it to hear
    // the phase.
    //
    // MEASURED (frozen v5 acceptance run 9): the acceptance suite keeps the
    // engine's single Engine-owned session ACTIVE almost continuously - the
    // measured gap between cases is ~0.1 s, far shorter than the 4 s poll -
    // so a wall-clock busy timer never resets. The old ceiling therefore
    // killed a HEALTHY, WORKING engine about 15 minutes into the run. The
    // engine was terminated at 08:54:38Z, 11 seconds inside the predicted
    // 15-minute mark (the busy period opened at 08:39:49Z with run 8), and
    // every remaining case failed with ENGINE_UNAVAILABLE in 0.7 s: the suite
    // went from 25/28 to 15/28.
    //
    // A busy engine is not recycled. It is doing the operator's work, and
    // killing it destroys that work. The ways out are unchanged:
    //   - the engine's own FATAL phase recycles immediately (above);
    //   - a probe that CANNOT reach the engine is the wedge path, and
    //     recycles after WEDGE_GRACE_MS.
    // The busy duration is still measured and published, so a genuinely stuck
    // engine is VISIBLE to the operator even though it is never guessed at.
    if (probe.busy) {
      const busySince = state.busy_since || Date.now();
      const busyMs = Date.now() - busySince;
      // BUSY_GRACE_MS no longer decides a KILL. It marks when the busy state
      // becomes worth naming out loud, so a genuinely stuck engine is visible
      // to the operator without the supervisor guessing at it.
      const long = busyMs > BUSY_GRACE_MS;
      state = {
        ...state,
        running: true,
        ready: false,
        reason: long
          ? `BUSY — inference in flight for ${Math.round(busyMs / 1000)}s (engine still responsive; not recycled)`
          : `BUSY — inference in flight for ${Math.round(busyMs / 1000)}s`,
        phase: probe.phase,
        busy: true,
        busy_since: busySince,
        wedge_since: null,
      };
      schedule();
      return;
    }

    // Reachable, not ready, not busy: a failed load, a fatal phase, or a
    // startup that has not completed. Only this state is wedge-eligible.
    const unhealthySince = state.wedge_since || Date.now();
    const wedgeMs = Date.now() - unhealthySince;
    if (wedgeMs > WEDGE_GRACE_MS) {
      const r = recycleEngine('WEDGE_TIMEOUT');
      state = { ...state, reason: r.ok ? 'ENGINE_WEDGED — recycled' : `ENGINE_WEDGED — ${r.reason}`, wedge_since: null, phase: null, restarts: state.restarts + (r.ok ? 1 : 0) };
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

/**
 * Terminate the engine THIS supervisor started, and only that one.
 *
 * The process identity is re-verified first. If the identity cannot be
 * confirmed, the termination is REFUSED: uncertain ownership is a refusal,
 * not permission to kill.
 */
function terminateOwnedEngine(reason) {
  const record = ownedEngine();
  if (!record) {
    return { ok: false, reason: 'NO_OWNED_ENGINE', detail: 'this supervisor has no live engine child' };
  }
  const check = verifyOwnership(record);
  if (!check.ok) {
    return { ok: false, reason: check.reason, detail: check.detail ?? null, pid: record.pid };
  }
  try {
    const r = spawnSync('taskkill.exe', ['/PID', String(record.pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: 5000,
    });
    child = null;
    owned = null;
    if (r.status !== 0) {
      return { ok: false, reason: 'KILL_FAILED', detail: `taskkill exited ${r.status}`, pid: record.pid };
    }
    return { ok: true, pid: record.pid, image: check.image, via: reason };
  } catch (err) {
    return { ok: false, reason: 'KILL_FAILED', detail: String(err?.message || err), pid: record.pid };
  }
}

/**
 * Recycle the engine — ONLY the one this supervisor started.
 *
 * The old implementation found the PID holding the engine port and killed
 * it. That terminated any engine on the machine, including one this
 * supervisor never started and does not own. Recycling is now confined to
 * the owned child; everything else is refused.
 */
function recycleEngine(reason = 'RECYCLE') {
  const result = terminateOwnedEngine(reason);
  if (!result.ok) {
    state = {
      ...state,
      reason: `RECYCLE_REFUSED — ${result.reason}: a process this supervisor did not start is never terminated`,
      last_error: result.detail ?? null,
    };
  }
  return result;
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

function portOwnerPid() {
  try {
    const r = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { windowsHide: true, encoding: 'utf8', timeout: 3000 });
    const lines = String(r.stdout || '').split(String.fromCharCode(10));
    const line = lines.find((l) => l.includes(':' + ENGINE_PORT + ' ') && l.includes('LISTENING'));
    const pid = line ? Number(line.trim().split(/\s+/).pop()) : 0;
    return Number.isFinite(pid) && pid > 0 ? pid : null;
  } catch { return null; }
}

export function stopSupervisor() {
  const started = Date.now();
  stopping = true;
  clearTimeout(timer);
  timer = null;

  const stopped = [];
  const failed = [];
  const refused = [];

  // 1. The ONLY process this supervisor may terminate: the child it started.
  const ours = ownedEngine();
  if (ours) {
    const r = terminateOwnedEngine('SHUTDOWN');
    if (r.ok) stopped.push(r.pid);
    else failed.push({ pid: ours.pid, reason: r.reason, detail: r.detail ?? null });
  }

  // 2. The port holder is NEVER terminated on the strength of holding the
  //    port. If it is not our child, it is adopted/borrowed/shared/unknown
  //    and termination is refused — recorded, not performed.
  const owner = portOwnerPid();
  if (owner && owner !== ours?.pid) {
    refused.push({
      pid: owner,
      reason: 'NOT_OWNED_BY_THIS_SUPERVISOR',
      detail: 'a port holder this supervisor did not start is never terminated',
    });
  }

  child = null;
  owned = null;
  state = { ...state, running: false, ready: false, pid: null, ownership: 'none', adopted: false, reason: 'STOPPED' };
  lastStop = {
    started_at: new Date(started).toISOString(),
    elapsed_ms: Date.now() - started,
    owned_pid_at_stop: ours?.pid ?? null,
    port_owner_at_stop: owner,
    stopped,
    failed,
    refused,
  };
  return { ...state, stop_evidence: lastStop };
}

export function supervisorState() {
  return { ...state, stop_evidence: lastStop };
}

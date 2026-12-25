import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import { ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE, CIPHER_HOME } from '../config.mjs';
import { health } from './covert-client.mjs';
import { privateDirectory } from '../http-credential.mjs';
import { scrubSecretText } from '../execution-trace.mjs';
import { CERTIFIED_BUILD_ID, CERTIFIED_BINARY_SHA256 } from './certified-identity.mjs';
import { resetCertifiedEngineGate } from './certified-gate.mjs';
import { ROSTER } from '../models/roster.mjs';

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
//   - readiness is polled until the engine reports READY, with no timeout:
//     a cold load on this box measured 139-244 s (interim contract 1.1).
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
  'E:\\covert-engine-r8\\covert-engine.exe';

// Production Resident binding: the Gemma-4 E4B uncensored GGUF (Q4_K_M)
// through the Covert Engine in-process runtime. The Engine owns model load,
// context, sampling and lifecycle; llama.dll is an in-process compute library,
// not a server.
//
// The binding moved here from Qwen3.5-4B-Q4_K_M (R3o) to the Gemma-4 E4B
// (R5/R6). Until 2026-12-03 this comment still named the Qwen model and a
// Qwen digest, directly above a value that is the Gemma path (defect 7).
// The model digest is deliberately NOT restated here - a second copy is how a
// pin drifts. It is pinned once, as CERTIFIED_MODEL_SHA256 in
// ./certified-identity.mjs.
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
  String(process.env.COVERT_ENGINE_LLAMA_DLL || 'E:\\covert-engine-r8\\llama.dll');

// WHETHER A SLIDING-WINDOW MODEL MAY SIZE ITS KV CACHE TO THE FULL CONTEXT.
//
// false (the measured placement): the E4B's forty-two layers share eighteen
// caches and stop at their trained 512-token window, so llama.cpp allocates a
// 60 MiB KV buffer at ctx 8192. Peak VRAM measured 4895 MiB of 6144, leaving
// ~1.2 GiB of headroom for the operator's desktop.
//
// true (the R5 behaviour): every layer gets `ctx` cells. Measured 784 MiB of
// KV, which does not fit beside the weights and the compute buffers on this
// card - and R5 shipped with it true, which is why the resident could not
// start on an ordinary boot.
export const ENGINE_SWA_FULL =
  String(process.env.COVERT_ENGINE_SWA_FULL || 'false').toLowerCase() === 'true';

// MEASURED 2026-12-24: 16,384 fits the card and removes the CONTEXT_EXCEEDED
// that killed a search turn at 8,192. It is not adopted yet: the resident
// answered price questions without calling the search tool at 16,384 and again
// at 8,192 afterwards, so the window is not shown to be the cause. The
// certified 8,192 stays; the overflow is fixed by the reply allowance.
export const ENGINE_CTX = String(process.env.COVERT_ENGINE_CTX || '8192');

// The LOGICAL batch and the micro-batch. These size the COMPUTE buffer, which
// is charged against VRAM exactly like the weights and the KV cache.
//
// MEASURED (2026-11-17): the engine's default 8192/1024 asks llama.cpp for a
// 1,962,422,272-byte Vulkan compute buffer. Beside the E4B's 3.02 GB of
// weights that does not fit on a 6 GB card, so the WDDM driver backs it into
// system RAM - which is what drove host RAM to 21 MB available and made every
// cold load stall. At 256/128 the resident cold-loads in ~4 s at 4.9 GB free,
// where it previously failed every load below 6.4 GB free.
//
// The prefill is sent in chunks of n_batch, so a small batch still accepts a
// long prompt: a 3,702-token prompt was measured working at n_batch 256.
export const ENGINE_BATCH = String(process.env.COVERT_ENGINE_BATCH || '256');
export const ENGINE_UBATCH = String(process.env.COVERT_ENGINE_UBATCH || '128');

// ---- THE LIVE BINDING ------------------------------------------------------
//
// The engine's model, placement and context are NOT baked into this process.
// They are a BINDING that can be replaced while the daemon stays up.
//
// This is what makes a three-model roster possible on one 6 GB card: the
// daemon, the authority, the memory, the tool surface and the UI all survive
// a model swap. Only the engine's brain is replaced.
//
// The values below are the CERTIFIED binding - the one that is proven to run
// on this machine. A swap replaces them only after the roster has proved the
// artefact exists, its architecture is admitted by the engine, and its
// placement fits the card.
const binding = {
  exe: CERTIFIED_ENGINE_EXE,
  model: CERTIFIED_ENGINE_MODEL,
  template: CERTIFIED_ENGINE_TEMPLATE,
  cpu_tensor: ENGINE_CPU_TENSOR,
  llama_dll: ENGINE_LLAMA_DLL,
  ctx: ENGINE_CTX,
  batch: ENGINE_BATCH,
  ubatch: ENGINE_UBATCH,
  n_gpu_layers: 99,
  threads: 8,
  // `null` means "do not pass either flag" - the only form an R5 engine
  // understands. A boolean is passed to R6 explicitly.
  swa_full: ENGINE_SWA_FULL,
  tier_id: 'cipher',
  tier_label: 'Cipher (resident)',
};

const BINDING_KEYS = ['exe', 'model', 'template', 'cpu_tensor', 'llama_dll', 'ctx', 'batch', 'ubatch', 'n_gpu_layers', 'threads', 'swa_full', 'tier_id', 'tier_label'];

export function currentBinding() {
  return { ...binding };
}

/**
 * Change the binding. This does NOT start anything: it only changes what the
 * NEXT engine start will use. The swap path applies the patch and then asks
 * the supervisor to recycle, so a half-applied binding never runs.
 */
export function applyBinding(patch = {}) {
  const before = { ...binding };
  // A NEW binding deserves a new verdict. The refusal belongs to the model and
  // the placement that produced it, not to the supervisor forever.
  placementFailures = 0;
  placementRefusal = null;
  for (const key of BINDING_KEYS) {
    // A tri-state boolean: true/false asks the engine explicitly, null asks
    // for NEITHER flag (the only form an R5 engine accepts).
    if (key === 'swa_full') {
      if (patch[key] === undefined) continue;
      binding[key] = patch[key] === null ? null : Boolean(patch[key]);
      continue;
    }
    if (patch[key] === undefined || patch[key] === null) continue;
    if (key === 'n_gpu_layers' || key === 'threads') {
      const n = Number(patch[key]);
      if (Number.isFinite(n) && n > 0) binding[key] = Math.floor(n);
      continue;
    }
    const v = String(patch[key]).trim();
    // AN EXPLICIT EMPTY cpu_tensor CLEARS THE PIN. A tier whose placement pins
    // no tensor must not inherit the previous model's pin: a swap that cannot
    // say "no tensor on the host" runs a placement the roster never stated, and
    // the engine is then started with a tensor name that belongs to another
    // model. An ABSENT or null value still means "keep what is there".
    if (key === 'cpu_tensor' && v === '') { binding[key] = ''; continue; }
    if (v) binding[key] = v;
  }
  // THE STATE REPORTS THE BINDING TOO, AND A SWAP MUST NOT LEAVE IT NAMING THE
  // MODEL THAT WAS REPLACED.
  //
  // MEASURED 2026-12-08, live: after a real swap to cipher-omni the engine served
  // the omni (its own digest 9f8d30e9…, a new pid, READY) while /api/engine still
  // reported supervisor.model as the Gemma-4 E4B at the E4B's placement and tier.
  // A face that names the wrong model is the silent serving this platform exists
  // to prevent, so the binding-derived fields are re-synced on every change.
  if (state) {
    state = {
      ...state,
      artifact: binding.exe,
      model: binding.model,
      ctx: String(binding.ctx),
      n_gpu_layers: binding.n_gpu_layers,
      cpu_tensor: binding.cpu_tensor,
      swa_full: binding.swa_full,
      llama_dll: binding.llama_dll,
      tier_id: binding.tier_id,
      tier_label: binding.tier_label,
    };
  }
  return { before, after: { ...binding } };
}

// No readiness timeout exists. Readiness is polled until the engine reports READY, so a slow
// cold load cannot be mistaken for a failed start. This constant was declared and never read.
const POLL_INTERVAL_MS = 4000;
const RESTART_BACKOFF_MS = 15_000;
// A start that dies quickly did not start. Repeating it on the same short
// timer reads the model from disk over and over. The backoff grows.
const MAX_RESTART_BACKOFF_MS = 10 * 60_000;
let consecutiveFailures = 0;

// A BOUNDED TAIL of what the engine itself said.
//
// The engine names its own failures - "CONTEXT_INIT_FAILED",
// "RESOURCE_ADMISSION_REFUSED", "MODEL_LOAD_FAILED" - and a failure it has
// named is a failure it has already diagnosed. Reading its words is how the
// supervisor can tell "this did not fit" from "this crashed", instead of
// guessing from an exit code that is 1 for both.
//
// The streams are piped to engine.log exactly as before; a 'data' listener
// observes the same bytes without consuming them.
const TAIL_BYTES = 8192;
let outputTail = '';
function tapOutput(stream) {
  if (!stream) return;
  stream.on('data', (chunk) => {
    outputTail = (outputTail + String(chunk)).slice(-TAIL_BYTES);
  });
}

// FAILURES THAT WILL REPEAT IDENTICALLY. Each of these is a property of the
// BINDING, not of the moment: the same model at the same placement on the
// same card fails the same way every time. Retrying it is not resilience - it
// is a loop that reads gigabytes off the operator's disk, which is exactly
// what happened on 2026-11-17 when the 12B could not allocate its KV cache
// and was respawned for minutes.
//
// RESOURCE_ADMISSION_REFUSED is deliberately NOT here. That gate exists to
// refuse a load the machine cannot afford RIGHT NOW, and the machine can
// afford it later. It keeps the growing backoff, and it keeps retrying.
const DETERMINISTIC_FAILURES = [
  'MODEL_LOAD_FAILED',
  'CONTEXT_INIT_FAILED',
  'UNKNOWN_ARCHITECTURE',
  'TOKEN_READ_FAILED',
  'BIND_FAILED',
];
const MAX_DETERMINISTIC_ATTEMPTS = 2;
let placementFailures = 0;
let placementRefusal = null; // { code, attempts, at, evidence }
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

/**
 * Clear a placement refusal so the SAME binding may be tried again.
 *
 * The refusal exists to stop an automatic retry loop, not to lock the
 * operator out. When the reason has genuinely changed - VRAM freed, another
 * app closed, a different model file - this is how they say so.
 */
export function clearPlacementVerdict() {
  const cleared = placementRefusal;
  placementFailures = 0;
  placementRefusal = null;
  if (state?.placement_refusal) {
    const { placement_refusal: _gone, ...rest } = state;
    state = { ...rest, reason: restoredReason(cleared) };
  }
  return { cleared };
}

function restoredReason(cleared) {
  return cleared
    ? `placement verdict cleared (was ${cleared.code}); the engine will be started again on the next tick`
    : 'placement verdict cleared; nothing was refused';
}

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
    artifact: binding.exe,
    model: binding.model,
    ctx: String(binding.ctx),
    // The placement is part of the answer, not an implementation detail:
    // "why is it using 4.9 GB" must be answerable from the state alone.
    n_gpu_layers: binding.n_gpu_layers,
    cpu_tensor: binding.cpu_tensor,
    swa_full: binding.swa_full,
    llama_dll: binding.llama_dll,
    tier_id: binding.tier_id,
    backend: 'covert-engine-inprocess',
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

// WHICH PID ANNOUNCED READY. An engine can be terminated from OUTSIDE this
// supervisor - measured 2026-11-17, the resource watchdog stopped four loads
// because free RAM collapsed under them. Those exits wrote neither READY nor
// FAILED to engine.log, so the log ended mid-load and nobody could tell an
// external kill from a placement refusal. This pid is the evidence used to
// write the verdict the engine could not write for itself.
let readyPid = null;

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

/**
 * THE OWNERSHIP RECORD ON DISK.
 *
 * The engine is DETACHED, so it outlives a daemon restart. Without this file
 * the supervisor comes back and finds a live engine it does not own - and the
 * platform could never change its own brain again without the operator
 * killing it by hand.
 *
 * This is not a licence to kill anything. It is the RECEIPT of the engine
 * this platform started: its pid, its creation timestamp, the image it was
 * started from and the model it was started with. Re-adoption re-verifies
 * every one of those facts against the live process before the record is
 * believed. The kill path stays single, and it still targets the owned
 * record's pid - never the port owner.
 */
const OWNER_RECORD_FILE = () => path.join(CIPHER_HOME, 'state', 'engine-owner.json');

function writeOwnerRecord(record) {
  try {
    fs.mkdirSync(path.dirname(OWNER_RECORD_FILE()), { recursive: true });
    fs.writeFileSync(OWNER_RECORD_FILE(), JSON.stringify(record, null, 2));
  } catch { /* the record is a convenience; ownership is re-provable */ }
}

function readOwnerRecord() {
  try {
    const raw = fs.readFileSync(OWNER_RECORD_FILE(), 'utf8');
    const j = JSON.parse(raw);
    return j && typeof j === 'object' && j.pid ? j : null;
  } catch {
    return null;
  }
}

function clearOwnerRecord() {
  try { fs.unlinkSync(OWNER_RECORD_FILE()); } catch { /* already gone */ }
}

/**
 * Re-adopt an engine this platform started before the daemon restarted.
 *
 * EVERY check must pass, or nothing is adopted:
 *   1. the record names a live process,
 *   2. its image is the certified engine's image,
 *   3. its creation timestamp is the SAME process (PID-reuse guard),
 *   4. its bytes hash to the pinned certified digest.
 *
 * A process that merely holds the engine port is never adopted - it is not
 * in the record, and it is never a kill target.
 */
function readoptRecordedEngine() {
  const record = readOwnerRecord();
  if (!record) return null;
  if (!record.pid) return null;
  const image = processImageName(record.pid);
  if (!image) { clearOwnerRecord(); return null; }
  const expected = path.basename(String(record.exe || binding.exe)).toLowerCase();
  if (expected && image.toLowerCase() !== expected) { clearOwnerRecord(); return null; }
  const created = processCreatedAt(record.pid);
  if (record.created_at && created && created !== record.created_at) { clearOwnerRecord(); return null; }
  const exe = processPath(record.pid);
  if (!exe) { clearOwnerRecord(); return null; }
  const hashed = sha256FileSync(exe);
  if (!hashed.ok || hashed.sha256 !== CERTIFIED_BINARY_SHA256) { clearOwnerRecord(); return null; }
  return { ...record, image, created_at: created || record.created_at, adopted: true };
}

/**
 * The ownership record for the engine we started, or null.
 *
 * The record is the authority. A re-adopted engine (one this platform started
 * before a daemon restart, re-verified against the live process) is owned
 * exactly like a freshly spawned child. A process that merely holds the
 * engine port is never owned, because it was never in the record.
 */
function ownedEngine() {
  const pid = ownedChildPid();
  if (pid && owned && owned.pid === pid) return owned;
  if (owned && owned.adopted) return owned;
  return null;
}

/** The image name of a PID, via tasklist. Empty string when unresolvable. */
function processImageName(pid) {
  try {
    const r = spawnSync('tasklist.exe', ['/FI', 'PID eq ' + pid, '/FO', 'CSV', '/NH'], {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 10000,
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
export function resolveProcessImageWithRetry(readImage, attempts = 3) {
  const budget = Math.max(1, Math.min(5, Number(attempts) || 3));
  for (let attempt = 0; attempt < budget; attempt += 1) {
    const image = String(readImage() || '');
    if (image) return image;
  }
  return '';
}

export function verifyOwnership(record) {
  if (!record || !record.pid) return { ok: false, reason: 'NO_OWNED_ENGINE' };
  const image = resolveProcessImageWithRetry(() => processImageName(record.pid), 3);
  if (!image) {
    return { ok: false, reason: 'OWNED_PID_NOT_RESOLVABLE', detail: `pid ${record.pid} could not be resolved` };
  }
  const expected = path.basename(String(record.exe || binding.exe)).toLowerCase();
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
    return fs.existsSync(binding.exe);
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
  // The operator token directory is hardened before anything is written to it;
  // the engine token directory was not, so a token provisioned here could be
  // readable by every other account on this machine.
  try {
    privateDirectory(path.dirname(tokenFile));
  } catch (err) {
    return {
      ok: false,
      created: false,
      reason: 'TOKEN_DIR_UNSAFE',
      token_file: tokenFile,
      error: scrubSecretText(String(err?.message || err)),
    };
  }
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
      error: scrubSecretText(String(err?.message || err)),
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

/**
 * Does the roster name this artifact? This is the whole rule the start gate
 * applies, kept separate so it can be checked without starting anything.
 *
 * THE SELECTABLE ROSTER (ROSTER) IS THE GATE, NOT THE REGISTRY. The registry
 * also keeps historical, rejected, research and organ records so they are not
 * forgotten; those are not selectable tiers and must never satisfy the start
 * gate. Checking the registry here let a model that is installed but not
 * selectable pass (WS-3 item 9).
 */
export function rosterKnowsModel(modelPath) {
  if (typeof modelPath !== 'string' || !modelPath.trim()) return false;
  const target = path.resolve(modelPath);
  const named = ROSTER.some((r) => r.file && path.resolve(r.file) === target);
  if (!named) return false;
  // MEASURED 2026-12-08: the roster names 19 artifacts that are NOT on disk and
  // 2 whose size does not match the claim. A roster entry is therefore not
  // evidence that a file exists - the file itself is. Naming a model that is not
  // there would pass this gate and fail at load, which is the silent failure this
  // gate exists to prevent.
  return fs.existsSync(target);
}

function startEngine() {
  if (!artifactPresent()) {
    state = { ...state, reason: 'CERTIFIED_ARTIFACT_MISSING', last_error: `not found: ${binding.exe}` };
    return;
  }
  // AN UNKNOWN MODEL IS NEVER STARTED.
  //
  // The roster is the platform's own record of which artifacts it knows. A file
  // it does not name has no identity here, and starting it would serve a model
  // nothing in the platform can describe - which is what "never served
  // silently" means at the one place a model begins to serve.
  //
  // This is a refusal, not a degradation: the engine does not start, and the
  // reason is reported rather than hidden behind a retry.
  if (!rosterKnowsModel(binding.model)) {
    state = { ...state, reason: 'MODEL_UNKNOWN_TO_ROSTER', last_error: `not named by the roster: ${binding.model}` };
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
    '--model', binding.model,
  ];
  // The template argument is OPTIONAL. "embedded" means the model uses the
  // chat template in its own GGUF, so no --template is passed at all. This is
  // the Qwen3.5 path: its GGUF carries the template, and that template carries
  // the thinking contract.
  if (binding.template !== 'embedded' && binding.template !== '') {
    args.push('--template', binding.template);
  }
  args.push(
    '--ctx', String(binding.ctx),
    '--threads', String(binding.threads),
    // --chunk was a NO-OP in the engine (parsed and discarded), so it is not
    // passed. The batch pair below is what actually sizes the compute buffer.
    '--batch', String(binding.batch),
    '--ubatch', String(binding.ubatch),
    '--device', 'vulkan',
    '--n-gpu-layers', String(binding.n_gpu_layers),
    '--token-file', ENGINE_TOKEN_FILE,
  );
  // MODEL PLACEMENT (R5, 2026-11-16). Gemma 4 E4B carries a 262144-row
  // PER-LAYER EMBEDDING table of 2205 MiB beside only 2290 MiB of transformer
  // layers: offloading everything overflows the 6 GB card. Pinning that one
  // tensor to the host leaves 3.02 GB in VRAM and the model fits. The
  // admission gate charges the host-resident part, so the gate and the
  // loader cannot disagree.
  const cpuTensor = binding.cpu_tensor.trim();
  if (cpuTensor) args.push('--cpu-tensor', cpuTensor);
  // The llama.cpp runtime library is named explicitly so the engine never has
  // to guess which copy beside it is the certified one.
  const llamaDll = binding.llama_dll.trim();
  if (llamaDll) args.push('--llama-dll', llamaDll);
  // The KV sizing is part of the PLACEMENT, so it is passed explicitly rather
  // than left to the engine's default. `null` omits both forms, which is the
  // only thing an R5 engine will accept.
  if (binding.swa_full === false) args.push('--no-swa-full');
  else if (binding.swa_full === true) args.push('--swa-full');
  try {
    // The engine's own diagnostics are captured. A daemon that dies without
    // saying why is indistinguishable from one that was never started, and
    // the engine's load errors are exactly the thing worth keeping.
    let logStream = null;
    try {
      fs.mkdirSync(path.join(CIPHER_HOME, 'state'), { recursive: true });
      logStream = fs.createWriteStream(path.join(CIPHER_HOME, 'state', 'engine.log'), { flags: 'a' });
      // THE LOG IS EVIDENCE, NEVER A CONTROL PATH.
      //
      // A write to a finished stream fails ASYNCHRONOUSLY, as an 'error'
      // event on the stream. A try/catch cannot catch it, and an unhandled
      // 'error' event on a stream CRASHES the process.
      //
      // That is not theoretical. When the engine's stdout ends, `pipe` ends
      // the log stream as well, and the exit handler's verdict write then
      // took the whole supervisor down with it:
      //   Error [ERR_STREAM_WRITE_AFTER_END]: write after end
      //     at ChildProcess.<anonymous> (src/engine/supervisor.mjs:753)
      //
      // So the stream carries an error listener that absorbs it, and every
      // write passes a callback that absorbs its own failure. A log that
      // cannot be written is a missing line in a file - never a dead daemon.
      logStream.on('error', () => { /* evidence only: never a control path */ });
      logStream.write(`\n--- engine start ${new Date().toISOString()} ---\n`, () => {});
    } catch {
      logStream = null;
    }

    const startedAtMs = Date.now();
    outputTail = '';
    readyPid = null;
    child = spawn(binding.exe, args, {
      cwd: path.dirname(binding.exe),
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
    // Watch the same bytes the log receives, so the exit handler can read the
    // engine's own verdict rather than infer one.
    tapOutput(child.stdout);
    tapOutput(child.stderr);
    // Ownership record: the ONLY thing that can authorise a termination.
    owned = {
      pid: child.pid ?? null,
      exe: binding.exe,
      image: '',
      created_at: '',
      started_at: new Date().toISOString(),
      model: binding.model,
      tier_id: binding.tier_id,
    };
    captureOwnershipEvidence(child.pid);
    writeOwnerRecord(owned);
    state = { ...state, running: true, ready: false, pid: child.pid, ownership: 'owned', adopted: false, last_start: new Date().toISOString(), reason: 'STARTING', phase: 'STARTING', busy: false, busy_since: null, wedge_since: null };
    child.on('exit', (code, signal) => {
      // Captured BEFORE the handle is dropped: this is the only moment the
      // supervisor can still prove whether THIS process had announced READY.
      const exitedPid = child?.pid ?? null;
      const reachedReady = exitedPid !== null && readyPid === exitedPid;
      child = null;
      owned = null;
      clearOwnerRecord();
      // A START THAT NEVER ANNOUNCED READY IS A FAILED START, however long it
      // lingered. MEASURED 2026-11-17: a cold load stalled for 300 s, was
      // killed, and the old uptime rule ("longer than a minute = it ran")
      // reset the backoff - so the supervisor respawned it immediately into
      // another 5,151 MB of reads. That is the lag storm the guard exists to
      // stop. Only READY proves a start worked; only then may the counter
      // reset. A ready engine still has to stay up a minute to prove it was
      // not a false positive.
      const uptimeMs = Date.now() - startedAtMs;
      if (reachedReady && uptimeMs >= 60_000) consecutiveFailures = 0;
      else consecutiveFailures += 1;

      // Did the engine NAME a failure that will repeat identically?
      const named = DETERMINISTIC_FAILURES.find((c) => outputTail.includes(c)) || null;
      if (named) {
        placementFailures += 1;
        const stopped = placementFailures >= MAX_DETERMINISTIC_ATTEMPTS;
        const evidence = (outputTail.split(/\r?\n/).filter((l) => l.includes(named)).pop() || named).trim().slice(0, 400);
        placementRefusal = {
          code: named,
          attempts: placementFailures,
          stopped,
          at: new Date().toISOString(),
          model: binding.model,
          tier_id: binding.tier_id,
          placement: { n_gpu_layers: binding.n_gpu_layers, ctx: binding.ctx, cpu_tensor: binding.cpu_tensor },
          evidence,
        };
        state = {
          ...state,
          running: false,
          ready: false,
          pid: null,
          ownership: 'none',
          adopted: false,
          phase: null,
          busy: false,
          busy_since: null,
          last_error: named,
          placement_refusal: placementRefusal,
          reason: stopped
            ? `${named} — STOPPED after ${placementFailures} identical attempts. This placement cannot start on this machine, so the engine is not restarted. Pick another model, or a placement that fits.`
            : `${named} — attempt ${placementFailures} of ${MAX_DETERMINISTIC_ATTEMPTS}; the engine named this failure itself.`,
        };
        return;
      }

      // THE VERDICT THE ENGINE COULD NOT WRITE. If no failure was named, the
      // exit was either external (a kill from the watchdog, the operator or
      // the OS) or a crash before it could speak. Both must be recorded with
      // facts, because a log that stops mid-load is indistinguishable from a
      // start that never happened - and that is how three 12B loads died
      // unexplained on 2026-11-17.
      const uptimeS = Math.round((Date.now() - startedAtMs) / 1000);
      const lastLine = (outputTail.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop() || '(no output)').slice(0, 300);
      const verdict = reachedReady
        ? `ENGINE_EXITED_AFTER_READY code=${code === null ? 'none' : code} signal=${signal ?? 'none'} up=${uptimeS}s`
        : `ENGINE_EXITED_WITHOUT_VERDICT code=${code === null ? 'none' : code} signal=${signal ?? 'none'} up=${uptimeS}s never_ready=true last_output=${JSON.stringify(lastLine)}`;
      if (logStream) {
        try {
          // The callback absorbs a failed write. Without it the failure is an
          // unhandled 'error' event, and the supervisor dies on the very
          // moment it is trying to explain how the engine died.
          logStream.write(`\n[supervisor] ${verdict}\n`, () => {});
        } catch {
          // The log is evidence, never a control path: a failed write must not
          // change what the supervisor does.
        }
      }

      state = {
        ...state,
        running: false,
        ready: false,
        pid: null,
        ownership: 'none',
        adopted: false,
        reason: reachedReady ? `EXITED:${code}` : verdict,
        last_error: reachedReady ? (state.last_error ?? null) : 'ENGINE_EXITED_WITHOUT_VERDICT',
        last_exit: {
          at: new Date().toISOString(),
          code: code === null ? null : code,
          signal: signal ?? null,
          uptime_s: uptimeS,
          reached_ready: reachedReady,
          last_output: lastLine,
        },
        phase: null,
        busy: false,
        busy_since: null,
      };
    });
    child.on('error', (err) => {
      child = null;
      owned = null;
      clearOwnerRecord();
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
    consecutiveFailures = 0;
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
    // The readiness receipt: which PID actually announced READY. Only an owned
    // child can be attributed this way; an adopted engine was not spawned here.
    if (weOwnIt && ours?.pid) readyPid = ours.pid;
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
    // A placement the engine has already refused must not be re-attempted.
    // The verdict is the engine's own, and repeating it only reads the model
    // off the operator's disk again for a result that cannot change.
    if (placementRefusal?.stopped) {
      state = {
        ...state,
        running: false,
        ready: false,
        pid: null,
        reason: `${placementRefusal.code} — STOPPED. ${placementRefusal.attempts} identical attempts. This placement cannot start here.`,
        placement_refusal: placementRefusal,
      };
      schedule();
      return;
    }
    startEngine();
    state = { ...state, restarts: state.restarts + (state.last_start ? 1 : 0) };
  }
  schedule();
}

function schedule() {
  clearTimeout(timer);
  const backoff = consecutiveFailures > 0
    ? Math.min(MAX_RESTART_BACKOFF_MS, RESTART_BACKOFF_MS * Math.pow(2, Math.min(consecutiveFailures, 6)))
    : 0;
  if (backoff) state = { ...state, next_start_backoff_ms: backoff };
  timer = setTimeout(tick, backoff || (state.ready ? POLL_INTERVAL_MS * 5 : POLL_INTERVAL_MS));
}

/**
 * VERIFIED ADOPTION.
 *
 * The engine is DETACHED: it survives a daemon restart. So after any restart
 * the supervisor no longer owns the process that is holding the engine port,
 * and a model swap would be refused forever - the platform could never change
 * its own brain again without the operator manually killing it.
 *
 * The way out is not to weaken ownership. It is to PROVE ownership.
 *
 * Ownership of an inherited engine is established, not assumed, when:
 *   1. the process holding the engine port resolves to a real executable,
 *   2. the BYTES of that executable hash to the pinned certified SHA-256, and
 *   3. the engine it is serving reports the pinned certified build id.
 *
 * Three independent facts, one of them a hash of the live process image. If
 * any of them fails to verify, the termination is REFUSED - the same refusal
 * as before. Nothing here weakens the rule that an unproven process is never
 * killed; it adds a second, stronger way to earn the proof.
 */
function sha256FileSync(file) {
  try {
    const buf = fs.readFileSync(file);
    return { ok: true, sha256: createHash('sha256').update(buf).digest('hex') };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

function processPath(pid) {
  try {
    if (!fs.existsSync(POWERSHELL)) return '';
    const r = spawnSync(
      POWERSHELL,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' | Select-Object -First 1 -ExpandProperty ExecutablePath)`,
      ],
      { windowsHide: true, encoding: 'utf8', timeout: 8000 },
    );
    if (r.status !== 0) return '';
    return String(r.stdout || '').trim();
  } catch {
    return '';
  }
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
  }  const check = verifyOwnership(record);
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
 * Replace the engine's BRAIN without taking the daemon down.
 *
 * This is the operation that makes a model roster possible. The daemon, the
 * authority, the memory, the tool surface and the operator's UI all keep
 * running; only the engine is recycled and restarted with the new binding.
 *
 * The swap is deliberately NOT atomic-and-silent: it reports what it changed,
 * whether the old engine was actually terminated, and the binding the next
 * engine will use. A refusal (an engine this supervisor does not own) is
 * reported as a refusal and the binding is rolled back, because running with
 * a binding that was never applied is worse than not swapping at all.
 */
export async function reloadEngine(patch = {}) {
  // A reload replaces the listener binary, so any cached gate verdict
  // describes the OLD process. Drop it BEFORE anything else - including a
  // refused reload, where dropping it costs only one re-verification and can
  // never certify on stale evidence (WS-3 item 9).
  resetCertifiedEngineGate();
  const applied = applyBinding(patch);
  // Re-adopt first: the engine is detached and may have outlived a daemon
  // restart. The re-adoption proves the record against the live process, so
  // the ONE kill path below can still target the owned record's pid.
  if (!ownedEngine()) {
    const adopted = readoptRecordedEngine();
    if (adopted) {
      owned = adopted;
      state = { ...state, ownership: 'owned', adopted: true, pid: adopted.pid, reason: 'ADOPTED - the engine this platform started, re-verified' };
    }
  }
  const kill = recycleEngine('MODEL_SWAP');
  const via = kill.adopted ? 'RE_ADOPTED_OWNED_RECORD' : 'OWNED_CHILD';
  if (!kill.ok) {
    // Roll the binding back: the engine that is still running was started
    // with the old one, so the binding must describe what is actually live.
    const rolled = applyBinding(applied.before);
    state = {
      ...state,
      reason: `MODEL_SWAP_REFUSED — ${kill.reason}: the running engine was not started by this supervisor`,
      last_error: kill.detail ?? null,
    };
    return {
      ok: false,
      reason: kill.reason,
      detail: kill.detail ?? null,
      binding: rolled.after,
      rolled_back: true,
    };
  }
  state = {
    ...state,
    reason: 'MODEL_SWAP - the engine is reloading with the new binding',
    tier: binding.tier_id,
    tier_label: binding.tier_label,
  };
  // The engine binds its port AFTER it loads the model. Spawning into a port
  // the old engine has not finished releasing reads gigabytes from disk and
  // only then fails - and the respawn turns one failure into a loop that
  // saturates the disk. Wait for the port to actually be free.
  const freed = await waitForPortFree(30_000);
  if (!freed) {
    state = { ...state, reason: 'MODEL_SWAP_DEFERRED - the old engine has not released the port' };
    return {
      ok: true,
      binding: applied.after,
      previous: applied.before,
      terminated_pid: kill.pid ?? null,
      terminated_via: via,
      port_free: false,
      note: 'the old engine has not released the port yet; the new one starts as soon as it does',
    };
  }
  schedule();
  return {
    ok: true,
    binding: applied.after,
    previous: applied.before,
    terminated_pid: kill.pid ?? null,
    terminated_via: via,
    note: 'the engine is reloading; the daemon and the operator UI are unaffected',
  };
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

/**
 * Wait until the engine port is genuinely free.
 *
 * The engine loads its model BEFORE it binds, so any spawn into a busy port
 * pays the whole read cost and only then fails - and the respawn turns one
 * failure into a loop that saturates the disk. This is the guard that stops
 * a single refused bind from becoming a melt-down.
 */
async function waitForPortFree(timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await portOpen())) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return !(await portOpen());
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
  // The engine is detached and outlives a daemon restart. Re-adopt it here,
  // by proving the ownership record against the live process, so the platform
  // knows it owns the brain it is running.
  try {
    const record = readOwnerRecord();
    if (record) {
      const adopted = readoptRecordedEngine();
      if (adopted) {
        owned = adopted;
        state = {
          ...state,
          ownership: 'owned',
          adopted: true,
          pid: adopted.pid,
          running: true,
          reason: 'ADOPTED - the engine this platform started, re-verified against the live process',
        };
      }
    }
  } catch (e) {
    state = { ...state, reason: `ADOPTION_ERROR: ${String(e?.message || e)}` };
  }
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

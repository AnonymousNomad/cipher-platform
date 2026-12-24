import fs from 'node:fs';
import crypto from 'node:crypto';
import { exec } from '../workstation/v0/proc.mjs';
import { ENGINE_PORT } from '../config.mjs';
import { system as engineSystem, models as engineModels, readToken } from './covert-client.mjs';
import {
  CERTIFIED_BUILD_ID,
  CERTIFIED_BINARY_SHA256,
  CERTIFIED_ARTIFACT,
  CERTIFIED_MODEL_SHA256,
  readCertification,
} from './certified-identity.mjs';
import { certifiedDigests } from '../models/certification.mjs';

// Certified Engine identity gate.
//
// Cipher's resident-inference path must terminate in the CERTIFIED Covert
// Engine. "Reachable on the right port" is not identity. This gate proves
// three things and refuses anything less:
//
//   1. the daemon answers GET /v1/system with the certified bearer token,
//   2. the identity it reports (`engine.build_id`) equals the pinned certified
//      build id,
//   3. the BYTES of the process that owns the loopback port hash to the
//      pinned certified binary SHA-256.
//
// (3) is the strong one: it ties the running listener to the certified
// artifact, not merely to a build id string the daemon printed. A build id is
// a claim; the hash of the live process image is evidence.
//
// Refusal vocabulary (never silently degraded):
//   ENGINE_UNREACHABLE / NO_TOKEN / UNAUTHORIZED
//   BUILD_ID_MISMATCH / BINARY_HASH_MISMATCH / LISTENER_UNRESOLVED
//   MODEL_HASH_MISMATCH / MODEL_IDENTITY_UNAVAILABLE (when a model hash is pinned)
//   CERTIFIED
//
// A check that could not be COMPLETED is not a statement about the engine.
// MEASURED 2026-12-04: under load the port-owner lookup took 28 s and returned
// nothing, and a probe deadline means a socket accepted the request and did
// not answer in time. Both were reported with the vocabulary of an engine
// that is absent or wrong, so the router told the operator it could not reach
// a model that had answered and matched its build id and model digest.
// Those events now carry identity_check_incomplete: true and their own
// reasons - PROBE_TIMEOUT, LISTENER_LOOKUP_INCOMPLETE - so a reader never has
// to guess whether the engine was judged or merely not finished with.

const PORT_PROBE_UNUSED = null;

// THE WHOLE FILE IS HASHED. This used to stop at 64 MiB
// (`end: maxBytes - 1`), so a listener binary larger than the cap was judged
// on a prefix and a tampered tail would have passed. The certified binary is
// 747,008 bytes today, so the cap was moot until it was not: the boundary of
// the evidence is the end of the file, never a truncation limit.
function sha256File(file) {
  return new Promise((resolve) => {
    let h;
    try {
      h = crypto.createHash('sha256');
      const s = fs.createReadStream(file);
      s.on('data', (c) => h.update(c));
      s.on('error', (e) => resolve({ ok: false, error: String(e?.message || e) }));
      s.on('end', () => resolve({ ok: true, sha256: h.digest('hex') }));
    } catch (err) {
      resolve({ ok: false, error: String(err?.message || err) });
    }
  });
}

// Resolve the PID that owns the loopback engine port.
//
// MEASURED 2026-12-04: both probes ran INSIDE a PowerShell process, so every
// lookup paid a PowerShell start; under load one took 28 s and returned
// nothing, and the gate reported LISTENER_UNRESOLVED - the same word it uses
// when the port has no owner at all. netstat.exe answers the same question
// from the OS's own table without a shell, so it goes first and PowerShell is
// the fallback.
//
// The answer says WHICH event happened: an owner was found, a lookup completed
// and there is no owner, or no lookup completed at all.
async function listenerPid(port, execImpl = exec) {
  const netstat = async () => {
    const r = await execImpl('netstat.exe', ['-ano', '-p', 'TCP'], { timeoutMs: 15000 });
    if (r.timedOut || r.error === 'SPAWN_FAILED' || r.error === 'ENOENT') return { completed: false, pid: null };
    let pid = null;
    for (const line of String(r.stdout || '').split(/\r?\n/)) {
      const m = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/);
      if (m && Number(m[1]) === Number(port)) { pid = Number(m[2]); break; }
    }
    return { completed: true, pid: Number.isFinite(pid) && pid > 0 ? pid : null };
  };
  const powershell = async () => {
    const script = `$ErrorActionPreference='SilentlyContinue'
$c = Get-NetTCPConnection -State Listen -LocalPort ${port}
if ($c) { $c | Select-Object -First 1 -ExpandProperty OwningProcess }`;
    const r = await execImpl('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeoutMs: 20000 });
    if (r.timedOut || r.error === 'SPAWN_FAILED' || r.error === 'ENOENT') return { completed: false, pid: null };
    const pid = Number(String(r.stdout || '').trim().split(/\s+/)[0]);
    return { completed: true, pid: Number.isFinite(pid) && pid > 0 ? pid : null };
  };
  let completed = false;
  for (const probe of [netstat, powershell]) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const r = await probe();
      if (r.completed) completed = true;
      if (r.pid) return { pid: r.pid, lookup: 'resolved' };
    }
  }
  return { pid: null, lookup: completed ? 'no-owner' : 'incomplete' };
}

// Resolve the executable path of a PID (read-only).
async function processPath(pid, execImpl = exec) {
  const script = `$ErrorActionPreference='SilentlyContinue'
$p = Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}"
if ($p) { $p.ExecutablePath }`;
  const r = await execImpl('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeoutMs: 20000 });
  if (r.timedOut || r.error === 'SPAWN_FAILED' || r.error === 'ENOENT') return { path: null, completed: false };
  const p = String(r.stdout || '').trim();
  return { path: p || null, completed: true };
}

// The gate. Returns a verdict object; never throws, never guesses.
export async function verifyCertifiedEngine({ port = ENGINE_PORT, execImpl = exec } = {}) {
  const rec = readCertification();
  const base = {
    checked_at: new Date().toISOString(),
    certified: false,
    reason: null,
    build_id_expected: CERTIFIED_BUILD_ID,
    binary_sha256_expected: CERTIFIED_BINARY_SHA256,
    certification: rec,
  };
  // Which certified brain is answering - filled in when the loaded model's
  // digest is verified against the pinned resident or the certified roster.
  let modelTie = null;

  if (!readToken()) {
    return { ...base, reason: 'NO_TOKEN' };
  }

  const sys = await engineSystem();
  if (!sys?.ok) {
    // A probe that ABORTS is not an engine that is ABSENT. On loopback the
    // socket connects at once, so a deadline means something accepted the
    // request and did not answer in time. The client already distinguishes the
    // two events (timed_out); collapsing them here is what let the router say
    // "I can't reach my certified local model" about a model that was busy.
    const unauthorized = sys?.status === 401 || sys?.status === 403;
    const deadline = sys?.timed_out === true;
    return {
      ...base,
      reason: unauthorized ? 'UNAUTHORIZED' : deadline ? 'PROBE_TIMEOUT' : 'ENGINE_UNREACHABLE',
      identity_check_incomplete: deadline,
      detail: sys?.error || null,
    };
  }

  const observedBuild = sys.body?.engine?.build_id || null;
  if (observedBuild !== CERTIFIED_BUILD_ID) {
    return { ...base, reason: 'BUILD_ID_MISMATCH', build_id_observed: observedBuild };
  }

  // The engine binary is certified independently of whichever resident model
  // is loaded. When a model hash is pinned, the loaded artifact must match it;
  // otherwise a different brain could answer under the same engine identity.
  // /v1/system exposes only the file name, so the authoritative hash comes
  // from /v1/models.loaded.
  //
  // THE ROSTER. With more than one certified brain, the pin is a SET: the
  // resident's own pinned digest, plus every digest that has been certified
  // in the model certification record. The check is NOT looser - an
  // uncertified artifact still fails - but a brain we certified by measurement
  // is allowed to answer under Cipher's identity instead of being refused.
  let observedModelSha = null;
  let modelFileName = sys.body?.engine?.model ?? null;
  const rosterDigests = certifiedDigests();
  if (CERTIFIED_MODEL_SHA256 || rosterDigests.size > 0) {
    const m = await engineModels();
    const loaded = m?.ok ? m.body?.loaded ?? null : null;
    observedModelSha = loaded?.sha256 || loaded?.model_sha256 || loaded?.artifact_sha256 || null;
    modelFileName = loaded?.file_name || modelFileName;
    if (!observedModelSha) {
      return {
        ...base,
        reason: 'MODEL_IDENTITY_UNAVAILABLE',
        identity_check_incomplete: m?.timed_out === true,
        build_id_observed: observedBuild,
        model: modelFileName,
        model_sha256_expected: CERTIFIED_MODEL_SHA256,
      };
    }
    const observed = String(observedModelSha).toLowerCase();
    const isResidentPin = Boolean(CERTIFIED_MODEL_SHA256) && observed === String(CERTIFIED_MODEL_SHA256).toLowerCase();
    const rosterTier = rosterDigests.get(observed) || null;
    if (!isResidentPin && !rosterTier) {
      return {
        ...base,
        reason: 'MODEL_HASH_MISMATCH',
        build_id_observed: observedBuild,
        model: modelFileName,
        model_sha256_expected: CERTIFIED_MODEL_SHA256,
        model_sha256_observed: observedModelSha,
        certified_roster_digests: [...rosterDigests.keys()],
      };
    }
    // Which brain answered is part of the receipt, not an aside.
    modelTie = {
      tier_id: rosterTier?.tier_id ?? (isResidentPin ? 'cipher' : null),
      label: rosterTier?.label ?? (isResidentPin ? 'Cipher (resident)' : null),
      via: rosterTier ? 'CERTIFIED_ROSTER' : 'CERTIFIED_RESIDENT_PIN',
    };
  }

  const listener = port ? await listenerPid(port, execImpl) : { pid: null, lookup: 'no-owner' };
  const pid = listener.pid;
  if (!pid) {
    // A lookup that never completed is not a port without an owner. The
    // engine answered and its build id already matched; what is missing is
    // the owner's image path, so nothing about the engine has been evaluated.
    const incomplete = listener.lookup === 'incomplete';
    return {
      ...base,
      reason: incomplete ? 'LISTENER_LOOKUP_INCOMPLETE' : 'LISTENER_UNRESOLVED',
      identity_check_incomplete: incomplete,
      build_id_observed: observedBuild,
    };
  }
  const exe = await processPath(pid, execImpl);
  const exePath = exe.path;
  if (!exePath) {
    const incomplete = !exe.completed;
    return {
      ...base,
      reason: incomplete ? 'LISTENER_LOOKUP_INCOMPLETE' : 'LISTENER_UNRESOLVED',
      identity_check_incomplete: incomplete,
      build_id_observed: observedBuild,
      listener_pid: pid,
    };
  }

  const hashed = await sha256File(exePath);
  if (!hashed.ok) {
    // The bytes could not be read, so the binary was never judged.
    return {
      ...base,
      reason: 'LISTENER_LOOKUP_INCOMPLETE',
      identity_check_incomplete: true,
      build_id_observed: observedBuild,
      listener_pid: pid,
      listener_path: exePath,
      detail: hashed.error || null,
    };
  }
  if (hashed.sha256 !== CERTIFIED_BINARY_SHA256) {
    return {
      ...base,
      reason: 'BINARY_HASH_MISMATCH',
      build_id_observed: observedBuild,
      listener_pid: pid,
      listener_path: exePath,
      binary_sha256_observed: hashed.sha256,
    };
  }

  return {
    ...base,
    certified: true,
    reason: 'CERTIFIED',
    build_id_observed: observedBuild,
    listener_pid: pid,
    listener_path: exePath,
    binary_sha256_observed: hashed.sha256,
    artifact_path_matches_certified: exePath.toLowerCase() === CERTIFIED_ARTIFACT.toLowerCase(),
    model: sys.body?.engine?.model ?? null,
    model_file_name: modelFileName,
    model_sha256_expected: CERTIFIED_MODEL_SHA256,
    model_sha256_observed: observedModelSha,
    model_tie: modelTie,
    certified_roster_tiers: [...certifiedDigests().values()].map((t) => t.tier_id),
    session_phase: sys.body?.engine?.session_phase ?? null,
    device_canonicality: sys.body?.execution?.device?.canonicality ?? null,
    loopback_only: sys.body?.loopback_only ?? null,
  };
}

// Cached gate. The identity of a running listener does not change between
// requests, so a short TTL keeps the per-message cost honest without letting
// a swapped binary slip through unnoticed. A FAILED verdict is cached only
// briefly so a recovering engine is picked up quickly.
let cached = null;
const TTL_OK_MS = 30_000;
const TTL_FAIL_MS = 3_000;

export async function certifiedEngineGate({ ttlMs } = {}) {
  const now = Date.now();
  if (cached && now - cached.at < (ttlMs ?? (cached.verdict.certified ? TTL_OK_MS : TTL_FAIL_MS))) {
    return { ...cached.verdict, cached: true };
  }
  const verdict = await verifyCertifiedEngine();
  cached = { at: now, verdict };
  return verdict;
}

// Test seam: drop the cached verdict so a gate re-evaluates.
export function resetCertifiedEngineGate() {
  cached = null;
}

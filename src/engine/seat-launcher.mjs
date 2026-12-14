// THE SEAT LAUNCHER - start and stop ONE sidecar seat, on demand, and prove it.
//
// WHY THIS IS NOT A SECOND SUPERVISOR
// ===================================
// src/engine/supervisor.mjs keeps exactly ONE certified engine alive, on one
// port, with one binding, and it restarts it. A seat is the opposite shape: an
// on-demand engine that exists only while somebody asked for it, on its own
// port, with its own token, beside the resident. So this module deliberately has
// NO timer, NO auto-start, NO retry loop and NO restart backoff. The
// supervisor's own comments record why: a respawn turns one failed load into a
// loop that re-reads gigabytes off a disk that is already degraded on this host.
//
// THE LAWS OF THIS FILE
// =====================
// 1. Only a SIDECAR seat may be started or stopped. The resident is production:
//    naming it here is refused, never performed. src/models/seats.mjs law 6 says
//    the seat table never starts or stops an engine; this file is the thing that
//    does, and it is bound by the same table.
// 2. Only the CERTIFIED artifact: the supervisor's CERTIFIED_ENGINE_EXE and
//    ENGINE_LLAMA_DLL. Never a dirty build, never a second runtime library.
// 3. Never production. A seat port may not be the production engine port or the
//    Cipher daemon port, and a seat token may not be the production token file.
//    A port that is already listening is a REFUSAL, never a kill.
// 4. The engine's working directory is the seat's own state directory. The
//    certified artifact directory is never written.
// 5. Ownership is a RECORD plus a re-verified identity - the supervisor's own
//    verifyOwnership (image name, and creation time as a PID-reuse guard). A stop
//    that cannot prove the record is refused; a port owner this launcher did not
//    start is never a kill target.
// 6. A start that fails CLEANS UP the child it spawned. A refused load must not
//    leave a multi-gigabyte process holding the card.
// 7. A seat is not addressable until the engine proves which bytes are answering.
//    A digest the engine did not report is UNKNOWN, never MATCH.
// 8. Nothing here is an authority surface. There is no HTTP route and no
//    workstation capability in this increment: exposing process spawning to a
//    model is an authority decision, and it is brought as a design, not built
//    blind.
//
// `deps` is a TEST SEAM, not an input. No product caller passes it, and nothing
// a request can reach accepts it.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { CIPHER_HOME, ENGINE_PORT, ENGINE_TOKEN_FILE, PORT } from '../config.mjs';
import { CERTIFIED_ENGINE_EXE, ENGINE_LLAMA_DLL, ensureEngineToken, verifyOwnership } from './supervisor.mjs';
import { seatEndpoint, seatEntry, seatEnvKey } from '../models/seats.mjs';
import { seatHealth } from './seat-client.mjs';

export const SEAT_LAUNCHER_SCHEMA = 'cipher-seat-launcher/1';

// The slowest measured seat on this machine took 95.8 s to become READY
// (deep-split, cold, on a volume that is already degraded). 420 s is the window
// the live proofs use; a tighter one would refuse a load that was working.
export const SEAT_READY_TIMEOUT_MS = 420_000;
const POLL_INTERVAL_MS = 1000;
const PORT_FREE_TIMEOUT_MS = 15_000;
const TAIL_BYTES = 8192;

// The live child handles of seats THIS process started. The record on disk is
// the cross-restart proof; this is the in-process one.
const children = new Map();

const refusal = (reason, detail, extra = {}) => ({ ok: false, reason, detail: detail ?? null, ...extra });

const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');

function samePath(a, b) {
  try {
    return path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
  } catch {
    return false;
  }
}

function envKeys(id) {
  const key = seatEnvKey(id);
  return { host: key + '_HOST', port: key + '_PORT', token: key + '_TOKEN_FILE' };
}

function applyEnv(plan) {
  process.env[plan.env.host] = plan.host;
  process.env[plan.env.port] = String(plan.port);
  process.env[plan.env.token] = plan.token_file;
}

// A seat that is not running is NOT_CONFIGURED, which is the honest state:
// seatEndpoint() reads these keys, so clearing them is what makes the seat
// unaddressable again.
function clearEnv(id) {
  const keys = envKeys(id);
  delete process.env[keys.host];
  delete process.env[keys.port];
  delete process.env[keys.token];
}

export function seatStateDir(id) {
  return path.join(CIPHER_HOME, 'state', 'seats', String(id));
}

export function seatOwnerRecordFile(id) {
  return path.join(seatStateDir(id), 'owner.json');
}

function readOwnerRecord(id) {
  try {
    const parsed = JSON.parse(fs.readFileSync(seatOwnerRecordFile(id), 'utf8'));
    return parsed && typeof parsed === 'object' && parsed.pid ? parsed : null;
  } catch {
    return null;
  }
}

function clearOwnerRecord(id) {
  try { fs.unlinkSync(seatOwnerRecordFile(id)); } catch { /* already gone */ }
}

// Written through a temp file and renamed, so a torn write can never leave a
// record that names a pid nobody can prove. The temp file is removed on failure:
// this host already carries zero-byte leftovers from a writer that did not.
function writeOwnerRecord(id, record) {
  const file = seatOwnerRecordFile(id);
  const tmp = file + '.tmp-' + process.pid;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(tmp, JSON.stringify(record, null, 2));
    fs.renameSync(tmp, file);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* nothing to clean */ }
    throw err;
  }
}

function portAccepts(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: Number(port) });
    const done = (value) => {
      try { socket.destroy(); } catch { /* already gone */ }
      resolve(value);
    };
    socket.setTimeout(1500);
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
    socket.on('timeout', () => done(false));
  });
}

// Which pids LISTEN on a loopback port. Windows-only, like the supervisor's own
// port-owner probe; the product only runs on this host.
function listeningPids(port) {
  try {
    const r = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { windowsHide: true, encoding: 'utf8', timeout: 5000 });
    const pids = [];
    for (const line of String(r.stdout || '').split(/\r?\n/)) {
      if (!line.includes('LISTENING')) continue;
      if (!line.includes(':' + port + ' ')) continue;
      const pid = Number(line.trim().split(/\s+/).pop());
      if (Number.isFinite(pid) && pid > 0 && !pids.includes(pid)) pids.push(pid);
    }
    return pids;
  } catch {
    return [];
  }
}

// BEST-EFFORT EVIDENCE, NEVER A GATE.
//
// src/workshop/telemetry.mjs can read the same numbers, and it is deliberately
// NOT used here: its readSignals starts a long-lived typeperf counter process,
// and a launcher must not acquire that side effect. A single short-lived
// nvidia-smi call is the whole cost.
//
// The reading never refuses a start. No measured per-seat requirement exists in
// the seat table, and this host's own telemetry records that NVML can refuse
// under WDDM - a refusal would be a guess dressed as a gate. The engine's own
// Resource Admission verdict is the real gate, and a refused load costs one read
// because there is no retry loop.
function readResources() {
  const round = (value) => Math.round(value * 100) / 100;
  const ram = { free_gb: round(os.freemem() / 2 ** 30), total_gb: round(os.totalmem() / 2 ** 30) };
  let gpu = { available: false, reason: 'NOT_PROBED' };
  try {
    const r = spawnSync(
      'nvidia-smi.exe',
      ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'],
      { windowsHide: true, encoding: 'utf8', timeout: 8000 },
    );
    if (r.status === 0) {
      const first = String(r.stdout || '').trim().split(/\r?\n/)[0] || '';
      const parts = first.split(',').map((part) => Number(String(part).trim()));
      if (parts.length >= 3 && parts.every((value) => Number.isFinite(value))) {
        gpu = { available: true, used_mib: parts[0], total_mib: parts[1], utilization_pct: parts[2] };
      } else {
        gpu = { available: false, reason: 'NVIDIA_SMI_UNPARSEABLE' };
      }
    } else {
      gpu = { available: false, reason: 'NVIDIA_SMI_EXIT_' + r.status };
    }
  } catch {
    gpu = { available: false, reason: 'NVIDIA_SMI_UNAVAILABLE' };
  }
  return { ram, gpu, gate: 'ENGINE_RESOURCE_ADMISSION' };
}

// The engine's own words, bounded in memory. No log file: this host's volume is
// degraded and an unbounded log is an unbounded write.
function tap(stream, tail) {
  if (!stream || typeof stream.on !== 'function') return;
  stream.on('data', (chunk) => {
    tail.value = (tail.value + String(chunk)).slice(-TAIL_BYTES);
  });
  // A stream error that nobody handles CRASHES the process. The supervisor
  // learned that the hard way; evidence is never a control path.
  stream.on('error', () => { /* evidence only */ });
}

// The argv a receipt may show: the measured placement, with the credential PATH
// replaced. The seat projection publishes no token path; a launcher receipt does
// not become the exception.
function receiptArgv(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--token-file' && i + 1 < argv.length) {
      out.push('--token-file', '<seat-token-file>');
      i += 1;
      continue;
    }
    out.push(argv[i]);
  }
  return out;
}

async function waitForPortFree(port, deps, timeoutMs) {
  const deadline = deps.now() + timeoutMs;
  while (deps.now() < deadline) {
    if (!(await deps.portAccepts(port))) return true;
    await deps.sleep(500);
  }
  return !(await deps.portAccepts(port));
}

function depsOf(opts) {
  return {
    seatEntry,
    seatHealth,
    spawn,
    spawnSync,
    existsSync: fs.existsSync,
    portAccepts,
    listeningPids,
    verifyOwnership,
    ensureEngineToken,
    readResources,
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    ...(opts.deps || {}),
  };
}

/**
 * Everything a start would do, decided before anything is spawned.
 * Pure with respect to the process table: it reads the seat table and the disk,
 * and starts nothing.
 */
export function planSeat(id, opts = {}) {
  const deps = depsOf(opts);
  const seat = deps.seatEntry(id);
  if (!seat) return refusal('NO_SUCH_SEAT', 'no seat named "' + id + '" is in the seat table');
  if (seat.lane !== 'sidecar') {
    return refusal('SEAT_IS_NOT_SIDECAR', 'seat "' + id + '" is lane "' + seat.lane + '"; only a sidecar seat may be started or stopped');
  }
  if (!seat.placement) return refusal('SEAT_PLACEMENT_NOT_MEASURED', 'this seat has no measured placement, so there is nothing to reproduce');
  if (!seat.identity || !seat.identity.file) return refusal('SEAT_IDENTITY_MISSING', 'the seat table names no model file for this seat');
  if (!seat.identity.sha256) {
    return refusal('SEAT_REGISTRY_PIN_MISSING', 'the registry pin is absent, so the bytes answering this seat could never be proven');
  }
  if (!deps.existsSync(seat.identity.file)) {
    return refusal('SEAT_MODEL_FILE_MISSING', 'the pinned model file is not on disk: ' + seat.identity.file);
  }
  if (!deps.existsSync(CERTIFIED_ENGINE_EXE)) {
    return refusal('CERTIFIED_ARTIFACT_MISSING', 'the certified engine is not on disk: ' + CERTIFIED_ENGINE_EXE);
  }
  if (!deps.existsSync(ENGINE_LLAMA_DLL)) {
    return refusal('CERTIFIED_RUNTIME_LIBRARY_MISSING', 'the certified runtime library is not on disk: ' + ENGINE_LLAMA_DLL);
  }
  const env = envKeys(id);
  const portRaw = opts.port ?? process.env[env.port];
  const port = Number(portRaw);
  if (!portRaw || !Number.isInteger(port) || port < 1 || port > 65535) {
    return refusal('SEAT_PORT_REQUIRED', 'pass a port, or set ' + env.port + ' before starting this seat');
  }
  if (port === ENGINE_PORT) {
    return refusal('SEAT_PORT_IS_PRODUCTION', port + ' is the production engine port; a seat may never be pointed at it');
  }
  if (port === PORT) {
    return refusal('SEAT_PORT_IS_CIPHER_DAEMON', port + ' is the Cipher daemon; a seat is an engine endpoint, not the daemon');
  }
  const host = '127.0.0.1';
  const cwd = seatStateDir(id);
  const tokenFile = path.join(cwd, 'engine-token.txt');
  if (samePath(tokenFile, ENGINE_TOKEN_FILE)) {
    return refusal('SEAT_TOKEN_IS_PRODUCTION', 'a sidecar seat may not present the production engine token');
  }
  const p = seat.placement;
  // The argv is the MEASURED placement, reproduced exactly as
  // scripts/probe-model-placements.mjs ran it. Nothing here is tuned.
  const argv = [
    'serve', '--bind', host, '--port', String(port), '--model', seat.identity.file,
    '--ctx', String(p.ctx), '--threads', String(p.threads),
    '--batch', String(p.batch), '--ubatch', String(p.ubatch),
    '--device', p.device, '--n-gpu-layers', String(p.n_gpu_layers),
  ];
  if (p.cpu_tensor) argv.push('--cpu-tensor', p.cpu_tensor);
  if (p.no_swa_full) argv.push('--no-swa-full');
  argv.push('--token-file', tokenFile, '--llama-dll', ENGINE_LLAMA_DLL);
  return {
    ok: true,
    id,
    seat,
    host,
    port,
    cwd,
    token_file: tokenFile,
    exe: CERTIFIED_ENGINE_EXE,
    argv,
    env,
    placement: p,
    expected: seat.measured || null,
  };
}

/**
 * Start one sidecar seat and wait until it is genuinely serving.
 *
 * Nothing is retried and nothing is scheduled. A failure cleans up the child
 * this call spawned and says so.
 */
export async function startSeat(id, opts = {}) {
  const deps = depsOf(opts);
  const at = new Date().toISOString();
  const base = {
    schema: SEAT_LAUNCHER_SCHEMA,
    ok: false,
    started: false,
    seat: id,
    at,
    reason: null,
    detail: null,
  };
  const plan = planSeat(id, opts);
  if (!plan.ok) return { ...base, ...plan };

  const readyTimeoutMs = Number(opts.readyTimeoutMs ?? process.env.CIPHER_SEAT_READY_TIMEOUT_MS ?? SEAT_READY_TIMEOUT_MS);

  // A port that is already held is a refusal. This launcher never kills a
  // process it did not start, so it also never clears a port it did not open.
  if (await deps.portAccepts(plan.port)) {
    return { ...base, reason: 'SEAT_PORT_ALREADY_HELD', detail: 'something is already listening on ' + plan.host + ':' + plan.port, port: plan.port };
  }

  const existing = readOwnerRecord(id);
  if (existing) {
    const check = deps.verifyOwnership(existing);
    if (check.ok) {
      // Live, verified, and yet nothing is listening (the port check above
      // passed): an owned engine that is not serving. Say that, do not start a
      // second one beside it and do not silently kill it.
      return {
        ...base,
        reason: 'SEAT_OWNED_PROCESS_NOT_SERVING',
        detail: 'pid ' + existing.pid + ' is live and verified, but nothing is listening on port ' + plan.port + '; stop the seat to clear it',
        pid: existing.pid,
        port: plan.port,
      };
    }
    if (check.reason === 'OWNED_PID_NOT_RESOLVABLE' || check.reason === 'PID_IDENTITY_MISMATCH' || check.reason === 'PID_REUSE_SUSPECTED') {
      // The recorded process is gone, or the pid now belongs to somebody else.
      // Either way the record is stale and nothing of ours is running: drop the
      // record and start. No kill is involved.
      clearOwnerRecord(id);
    } else {
      return {
        ...base,
        reason: 'SEAT_OWNER_RECORD_UNVERIFIABLE',
        detail: check.detail ?? check.reason ?? 'the recorded owner could not be verified',
        pid: existing.pid ?? null,
      };
    }
  }

  try {
    fs.mkdirSync(plan.cwd, { recursive: true });
  } catch (err) {
    return { ...base, reason: 'SEAT_STATE_DIR_UNAVAILABLE', detail: String(err?.message || err) };
  }

  const token = deps.ensureEngineToken(plan.token_file);
  if (!token.ok) {
    return { ...base, reason: 'SEAT_TOKEN_UNAVAILABLE', detail: token.error ?? token.reason ?? null };
  }

  // Addressable from here on. seatHealth refuses until the engine answers, so a
  // seat that is configured but still loading reports honestly rather than
  // pretending to serve.
  applyEnv(plan);

  const tail = { value: '' };
  const startedAtMs = deps.now();
  let child = null;
  try {
    child = deps.spawn(plan.exe, plan.argv, {
      cwd: plan.cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    clearEnv(id);
    return { ...base, reason: 'SEAT_SPAWN_FAILED', detail: String(err?.message || err) };
  }
  const pid = child?.pid ?? null;
  tap(child?.stdout, tail);
  tap(child?.stderr, tail);
  let exited = null;
  child?.on?.('exit', (code, signal) => { exited = { code, signal, error: null }; });
  child?.on?.('error', (err) => { exited = { code: null, signal: null, error: String(err?.message || err) }; });

  const cleanup = async (reason, detail) => {
    let stopped = false;
    let via = null;
    if (child && child.exitCode === null && child.signalCode === null) {
      // Our own live child handle - not a pid lookup, not a port owner.
      try {
        stopped = child.kill() === true;
        via = 'LIVE_CHILD_HANDLE';
      } catch {
        stopped = false;
      }
    }
    clearEnv(id);
    clearOwnerRecord(id);
    children.delete(id);
    return {
      ...base,
      reason,
      detail: detail ?? null,
      pid,
      port: plan.port,
      cleanup: { stopped, via },
      tail: redact(tail.value),
    };
  };

  if (!pid) return cleanup('SEAT_SPAWN_NO_PID', 'the engine was spawned without a pid, so nothing could ever be proven about it');

  const deadline = startedAtMs + readyTimeoutMs;
  let portOwned = false;
  let health = null;
  while (deps.now() < deadline) {
    if (exited) break;
    const pids = deps.listeningPids(plan.port);
    if (pids.includes(pid)) {
      portOwned = true;
      health = await deps.seatHealth(plan.seat, { timeoutMs: 5000 });
      if (health.ok === true && health.identity?.model_loaded === true && health.identity?.session_phase === 'READY') break;
    } else if (pids.length > 0) {
      return cleanup('SEAT_PORT_NOT_OWNED_BY_CHILD', 'port ' + plan.port + ' is held by pid(s) ' + pids.join(', ') + ', not by the engine this call started');
    }
    await deps.sleep(POLL_INTERVAL_MS);
  }

  if (exited) {
    return cleanup(
      'SEAT_ENGINE_EXITED',
      'the engine exited before it served: code ' + exited.code + ', signal ' + exited.signal + (exited.error ? ', ' + exited.error : ''),
    );
  }
  if (!portOwned) {
    return cleanup('SEAT_PORT_NEVER_BOUND', 'the engine did not bind port ' + plan.port + ' within ' + readyTimeoutMs + ' ms');
  }
  if (!health || health.ok !== true || health.identity?.model_loaded !== true || health.identity?.session_phase !== 'READY') {
    return cleanup(
      'SEAT_NOT_READY',
      'the engine bound the port but never reported a loaded model in READY phase' + (health?.identity?.session_phase ? ' (phase ' + health.identity.session_phase + ')' : ''),
    );
  }
  // A digest the engine did not report is UNKNOWN, never MATCH. This launcher
  // refuses to declare a seat started on bytes it cannot name.
  if (health.identity?.matches !== true) {
    return cleanup(
      'SEAT_MODEL_IDENTITY_UNPROVEN',
      health.identity?.matches === false
        ? 'the bytes answering this seat are not the pinned model'
        : 'the engine reported no model digest, so which bytes answered is unknown',
    );
  }

  const evidence = deps.verifyOwnership({ pid, exe: plan.exe });
  if (!evidence.ok) {
    return cleanup('SEAT_OWNERSHIP_UNPROVEN', evidence.detail ?? evidence.reason ?? 'the started process could not be verified');
  }

  const record = {
    schema: SEAT_LAUNCHER_SCHEMA,
    seat: id,
    pid,
    exe: plan.exe,
    image: evidence.image,
    created_at: evidence.created_at ?? '',
    started_at: new Date(startedAtMs).toISOString(),
    host: plan.host,
    port: plan.port,
    token_file: plan.token_file,
    cwd: plan.cwd,
    model: plan.seat.identity.file,
    registry_id: plan.seat.registry_id,
    placement: plan.placement,
  };
  try {
    writeOwnerRecord(id, record);
  } catch (err) {
    // An engine we cannot record is an engine we could never stop later.
    return cleanup('SEAT_OWNER_RECORD_UNWRITABLE', String(err?.message || err));
  }
  children.set(id, child);

  return {
    ...base,
    ok: true,
    started: true,
    reason: null,
    lane: plan.seat.lane,
    pid,
    image: evidence.image,
    created_at: evidence.created_at ?? null,
    host: plan.host,
    port: plan.port,
    ready_ms: deps.now() - startedAtMs,
    expected_from_table: plan.expected,
    resources: deps.readResources(),
    identity: {
      registry_id: health.identity?.registry_id ?? plan.seat.registry_id,
      matches: true,
      model_loaded: true,
      session_phase: health.identity?.session_phase ?? 'READY',
    },
    placement: plan.placement,
    argv: receiptArgv(plan.argv),
    env_keys: plan.env,
    owner_record_file: seatOwnerRecordFile(id),
    token: { provisioned: token.created === true, reason: token.reason ?? null },
    cleanup: null,
    tail: redact(tail.value),
  };
}

/**
 * Stop the seat THIS launcher started, and only that one.
 *
 * The record is re-verified against the live process first. If the identity
 * cannot be confirmed the stop is REFUSED: uncertain ownership is a refusal,
 * not permission to kill.
 */
export async function stopSeat(id, opts = {}) {
  const deps = depsOf(opts);
  const base = {
    schema: SEAT_LAUNCHER_SCHEMA,
    ok: false,
    stopped: false,
    seat: id,
    at: new Date().toISOString(),
    reason: null,
    detail: null,
  };
  const seat = deps.seatEntry(id);
  if (!seat) return { ...base, ...refusal('NO_SUCH_SEAT', 'no seat named "' + id + '" is in the seat table') };
  if (seat.lane !== 'sidecar') {
    return {
      ...base,
      ...refusal('SEAT_IS_NOT_SIDECAR', 'seat "' + id + '" is lane "' + seat.lane + '"; this launcher never stops production'),
    };
  }
  const record = readOwnerRecord(id);
  if (!record) {
    clearEnv(id);
    return {
      ...base,
      ...refusal('NO_SEAT_OWNER_RECORD', 'this launcher has no record of starting that seat, so it has nothing it may terminate'),
    };
  }
  const check = deps.verifyOwnership(record);
  if (!check.ok) {
    return {
      ...base,
      reason: check.reason ?? 'OWNERSHIP_UNPROVEN',
      detail: check.detail ?? null,
      pid: record.pid ?? null,
      note: 'uncertain ownership is a refusal, not permission to kill',
    };
  }
  const pidsBefore = deps.listeningPids(record.port);
  const r = deps.spawnSync('taskkill.exe', ['/PID', String(record.pid), '/T', '/F'], {
    windowsHide: true,
    stdio: 'ignore',
    timeout: 10000,
  });
  if (r.status !== 0) {
    return { ...base, reason: 'KILL_FAILED', detail: 'taskkill exited ' + r.status, pid: record.pid };
  }
  const portFree = await waitForPortFree(record.port, deps, PORT_FREE_TIMEOUT_MS);
  clearOwnerRecord(id);
  clearEnv(id);
  children.delete(id);
  return {
    ...base,
    ok: true,
    stopped: true,
    pid: record.pid,
    image: check.image,
    created_at: check.created_at ?? record.created_at ?? null,
    port: record.port,
    port_owner_pids_before: pidsBefore,
    port_owner_was_record_pid: pidsBefore.includes(record.pid),
    port_free: portFree,
    via: 'OWNER_RECORD_VERIFIED',
  };
}

/** What is true about a seat right now, with no side effect. */
export async function seatStatus(id, opts = {}) {
  const deps = depsOf(opts);
  const seat = deps.seatEntry(id);
  const record = readOwnerRecord(id);
  const endpoint = seat ? seatEndpoint(seat) : { configured: false, reason: 'NO_SUCH_SEAT', detail: null };
  const check = record ? deps.verifyOwnership(record) : null;
  const pids = record ? deps.listeningPids(record.port) : [];
  return {
    schema: SEAT_LAUNCHER_SCHEMA,
    seat: id,
    at: new Date().toISOString(),
    lane: seat?.lane ?? null,
    addressable: endpoint.configured === true,
    endpoint_reason: endpoint.configured ? null : endpoint.reason,
    record_present: Boolean(record),
    pid: record?.pid ?? null,
    port: record?.port ?? null,
    owner_verified: check?.ok === true,
    owner_reason: check && check.ok !== true ? check.reason : null,
    listening_pids: pids,
    serving: Boolean(record) && check?.ok === true && pids.includes(record.pid),
  };
}

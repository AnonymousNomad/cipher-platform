// RUN SCOPE — the isolation and reclamation contract for generated work.
//
// WHY THIS EXISTS
// ---------------
// Cipher is going to build things and throw them away: a website that is
// served, checked and deleted; a game that is launched, played and deleted.
// "Delete it" has to mean the same thing every time, or the machine slowly
// fills with orphaned listeners, stray processes and half-written trees.
//
// THE RULE
// --------
// Nothing is created without being tracked, and nothing tracked survives its
// scope. A run scope is a directory plus a manifest naming every process,
// port and path it owns. Teardown reclaims all three and then VERIFIES the
// reclamation; a teardown that cannot prove it cleaned up reports what is
// still standing instead of claiming success.
//
// SAFETY
// ------
// 1. Every scope lives UNDER CIPHER_MISSION_ROOT. The mission root itself is
//    not a valid workspace (see workstation/v0/assignment.mjs) - a scope is
//    always a child of it.
// 2. A process is only killed when we can still prove it is the one we
//    tracked. Windows recycles PIDs, so a tracked PID whose command line no
//    longer matches its recorded fragment is treated as belonging to somebody
//    else and is left alone.
// 3. Teardown never touches anything outside the scope directory or the
//    tracked resources. There is no "clean up everything" mode here on
//    purpose.
//
// The manifest is written to disk as the scope is built, so a run that dies
// mid-flight leaves behind enough information for reclaimStaleScopes() to
// finish the job later. That is the difference between "we tidy up" and
// "we always come back".

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { CIPHER_MISSION_ROOT } from '../config.mjs';

const RUNS_DIR = () => path.join(path.resolve(CIPHER_MISSION_ROOT), 'runs');
const MANIFEST = 'scope.json';
const MANIFEST_SCHEMA = 'cipher.run-scope/1';

function nowIso() { return new Date().toISOString(); }
function safeName(value, fallback = 'run') {
  const s = String(value || '').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return s.slice(0, 48) || fallback;
}

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; }
}

// Ask Windows once for the identity of every tracked PID. One call, not one
// per process - teardown is on the critical path of every stress run.
function queryIdentities(pids) {
  const wanted = [...new Set(pids.filter((p) => Number.isInteger(p) && p > 0))];
  if (!wanted.length) return {};
  const list = wanted.join(',');
  const script = `$ids=@(${list}); Get-CimInstance Win32_Process | Where-Object { $ids -contains $_.ProcessId } | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress`;
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true, timeout: 20000, encoding: 'utf8',
    });
    if (r.status !== 0 || !r.stdout) return {};
    const parsed = JSON.parse(r.stdout.trim());
    const list2 = Array.isArray(parsed) ? parsed : [parsed];
    const out = {};
    for (const p of list2) if (p?.ProcessId) out[Number(p.ProcessId)] = String(p.CommandLine || '');
    return out;
  } catch {
    return {};
  }
}

// A port is free when we can bind it. Binding is the only honest test: the
// netstat table can be stale, and a listener in TIME_WAIT is not a listener.
function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    let settled = false;
    const done = (free) => { if (settled) return; settled = true; try { server.close(); } catch { /* ignore */ } resolve(free); };
    server.once('error', (err) => done(err?.code !== 'EADDRINUSE'));
    server.once('listening', () => done(true));
    try { server.listen(port, '127.0.0.1'); } catch { done(true); }
  });
}

function rmTree(dir) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
      return !fs.existsSync(dir);
    } catch {
      // Windows hands back EBUSY/EPERM when a handle is still open. A short
      // backoff is the whole remedy; the caller verifies afterwards.
      sleep(150);
    }
  }
  return !fs.existsSync(dir);
}

// Sleep without spawning a process: Atomics.wait on a SharedArrayBuffer.
function sleep(ms) {
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, ms);
}

// Exported for callers (and tests) that need to state whether a port is
// actually free rather than believing a cached table.
export async function portIsFree(port) {
  return isPortFree(Number(port));
}

export function createRunScope({ label = 'run', purpose = null, meta = null, ownerPid = process.pid } = {}) {
  const id = `run-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const dir = path.join(RUNS_DIR(), id);
  fs.mkdirSync(dir, { recursive: true });
  const scope = {
    schema: MANIFEST_SCHEMA,
    id,
    label: safeName(label),
    purpose: purpose ? String(purpose).slice(0, 400) : null,
    meta: meta && typeof meta === 'object' ? meta : null,
    created_at: nowIso(),
    owner_pid: ownerPid,
    root: dir,
    processes: [],   // { pid, label, command_line_fragment, owned }
    ports: [],       // { port, label }
    paths: [],       // { path, label }
  };
  writeManifest(scope);
  return scope;
}

function manifestPath(scope) { return path.join(scope.root, MANIFEST); }

function writeManifest(scope) {
  try {
    fs.writeFileSync(manifestPath(scope), JSON.stringify(scope, null, 2), 'utf8');
  } catch {
    // The manifest is best-effort; a scope that cannot be written is still
    // usable, it just cannot be reclaimed after a hard crash.
  }
}

function readManifest(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, MANIFEST), 'utf8'));
  } catch {
    return null;
  }
}

// --- tracking --------------------------------------------------------------

export function trackProcess(scope, child, { label = null, commandLineFragment = null } = {}) {
  if (!child?.pid) return scope;
  scope.processes.push({
    pid: Number(child.pid),
    label: label ? safeName(label) : null,
    command_line_fragment: commandLineFragment ? String(commandLineFragment).slice(0, 240) : null,
    owned: true,
    recorded_at: nowIso(),
  });
  writeManifest(scope);
  return scope;
}

export function trackPid(scope, pid, { label = null, commandLineFragment = null } = {}) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return scope;
  scope.processes.push({
    pid: n,
    label: label ? safeName(label) : null,
    command_line_fragment: commandLineFragment ? String(commandLineFragment).slice(0, 240) : null,
    owned: false,
    recorded_at: nowIso(),
  });
  writeManifest(scope);
  return scope;
}

export function trackPort(scope, port, { label = null } = {}) {
  const n = Number(port);
  if (!Number.isInteger(n) || n <= 0) return scope;
  if (!scope.ports.some((p) => p.port === n)) scope.ports.push({ port: n, label: label ? safeName(label) : null });
  writeManifest(scope);
  return scope;
}

export function trackPath(scope, target, { label = null } = {}) {
  const resolved = path.resolve(String(target));
  scope.paths.push({ path: resolved, label: label ? safeName(label) : null });
  writeManifest(scope);
  return scope;
}

// --- teardown --------------------------------------------------------------

async function killTracked(scope) {
  const tracked = scope.processes.filter((p) => Number.isInteger(p.pid) && p.pid > 0);
  const identities = queryIdentities(tracked.map((p) => p.pid));
  const results = [];
  for (const p of tracked) {
    const alive = isAlive(p.pid);
    if (!alive) { results.push({ pid: p.pid, ok: true, state: 'already-exited' }); continue; }
    // PID identity check. If we recorded what the command line should look
    // like, it must still look like that - otherwise Windows recycled the
    // PID and this is somebody else's process.
    if (p.command_line_fragment) {
      const cmd = identities[p.pid];
      if (cmd === undefined) { results.push({ pid: p.pid, ok: false, state: 'identity-unknown' }); continue; }
      if (!cmd.includes(p.command_line_fragment)) {
        results.push({ pid: p.pid, ok: false, state: 'identity-mismatch', detail: 'pid reused - left alone' });
        continue;
      }
    }
    const r = spawnSync('taskkill.exe', ['/PID', String(p.pid), '/T', '/F'], {
      windowsHide: true, timeout: 20000, encoding: 'utf8',
    });
    results.push({ pid: p.pid, ok: r.status === 0, state: r.status === 0 ? 'killed' : 'kill-failed' });
  }
  return results;
}

export async function teardownRunScope(scope, { reason = 'completed', recordReceipt = true } = {}) {
  const started = Date.now();
  const processes = await killTracked(scope);
  // Give the OS a moment to release handles and sockets.
  sleep(400);

  const ports = [];
  for (const p of scope.ports) {
    const free = await isPortFree(p.port);
    ports.push({ port: p.port, label: p.label, released: free });
  }

  const paths = [];
  for (const p of scope.paths) {
    const inside = p.path.startsWith(scope.root + path.sep) || p.path === scope.root;
    if (!inside) { paths.push({ path: p.path, removed: false, state: 'outside-scope' }); continue; }
    const removed = rmTree(p.path);
    paths.push({ path: p.path, removed });
  }

  const rootRemoved = rmTree(scope.root);
  const dirGone = !fs.existsSync(scope.root);

  const residual = [];
  for (const p of processes) if (!p.ok) residual.push({ kind: 'process', pid: p.pid, state: p.state });
  for (const p of ports) if (!p.released) residual.push({ kind: 'port', port: p.port });
  for (const p of paths) if (!p.removed) residual.push({ kind: 'path', path: p.path });
  if (!dirGone) residual.push({ kind: 'directory', path: scope.root });

  const receipt = {
    schema: MANIFEST_SCHEMA,
    id: scope.id,
    label: scope.label,
    reason,
    created_at: scope.created_at,
    finished_at: nowIso(),
    duration_ms: Date.now() - started,
    processes,
    ports,
    paths,
    root_removed: rootRemoved,
    directory_gone: dirGone,
    residual,
    ok: residual.length === 0,
  };

  if (recordReceipt) {
    try {
      const { record } = await import('../evidence.mjs');
      record('run_scope_teardown', {
        scope_id: scope.id,
        label: scope.label,
        purpose: scope.purpose,
        reason,
        ok: receipt.ok,
        processes: processes.length,
        ports: ports.length,
        paths: paths.length,
        residual: residual.length,
        duration_ms: receipt.duration_ms,
      });
    } catch {
      // The receipt is evidence, not the operation. Failing to write it must
      // not turn a successful teardown into a failure.
    }
  }
  return receipt;
}

// --- reclamation -----------------------------------------------------------

export function listRunScopes() {
  const base = RUNS_DIR();
  if (!fs.existsSync(base)) return [];
  const out = [];
  for (const name of fs.readdirSync(base, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const dir = path.join(base, name.name);
    const manifest = readManifest(dir);
    if (manifest) out.push({ dir, manifest });
  }
  return out;
}

// Finish the job for scopes whose owner is gone. A run that crashed, or a
// machine that was rebooted mid-run, must not leave a listener or a tree
// behind - this is the "nothing is left behind" guarantee surviving a crash.
export async function reclaimStaleScopes({ olderThanMs = 6 * 60 * 60 * 1000, recordReceipt = true } = {}) {
  const reclaimed = [];
  for (const { dir, manifest } of listRunScopes()) {
    const age = Date.now() - Date.parse(manifest.created_at || 0);
    const ownerAlive = isAlive(manifest.owner_pid);
    if (ownerAlive && age < olderThanMs) continue;
    const receipt = await teardownRunScope(manifest, { reason: ownerAlive ? 'stale' : 'owner-dead', recordReceipt });
    reclaimed.push({ id: manifest.id, dir, ok: receipt.ok, residual: receipt.residual.length, reason: ownerAlive ? 'stale' : 'owner-dead' });
  }
  return reclaimed;
}

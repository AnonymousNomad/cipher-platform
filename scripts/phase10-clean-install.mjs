// PHASE 10 - a clean install, keyed to the tracked-tree artifact hash.
//
// Repo-owned (WS-7 item 6). Run by hand: this gate boots the copied daemon and
// stops it. Three rules, from the research this phase rests on:
//   1. redirect the whole user environment to a temporary directory, because a
//      test that touches the real home is not a clean-install test;
//   2. key the evidence to the artifact hash - "it installed" is not evidence,
//      "this exact tree installed and produced this result" is;
//   3. report what was NOT proven as plainly as what was.
//
// The copy is exactly the manifest's TRACKED files plus a generated BUILD.json.
// COVERT_ENGINE_EXE points at a path that does not exist: the engine and the
// model are separate artifacts, and this gate must never load an engine.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, hashFiles, safeRelativePath } from './phase10-artifact.mjs';
import { buildStampFromManifest, writeStampFile } from './write-build-json.mjs';

export const SCHEMA = 'cipher-phase10-clean-install/2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REFUSED_OR_OVERRIDE_ENV = [
  'CIPHER_SILENT_ORIGINS',
  'COVERT_CERTIFIED_BUILD_ID',
  'COVERT_CERTIFIED_BINARY_SHA256',
  'CIPHER_ALLOW_CERT_OVERRIDES',
];

function errorWithCode(code, message) {
  const error = new Error(code + ': ' + message);
  error.code = code;
  return error;
}

export function expectedBuild(stamp) {
  const raw = stamp && stamp.source && typeof stamp.source.commit === 'string'
    ? stamp.source.commit.slice(0, 12)
    : '';
  if (!raw || raw === 'unknown') return null;
  return stamp.source.dirty ? raw + '+dirty' : raw;
}

export function verifySource(sourceRoot, manifest, { compute } = {}) {
  let now;
  try {
    now = (compute || ((root) => buildManifest(root)))(sourceRoot);
  } catch (err) {
    return {
      name: 'the source tree still matches the manifest',
      ok: false,
      detail: { manifest: manifest?.tree_sha256 ?? null, error: String(err?.message || err) },
    };
  }
  const ok = Boolean(manifest?.tree_sha256) && now.tree_sha256 === manifest.tree_sha256;
  return {
    name: 'the source tree still matches the manifest',
    ok,
    detail: {
      manifest: manifest?.tree_sha256 ?? null,
      now: now.tree_sha256 ?? null,
      file_count: Array.isArray(now.files) ? now.files.length : null,
    },
  };
}

export function copyManifestFiles(sourceRoot, manifest, installDir) {
  const rows = Array.isArray(manifest?.files) ? manifest.files : [];
  const base = path.resolve(installDir);
  const planned = rows.map((row) => safeRelativePath(row?.path));
  for (const rel of planned) {
    const dest = path.resolve(base, ...rel.split('/'));
    if (dest !== base && !dest.startsWith(base + path.sep)) {
      throw errorWithCode('MANIFEST_PATH_UNSAFE', 'manifest path escapes the install directory: ' + JSON.stringify(rel));
    }
  }
  for (const rel of planned) {
    const src = path.join(sourceRoot, ...rel.split('/'));
    const dest = path.join(installDir, ...rel.split('/'));
    let bytes;
    try {
      bytes = fs.readFileSync(src);
    } catch (err) {
      throw errorWithCode('SOURCE_FILE_MISSING', rel + ' cannot be read from ' + src + ': ' + String(err?.message || err));
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes);
  }
  const hashed = hashFiles(installDir, planned);
  const ok = Boolean(manifest?.tree_sha256) && hashed.tree_sha256 === manifest.tree_sha256;
  return {
    ok,
    tree_sha256: hashed.tree_sha256,
    file_count: hashed.files.length,
    bytes: hashed.total_bytes,
  };
}

export function buildInstallEnv({ baseEnv = process.env, home, port, enginePort, engineExe } = {}) {
  const env = { ...baseEnv };
  for (const name of REFUSED_OR_OVERRIDE_ENV) delete env[name];
  env.CIPHER_HOME = home;
  env.CIPHER_PORT = String(port);
  env.COVERT_PORT = String(enginePort);
  env.COVERT_ENGINE_EXE = engineExe;
  env.COVERT_TOKEN_FILE = path.join(home, 'state', 'engine-token');
  return env;
}

export function checkHealth(response, stamp) {
  const status = response?.status ?? null;
  const json = response?.json ?? null;
  const expected = expectedBuild(stamp);
  const build = json && typeof json.build === 'string' ? json.build : null;
  const ok = status === 200 && expected !== null && build !== null && build !== 'unknown' && build === expected;
  return {
    name: 'the installed daemon answers /health with the BUILD.json commit',
    ok,
    detail: { status, build, expected, version: json?.version ?? null },
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function portOpen(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port });
    const done = (v) => { try { sock.destroy(); } catch { /* ignore */ } resolve(v); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

function processAlive(pid) {
  if (!Number.isFinite(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (err) { return err?.code === 'EPERM'; }
}

async function main() {
  const args = process.argv.slice(2);
  const manifestFile = path.resolve(args[0] || path.join(os.tmpdir(), 'cipher-phase10-artifact-manifest.json'));
  const outFile = path.resolve(args[1] || path.join(os.tmpdir(), 'cipher-phase10-clean-install.json'));
  const writeOut = (value) => {
    fs.writeFileSync(outFile, JSON.stringify(value, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(value, null, 1));
  };

  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const sourceRoot = ROOT;
  const checks = [];
  const record = {
    schema: SCHEMA,
    at: new Date().toISOString(),
    artifact_tree_sha256: manifest.tree_sha256,
    manifest_file: manifestFile,
    source: manifest.source,
    checks,
    not_proven: [
      'a model turn: models and the engine are separate artifacts and are not part of this tracked tree',
      'an engine load: COVERT_ENGINE_EXE pointed at a path that does not exist; a second engine load must never happen',
      'the shipping format: this gate verifies a hash-keyed tracked tree; a package can wrap it',
      'the operator home: nothing here touched it, by construction',
    ],
  };

  const sourceCheck = verifySource(sourceRoot, manifest);
  checks.push(sourceCheck);
  if (!sourceCheck.ok) {
    record.ok = false;
    record.stopped_here = 'ARTIFACT_HASH_MISMATCH';
    record.finished_at = new Date().toISOString();
    writeOut(record);
    process.exit(1);
  }

  const installDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase10-install-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase10-home-'));
  const copy = copyManifestFiles(sourceRoot, manifest, installDir);
  checks.push({
    name: 'the installed copy is exactly the manifest',
    ok: copy.ok,
    detail: { install_dir: installDir, tree_sha256: copy.tree_sha256, file_count: copy.file_count, bytes: copy.bytes },
  });
  if (!copy.ok) {
    record.ok = false;
    record.stopped_here = 'INSTALL_COPY_HASH_MISMATCH';
    record.finished_at = new Date().toISOString();
    writeOut(record);
    process.exit(1);
  }

  const stamp = buildStampFromManifest(manifest);
  const buildJsonFile = writeStampFile(installDir, stamp);
  const stamped = JSON.parse(fs.readFileSync(buildJsonFile, 'utf8'));
  checks.push({
    name: 'the copy carries a BUILD.json for the manifest',
    ok: stamped?.source?.commit === manifest?.source?.commit
      && stamped?.source?.dirty === (manifest?.source?.dirty === true)
      && stamped?.tree_sha256 === manifest.tree_sha256,
    detail: { file: 'BUILD.json', source: stamped?.source ?? null, tree_sha256: stamped?.tree_sha256 ?? null },
  });

  let port = Number(args[2] || 0);
  if (!Number.isInteger(port) || port <= 0) port = await freePort();
  let enginePort = Number(args[3] || 0);
  if (!Number.isInteger(enginePort) || enginePort <= 0 || enginePort === port) {
    do { enginePort = await freePort(); } while (enginePort === port);
  }

  // The engine is a separate artifact. Point the launcher at a path that does
  // not exist so a second engine load can never happen in this gate.
  const engineExe = path.join(home, 'no-engine', 'covert-engine.exe');
  const env = buildInstallEnv({ baseEnv: process.env, home, port, enginePort, engineExe });
  const daemon = spawn(process.execPath, [path.join(installDir, 'src', 'main.mjs')], {
    env, cwd: installDir, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let daemonLog = '';
  daemon.stdout.on('data', (c) => { daemonLog += String(c); });
  daemon.stderr.on('data', (c) => { daemonLog += String(c); });
  daemon.on('error', (err) => { daemonLog += '[spawn error] ' + String(err?.message || err); });

  const base = 'http://127.0.0.1:' + port;
  let token = null;
  async function api(pathname) {
    // LIVE status may run KWS and STT probes sequentially; keep the larger
    // budget the previous gate used so a slow honest answer is not aborted.
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    const res = await fetch(base + pathname, { headers, signal: AbortSignal.timeout(180000) });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 400) }; }
    return { status: res.status, json };
  }

  let failure = null;
  try {
    const started = Date.now();
    let up = false;
    let healthStatus = 0;
    let healthJson = null;
    while (Date.now() - started < 180000) {
      try {
        const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
        healthStatus = r.status;
        try { healthJson = await r.json(); } catch { healthJson = null; }
        if (r.status === 200) { up = true; break; }
      } catch { /* not up yet */ }
      if (daemon.exitCode !== null) break;
      await sleep(500);
    }
    checks.push({
      name: 'the installed daemon answers /health',
      ok: up,
      detail: { waited_ms: Date.now() - started, exited: daemon.exitCode },
    });
    if (!up) {
      throw new Error(daemon.exitCode !== null
        ? 'INSTALLED_DAEMON_EXITED_BEFORE_HEALTH: exit ' + daemon.exitCode
        : 'INSTALLED_DAEMON_NEVER_ANSWERED_HEALTH');
    }
    checks.push(checkHealth({ status: healthStatus, json: healthJson }, stamp));

    const tokenStart = Date.now();
    while (Date.now() - tokenStart < 60000 && !token) {
      try {
        const value = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
        if (value) token = value;
      } catch { /* not written yet */ }
      if (!token) await sleep(500);
    }
    // The token value is never recorded, printed or hashed.
    checks.push({
      name: 'the install writes its own operator token into the temporary home',
      ok: Boolean(token),
      detail: { home },
    });

    const senses = await api('/api/senses');
    checks.push({ name: 'the install serves the senses route', ok: senses.status === 200, detail: { status: senses.status } });

    const live = await api('/api/voice/live');
    const liveResult = live.json?.result ?? null;
    checks.push({
      name: 'the install serves the LIVE status and reports it off',
      ok: live.status === 200 && Boolean(liveResult) && liveResult.on === false,
      detail: { status: live.status, on: liveResult?.on ?? null },
    });
  } catch (error) {
    failure = String(error && error.message ? error.message : error);
    record.error = failure;
  } finally {
    const stop = spawnSync(process.execPath, [path.join(installDir, 'src', 'main.mjs'), '--stop'], {
      env, cwd: installDir, encoding: 'utf8', timeout: 90000, windowsHide: true,
    });
    const deadline = Date.now() + 60000;
    let daemonPortOpen = true;
    let enginePortOpen = true;
    while (Date.now() < deadline) {
      daemonPortOpen = await portOpen(port);
      enginePortOpen = await portOpen(enginePort);
      if (!daemonPortOpen && !enginePortOpen && !processAlive(daemon.pid)) break;
      await sleep(1000);
    }
    const childAlive = processAlive(daemon.pid);
    record.stop = {
      exit_code: stop.status,
      daemon_pid: daemon.pid ?? null,
      daemon_port_open: daemonPortOpen,
      engine_port_open: enginePortOpen,
      process_alive: childAlive,
    };
    checks.push({
      name: 'the daemon stopped; both ports are closed and no process is left',
      ok: !daemonPortOpen && !enginePortOpen && !childAlive,
      detail: {
        exit_code: stop.status,
        daemon_port_open: daemonPortOpen,
        engine_port_open: enginePortOpen,
        process_alive: childAlive,
      },
    });
    record.daemon_log_tail = daemonLog.slice(-1200);
  }

  record.ok = failure === null && checks.every((c) => c.ok === true);
  record.finished_at = new Date().toISOString();
  writeOut(record);
  process.exit(record.ok ? 0 : 1);
}

function isMain() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
}

if (isMain()) {
  main().catch((err) => {
    console.error('phase10 clean-install gate failed:', String(err?.message || err));
    process.exit(1);
  });
}

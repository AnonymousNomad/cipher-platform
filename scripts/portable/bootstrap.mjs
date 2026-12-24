// FIRST-RUN BOOTSTRAP for the portable Cipher artifact.
//
//   bootstrap.cmd [--model-dir <dir>] [--home <dir>] [--port <n>] [--no-start]
//
// What it does, in order, and it stops at the first thing that is wrong:
//   1. checks the bundled engine against its own certification record (SHA-256);
//   2. finds the model: already present in the named directory, or downloaded
//      from the upstream HTTPS resolve URL into a NON-C: directory the user names
//      (or the first non-C: drive with room, if exactly one exists);
//   3. verifies the model's SHA-256 against the pinned resident digest;
//   4. writes portable.state.json beside itself;
//   5. starts the daemon through scripts/cipher-service.cmd with the engine and
//      model paths in its environment, and waits for /health;
//   6. prints the face URL.
//
// Every refusal names itself and what to do next. Nothing is served before its
// hash matches.

import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PORTABLE_STATE_SCHEMA = 'cipher-portable-state/1';
export const MODEL_FILE = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
export const MODEL_SHA256 = 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc';
export const MODEL_BYTES = 5335289696;
export const MODEL_URL = 'https://huggingface.co/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF/resolve/main/' + MODEL_FILE;
export const STATE_FILE = path.join(ROOT, 'portable.state.json');
const FREE_MARGIN = 1024 * 1024 * 1024;

function named(code, detail) {
  const e = new Error(code + (detail ? ': ' + detail : ''));
  e.code = code;
  return e;
}

function log(msg) { console.error('[portable] ' + msg); }

function sha256File(file, onBytes) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    const s = fs.createReadStream(file);
    let n = 0;
    s.on('data', (c) => { h.update(c); n += c.length; if (onBytes) onBytes(n); });
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}

function hashInto(file, hash) {
  return new Promise((resolve, reject) => {
    const s = fs.createReadStream(file);
    s.on('data', (c) => hash.update(c));
    s.on('error', reject);
    s.on('end', resolve);
  });
}

function freeBytes(dir) {
  let p = path.resolve(dir);
  while (!fs.existsSync(p)) {
    const up = path.dirname(p);
    if (up === p) break;
    p = up;
  }
  try {
    const st = fs.statfsSync(p);
    return { bytes: Number(st.bavail) * Number(st.bsize), at: p };
  } catch {
    return null;
  }
}

export function nonCDrives() {
  const out = [];
  for (let c = 68; c <= 90; c++) {
    const letter = String.fromCharCode(c);
    const root = letter + ':\\';
    try {
      if (!fs.existsSync(root)) continue;
      const st = fs.statfsSync(root);
      out.push({ drive: letter + ':', root, free: Number(st.bavail) * Number(st.bsize) });
    } catch { /* not a readable drive */ }
  }
  return out;
}

function requestStream(url, headers) {
  return new Promise((resolve, reject) => {
    let redirects = 0;
    const go = (u) => {
      const req = https.get(u, { headers: { 'user-agent': 'cipher-portable-bootstrap/1', ...headers } }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (++redirects > 8) return reject(named('MODEL_DOWNLOAD_REDIRECT_LOOP', u));
          return go(new URL(res.headers.location, u).toString());
        }
        resolve(res);
      });
      req.on('error', (e) => reject(named('MODEL_DOWNLOAD_FAILED', e.message)));
      req.setTimeout(60000, () => {
        try { req.destroy(); } catch { /* already gone */ }
        reject(named('MODEL_DOWNLOAD_STALLED', 'no bytes for 60 s'));
      });
    };
    go(url);
  });
}

export async function downloadModel({ url = MODEL_URL, dest, expectedBytes = MODEL_BYTES, expectedSha256 = MODEL_SHA256 } = {}) {
  const part = dest + '.partial';
  let start = 0;
  if (fs.existsSync(part)) {
    start = fs.statSync(part).size;
    if (start >= expectedBytes || start < 0) { fs.rmSync(part, { force: true }); start = 0; }
  }
  let hash = createHash('sha256');
  if (start > 0) {
    log('partial download found (' + start + ' bytes); hashing it before resuming');
    await hashInto(part, hash);
  }
  let res = await requestStream(url, start > 0 ? { Range: 'bytes=' + start + '-' } : {});
  if (start > 0 && res.statusCode === 200) {
    res.destroy();
    log('the server ignored the range request; restarting the download');
    fs.rmSync(part, { force: true });
    start = 0;
    hash = createHash('sha256');
    res = await requestStream(url, {});
  }
  if (res.statusCode !== 200 && res.statusCode !== 206) {
    res.resume();
    throw named('MODEL_DOWNLOAD_HTTP_' + res.statusCode, 'HTTP ' + res.statusCode + ' from ' + url);
  }
  const file = fs.createWriteStream(part, { flags: start > 0 ? 'a' : 'w' });
  let total = start;
  let nextLog = 256 * 1024 * 1024;
  await new Promise((resolve, reject) => {
    res.on('data', (c) => {
      hash.update(c);
      total += c.length;
      if (total >= nextLog) {
        log('downloaded ' + Math.round(total / 1048576) + ' of ' + Math.round(expectedBytes / 1048576) + ' MiB');
        nextLog += 256 * 1024 * 1024;
      }
    });
    res.on('error', reject);
    file.on('error', reject);
    res.pipe(file);
    file.on('finish', () => file.close(() => resolve()));
  });
  if (total !== expectedBytes) throw named('MODEL_SIZE_MISMATCH', 'expected ' + expectedBytes + ' bytes, got ' + total);
  const got = hash.digest('hex');
  if (got !== expectedSha256) {
    fs.renameSync(part, part + '.bad');
    throw named('MODEL_HASH_MISMATCH', 'downloaded ' + got + ', expected ' + expectedSha256 + ' (kept as ' + part + '.bad)');
  }
  fs.renameSync(part, dest);
  return { path: dest, sha256: got, bytes: total };
}

function checkEngine() {
  const dir = path.join(ROOT, 'runtime', 'covert-engine');
  const certPath = path.join(dir, 'CERTIFICATION.json');
  const exe = path.join(dir, 'covert-engine.exe');
  const dll = path.join(dir, 'llama.dll');
  for (const f of [certPath, exe, dll]) {
    if (!fs.existsSync(f)) throw named('PORTABLE_ENGINE_MISSING', f);
  }
  return { dir, certPath, exe, dll };
}

async function verifyEngine(engine) {
  const cert = JSON.parse(fs.readFileSync(engine.certPath, 'utf8'));
  const exeSha = await sha256File(engine.exe);
  const dllSha = await sha256File(engine.dll);
  if (exeSha !== cert.binary_sha256) throw named('PORTABLE_ENGINE_HASH_MISMATCH', 'covert-engine.exe ' + exeSha + ' != ' + cert.binary_sha256);
  if (cert.llama_runtime && dllSha !== cert.llama_runtime.library_sha256) throw named('PORTABLE_ENGINE_LLAMA_HASH_MISMATCH', 'llama.dll ' + dllSha);
  return { build_id: cert.build_id, binary_sha256: cert.binary_sha256, exeSha, dllSha };
}

function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; }
}

function health(port) {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:' + port + '/health', { timeout: 3000 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve({ ok: res.statusCode === 200, body: JSON.parse(body) }); } catch { resolve({ ok: false }); }
      });
    });
    req.on('error', () => resolve({ ok: false }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false }); });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolvedHome(home) {
  if (home) return path.resolve(home);
  if (process.env.CIPHER_HOME) return path.resolve(process.env.CIPHER_HOME);
  if (fs.existsSync('E:\\\\')) return 'E:\\\\CipherHome';
  return path.join(process.env.LOCALAPPDATA || os.homedir(), 'Cipher');
}

async function waitForEngine({ port, homeDir, deadlineMs = 240000 }) {
  const tokenFile = path.join(homeDir, 'state', 'http-auth', 'operator.token');
  const deadline = Date.now() + deadlineMs;
  while (Date.now() < deadline && !fs.existsSync(tokenFile)) await sleep(2000);
  if (!fs.existsSync(tokenFile)) return { ready: false, reason: 'NO_OPERATOR_TOKEN' };
  let cookie = null;
  while (Date.now() < deadline) {
    if (!cookie) {
      try {
        const token = fs.readFileSync(tokenFile, 'utf8').trim();
        const s = await fetch('http://127.0.0.1:' + port + '/api/session/start', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}' });
        cookie = (s.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
        await s.json().catch(() => null);
      } catch { cookie = null; }
    }
    if (cookie) {
      try {
        const r = await fetch('http://127.0.0.1:' + port + '/api/engine', { headers: { Cookie: cookie } });
        const j = await r.json();
        if (j && (j.ready === true || j.certified === true)) return { ready: true, certified: j.certified === true, model: j.system?.engine?.model ?? null };
      } catch { /* keep waiting */ }
    }
    await sleep(3000);
  }
  return { ready: false, reason: 'ENGINE_NOT_READY_WITHIN_' + Math.round(deadlineMs / 1000) + 'S' };
}

function parseArgs(argv) {
  const a = { modelDir: null, home: null, port: null, noStart: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--model-dir') a.modelDir = argv[++i];
    else if (argv[i] === '--home') a.home = argv[++i];
    else if (argv[i] === '--port') a.port = argv[++i];
    else if (argv[i] === '--no-start') a.noStart = true;
  }
  return a;
}

export async function runBootstrap({ modelDir = null, home = null, port = null, noStart = false } = {}) {
  const state0 = readState();
  const engine = checkEngine();
  const cert = await verifyEngine(engine);
  log('engine verified: ' + cert.build_id);

  const chosenPort = Number(port || process.env.CIPHER_PORT || 8741);
  const api = 'http://127.0.0.1:' + chosenPort;

  // ---- model directory ----
  let dir = modelDir || process.env.CIPHER_MODEL_DIR || (state0 && state0.model && state0.model.dir) || null;
  if (!dir) {
    const drives = nonCDrives().filter((d) => d.free >= MODEL_BYTES + FREE_MARGIN);
    if (drives.length === 1) {
      dir = path.join(drives[0].root, 'CipherModels');
      log('no model directory named; using the only non-C: drive with room: ' + dir);
    } else {
      const listed = nonCDrives().map((d) => d.drive + ' free ' + Math.round(d.free / 1073741824) + ' GiB').join(', ') || 'none';
      throw named('PORTABLE_MODEL_DIR_REQUIRED', 'name a directory on a non-C: drive with at least ' + Math.round((MODEL_BYTES + FREE_MARGIN) / 1073741824) + ' GiB free, e.g. bootstrap.cmd --model-dir D:\\CipherModels. Drives: ' + listed);
    }
  }
  dir = path.resolve(dir);
  if (/^[cC]:/.test(dir)) {
    throw named('PORTABLE_MODEL_ON_C_DRIVE', dir + ' is on C:, which this bootstrap refuses. Name a directory on another drive.');
  }
  fs.mkdirSync(dir, { recursive: true });
  const modelPath = path.join(dir, MODEL_FILE);

  // ---- model file ----
  let model = null;
  const prev = state0 && state0.model && state0.model.path === modelPath ? state0.model : null;
  if (fs.existsSync(modelPath)) {
    const st = fs.statSync(modelPath);
    if (prev && prev.file_size === st.size && prev.file_mtime_ms === st.mtimeMs && prev.sha256 === MODEL_SHA256) {
      model = { path: modelPath, sha256: MODEL_SHA256, bytes: st.size, file_size: st.size, file_mtime_ms: st.mtimeMs };
      log('model present and unchanged since it was verified');
    } else {
      if (st.size !== MODEL_BYTES) throw named('MODEL_SIZE_MISMATCH', modelPath + ' is ' + st.size + ' bytes, expected ' + MODEL_BYTES);
      log('hashing the model (' + Math.round(st.size / 1073741824 * 10) / 10 + ' GiB)...');
      let next = 512 * 1024 * 1024;
      const got = await sha256File(modelPath, (n) => { if (n >= next) { log('hashed ' + Math.round(n / 1048576) + ' MiB'); next += 512 * 1024 * 1024; } });
      if (got !== MODEL_SHA256) throw named('MODEL_HASH_MISMATCH', modelPath + ' is ' + got + ', expected ' + MODEL_SHA256);
      model = { path: modelPath, sha256: got, bytes: st.size, file_size: st.size, file_mtime_ms: st.mtimeMs };
      log('model verified');
    }
  } else {
    const free = freeBytes(dir);
    if (!free || free.bytes < MODEL_BYTES + FREE_MARGIN) {
      throw named('PORTABLE_MODEL_DISK_SPACE_INSUFFICIENT', dir + ' has ' + Math.round((free ? free.bytes : 0) / 1073741824) + ' GiB free; need ' + Math.round((MODEL_BYTES + FREE_MARGIN) / 1073741824) + ' GiB');
    }
    log('downloading ' + MODEL_FILE + ' from ' + MODEL_URL);
    const r = await downloadModel({ dest: modelPath });
    const st = fs.statSync(modelPath);
    model = { path: r.path, sha256: r.sha256, bytes: r.bytes, file_size: st.size, file_mtime_ms: st.mtimeMs };
    log('model downloaded and verified');
  }

  const state = {
    schema: PORTABLE_STATE_SCHEMA,
    written_at: new Date().toISOString(),
    root: ROOT,
    engine: { dir: engine.dir, exe: engine.exe, dll: engine.dll, certification: engine.certPath, build_id: cert.build_id },
    model,
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
  log('state written: ' + STATE_FILE);

  if (noStart) return { state, started: false, api };

  // ---- start through the launcher, with the bundled engine and model in env ----
  const already = await health(chosenPort);
  if (already.ok) {
    log('daemon already healthy on ' + api);
  } else {
    const env = {
      ...process.env,
      CIPHER_PORT: String(chosenPort),
      COVERT_ENGINE_EXE: engine.exe,
      COVERT_ENGINE_LLAMA_DLL: engine.dll,
      COVERT_ENGINE_MODEL: model.path,
      COVERT_CERTIFICATION_RECORD: engine.certPath,
      COVERT_CERTIFIED_ARTIFACT: engine.exe,
    };
    if (home) env.CIPHER_HOME = path.resolve(home);
    const cmd = path.join(ROOT, 'scripts', 'cipher-service.cmd');
    const child = spawn('cmd.exe', ['/c', cmd], { env, detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    log('launcher started; waiting for /health (the engine load can take 20-90 s)...');
    let ready = false;
    const deadline = Date.now() + 300000;
    while (Date.now() < deadline) {
      await sleep(3000);
      const h = await health(chosenPort);
      if (h.ok && h.body && h.body.service === 'cipher') { ready = true; break; }
    }
    if (!ready) {
      throw named('PORTABLE_DAEMON_NOT_READY', 'no /health after 300 s; read the launcher log in the Cipher home state directory (cipher-service.log / cipher-service.err.log)');
    }
  }
  // "Up" means the model can answer, not just that the daemon holds the port.
  const engineReady = await waitForEngine({ port: chosenPort, homeDir: resolvedHome(home) });
  if (engineReady.ready) log('engine READY' + (engineReady.model ? ': ' + engineReady.model : ''));
  else log('WARNING: the engine is still loading (' + engineReady.reason + '); the face engine panel shows its state');
  return { state, started: true, api, model_path: model.path, engine_exe: engine.exe, engine_ready: engineReady };
}

function isMain() {
  const e = process.argv[1];
  return e ? path.resolve(e).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase() : true;
}

if (isMain()) {
  try {
    const a = parseArgs(process.argv.slice(2));
    const r = await runBootstrap(a);
    console.log('');
    console.log('[portable] Cipher is up: ' + r.api + '/');
    console.log('[portable] model: ' + r.model_path);
    console.log('[portable] engine: ' + r.engine_exe);
    if (r.engine_ready && r.engine_ready.ready) console.log('[portable] engine: READY' + (r.engine_ready.model ? ' (' + r.engine_ready.model + ')' : ''));
    else console.log('[portable] WARNING: the engine is still loading (' + (r.engine_ready ? r.engine_ready.reason : 'unknown') + '). Open the face; its engine panel shows the state.');
    console.log('[portable] Terminal client: node src/tui/main.mjs');
    console.log('[portable] Next time: run bootstrap.cmd again (it is idempotent).');
  } catch (err) {
    console.error(err?.message || String(err));
    process.exit(1);
  }
}

// THE TERMINALS (slice 3) - persistent PTY sessions behind the ConPTY helper.
//
// Two owners share one bounded registry: 'operator' sessions (the YOURS view of
// the TERMINAL panel) and 'model' sessions (the terminal_* capabilities).
// Every read filters by owner: an operator session is never visible to the
// model, and an id owned by the other side answers SESSION_NOT_FOUND.
//
// Node has no PTY on Windows, so tools/cipher-pty (C#, .NET 10, no packages)
// owns the pseudo console and relays bytes as JSON lines over stdio. This
// module spawns that helper, decodes its output with a fresh string decoder (a
// multi-byte UTF-8 character may straddle two helper writes), keeps a bounded
// ring of chunks with a per-session MONOTONIC seq, and enforces the caps.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const HELPER_REL = path.join('tools', 'cipher-pty', 'bin', 'Release', 'net10.0', 'cipher-pty.exe');
const PROMPT_PROFILE = path.join(REPO_ROOT, 'tools', 'cipher-pty', 'cipher-prompt.ps1');

export const MAX_SESSIONS = 8;
export const MAX_BUFFER_CHARS = 262144;
export const CHUNK_CHARS = 8192;
export const READ_MAX_CHARS = 16384;
export const WRITE_MAX_CHARS = 65536;
export const OWNERS = ['operator', 'model'];
export const SHELLS = ['pwsh', 'powershell', 'cmd'];
export const SIGNALS = { 'ctrl-c': '\x03', 'ctrl-d': '\x04', 'ctrl-z': '\x1a' };
export const TERMINAL_SESSION_SCHEMA = 'cipher-terminal-session/1';

const sessions = new Map();

export function ptyHelperPath() {
  return process.env.CIPHER_PTY_HELPER || path.join(REPO_ROOT, HELPER_REL);
}

export function ptyAvailable() {
  try { return fs.existsSync(ptyHelperPath()); } catch { return false; }
}

export function promptProfilePath() {
  return PROMPT_PROFILE;
}

function clampDim(value, fallback, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(max, Math.round(n));
}

function validCwd(dir) {
  try { return typeof dir === 'string' && dir.length > 0 && fs.statSync(dir).isDirectory(); } catch { return false; }
}

function resolveProfile(shell, profile) {
  if (shell === 'cmd' || profile === false) return null;
  if (profile === null || profile === undefined) {
    return fs.existsSync(PROMPT_PROFILE) ? PROMPT_PROFILE : null;
  }
  return String(profile);
}

function shellArgv(shell, profile) {
  if (shell === 'cmd') return ['cmd.exe', '/d', '/K'];
  const exe = shell === 'powershell' ? 'powershell.exe' : 'pwsh.exe';
  if (!profile) return [exe, '-NoLogo'];
  const quoted = String(profile).replaceAll("'", "''");
  return [exe, '-NoLogo', '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', `. '${quoted}'`];
}

// The per-session buffer is a ring of <= CHUNK_CHARS chunks. Trimming drops the
// oldest chunks (or the head of the oldest chunk) and never renumbers a seq.
function pushChunk(s, text) {
  if (!text) return;
  s.chunks.push({ seq: s.nextSeq++, text });
  s.bufferChars += text.length;
  while (s.bufferChars > MAX_BUFFER_CHARS && s.chunks.length) {
    const first = s.chunks[0];
    const excess = s.bufferChars - MAX_BUFFER_CHARS;
    if (first.text.length <= excess) {
      s.chunks.shift();
      s.bufferChars -= first.text.length;
    } else {
      first.text = first.text.slice(excess);
      s.bufferChars -= excess;
    }
  }
}

function appendText(s, text) {
  if (!text) return;
  for (let i = 0; i < text.length; i += CHUNK_CHARS) pushChunk(s, text.slice(i, i + CHUNK_CHARS));
}

function flushDecoder(s) {
  try {
    const rest = s.decoder.end();
    if (rest) appendText(s, rest);
  } catch { /* nothing left to decode */ }
}

function wire(s) {
  const { child } = s;
  child.on('error', () => { s.alive = false; if (!s.error) s.error = 'PTY_SPAWN_FAILED'; });
  child.on('exit', (code) => {
    flushDecoder(s);
    s.alive = false;
    if (s.exit_code === null && typeof code === 'number') s.exit_code = code;
  });
  child.stdin.on('error', () => { /* the helper went away; a write simply fails */ });
  child.stderr.on('data', (d) => { /* helper diagnostics never join the session text */ });
  child.stdout.on('data', (buf) => {
    s.lineBuf += buf.toString('utf8');
    let i;
    while ((i = s.lineBuf.indexOf('\n')) >= 0) {
      const line = s.lineBuf.slice(0, i).replace(/\r$/, '');
      s.lineBuf = s.lineBuf.slice(i + 1);
      if (!line.trim()) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (msg.type === 'output' && typeof msg.data === 'string') {
        appendText(s, s.decoder.write(Buffer.from(msg.data, 'base64')));
      } else if (msg.type === 'exit') {
        flushDecoder(s);
        s.alive = false;
        if (typeof msg.code === 'number') s.exit_code = msg.code;
      } else if (msg.type === 'error') {
        s.alive = false;
        s.error = String(msg.message || 'PTY_HELPER_ERROR');
      }
    }
  });
}

export function openSession({ owner, shell = 'pwsh', cwd, cols = 100, rows = 30, profile = null } = {}) {
  if (!OWNERS.includes(owner)) return { ok: false, error: 'INVALID_OWNER', owners: [...OWNERS] };
  if (!SHELLS.includes(shell)) return { ok: false, error: 'UNKNOWN_SHELL', shells: [...SHELLS] };
  if (!ptyAvailable()) return { ok: false, error: 'PTY_HELPER_UNAVAILABLE' };
  const dir = cwd === undefined || cwd === null ? process.cwd() : String(cwd);
  if (!validCwd(dir)) return { ok: false, error: 'INVALID_CWD', cwd: dir };
  if (typeof profile === 'string' && !fs.existsSync(profile)) return { ok: false, error: 'PROFILE_NOT_FOUND', profile };
  if (sessions.size >= MAX_SESSIONS) {
    for (const [id, s] of sessions) if (!s.alive) sessions.delete(id);
    if (sessions.size >= MAX_SESSIONS) return { ok: false, error: 'TOO_MANY_SESSIONS', max: MAX_SESSIONS };
  }
  const size = clampDim(cols, 100, 500);
  const rws = clampDim(rows, 30, 300);
  const argv = shellArgv(shell, resolveProfile(shell, profile));
  const helperArgs = ['--cols', String(size), '--rows', String(rws), '--cwd', dir, '--', ...argv];
  let child;
  try {
    child = spawn(ptyHelperPath(), helperArgs, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  } catch (e) {
    return { ok: false, error: 'PTY_SPAWN_FAILED', detail: e && e.message ? e.message : String(e) };
  }
  const id = 'pty-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
  const s = {
    schema: TERMINAL_SESSION_SCHEMA, id, owner, shell, cwd: dir, cols: size, rows: rws, child,
    alive: true, exit_code: null, error: null, created_at: new Date().toISOString(), closed_at: null,
    chunks: [], bufferChars: 0, nextSeq: 1, decoder: new StringDecoder('utf8'), lineBuf: '',
  };
  sessions.set(id, s);
  wire(s);
  return { ok: true, id, shell, cwd: dir, cols: size, rows: rws, created_at: s.created_at };
}

function owned(id, owner) {
  if (!OWNERS.includes(owner)) return null;
  const s = sessions.get(String(id || ''));
  if (!s || s.owner !== owner) return null;
  return s;
}

export function listSessions(owner) {
  if (!OWNERS.includes(owner)) return [];
  return [...sessions.values()].filter((s) => s.owner === owner).map((s) => ({
    id: s.id, shell: s.shell, cwd: s.cwd, alive: s.alive, exit_code: s.exit_code, error: s.error,
    created_at: s.created_at, cols: s.cols, rows: s.rows, buffered_chars: s.bufferChars,
  }));
}

export function readSession(id, { owner, after = 0, maxChars = READ_MAX_CHARS } = {}) {
  const s = owned(id, owner);
  if (!s) return { ok: false, error: 'SESSION_NOT_FOUND' };
  const afterN = Number.isFinite(Number(after)) ? Math.max(0, Math.floor(Number(after))) : 0;
  const capN = Number.isFinite(Number(maxChars)) ? Math.max(1, Math.min(65536, Math.floor(Number(maxChars)))) : READ_MAX_CHARS;
  const chunks = [];
  let cursor = afterN;
  let used = 0;
  for (const c of s.chunks) {
    if (c.seq <= afterN) continue;
    if (chunks.length > 0 && used + c.text.length > capN) break;
    chunks.push({ seq: c.seq, text: c.text });
    used += c.text.length;
    cursor = c.seq;
  }
  return { ok: true, chunks, cursor, alive: s.alive, exit_code: s.exit_code, error: s.error, cols: s.cols, rows: s.rows };
}

export function writeSession(id, { owner, data } = {}) {
  const s = owned(id, owner);
  if (!s) return { ok: false, error: 'SESSION_NOT_FOUND' };
  if (!s.alive) return { ok: false, error: 'SESSION_EXITED', exit_code: s.exit_code };
  const text = typeof data === 'string' ? data : '';
  if (text.length === 0) return { ok: false, error: 'EMPTY_DATA' };
  if (text.length > WRITE_MAX_CHARS) return { ok: false, error: 'DATA_TOO_LARGE', max: WRITE_MAX_CHARS };
  try {
    s.child.stdin.write(JSON.stringify({ type: 'write', data: Buffer.from(text, 'utf8').toString('base64') }) + '\n');
  } catch {
    return { ok: false, error: 'WRITE_FAILED' };
  }
  return { ok: true, bytes: Buffer.byteLength(text, 'utf8') };
}

export function resizeSession(id, { owner, cols, rows } = {}) {
  const s = owned(id, owner);
  if (!s) return { ok: false, error: 'SESSION_NOT_FOUND' };
  const c = clampDim(cols, s.cols, 500);
  const r = clampDim(rows, s.rows, 300);
  if (s.alive) {
    try { s.child.stdin.write(JSON.stringify({ type: 'resize', cols: c, rows: r }) + '\n'); } catch { /* next poll reports the exit */ }
  }
  s.cols = c;
  s.rows = r;
  return { ok: true, cols: c, rows: r };
}

export function signalSession(id, { owner, name = 'ctrl-c' } = {}) {
  const s = owned(id, owner);
  if (!s) return { ok: false, error: 'SESSION_NOT_FOUND' };
  const ch = SIGNALS[name];
  if (!ch) return { ok: false, error: 'UNKNOWN_SIGNAL', signals: Object.keys(SIGNALS) };
  const w = writeSession(id, { owner, data: ch });
  if (!w.ok) return w;
  return { ok: true, signal: name };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function closeSession(id, { owner } = {}) {
  const s = owned(id, owner);
  if (!s) return { ok: false, error: 'SESSION_NOT_FOUND' };
  s.closed_at = new Date().toISOString();
  sessions.delete(id);
  const child = s.child;
  const exited = () => child.exitCode !== null || child.signalCode !== null;
  try {
    if (!exited() && child.stdin.writable) child.stdin.write(JSON.stringify({ type: 'close' }) + '\n');
  } catch { /* fall through to the kill */ }
  const t0 = Date.now();
  while (!exited() && Date.now() - t0 < 1500) await sleep(40);
  if (!exited()) {
    try { child.kill(); } catch { /* already gone */ }
    while (!exited() && Date.now() - t0 < 3000) await sleep(40);
  }
  s.alive = false;
  return { ok: true, closed: id, exited: exited(), exit_code: s.exit_code };
}

export async function closeAllSessions(owner) {
  const targets = [...sessions.values()].filter((s) => !owner || s.owner === owner).map((s) => ({ id: s.id, owner: s.owner }));
  for (const t of targets) await closeSession(t.id, { owner: t.owner });
  return targets.length;
}

// The daemon must not leave helpers (or the shells behind them) running after
// it exits. Each helper owns one pseudo console; killing the helper closes it.
function emergencyCloseAll() {
  for (const s of sessions.values()) {
    try { if (s.child.exitCode === null) s.child.kill(); } catch { /* best effort */ }
  }
  sessions.clear();
}
process.once('exit', emergencyCloseAll);

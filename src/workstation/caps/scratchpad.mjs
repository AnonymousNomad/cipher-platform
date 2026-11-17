import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../../home.mjs';
import { CIPHER_HOME } from '../../config.mjs';
import { assertHttpAuthToolAccess } from '../../http-credential.mjs';

// Scratchpad: Cipher's working memory. Fast notes it can write and read back
// between turns. Contained to CipherHome/scratchpad, size-capped, atomic.
const MAX_BYTES = 256 * 1024;
const DEFAULT_NAME = 'notes.md';
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,79}$/;

function dir() {
  const d = path.resolve(homePath('scratchpad'));
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function notePath(name) {
  const n = String(name || DEFAULT_NAME).trim();
  if (!NAME_RE.test(n) || n === '..' || /[<>:"/\\|?*\u0000-\u001f]/.test(n)) {
    throw new Error('invalid scratchpad name');
  }
  const root = dir();
  const file = path.resolve(root, n);
  if (!file.startsWith(root + path.sep)) throw new Error('escapes scratchpad');
  assertHttpAuthToolAccess(CIPHER_HOME, file);
  return file;
}

const bytesOf = (text) => Buffer.byteLength(String(text), 'utf8');

function assertCapacity(text) {
  const b = bytesOf(text);
  if (b > MAX_BYTES) throw new Error(`scratchpad note too large (${b} > ${MAX_BYTES} bytes)`);
  return b;
}

// Write-to-temp then rename so a crash can never leave a half-written note.
function atomicWrite(file, text) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, String(text), 'utf8');
  fs.renameSync(tmp, file);
}

export function list() {
  const root = dir();
  assertHttpAuthToolAccess(CIPHER_HOME, root);
  const entries = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.includes('.tmp-'))
    .map((e) => {
      const st = fs.statSync(path.join(root, e.name));
      return { name: e.name, bytes: st.size, modified: st.mtime.toISOString() };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified));
  return { dir: root, count: entries.length, entries };
}

export function read({ name, maxChars } = {}) {
  const file = notePath(name);
  if (!fs.existsSync(file)) return { ok: false, error: 'NOT_FOUND', name: path.basename(file) };
  let text = fs.readFileSync(file, 'utf8');
  const bytes = bytesOf(text);
  const cap = Number.isFinite(Number(maxChars)) && Number(maxChars) > 0
    ? Math.min(Number(maxChars), MAX_BYTES)
    : MAX_BYTES;
  let truncated = false;
  if (text.length > cap) {
    text = text.slice(0, cap);
    truncated = true;
  }
  return { ok: true, name: path.basename(file), bytes, text, truncated };
}

export function write({ name, text = '', append = false } = {}) {
  const file = notePath(name);
  const prior = append && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const body = append ? prior + String(text) : String(text);
  const bytes = assertCapacity(body);
  atomicWrite(file, body);
  return { ok: true, name: path.basename(file), bytes, mode: append ? 'append' : 'replace' };
}

export function append(args = {}) {
  return write({ ...args, append: true });
}

// Non-destructive reset: truncates the note rather than deleting the file.
export function clear({ name } = {}) {
  const file = notePath(name);
  const existed = fs.existsSync(file);
  atomicWrite(file, '');
  return { ok: true, name: path.basename(file), cleared: existed };
}

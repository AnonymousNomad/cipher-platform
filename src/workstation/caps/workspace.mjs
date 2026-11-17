import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../../config.mjs';
import { assertHttpAuthToolAccess } from '../../http-credential.mjs';

// Cipher's own workspace: read/write inside CipherHome only.
export { CIPHER_HOME };

// Containment is a path-relative comparison, not a string PREFIX. A prefix
// test treats "E:\CipherHomeEvil" as being inside "E:\CipherHome", which is
// the same hole that was closed in the document capability.
function isInside(root, candidate) {
  const rel = path.relative(path.resolve(root), path.resolve(candidate));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export async function list({ subdir = '' } = {}) {
  const dir = path.resolve(path.join(CIPHER_HOME, subdir));
  if (!isInside(CIPHER_HOME, dir)) throw new Error('escapes CipherHome');
  assertHttpAuthToolAccess(CIPHER_HOME, dir);
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { dir, entries: [] };
  }
  return {
    dir,
    entries: entries.map((e) => ({
      name: e.name,
      dir: e.isDirectory(),
      size: e.isFile() ? safeStat(path.join(dir, e.name)) : null,
    })),
  };
}

function safeStat(p) {
  try {
    return fs.statSync(p).size;
  } catch {
    return null;
  }
}

export async function writeFile({ subdir, name, content = '' } = {}) {
  if (!name) throw new Error('writeFile requires a name');
  const dir = path.resolve(path.join(CIPHER_HOME, subdir || 'scratchpad'));
  if (!isInside(CIPHER_HOME, dir)) throw new Error('escapes CipherHome');
  const file = path.join(dir, String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_'));
  assertHttpAuthToolAccess(CIPHER_HOME, file);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, String(content));
  return { ok: true, path: file };
}

export async function readFile({ relPath } = {}) {
  const file = path.resolve(path.join(CIPHER_HOME, relPath || ''));
  if (!isInside(CIPHER_HOME, file)) {
    return { ok: false, error: 'NOT_FOUND_OR_ESCAPES' };
  }
  assertHttpAuthToolAccess(CIPHER_HOME, file);
  // A missing file is an honest NOT_FOUND, not an unhandled stat error.
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return { ok: false, error: 'NOT_FOUND_OR_ESCAPES' };
  }
  if (!stat.isFile()) return { ok: false, error: 'NOT_FOUND_OR_ESCAPES' };
  return { ok: true, path: file, text: fs.readFileSync(file, 'utf8') };
}

export function paths() {
  return { home: CIPHER_HOME };
}

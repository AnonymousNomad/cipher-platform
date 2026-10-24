import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../../config.mjs';

// Cipher's own workspace: read/write inside CipherHome only.
export { CIPHER_HOME };

export async function list({ subdir = '' } = {}) {
  const dir = path.resolve(path.join(CIPHER_HOME, subdir));
  if (!dir.startsWith(CIPHER_HOME)) throw new Error('escapes CipherHome');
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
  if (!dir.startsWith(CIPHER_HOME)) throw new Error('escapes CipherHome');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_'));
  fs.writeFileSync(file, String(content));
  return { ok: true, path: file };
}

export async function readFile({ relPath } = {}) {
  const file = path.resolve(path.join(CIPHER_HOME, relPath || ''));
  if (!file.startsWith(CIPHER_HOME) || !fs.statSync(file).isFile()) {
    return { ok: false, error: 'NOT_FOUND_OR_ESCAPES' };
  }
  return { ok: true, path: file, text: fs.readFileSync(file, 'utf8') };
}

export function paths() {
  return { home: CIPHER_HOME };
}

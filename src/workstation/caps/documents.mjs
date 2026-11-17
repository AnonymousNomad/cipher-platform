import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { homePath } from '../../home.mjs';
import { CIPHER_HOME } from '../../config.mjs';
import { writeJsonAtomic } from '../../store.mjs';
import { assertHttpAuthToolAccess } from '../../http-credential.mjs';

// Document capability: find / read / create. Bounded, read-mostly.
// Creation is confined to Cipher's own documents dir (safe, reversible).

const TEXT_EXT = new Set([
  '.txt', '.md', '.markdown', '.json', '.jsonc', '.yaml', '.yml', '.csv', '.tsv',
  '.log', '.ini', '.toml', '.xml', '.html', '.htm', '.css', '.js', '.mjs', '.cjs',
  '.ts', '.tsx', '.jsx', '.py', '.rs', '.go', '.java', '.c', '.h', '.cpp', '.cs',
  '.sh', '.ps1', '.sql', '.env', '.gitignore',
]);

function allowedRoots() {
  const home = os.homedir();
  // The scope of the document capability is the DOCUMENTS AREA, and it says so
  // exactly. It deliberately does NOT overlap the Cipher home: fs_read is the
  // capability that reads the home (a file OR a folder), and MEASURED (R3o,
  // live Qwen3.5-4B) two overlapping read scopes made the model pick one at
  // random. One scope, one capability, one description.
  const roots = [
    path.join(home, 'Documents'),
    path.join(home, 'Desktop'),
    path.join(home, 'Downloads'),
    homePath('documents'),
    homePath('research'),
    homePath('inbox'),
  ];
  const extra = process.env.CIPHER_DOC_ROOTS;
  if (extra) roots.push(...extra.split(path.delimiter).filter(Boolean));
  return roots.filter((r) => {
    try {
      return fs.statSync(r).isDirectory();
    } catch {
      return false;
    }
  });
}

function walk(root, { maxDepth = 4, maxFiles = 4000 }, out, depth = 0) {
  if (depth > maxDepth || out.length >= maxFiles) return;
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (out.length >= maxFiles) return;
    const full = path.join(root, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name.startsWith('.')) continue;
      walk(full, { maxDepth, maxFiles }, out, depth + 1);
    } else if (e.isFile()) {
      if (e.name.startsWith('.')) continue; // skip sidecars/version metadata
      out.push(full);
    }
  }
}

export async function find({ query = '', limit = 25 } = {}) {
  const q = String(query).toLowerCase().trim();
  if (!q) throw new Error('find requires a query');
  const files = [];
  for (const root of allowedRoots()) walk(root, {}, files);
  const matches = files
    .filter((f) => path.basename(f).toLowerCase().includes(q))
    .slice(0, limit)
    .map((f) => {
      let size = null;
      try {
        size = fs.statSync(f).size;
      } catch {
        /* ignore */
      }
      return { path: f, name: path.basename(f), size };
    });
  return { query, roots: allowedRoots(), matches };
}

// Containment is checked with a path-relative comparison, not a string prefix.
// A prefix test treats "E:\CipherHomeEvil" as being inside "E:\CipherHome".
function isInside(root, candidate) {
  const rel = path.relative(path.resolve(root), candidate);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export async function read({ file, path: pathArg, maxBytes = 200000 } = {}) {
  // The ADVERTISED call shape (ARG_HINTS in src/resident.mjs) is
  // {"path":"..."}, so `path` is the primary argument name and `file` is kept
  // as an alias for the existing callers.
  //
  // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the advertised shape was
  // `path` while this function destructured `file`, so a model that called the
  // tool EXACTLY as advertised was answered "read requires a file path" - and
  // the bounded repair turn had no error code to fire on, so the turn died on
  // a file that was sitting in the operator's own home.
  const target = file ?? pathArg;
  if (!target) throw new Error('FILE_REQUIRED');
  // A RELATIVE path is resolved against the CIPHER HOME, not against the
  // daemon's working directory. The operator says "inside your Cipher home
  // directory" and produces "identity/identity.json"; that is a home-relative
  // path, and resolving it against the cwd refused a file that was there.
  const resolved = path.resolve(CIPHER_HOME, String(target));
  assertHttpAuthToolAccess(CIPHER_HOME, resolved);
  if (!allowedRoots().some((r) => isInside(r, resolved))) {
    return { ok: false, error: 'OUTSIDE_ALLOWED_ROOTS', path: resolved };
  }
  const st = fs.statSync(resolved);
  if (!st.isFile()) throw new Error('not a file');
  const ext = path.extname(resolved).toLowerCase();
  if (!TEXT_EXT.has(ext)) {
    return { ok: false, error: 'BINARY_OR_UNSUPPORTED', path: resolved, ext, size: st.size };
  }
  const fd = fs.openSync(resolved, 'r');
  const buf = Buffer.alloc(Math.min(maxBytes, st.size));
  fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  return {
    ok: true,
    path: resolved,
    name: path.basename(resolved),
    size: st.size,
    truncated: st.size > buf.length,
    text: buf.toString('utf8'),
  };
}

export async function create({ name, content = '', subdir = '' } = {}) {
  if (!name) throw new Error('create requires a name');
  const safeName = String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
  let dir = path.join(homePath('documents'), subdir);
  dir = path.resolve(dir);
  if (!dir.startsWith(homePath('documents'))) throw new Error('subdir escapes documents dir');
  const file = path.join(dir, safeName);
  assertHttpAuthToolAccess(CIPHER_HOME, file);
  fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(file)) {
    return { ok: false, error: 'EXISTS', path: file };
  }
  fs.writeFileSync(file, String(content));
  writeJsonAtomic(path.join(dir, `.${safeName}.meta.json`), {
    name: safeName,
    created: new Date().toISOString(),
    bytes: Buffer.byteLength(String(content)),
  });
  return { ok: true, path: file, name: safeName, bytes: Buffer.byteLength(String(content)) };
}

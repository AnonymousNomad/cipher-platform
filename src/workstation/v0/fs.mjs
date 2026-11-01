import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Governed filesystem read/write for the Workstation tool bus.
//
// Containment law (ACCEPTANCE §1 #3): a path outside the allowed roots is
// rejected with error PATH_ESCAPE — never silently clamped. Allowed roots are
// supplied by the caller (the resident decides which project roots are in scope).
//
// Reads are class-0 (no approval). Writes are class-1 (Authority-gated upstream;
// this module only performs the I/O once permission has been established).

const MAX_READ = 2 * 1024 * 1024; // 2 MB default read cap

function isInside(root, candidate) {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function resolveInside(roots, target) {
  if (!target) throw mkErr('PATH_REQUIRED');
  if (!Array.isArray(roots) || roots.length === 0) throw mkErr('ROOTS_REQUIRED');
  // A RELATIVE path is resolved against the FIRST ALLOWED ROOT, not against the
  // process working directory.
  //
  // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the operator's request
  // says "inside your Cipher home directory" and the model produced exactly the
  // right home-RELATIVE path ("identity/identity.json"). This function then
  // resolved it against the daemon's cwd, so the read was refused with
  // PATH_ESCAPE and the resident told the operator it could not read a file
  // that was sitting in its own home. A roots-scoped capability resolves a
  // relative path against the root it was scoped to.
  //
  // The containment check below is UNCHANGED, so this cannot widen access: an
  // absolute path still has to fall inside one of the allowed roots, and a
  // relative path still has to fall inside the root it was resolved against.
  // path.resolve() keeps an absolute second argument absolute, so an explicit
  // absolute path behaves exactly as before.
  const t = path.resolve(String(roots[0]), String(target));
  for (const root of roots) {
    const r = path.resolve(String(root));
    if (isInside(r, t)) return t;
  }
  throw mkErr('PATH_ESCAPE', { target: t, roots: roots.map((x) => path.resolve(String(x))) });
}

function mkErr(code, extra = {}) {
  const e = new Error(code);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

export function read({ roots, path: target, maxBytes = MAX_READ } = {}) {
  const file = resolveInside(roots, target);
  const st = fs.statSync(file);
  // A directory is a legitimate read target for orientation: return a bounded
  // listing instead of forcing the Resident to guess file names. The listing
  // stays inside the same root as the requested path.
  if (st.isDirectory()) {
    const entries = fs.readdirSync(file, { withFileTypes: true })
      .slice(0, 100)
      .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }));
    return {
      ok: true,
      path: file,
      kind: 'directory',
      entries,
      truncated: entries.length >= 100,
      note: 'directory listing; call fs_read with a file path to read contents',
    };
  }
  if (!st.isFile()) throw mkErr('NOT_A_FILE', { path: file });
  const cap = Math.min(Number(maxBytes) || MAX_READ, MAX_READ);
  const buf = st.size > cap ? fs.readFileSync(file).subarray(0, cap) : fs.readFileSync(file);
  return {
    ok: true,
    path: file,
    bytes: st.size,
    truncated: st.size > cap,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    text: buf.toString('utf8'),
  };
}

export function write({ roots, path: target, text = '', append = false } = {}) {
  const file = resolveInside(roots, target);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body = append && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') + String(text) : String(text);
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, body, 'utf8');
  fs.renameSync(tmp, file);
  const st = fs.statSync(file);
  return {
    ok: true,
    path: file,
    bytes: st.size,
    mode: append ? 'append' : 'replace',
    sha256: crypto.createHash('sha256').update(body).digest('hex'),
  };
}

// Hash a file without reading it into context — used to prove rollback.
export function hash({ roots, path: target } = {}) {
  const file = resolveInside(roots, target);
  if (!fs.existsSync(file)) return { ok: true, path: file, exists: false, sha256: null };
  const buf = fs.readFileSync(file);
  return { ok: true, path: file, exists: true, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
}

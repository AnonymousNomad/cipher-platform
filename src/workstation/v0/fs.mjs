import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CIPHER_HOME } from '../../config.mjs';
import { assertHttpAuthToolAccess } from '../../http-credential.mjs';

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

function realPathForExistingParent(candidate) {
  let cursor = path.resolve(candidate);
  const suffix = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) throw mkErr('PATH_NOT_RESOLVABLE', { path: candidate });
    suffix.unshift(path.basename(cursor));
    cursor = parent;
  }
  return path.resolve(fs.realpathSync(cursor), ...suffix);
}

export function assertNoSymlinkPath(target) {
  const absolute = path.resolve(String(target || ''));
  const parsed = path.parse(absolute);
  const segments = path.relative(parsed.root, absolute).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (const segment of segments) {
    current = path.join(current, segment);
    let stat;
    try { stat = fs.lstatSync(current); }
    catch (error) {
      const wrapped = mkErr(error?.code || 'PATH_STAT_FAILED', { path: current });
      throw wrapped;
    }
    if (stat.isSymbolicLink()) throw mkErr('PATH_SYMLINK_NOT_ALLOWED', { path: current });
  }
  return absolute;
}

export function resolveInside(roots, target, { rejectSymlinks = false } = {}) {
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
    if (isInside(r, t)) {
      assertHttpAuthToolAccess(CIPHER_HOME, t);
      if (rejectSymlinks) {
        assertNoSymlinkPath(r);
        assertNoSymlinkPath(t);
      }
      let realRoot;
      let realTarget;
      try {
        realRoot = fs.realpathSync(r);
        realTarget = realPathForExistingParent(t);
      } catch (error) {
        if (error?.code === 'PATH_NOT_RESOLVABLE') throw error;
        throw mkErr(error?.code || 'PATH_NOT_RESOLVABLE', { path: t });
      }
      if (!isInside(realRoot, realTarget)) {
        throw mkErr('PATH_ESCAPE_SYMLINK', { target: t, real_target: realTarget, root: r });
      }
      return t;
    }
  }
  throw mkErr('PATH_ESCAPE', { target: t, roots: roots.map((x) => path.resolve(String(x))) });
}

function mkErr(code, extra = {}) {
  const e = new Error(code);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

export function read({ roots, path: target, maxBytes = MAX_READ, rejectSymlinks = false } = {}) {
  const file = resolveInside(roots, target, { rejectSymlinks });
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
  const fd = fs.openSync(file, 'r');
  let buf;
  let observedBytes = st.size;
  try {
    const openedStat = fs.fstatSync(fd);
    if (!openedStat.isFile()) throw mkErr('NOT_A_FILE', { path: file });
    observedBytes = openedStat.size;
    const allocation = Math.min(openedStat.size, cap);
    const bounded = Buffer.alloc(allocation);
    const bytesRead = allocation ? fs.readSync(fd, bounded, 0, allocation, 0) : 0;
    buf = bounded.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
  return {
    ok: true,
    path: file,
    bytes: observedBytes,
    truncated: observedBytes > buf.length,
    sha256_scope: observedBytes > buf.length ? 'READ_PREFIX' : 'COMPLETE_FILE',
    sha256_bytes: buf.length,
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

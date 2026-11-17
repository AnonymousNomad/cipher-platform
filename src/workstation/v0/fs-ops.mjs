// FILE OPERATIONS THAT ACTUALLY ORGANISE.
//
// Cipher could read a file, overwrite it and patch it. It could not MOVE one
// and it could not DELETE one - which means it could not organise anything.
// "Sort my downloads by type" was not possible: every file had to be
// rewritten in place, and nothing could ever be removed.
//
// THE LAW OF THIS MODULE
// ----------------------
// 1. QUARANTINE BEFORE DELETE. `quarantine` MOVES a thing into a quarantine
//    folder and returns the path it can be restored from. Nothing is
//    unlinked. `purge` is the only irreversible operation here and it is
//    class 2 - explicit approval, every time.
// 2. EVERY MOVE IS A MOVE. `move` renames within a volume and copies across
//    volumes, and it reports the sha256 before and after so the caller can
//    PROVE the bytes survived the move.
// 3. EVERYTHING STAYS INSIDE THE ROOTS. Both ends of a move, the quarantine
//    folder, the restore target - all of it is contained, and a path that
//    escapes is refused by name.
// 4. A RESTORE PATH IS ALWAYS RETURNED. If a thing was quarantined, the
//    answer includes exactly where it went and how to get it back.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { resolveInside } from './fs.mjs';

const QUARANTINE_DIR = '.cipher-quarantine';
const MAX_MOVE_BYTES = 512 * 1024 * 1024;

function mkErr(code, extra = {}) {
  const e = new Error(code);
  e.code = code;
  Object.assign(e, extra);
  return e;
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function statOf(p) {
  try { return fs.statSync(p); } catch { return null; }
}

/** The quarantine root for a given allowed root. It lives INSIDE the root so
 *  that the quarantine is covered by the same containment law. */
export function quarantineRoot(roots) {
  const base = resolveInside(roots, roots[0]);
  return path.join(base, QUARANTINE_DIR);
}

function uniqueName(dir, name) {
  let candidate = name;
  let n = 1;
  while (fs.existsSync(path.join(dir, candidate))) {
    const ext = path.extname(name);
    const stem = name.slice(0, name.length - ext.length);
    candidate = `${stem}.${n}${ext}`;
    n += 1;
  }
  return candidate;
}

/**
 * Move a file or directory. Both ends must be inside the allowed roots.
 */
export function move({ roots, from, to, overwrite = false } = {}) {
  const src = resolveInside(roots, from);
  const dst = resolveInside(roots, to);
  if (src === dst) throw mkErr('SAME_PATH', { path: src });
  if (!fs.existsSync(src)) throw mkErr('SOURCE_NOT_FOUND', { path: src });
  const st = statSyncSafe(src);
  if (st.isDirectory()) throw mkErr('CANNOT_MOVE_DIRECTORY', { path: src, note: 'move files, not trees' });
  if (st.size > MAX_MOVE_BYTES) throw mkErr('FILE_TOO_LARGE', { path: src, bytes: st.size });
  if (fs.existsSync(dst) && !overwrite) throw mkErr('DESTINATION_EXISTS', { path: dst });

  const before = sha256(fs.readFileSync(src));
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const sameVolume = path.parse(src).root.toLowerCase() === path.parse(dst).root.toLowerCase();
  if (sameVolume) {
    fs.renameSync(src, dst);
  } else {
    fs.copyFileSync(src, dst);
    fs.unlinkSync(src);
  }
  const after = sha256(fs.readFileSync(dst));
  if (before !== after) throw mkErr('BYTES_CHANGED_DURING_MOVE', { from: src, to: dst });
  return {
    ok: true,
    action: 'move',
    from: src,
    to: dst,
    bytes: st.size,
    sha256_before: before,
    sha256_after: after,
    same_volume: sameVolume,
    reversible: true,
  };
}

function statSyncSafe(p) {
  try { return fs.statSync(p); } catch { throw mkErr('STAT_FAILED', { path: p }); }
}

/**
 * Quarantine a file: MOVE it out of the way, never unlink it.
 * The answer includes exactly where it went and how to restore it.
 */
export function quarantine({ roots, path: target, reason = null, label = null } = {}) {
  const src = resolveInside(roots, target);
  if (!fs.existsSync(src)) throw mkErr('FILE_NOT_FOUND', { path: src });
  const st = statSyncSafe(src);
  if (st.isDirectory()) throw mkErr('CANNOT_QUARANTINE_DIRECTORY', { path: src });
  const qroot = quarantineRoot(roots);
  fs.mkdirSync(qroot, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = uniqueName(qroot, `${stamp}__${label ? safe(label) + '__' : ''}${path.basename(src)}`);
  const dest = path.join(qroot, name);
  const before = sha256(fs.readFileSync(src));
  fs.renameSync(src, dest);
  const manifest = {
    id: `q_${crypto.randomUUID()}`,
    original_path: src,
    quarantine_path: dest,
    quarantined_at: new Date().toISOString(),
    reason: reason ?? null,
    bytes: st.size,
    sha256: before,
    state: 'QUARANTINED',
  };
  fs.appendFileSync(path.join(qroot, 'index.jsonl'), JSON.stringify(manifest) + '\n', 'utf8');
  return {
    ok: true,
    action: 'quarantine',
    ...manifest,
    restore_hint: `restore it with fs_restore using id ${manifest.id}`,
    note: 'the file was MOVED, not deleted; it can be restored',
  };
}

function safe(s) { return String(s).replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 48); }

/** Every quarantined thing, with its restore instructions. */
export function listQuarantine({ roots } = {}) {
  const qroot = quarantineRoot(roots);
  const out = [];
  let rows = [];
  try {
    rows = fs.readFileSync(path.join(qroot, 'index.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { /* no quarantine yet */ }
  for (const r of rows) {
    const present = fs.existsSync(r.quarantine_path);
    out.push({ ...r, present, state: present ? r.state : 'ALREADY_PURGED' });
  }
  return { ok: true, quarantine_root: qroot, count: out.length, items: out };
}

/** Put a quarantined thing back where it came from. */
export function restore({ roots, id = null, quarantinePath = null, to = null } = {}) {
  const qroot = quarantineRoot(roots);
  let rows = [];
  try { rows = fs.readFileSync(path.join(qroot, 'index.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* none */ }
  const rec = id ? rows.find((r) => r.id === id) : (quarantinePath ? rows.find((r) => r.quarantine_path === quarantinePath) : null);
  if (!rec) throw mkErr('QUARANTINE_ITEM_NOT_FOUND', { id, quarantinePath });
  if (!fs.existsSync(rec.quarantine_path)) throw mkErr('QUARANTINE_ITEM_MISSING', { id: rec.id });
  const dest = resolveInside(roots, to || rec.original_path);
  if (fs.existsSync(dest)) throw mkErr('DESTINATION_EXISTS', { path: dest });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(rec.quarantine_path, dest);
  const state = { ...rec, state: 'RESTORED', restored_at: new Date().toISOString(), restored_to: dest };
  fs.appendFileSync(path.join(qroot, 'index.jsonl'), JSON.stringify(state) + '\n', 'utf8');
  return { ok: true, action: 'restore', id: rec.id, from: rec.quarantine_path, to: dest, bytes: rec.bytes, sha256: rec.sha256 };
}

/**
 * Purge: the ONLY irreversible operation in this module. It unlinks.
 * Class 2, explicit approval, every time, and it says so.
 */
export function purge({ roots, id = null, quarantinePath = null } = {}) {
  const qroot = quarantineRoot(roots);
  let rows = [];
  try { rows = fs.readFileSync(path.join(qroot, 'index.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* none */ }
  const rec = id ? rows.find((r) => r.id === id) : (quarantinePath ? rows.find((r) => r.quarantine_path === quarantinePath) : null);
  if (!rec) throw mkErr('QUARANTINE_ITEM_NOT_FOUND', { id, quarantinePath });
  if (!fs.existsSync(rec.quarantine_path)) throw mkErr('QUARANTINE_ITEM_MISSING', { id: rec.id });
  const bytes = statSyncSafe(rec.quarantine_path).size;
  fs.unlinkSync(rec.quarantine_path);
  const state = { ...rec, state: 'PURGED', purged_at: new Date().toISOString(), bytes };
  fs.appendFileSync(path.join(qroot, 'index.jsonl'), JSON.stringify(state) + '\n', 'utf8');
  return { ok: true, action: 'purge', id: rec.id, path: rec.quarantine_path, bytes, irreversible: true };
}

/** Delete a file by quarantining it - the safe default. */
export function remove({ roots, path: target, reason = null } = {}) {
  return quarantine({ roots, path: target, reason });
}

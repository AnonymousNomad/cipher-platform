// WRITE OWNERSHIP - two subagents must not clobber one file.
//
// A subagent claims the paths it writes. A file-write capability whose path is
// owned by ANOTHER live task is refused before it runs, so a worker can never
// overwrite what another worker is writing. Ownership is a LEASE: a claim that
// has seen no write for the lease window is reclaimable, so a task that dies
// without releasing cannot block a path forever.
//
// Scope: the file-write capabilities, whose argument names the file. A terminal
// command is not a file write and stays bounded by the role's tool set.

import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';

export const WRITE_OWNERSHIP_SCHEMA = 'cipher-write-ownership/1';
export const WRITE_LEASE_MS = 30 * 60 * 1000;

// capability -> the argument keys that name a file this call writes.
const WRITE_TOOLS = new Map([
  ['fs_write', ['path']],
  ['fs_patch', ['path']],
  ['fs_create', ['path']],
  ['fs_move', ['from', 'to']],
  ['fs_quarantine', ['path']],
  ['fs_restore', ['path']],
  ['doc_create', ['path']],
  ['workspace_write', ['path']],
  ['scratchpad_write', ['name']],
  ['scratchpad_append', ['name']],
]);

const HOME_RELATIVE = new Set(['workspace_write', 'scratchpad_write', 'scratchpad_append']);

const owners = new Map(); // normalized path -> { task_id, role, at }

export function normalizeWritePath(tool, value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return null;
  const base = HOME_RELATIVE.has(String(tool)) ? CIPHER_HOME : process.cwd();
  const resolved = path.resolve(base, raw);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function writePathsOf(tool, args) {
  const keys = WRITE_TOOLS.get(String(tool));
  if (!keys || !args || typeof args !== 'object') return [];
  const out = [];
  for (const key of keys) {
    const normalized = normalizeWritePath(tool, args[key]);
    if (normalized) out.push(normalized);
  }
  return out;
}

export function ownerOf(normalizedPath, now = Date.now()) {
  const owner = owners.get(normalizedPath);
  if (!owner) return null;
  if (now - owner.at > WRITE_LEASE_MS) return null; // the lease expired
  return owner;
}

// Claim the paths this call writes, or refuse when another live task owns one.
export function checkWriteOwnership({ taskId, role = null, tool, args, now = Date.now() } = {}) {
  const paths = writePathsOf(tool, args);
  if (!paths.length) return { ok: true, paths: [] };
  for (const p of paths) {
    const owner = ownerOf(p, now);
    if (owner && owner.task_id !== taskId) {
      return { ok: false, error: 'SUBAGENT_WRITE_NOT_OWNED', detail: p, owner };
    }
  }
  const at = now;
  for (const p of paths) owners.set(p, { task_id: String(taskId), role: role || null, at });
  return { ok: true, paths };
}

// Release every claim a task holds. Called when a task starts (so a previous
// attempt cannot keep a path) and when it ends.
export function releaseTask(taskId) {
  const id = String(taskId);
  let released = 0;
  for (const [p, owner] of [...owners.entries()]) {
    if (owner && owner.task_id === id) { owners.delete(p); released += 1; }
  }
  return released;
}

export function ownershipSnapshot() {
  return [...owners.entries()].map(([p, owner]) => ({ path: p, task_id: owner.task_id, role: owner.role, at: owner.at }));
}

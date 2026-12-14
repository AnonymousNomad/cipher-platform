import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';

// Bounded discovery roots. The user/installer may supply explicit roots; the
// defaults are developer-oriented candidates, never the whole user profile and
// never Cipher's own identity/memory tree.
export const IGNORE_DIR_NAMES = new Set([
  'node_modules', '.git', '.svn', '.hg', '.idea', '.vs', '.vscode', '.next', '.nuxt',
  '.turbo', '.cache', '.pnpm-store', '.gradle', '.m2', '.cargo', 'dist', 'build',
  'out', 'target', 'bin', 'obj', 'coverage', 'vendor', 'venv', '.venv', '__pycache__',
  'appdata', 'windows', 'windowsapps', 'program files', 'program files (x86)',
  '$recycle.bin', 'system volume information', 'models', 'modelcache', 'llama.cpp',
  'node_modules', 'packages-cache', '.git-worktrees-cache',
]);

export function splitRoots(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.flatMap((v) => splitRoots(v));
  return String(value)
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function canonicalPath(p) {
  try { return fs.realpathSync.native(path.resolve(String(p))); }
  catch { return path.resolve(String(p)); }
}

function inside(root, candidate) {
  const rel = path.relative(path.resolve(root), path.resolve(candidate));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function isCipherHome(p) {
  return inside(CIPHER_HOME, p);
}

function unsafeDefaultRoot(full) {
  const norm = full.toLowerCase().replace(/[\\/]+$/, '');
  if (norm === path.resolve(os.homedir()).toLowerCase().replace(/[\\/]+$/, '')) return true;
  if (norm.startsWith('c:\\windows') || norm.startsWith('c:\\program files')) return true;
  if (norm === 'c:' || norm === 'c:\\') return true;
  if (norm.startsWith('c:\\users\\') && norm.split('\\').length === 3) return true;
  return false;
}

export function normalizeRoots(roots, { explicit = false } = {}) {
  const out = [];
  for (const raw of roots || []) {
    if (!raw) continue;
    let full;
    try {
      full = canonicalPath(raw);
      if (!fs.statSync(full).isDirectory()) continue;
    } catch { continue; }
    if (isCipherHome(full)) continue;
    if (!explicit && unsafeDefaultRoot(full)) continue;
    if (!out.includes(full)) out.push(full);
  }
  return out;
}

export function defaultDiscoveryRoots() {
  const envRoots = splitRoots(process.env.CIPHER_DISCOVERY_ROOTS);
  if (envRoots.length) return normalizeRoots(envRoots, { explicit: true });

  const home = os.homedir();
  const candidates = [
    'E:\\',
    'C:\\NomadicLabs',
    'C:\\Dev',
    'C:\\Projects',
    'C:\\Code',
    'E:\\Projects',
    'E:\\projects',
    'E:\\dev',
    path.join(home, 'source', 'repos'),
    path.join(home, 'Documents', 'GitHub'),
    path.join(home, 'Documents', 'Projects'),
    path.join(home, 'projects'),
  ];
  return normalizeRoots(candidates, { explicit: false });
}

export function shouldSkipDir(name, full) {
  if (!name) return true;
  const lower = String(name).toLowerCase();
  if (IGNORE_DIR_NAMES.has(lower)) return true;
  if (isCipherHome(full)) return true;
  if (lower.startsWith('.') && lower !== '.github') return true;
  return false;
}

export function pathKey(p) {
  return canonicalPath(p).replace(/[\\/]+/g, '\\').toLowerCase();
}

export function relativeObservationTime(now = Date.now()) {
  return new Date(now).toISOString();
}

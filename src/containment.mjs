// ONE path policy for every Cipher surface that touches a path.
//
// MEASURED 2026-12-05: six surfaces each decided containment for themselves -
// two private allowedRoots(), two private isInside() helpers, a bare
// startsWith prefix test, and one surface (vision) with no containment at all.
// A policy that exists six times is a policy that will drift six ways.
//
// This module owns WHICH roots are authorised. The containment CHECK is not
// re-implemented here: it is the existing resolveInside() in
// src/workstation/v0/fs.mjs, which also enforces the HTTP-credential guard and
// the real-path comparison that catches a symlink or junction escape.
//
// ROOTS ARE NEVER TAKEN FROM A REQUEST. A scope names a fixed root set and the
// only inputs are operator state: Cipher's own two areas, the operator's
// project registry (state/projects.json, written only by the operator-gated
// commissioning scan) and the operator's document areas (including the
// CIPHER_DOC_ROOTS environment). A root list handed in by a caller is ignored.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from './config.mjs';
import { homePath } from './home.mjs';
import { resolveInside } from './workstation/v0/fs.mjs';
import { isExcludedPath } from './workstation/v0/assignment.mjs';

export const CONTAINMENT_SCHEMA = 'cipher-path-containment/1';

export const REFUSAL_CODES = new Set([
  'PATH_REQUIRED',
  'ROOTS_REQUIRED',
  'PATH_ESCAPE',
  'PATH_ESCAPE_SYMLINK',
  'PATH_NOT_RESOLVABLE',
  'PATH_SYMLINK_NOT_ALLOWED',
  'PROTECTED_AUTH_STATE',
  'PATH_EXCLUDED_BY_OPERATOR',
]);

export const SCOPES = Object.freeze({
  HOME: 'HOME',
  CIPHER: 'CIPHER',
  PROJECTS: 'PROJECTS',
  DOCUMENTS: 'DOCUMENTS',
  CIPHER_AND_PROJECTS: 'CIPHER_AND_PROJECTS',
  WORKSTATION: 'WORKSTATION',
  DOCUMENTS_WRITE: 'DOCUMENTS_WRITE',
  STATIC_UI: 'STATIC_UI',
});

const UI_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ui');

function refusal(code, extra = {}) {
  const error = new Error(code);
  error.code = code;
  Object.assign(error, extra);
  return error;
}

function dedupe(roots) {
  return [...new Set(roots.filter(Boolean).map((r) => path.resolve(String(r))))];
}

/** Cipher's own two areas. */
export function cipherRoots() {
  return dedupe([CIPHER_HOME, CIPHER_MISSION_ROOT]);
}

/** The operator's registered projects. The operator exclusion never becomes a
 *  root, even when the registry names it. */
export function projectRoots() {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.join(CIPHER_HOME, 'state', 'projects.json'), 'utf8'));
  } catch {
    return [];
  }
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.projects) ? raw.projects : [];
  const roots = [];
  for (const entry of list) {
    const value = typeof entry === 'string' ? entry : entry?.path;
    if (typeof value !== 'string' || !value.trim()) continue;
    const resolved = path.resolve(value.trim());
    if (isExcludedPath(resolved)) continue;
    roots.push(resolved);
  }
  return dedupe(roots);
}

/** The DOCUMENTS AREA, and it says so exactly. It deliberately does not overlap
 *  the Cipher home: fs_read is the capability that reads the home, and
 *  MEASURED (R3o, live Qwen3.5-4B) two overlapping read scopes made the model
 *  pick one at random. One scope, one capability, one description. */
export function documentRoots() {
  const home = os.homedir();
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
  return dedupe(roots)
    .filter((r) => !isExcludedPath(r))
    .filter((r) => {
      try {
        return fs.statSync(r).isDirectory();
      } catch {
        return false;
      }
    });
}

export function rootsFor(scope) {
  switch (scope) {
    case SCOPES.HOME: return [path.resolve(CIPHER_HOME)];
    case SCOPES.CIPHER: return cipherRoots();
    case SCOPES.PROJECTS: return projectRoots();
    case SCOPES.DOCUMENTS: return documentRoots();
    case SCOPES.CIPHER_AND_PROJECTS: return dedupe([...cipherRoots(), ...projectRoots()]);
    case SCOPES.WORKSTATION: return dedupe([...cipherRoots(), ...projectRoots(), ...documentRoots()]);
    case SCOPES.DOCUMENTS_WRITE: return [path.resolve(homePath('documents'))];
    case SCOPES.STATIC_UI: return [UI_DIR];
    default: throw refusal('SCOPE_UNKNOWN', { scope: String(scope) });
  }
}

function contain(roots, target, options = {}) {
  if (!Array.isArray(roots) || roots.length === 0) throw refusal('ROOTS_REQUIRED');
  // The operator exclusion is decided on the RESOLVED string, before any
  // filesystem call, so an excluded path is never stat-ed, listed or read.
  const candidate = path.resolve(String(roots[0]), String(target ?? ''));
  if (isExcludedPath(candidate)) throw refusal('PATH_EXCLUDED_BY_OPERATOR', { target: candidate });
  return resolveInside(roots, target, { rejectSymlinks: options?.rejectSymlinks === true });
}

/** Resolve a target inside a named scope. Only rejectSymlinks is read from the
 *  options: a caller-supplied root list, base or root is ignored by design. */
export function resolveInScope(scope, target, options = {}) {
  return contain(rootsFor(scope), target, options);
}

/** Resolve a target inside one already-authorised root (an export output
 *  inside its project, for example). The root must itself be authorised. */
export function resolveWithinRoot(root, target, options = {}) {
  return contain([path.resolve(String(root))], target, options);
}

/** Resolve a target inside an operator-configured root list - a plugin's
 *  workspace roots, which come from operator state, never from a request. */
export function resolveWithinRegisteredRoots(roots, target, options = {}) {
  return contain(roots, target, options);
}

/** The typed code of a refusal, for surfaces that answer with a result object
 *  rather than a throw. */
export function refusalCode(error) {
  return typeof error?.code === 'string' ? error.code : 'PATH_REFUSED';
}

// Cipher home safety guard.
//
// A Cipher home is a directory Cipher OWNS. Pointing CIPHER_HOME at a directory
// that already holds the operator's own data creates Cipher's state layout
// inside it, and because CIPHER_HOME is an always-writable root
// (see runtime-roots.mjs) the resident could then read and write everything
// under it.
//
// MEASURED 2026-12-03: a launch error started a daemon with
// CIPHER_HOME=C:\Users\Grey_ (the operator profile root). In the two minutes
// before it was stopped it created twelve directories and seven files in the
// profile and appended to a pre-existing evidence ledger there. The daemon
// reported the wrong home in its own boot banner and in /api/status, and
// nothing checked the reading.
//
// MEASURED 2026-12-03 (guard surface): the boot-time refusal in src/config.mjs
// was not a complete fence. A whole-tree scan found entry points that read
// CIPHER_HOME and write inside it WITHOUT ever importing src/config.mjs:
// src/workstation/v0/storage.mjs (persists a storage projection),
// scripts/adopt-project.mjs (writes the project registry) and
// scripts/commission-fixtures.mjs (creates a sandbox directory before its first
// Cipher import). src/models/boot-selection.mjs is imported by main.mjs BEFORE
// config.mjs and read the home first. The guard therefore lives here, in a
// module with no Cipher dependencies, so every one of those paths can refuse
// before it touches the filesystem.
//
// The refusal is deliberately narrow: the profile root, a drive root, or a
// Windows system directory, or an ancestor of any of them. A home INSIDE the
// profile is still accepted - that is a separate decision, not this guard.

import path from 'node:path';
import os from 'node:os';

function samePath(a, b) {
  return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
}

function isSameOrAncestor(candidate, target) {
  if (samePath(candidate, target)) return true;
  const rel = path.relative(path.resolve(candidate), path.resolve(target));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// Returns a human-readable reason when the candidate must be refused, or null
// when it is acceptable. The reason is data; the caller decides how to fail.
export function unsafeCipherHomeReason(candidate) {
  const resolved = path.resolve(String(candidate || ''));
  const root = path.parse(resolved).root;
  if (resolved.toLowerCase() === root.toLowerCase()) return 'it is a drive root (' + root + ')';
  const guarded = [
    os.homedir(),
    process.env.SystemRoot,
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.ProgramData,
  ].filter(Boolean);
  for (const target of guarded) {
    if (isSameOrAncestor(resolved, target)) {
      return samePath(resolved, target)
        ? 'it is the protected directory ' + resolved
        : 'it is an ancestor of the protected directory ' + path.resolve(target);
    }
  }
  return null;
}

// Refuse a guarded home; return the RESOLVED home when it is acceptable.
// Throws an Error whose code is CIPHER_HOME_UNSAFE so that a caller which
// swallows ordinary failures cannot swallow this one by accident.
export function assertSafeCipherHome(candidate, purpose = 'this operation') {
  const reason = unsafeCipherHomeReason(candidate);
  if (!reason) return path.resolve(String(candidate || ''));
  const error = new Error(
    'CIPHER_HOME_UNSAFE: refusing to use CIPHER_HOME=' + candidate + ' for ' + purpose + ' - ' +
    reason + '. Point CIPHER_HOME at a directory Cipher owns, ' +
    'for example E:\\CipherHome or a scratch directory.'
  );
  error.code = 'CIPHER_HOME_UNSAFE';
  throw error;
}

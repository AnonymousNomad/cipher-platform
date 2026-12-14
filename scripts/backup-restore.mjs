// CipherHome backup/restore — launch-critical data safety.
//
// CipherHome lives on degraded E:. A verified backup on healthy C: is
// required before production RC. This module implements bounded backup
// and restore-drill operations with integrity manifests.
//
// SCOPE — this protects OPERATOR STATE (the CipherHome tree). It is
// deliberately NOT a repository backup and NOT a Git-history backup: the
// working tree, its history and its untracked evidence are a separate
// preservation concern with a separate tool (scripts/repo-preserve.mjs).
// Mixing the two would make each one's coverage ambiguous.
//
// NOT backed up: caches, models, large disposable artifacts, node_modules.
//
// Run: node scripts/backup-restore.mjs [--restore-drill <target>]

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CIPHER_HOME } from '../src/config.mjs';
import { loadIdentity } from '../src/identity.mjs';

// What gets backed up (bounded, no caches/models/large artifacts)
const BACKUP_DIRS = ['identity', 'memory', 'journal', 'tasks', 'documents', 'state', 'scratchpad'];
// CRITICAL FILES — a GUARANTEE list, not an extra enumeration. Every entry is
// already inside a BACKUP_DIRS subtree, so adding them again enumerated each
// one twice: the manifest carried 171 records for 169 unique paths, and the
// reported total_bytes was inflated by the duplicates. These are now recorded
// only if the directory walk did not already capture them, so the guarantee
// survives a change to BACKUP_DIRS without ever duplicating an entry.
const BACKUP_FILES = ['state/projects.json', 'state/authority.json'];
const SKIP_PATTERNS = [/node_modules/, /\.tmp/, /engine\.log/, /cipher-service\.(log|err\.log)/];

function shouldSkip(relPath) {
  return SKIP_PATTERNS.some((p) => p.test(relPath));
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walk(dir, base, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full).replace(/\\/g, '/');
    if (entry.isDirectory()) walk(full, base, files);
    else if (entry.isFile() && !shouldSkip(rel)) files.push({ rel, full });
  }
  return files;
}

// ---- BACKUP ----------------------------------------------------------------
export async function backup(targetDir) {
  if (!targetDir) throw new Error('BACKUP_TARGET_REQUIRED');
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupRoot = path.join(targetDir, `cipher-backup-${ts}`);
  fs.mkdirSync(backupRoot, { recursive: true });

  const identity = loadIdentity();
  const manifest = {
    schema: 'cipher-backup-manifest/1',
    created: new Date().toISOString(),
    cipher_identity: { id: identity.id, name: identity.name, born: identity.born },
    source: CIPHER_HOME,
    files: [],
  };

  let fileCount = 0;
  let totalBytes = 0;

  // The manifest is keyed by the RELATIVE path. One path appears once, so the
  // file count, the byte total and the manifest hash all describe the same
  // set of files — the duplication that made "171 records" and "169 unique
  // paths" both true cannot happen here.
  const recorded = new Map();
  const record = (rel, full) => {
    if (recorded.has(rel)) return false;
    const dest = path.join(backupRoot, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const buf = fs.readFileSync(full);
    fs.writeFileSync(dest, buf);
    recorded.set(rel, { path: rel, size: buf.length, sha256: sha256(buf) });
    fileCount++;
    totalBytes += buf.length;
    return true;
  };

  for (const dir of BACKUP_DIRS) {
    const src = path.join(CIPHER_HOME, dir);
    if (!fs.existsSync(src)) continue;
    for (const f of walk(src, CIPHER_HOME)) {
      record(f.rel, f.full);
    }
  }

  // The guarantee list: recorded only if the walk did not already capture it.
  for (const rel of BACKUP_FILES) {
    const full = path.join(CIPHER_HOME, rel);
    if (!fs.existsSync(full)) continue;
    record(rel, full);
  }

  manifest.files = [...recorded.values()];
  manifest.file_count = fileCount;
  manifest.total_bytes = totalBytes;
  manifest.unique_paths = new Set(manifest.files.map((f) => f.path)).size;
  manifest.manifest_sha256 = sha256(Buffer.from(JSON.stringify(manifest.files)));

  fs.writeFileSync(path.join(backupRoot, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { backup_root: backupRoot, file_count: fileCount, total_bytes: totalBytes, manifest_sha256: manifest.manifest_sha256, identity_id: identity.id };
}

// ---- RESTORED-TREE VERIFIER ------------------------------------------------
// Hash the ACTUAL RESTORED DESTINATION against the manifest. Verifying the
// backup on disk proves the copy is intact; it does NOT prove the restore
// produced the right bytes, and the destination is what an operator would
// boot from. Exported so a regression test can corrupt a restored file and
// prove this check sees it.
export function verifyRestoredTree(manifestFiles, targetDir) {
  const out = { files_verified: 0, files_mismatched: 0, files_missing: 0, unique_paths: 0, errors: [] };
  const byPath = new Map();
  for (const f of manifestFiles) {
    if (byPath.has(f.path)) continue;
    byPath.set(f.path, f);
  }
  out.unique_paths = byPath.size;
  for (const f of byPath.values()) {
    const dest = path.join(targetDir, f.path);
    if (!fs.existsSync(dest)) {
      out.files_missing++;
      out.errors.push(`restored missing: ${f.path}`);
      continue;
    }
    const buf = fs.readFileSync(dest);
    if (sha256(buf) !== f.sha256) {
      out.files_mismatched++;
      out.errors.push(`restored hash mismatch: ${f.path}`);
      continue;
    }
    out.files_verified++;
  }
  return out;
}

// ---- RESTORE DRILL (to a temporary path; does NOT replace live CipherHome) --
export async function restoreDrill(backupRoot, drillTarget) {
  const manifestFile = path.join(backupRoot, 'manifest.json');
  if (!fs.existsSync(manifestFile)) throw new Error('MANIFEST_NOT_FOUND');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));

  const results = {
    files_verified: 0, files_mismatched: 0, files_missing: 0,
    unique_paths: 0, duplicate_paths: [],
    restored_files_verified: 0, restored_files_mismatched: 0, restored_files_missing: 0,
    identity_match: false, errors: [],
  };

  // A manifest that names the same path twice describes fewer files than it
  // has records. That is reported, not absorbed: it was invisible while the
  // drill counted entries and called the result "verified".
  const byPath = new Map();
  for (const f of manifest.files) {
    if (byPath.has(f.path)) {
      if (!results.duplicate_paths.includes(f.path)) results.duplicate_paths.push(f.path);
      continue;
    }
    byPath.set(f.path, f);
  }
  results.unique_paths = byPath.size;
  if (results.duplicate_paths.length) {
    results.errors.push(`duplicate manifest paths: ${results.duplicate_paths.join(', ')}`);
  }

  // hash-verify every file in the backup
  for (const f of manifest.files) {
    const full = path.join(backupRoot, f.path);
    if (!fs.existsSync(full)) { results.files_missing++; results.errors.push(`missing: ${f.path}`); continue; }
    const buf = fs.readFileSync(full);
    if (sha256(buf) !== f.sha256) { results.files_mismatched++; results.errors.push(`hash mismatch: ${f.path}`); continue; }
    results.files_verified++;
  }

  // verify identity
  const manifestIdentity = manifest.cipher_identity;
  const currentIdentity = loadIdentity();
  results.identity_match = manifestIdentity?.id === currentIdentity.id;

  // copy to drill target
  if (drillTarget) {
    fs.mkdirSync(drillTarget, { recursive: true });
    for (const f of byPath.values()) {
      const src = path.join(backupRoot, f.path);
      const dest = path.join(drillTarget, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
    // Verify the RESTORED DESTINATION against the manifest. Verifying the
    // backup alone proves the copy on disk is intact; it does NOT prove the
    // restore produced the right bytes. The destination is what an operator
    // would actually boot from, so it is the thing that must be hashed.
    const restored = verifyRestoredTree(manifest.files, drillTarget);
    results.restored_files_verified = restored.files_verified;
    results.restored_files_mismatched = restored.files_mismatched;
    results.restored_files_missing = restored.files_missing;
    results.errors.push(...restored.errors);
    // verify restored identity file matches
    const restoredIdentityFile = path.join(drillTarget, 'identity', 'identity.json');
    if (fs.existsSync(restoredIdentityFile)) {
      const restored = JSON.parse(fs.readFileSync(restoredIdentityFile, 'utf8'));
      results.restored_identity_match = restored.id === currentIdentity.id;
    }
    // memory file count
    const memDir = path.join(drillTarget, 'memory');
    if (fs.existsSync(memDir)) {
      results.restored_memory_files = fs.readdirSync(memDir).filter((f) => f.endsWith('.json')).length;
    }
  }

  // The drill passes only if the RESTORED tree is provably identical to the
  // manifest. A drill that cannot see a broken restore is not a drill.
  results.verified = results.files_mismatched === 0 && results.files_missing === 0
    && results.duplicate_paths.length === 0
    && results.restored_files_mismatched === 0 && results.restored_files_missing === 0
    && results.restored_files_verified === results.unique_paths
    && results.identity_match;
  return results;
}

// CLI entry
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const cmd = process.argv[2];
  const target = process.argv[3];
  if (cmd === 'backup') {
    const t = target || 'C:\\CipherBackup';
    backup(t).then((r) => { console.log(JSON.stringify(r, null, 2)); }).catch((e) => { console.error(e.message); process.exit(1); });
  } else if (cmd === 'drill' && target) {
    const backupRoot = process.argv[4];
    restoreDrill(backupRoot, target).then((r) => { console.log(JSON.stringify(r, null, 2)); process.exit(r.verified ? 0 : 1); }).catch((e) => { console.error(e.message); process.exit(1); });
  } else {
    console.log('usage: node backup-restore.mjs backup <target-dir>');
    console.log('       node backup-restore.mjs drill <drill-target> <backup-root>');
  }
}

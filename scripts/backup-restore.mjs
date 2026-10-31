// CipherHome backup/restore — launch-critical data safety.
//
// CipherHome lives on degraded E:. A verified backup on healthy C: is
// required before production RC. This module implements bounded backup
// and restore-drill operations with integrity manifests.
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

  for (const dir of BACKUP_DIRS) {
    const src = path.join(CIPHER_HOME, dir);
    if (!fs.existsSync(src)) continue;
    for (const f of walk(src, CIPHER_HOME)) {
      const dest = path.join(backupRoot, f.rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const buf = fs.readFileSync(f.full);
      fs.writeFileSync(dest, buf);
      manifest.files.push({ path: f.rel, size: buf.length, sha256: sha256(buf) });
      fileCount++;
      totalBytes += buf.length;
    }
  }

  for (const rel of BACKUP_FILES) {
    const full = path.join(CIPHER_HOME, rel);
    if (!fs.existsSync(full)) continue;
    const dest = path.join(backupRoot, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const buf = fs.readFileSync(full);
    fs.writeFileSync(dest, buf);
    manifest.files.push({ path: rel, size: buf.length, sha256: sha256(buf) });
    fileCount++;
    totalBytes += buf.length;
  }

  manifest.file_count = fileCount;
  manifest.total_bytes = totalBytes;
  manifest.manifest_sha256 = sha256(Buffer.from(JSON.stringify(manifest.files)));

  fs.writeFileSync(path.join(backupRoot, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { backup_root: backupRoot, file_count: fileCount, total_bytes: totalBytes, manifest_sha256: manifest.manifest_sha256, identity_id: identity.id };
}

// ---- RESTORE DRILL (to a temporary path; does NOT replace live CipherHome) --
export async function restoreDrill(backupRoot, drillTarget) {
  const manifestFile = path.join(backupRoot, 'manifest.json');
  if (!fs.existsSync(manifestFile)) throw new Error('MANIFEST_NOT_FOUND');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));

  const results = { files_verified: 0, files_mismatched: 0, files_missing: 0, identity_match: false, errors: [] };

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
    for (const f of manifest.files) {
      const src = path.join(backupRoot, f.path);
      const dest = path.join(drillTarget, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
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

  results.verified = results.files_mismatched === 0 && results.files_missing === 0 && results.identity_match;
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

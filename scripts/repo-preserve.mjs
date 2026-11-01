// Repository and Git-history preservation.
//
// SCOPE — this preserves the REPOSITORY: the working tree as it is on disk,
// and the Git history as it is in the object store. It is deliberately
// SEPARATE from scripts/backup-restore.mjs, which protects OPERATOR STATE
// (the CipherHome tree). The two answer different questions and have
// different coverage:
//
//   backup-restore.mjs  ->  "is the operator's identity, memory, journal and
//                            working state intact?"  (CipherHome)
//   repo-preserve.mjs   ->  "is the code, its history and the untracked
//                            evidence intact?"          (the repository)
//
// Keeping them apart means a failure in one cannot silently look like
// coverage of the other.
//
// Why it exists: the branch has NO REMOTE CONFIGURED. Every commit since the
// fork - including the R3i/R3j/R3k runtime repairs and the whole evaluation
// record - exists only in the object store of a working tree on a DEGRADED
// volume. A git bundle carries that history to healthy media.
//
// Run:
//   node scripts/repo-preserve.mjs preserve <target-dir>
//   node scripts/repo-preserve.mjs drill <preserved-dir> <drill-target>

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA = 'cipher-repo-preserve/1';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
// The repo is a parameter so a test can preserve a SYNTHETIC repository
// instead of the live one. The default is the repository this file lives in.
const gitIn = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], {
  encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
});
const git = (...a) => gitIn(REPO, ...a);

/** Every file in the working tree that is not inside .git, with its hash. */
function collectWorktree(repo) {
  const tracked = new Set(gitIn(repo, 'ls-files', '-z').split('\0').filter(Boolean));
  const untracked = new Set(
    gitIn(repo, 'ls-files', '-z', '--others', '--exclude-standard').split('\0').filter(Boolean),
  );
  const out = [];
  for (const rel of [...tracked, ...untracked].sort()) {
    const abs = path.join(repo, rel);
    if (!fs.existsSync(abs)) continue;
    const stat = fs.statSync(abs);
    if (!stat.isFile()) continue;
    const buf = fs.readFileSync(abs);
    out.push({ path: rel, size: buf.length, sha256: sha256(buf), tracked: tracked.has(rel) });
  }
  return out;
}

// ---- PRESERVE --------------------------------------------------------------
export function preserve(targetDir, repoPath = REPO) {
  if (!targetDir) throw new Error('PRESERVE_TARGET_REQUIRED');
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const root = path.join(targetDir, `repo-preserve-${ts}`);
  fs.mkdirSync(root, { recursive: true });

  // 1. The HISTORY. Every ref, so no commit is left behind.
  const bundlePath = path.join(root, 'repo.bundle');
  gitIn(repoPath, 'bundle', 'create', bundlePath, '--all');
  const bundleBytes = fs.readFileSync(bundlePath);

  // 2. The WORKING TREE as it is on disk, including untracked evidence.
  const worktreeDir = path.join(root, 'worktree');
  const files = [];
  for (const f of collectWorktree(repoPath)) {
    const dest = path.join(worktreeDir, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(repoPath, f.path), dest);
    files.push(f);
  }

  // 3. The REFS and the commit list, so the history is legible without git.
  const refs = gitIn(repoPath, 'for-each-ref', '--format=%(refname) %(objectname)').split('\n').filter(Boolean);
  const commits = gitIn(repoPath, 'log', '--all', '--format=%H %ad %s', '--date=iso-strict').split('\n').filter(Boolean);

  const manifest = {
    schema: SCHEMA,
    created: new Date().toISOString(),
    source_repo: repoPath,
    head_commit: gitIn(repoPath, 'rev-parse', 'HEAD').trim(),
    head_branch: gitIn(repoPath, 'rev-parse', '--abbrev-ref', 'HEAD').trim(),
    remotes: gitIn(repoPath, 'remote').split('\n').filter(Boolean),
    bundle: { path: 'repo.bundle', bytes: bundleBytes.length, sha256: sha256(bundleBytes) },
    worktree: { path: 'worktree', file_count: files.length, tracked_count: files.filter((f) => f.tracked).length, untracked_count: files.filter((f) => !f.tracked).length },
    total_bytes: files.reduce((a, f) => a + f.size, 0),
    files,
    refs,
    commits,
  };
  manifest.manifest_sha256 = sha256(Buffer.from(JSON.stringify(manifest.files)));
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 2));

  return {
    preserve_root: root,
    head_commit: manifest.head_commit,
    refs: manifest.refs.length,
    commits: manifest.commits.length,
    files: manifest.worktree.file_count,
    tracked: manifest.worktree.tracked_count,
    untracked: manifest.worktree.untracked_count,
    total_bytes: manifest.total_bytes,
    bundle_bytes: manifest.bundle.bytes,
    manifest_sha256: manifest.manifest_sha256,
  };
}

// ---- DRILL -----------------------------------------------------------------
// The drill proves two SEPARATE things, and fails if either fails:
//   (a) the HISTORY restores: the bundle clones and the recorded HEAD is
//       present in the clone.
//   (b) the FILES restore: every worktree file in the preserved copy matches
//       the manifest hash.
export function drill(preserveRoot, drillTarget) {
  const manifestFile = path.join(preserveRoot, 'manifest.json');
  if (!fs.existsSync(manifestFile)) throw new Error('MANIFEST_NOT_FOUND');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const results = {
    files_verified: 0, files_mismatched: 0, files_missing: 0,
    bundle_cloned: false, head_present: false, head_commit: manifest.head_commit,
    commits_in_clone: 0, errors: [],
  };

  // (a) the history
  const bundle = path.join(preserveRoot, manifest.bundle.path);
  if (!fs.existsSync(bundle)) {
    results.errors.push(`bundle missing: ${manifest.bundle.path}`);
  } else {
    const buf = fs.readFileSync(bundle);
    if (sha256(buf) !== manifest.bundle.sha256) {
      results.errors.push(`bundle hash mismatch: ${manifest.bundle.sha256.slice(0, 16)}`);
    }
    const cloneDir = path.join(drillTarget, 'clone');
    fs.mkdirSync(path.dirname(cloneDir), { recursive: true });
    try {
      execFileSync('git', ['clone', '--quiet', bundle, cloneDir], {
        encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
      });
      results.bundle_cloned = true;
      const head = execFileSync('git', ['-C', cloneDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      results.head_present = head === manifest.head_commit;
      if (!results.head_present) results.errors.push(`cloned HEAD ${head.slice(0, 12)} != recorded ${manifest.head_commit.slice(0, 12)}`);
      results.commits_in_clone = Number(execFileSync('git', ['-C', cloneDir, 'rev-list', '--all', '--count'], { encoding: 'utf8' }).trim());
    } catch (e) {
      results.errors.push(`bundle clone failed: ${String(e.message).slice(0, 200)}`);
    }
  }

  // (b) the files
  const worktree = path.join(preserveRoot, manifest.worktree.path);
  for (const f of manifest.files) {
    const p = path.join(worktree, f.path);
    if (!fs.existsSync(p)) { results.files_missing++; results.errors.push(`missing: ${f.path}`); continue; }
    const buf = fs.readFileSync(p);
    if (sha256(buf) !== f.sha256) { results.files_mismatched++; results.errors.push(`hash mismatch: ${f.path}`); continue; }
    results.files_verified++;
  }

  results.verified = results.bundle_cloned && results.head_present
    && results.files_mismatched === 0 && results.files_missing === 0
    && results.files_verified === manifest.files.length;
  return results;
}

// ---- CLI -------------------------------------------------------------------
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const cmd = process.argv[2];
  const target = process.argv[3];
  try {
    if (cmd === 'preserve') {
      console.log(JSON.stringify(preserve(target || 'C:\\CipherBackup'), null, 2));
    } else if (cmd === 'drill' && target) {
      const r = drill(target, process.argv[4]);
      console.log(JSON.stringify(r, null, 2));
      process.exit(r.verified ? 0 : 1);
    } else {
      console.log('usage: node repo-preserve.mjs preserve <target-dir>');
      console.log('       node repo-preserve.mjs drill <preserved-dir> <drill-target>');
      process.exit(1);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

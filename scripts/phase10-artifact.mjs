// PHASE 10 - the artifact manifest, defined by its tracked tree.
//
// Repo-owned (WS-7 item 6). The clean-install gate verifies a directory tree
// and one deterministic tree hash that every later claim is keyed to. The
// manifest covers TRACKED files only (git ls-files -z), so a fresh clone
// matches it: untracked build output (artifacts/, desktop bin/obj, BUILD.json)
// can never move the hash. A package can wrap this tree without changing the
// gate.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'cipher-phase10-artifact-manifest/2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function errorWithCode(code, message) {
  const error = new Error(code + ': ' + message);
  error.code = code;
  return error;
}

function defaultGit(root, args) {
  try {
    const out = execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    });
    return { ok: true, out };
  } catch (err) {
    return { ok: false, out: '', error: String(err?.stderr || err?.message || err).trim() };
  }
}

function gitRunner(root, git) {
  return git || ((args) => defaultGit(root, args));
}

// A manifest row names a file under the artifact root. Absolute paths, drive
// letters and '..' are refused so a tampered manifest cannot write outside the
// copy directory.
export function safeRelativePath(rel) {
  const raw = String(rel ?? '').replace(/\\/g, '/');
  if (!raw || raw.includes('\0') || raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) {
    throw errorWithCode('MANIFEST_PATH_UNSAFE', 'unsafe manifest path: ' + JSON.stringify(rel));
  }
  const parts = raw.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) {
    throw errorWithCode('MANIFEST_PATH_UNSAFE', 'unsafe manifest path: ' + JSON.stringify(rel));
  }
  return parts.join('/');
}

function comparePaths(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function listTrackedFiles(root, { git } = {}) {
  const run = gitRunner(root, git);
  const listed = run(['ls-files', '-z']);
  if (!listed?.ok) {
    throw errorWithCode(
      'GIT_LS_FILES_FAILED',
      'git ls-files -z failed at ' + root + (listed?.error ? ': ' + listed.error : ''),
    );
  }
  const seen = new Set();
  for (const entry of String(listed.out || '').split('\0')) {
    if (!entry) continue;
    seen.add(safeRelativePath(entry));
  }
  return [...seen].sort(comparePaths);
}

export function sourceState(root, { git } = {}) {
  const run = gitRunner(root, git);
  const head = run(['rev-parse', 'HEAD']);
  const commit = head?.ok ? String(head.out || '').trim() : '';
  if (!commit) {
    throw errorWithCode(
      'GIT_HEAD_UNREADABLE',
      'git rev-parse HEAD failed at ' + root + (head?.error ? ': ' + head.error : ''),
    );
  }
  const status = run(['status', '--porcelain']);
  // A failed cleanliness probe is never reported as clean.
  const dirty = status?.ok ? String(status.out || '').trim().length > 0 : true;
  return { commit, dirty };
}

export function hashFiles(root, files) {
  const normalized = [...new Set((files || []).map((f) => safeRelativePath(f)))].sort(comparePaths);
  const rows = [];
  let total = 0;
  for (const rel of normalized) {
    const full = path.join(root, ...rel.split('/'));
    let bytes;
    try {
      bytes = fs.readFileSync(full);
    } catch (err) {
      throw errorWithCode(
        'TRACKED_FILE_MISSING',
        rel + ' is listed as tracked but unreadable at ' + full + ': ' + String(err?.message || err),
      );
    }
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    total += bytes.length;
    rows.push({ path: rel, bytes: bytes.length, sha256 });
  }
  const tree = createHash('sha256');
  for (const row of rows) tree.update(row.path + '\0' + String(row.bytes) + '\0' + row.sha256 + '\n');
  return { files: rows, total_bytes: total, tree_sha256: tree.digest('hex') };
}

export function buildManifest(root, { git } = {}) {
  const tracked = listTrackedFiles(root, { git });
  const hashed = hashFiles(root, tracked);
  const source = sourceState(root, { git });
  return {
    schema: SCHEMA,
    generated_at: new Date().toISOString(),
    source,
    file_count: hashed.files.length,
    total_bytes: hashed.total_bytes,
    tree_sha256: hashed.tree_sha256,
    files: hashed.files,
  };
}

function isMain() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
}

if (isMain()) {
  const sourceRoot = path.resolve(process.argv[2] || ROOT);
  const outFile = path.resolve(process.argv[3] || path.join(os.tmpdir(), 'cipher-phase10-artifact-manifest.json'));
  try {
    const manifest = buildManifest(sourceRoot);
    fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({
      outFile,
      source: manifest.source,
      file_count: manifest.file_count,
      total_bytes: manifest.total_bytes,
      tree_sha256: manifest.tree_sha256,
    }, null, 1));
  } catch (err) {
    console.error(err?.message || String(err));
    process.exit(1);
  }
}

// PHASE 10 - the artifact, defined by its hash.
//
// The shipping format is an open question that follows Nomad OS, so this does
// not choose one. It defines what the clean-install gate verifies: a directory
// tree, a deterministic manifest, and one tree hash that every later claim is
// keyed to. A package can wrap this tree without changing the gate.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const source = process.argv[2] || 'E:/pc-manager';
const outFile = process.argv[3] || 'E:/cipher-platform/evidence/phase-10-artifact-manifest.json';
const SKIP_DIRS = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__']);

function walk(dir, base, out) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, base, out);
    } else if (entry.isFile()) {
      out.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return out;
}

export function treeManifest(root) {
  const files = walk(root, root, []);
  const rows = [];
  let total = 0;
  for (const rel of files) {
    const full = path.join(root, rel);
    const bytes = fs.readFileSync(full);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    total += bytes.length;
    rows.push({ path: rel, bytes: bytes.length, sha256 });
  }
  const treeHash = createHash('sha256');
  for (const row of rows) treeHash.update(row.path + '\0' + String(row.bytes) + '\0' + row.sha256 + '\n');
  return { files: rows, total_bytes: total, tree_sha256: treeHash.digest('hex') };
}

if (import.meta.url === 'file:///' + process.argv[1].replace(/\\/g, '/')) {
  const manifest = treeManifest(source);
  const record = {
    schema: 'cipher-phase10-artifact-manifest/1',
    at: new Date().toISOString(),
    source,
    file_count: manifest.files.length,
    total_bytes: manifest.total_bytes,
    tree_sha256: manifest.tree_sha256,
    skip_dirs: [...SKIP_DIRS],
    files: manifest.files,
  };
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ outFile, file_count: record.file_count, total_bytes: record.total_bytes, tree_sha256: record.tree_sha256 }, null, 1));
}

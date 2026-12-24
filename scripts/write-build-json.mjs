// Write BUILD.json at the release/install root (WS-7 item 7).
//
// /health names the git commit on a working tree; an installed copy has no
// git, so it carries this stamp and src/config.mjs reads source.commit (and
// optional source.dirty) from it. BUILD.json is a build output and is
// gitignored: the tracked-tree hash it records must not include itself.
// engine_build_id and the model digest come from the written pins in
// src/engine/certified-identity.mjs, never from live operator state.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CERTIFIED_BUILD_ID, CERTIFIED_MODEL_SHA256 } from '../src/engine/certified-identity.mjs';
import { buildManifest } from './phase10-artifact.mjs';

export const SCHEMA = 'cipher-build/1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function buildStampFromManifest(manifest, { now = new Date().toISOString(), node = process.version } = {}) {
  return {
    schema: SCHEMA,
    generated_at: now,
    source: {
      commit: manifest?.source?.commit ?? null,
      dirty: manifest?.source?.dirty === true,
    },
    tree_sha256: manifest?.tree_sha256 ?? null,
    node,
    engine_build_id: CERTIFIED_BUILD_ID,
    models: { certified_sha256: CERTIFIED_MODEL_SHA256 },
  };
}

export function buildStampRecord({ root, git, now, node } = {}) {
  return buildStampFromManifest(buildManifest(root, { git }), { now, node });
}

export function writeStampFile(dir, stamp) {
  const file = path.join(dir, 'BUILD.json');
  fs.writeFileSync(file, JSON.stringify(stamp, null, 2) + '\n', 'utf8');
  return file;
}

export function writeBuildJson({ root = ROOT, git, now, node, outFile } = {}) {
  const record = buildStampRecord({ root, git, now, node });
  const file = outFile ? path.resolve(outFile) : path.join(root, 'BUILD.json');
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', 'utf8');
  return { outFile: file, record };
}

function isMain() {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
}

if (isMain()) {
  try {
    const { outFile, record } = writeBuildJson({ root: ROOT });
    console.log(JSON.stringify({
      outFile,
      source: record.source,
      tree_sha256: record.tree_sha256,
      node: record.node,
      engine_build_id: record.engine_build_id,
    }, null, 1));
  } catch (err) {
    console.error(err?.message || String(err));
    process.exit(1);
  }
}

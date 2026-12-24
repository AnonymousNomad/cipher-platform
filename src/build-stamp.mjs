// BUILD.json fallback reader, extracted from src/config.mjs so the same
// contract is unit-testable against a temp directory.
//
// An installed package is not a git working tree, so git cannot answer there
// and /health could never name the bytes that answered. The package ships its
// own BUILD.json; read source.commit (and optional source.dirty) from
// ROOT/BUILD.json, then ROOT/../BUILD.json. Returns null when neither yields a
// usable commit. Behaviour is exactly the fallback config.mjs carried inline.
import fs from 'node:fs';
import path from 'node:path';

export function readBuildStamp(root, { readFile = (file) => fs.readFileSync(file, 'utf8') } = {}) {
  for (const candidate of [path.join(root, 'BUILD.json'), path.join(root, '..', 'BUILD.json')]) {
    try {
      const stamp = JSON.parse(readFile(candidate));
      const commit = stamp && stamp.source && typeof stamp.source.commit === 'string'
        ? stamp.source.commit.slice(0, 12)
        : null;
      if (commit) return stamp.source.dirty ? commit + '+dirty' : commit;
    } catch { /* try the next candidate */ }
  }
  return null;
}

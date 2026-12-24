// Remove the test scratch that earlier runs left in the temp directory.
// The isolation preload makes one temp home per test file and cannot remove it
// at exit, and a few tests leave larger fixtures. Measured 2026-12-23 after one
// session: 3,750 directories, 452.8 MB on a C: with under 5 GB free.
// Only directories older than the max age are removed, so a run that is still
// going is never touched. Always exits 0: hygiene must never block a test run
// or a push. CIPHER_TEST_SCRATCH_MAX_AGE_MS overrides the age (0 = everything).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MAX_AGE_MS = Number(process.env.CIPHER_TEST_SCRATCH_MAX_AGE_MS || 30 * 60 * 1000);
const root = os.tmpdir();
const cutoff = Date.now() - MAX_AGE_MS;
let removed = 0;
try {
  for (const name of fs.readdirSync(root)) {
    if (!name.startsWith('cipher-')) continue;
    const p = path.join(root, name);
    try {
      const st = fs.statSync(p);
      if (!st.isDirectory() || st.mtimeMs >= cutoff) continue;
      fs.rmSync(p, { recursive: true, force: true });
      removed += 1;
    } catch { /* in use, or already gone */ }
  }
} catch { /* an unreadable temp root is not a failure */ }
if (removed) console.log(`pruned ${removed} stale test scratch dir(s) from ${root}`);
process.exit(0);

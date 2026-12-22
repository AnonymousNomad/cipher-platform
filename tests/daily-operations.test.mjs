// RETIRED 2026-12-20 (D168/D175): daily-operations.
//
// WHY: the contract read the OLD src/ui/daily-operations.js (whole-file ENOENT). The daily-operations surface is not part of the approved two-tab v6 face.
//
// The daily-operations surface is absent from the approved face; flagged for V1 only if it returns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/daily-operations.js')), false,
    'src/ui/daily-operations.js must not return without an owner decision');
  // (no extra seam assertion for this retirement)
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

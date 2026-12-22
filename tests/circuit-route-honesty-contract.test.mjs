// RETIRED 2026-12-20 (D168/D175): circuit-route-honesty-contract.
//
// WHY: the contract read the OLD src/ui/circuit/app.js (whole-file ENOENT). The circuit surface is not part of the approved two-tab v6 face.
//
// The circuit surface is absent from the approved face; its route-honesty law is flagged for V1 only if a circuit surface returns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/circuit/app.js')), false,
    'src/ui/circuit/app.js must not return without an owner decision');
  // (no extra seam assertion for this retirement)
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

// RETIRED 2026-12-20 (D168/D175): constellation-pending-approval-contract.
//
// WHY: the contract read the OLD src/ui/constellation/cipher-pending.js (whole-file ENOENT). The constellation surface is not part of the approved face; the shipped face carries its own approval card (cc-approval) + delegate modal.
//
// The shipped face has its own approval card; the constellation pending-approval law is flagged for V1 (re-author over the shipped cc-approval/delegate seams) - NOT a claim of coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/constellation/cipher-pending.js')), false,
    'src/ui/constellation/cipher-pending.js must not return without an owner decision');
  assert.ok(/cc-approval/.test(read('src/ui/desktop/index.html')), 'the shipped face must keep its approval card');
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

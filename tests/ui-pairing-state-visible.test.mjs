// RETIRED 2026-12-20 (D168/D175): ui-pairing-state-visible.
//
// WHY: the contract read the OLD src/ui/nextgen/pair.html (whole-file ENOENT). OWNER DECISION: pairing is for the TABLET/ANDROID COMPANION only - the operator does NOT pair his own equipment (loopback + token auth makes this machine the trusted principal). The shipped face carries NO pairing surface by design.
//
// The pairing ROUTES survive and are covered by the passing pairing-grant-contract + pairing-port-contract (25/25, verified 2026-12-20); only the FACE pairing surface is retired, by owner design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/nextgen/pair.html')), false,
    'src/ui/nextgen/pair.html must not return without an owner decision');
  assert.ok(read('src/server.mjs').includes('/api/pairing/offer'), 'the pairing offer route must remain registered');
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

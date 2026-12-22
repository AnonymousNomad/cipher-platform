// RETIRED 2026-12-20 (D168/D175): deck-boot-session-honesty-contract.
//
// WHY: the contract read the OLD src/ui/app.js deck boot/session seams (whole-file ENOENT). The approved v6 face ships a different app.js (src/ui/desktop/app.js) with boot/loadHistory/state but NOT the old deck seams.
//
// The deck boot/session honesty law has no live contract on the shipped boot/session seams - FLAGGED for V1 (re-author over the shipped boot/loadHistory/state seams).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/app.js')), false,
    'src/ui/app.js must not return without an owner decision');
  assert.ok(/function\s+boot\s*\(|const\s+boot/.test(read('src/ui/desktop/app.js')), 'the shipped face must keep its boot seam');
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

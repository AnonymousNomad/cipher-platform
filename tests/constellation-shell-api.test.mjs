// RETIRED 2026-12-20 (D168/D175): constellation-shell-api.
//
// WHY: the contract read the OLD src/ui/constellation/cipher-shell.js and asserted window.__cipherShell properties (1-test file; subject absent). The shipped face publishes a DIFFERENT seam: window.__cipherFace (src/ui/desktop/app.js).
//
// The shipped face seam is window.__cipherFace, not __cipherShell; the constellation shell API is retired with its surface.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/constellation/cipher-shell.js')), false,
    'src/ui/constellation/cipher-shell.js must not return without an owner decision');
  assert.ok(/__cipherFace/.test(read('src/ui/desktop/app.js')), 'the shipped face must keep its __cipherFace seam');
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

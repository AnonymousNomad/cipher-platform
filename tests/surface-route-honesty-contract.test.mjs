// RETIRED 2026-12-21 (D168 class, D199): surface-route-honesty-contract (second batch).
//
// WHY: the 48-test contract extracted and ran functions from the OLD face;
// twelve of the files it read at module load were deleted with the old UI
// (commit 556ca38, "remove the UI face and desktop shell"):
//   src/ui/app.js, src/ui/http-client.js, src/ui/constellation/cipher-chat.js,
//   src/ui/constellation/cipher-resources.js, src/ui/constellation/cipher-shell.js,
//   src/ui/constellation/cipher-pending.js, src/ui/nextgen/pair.js,
//   src/ui/circuit/app.js
// (Only src/ui/desktop/app.js and src/ui/desktop/cloud.js still exist.) The file
// failed at import time with ENOENT before any test ran.
//
// WHAT IT ENCODED (2026-12-05, second batch): when a route cannot be read the
// render names that route - it never presents NOTHING/UNKNOWN/UNVERIFIED/NONE/
// NOT READ, and never stays silent. Each group carried a control: a route that
// answers must not cry fault.
//
// WHAT SURVIVES ON THE SHIPPED FACE (verified 2026-12-21): the desktop face
// names unreadable routes (command-centre.js 'could not be read' / 'ROUTE NOT
// READ' / 'route not served'), and tests/run-engine-state-law.test.mjs executes
// the shipped command-centre.js under a stub DOM to prove a dead /api/engine
// probe is reported as UNREACHABLE rather than as a verdict; desktop tests
// (desktop-model-lineup, desktop-chat-contract, chat-engine-card) cover part of
// the same law on the shipped seams.
//
// FLAGGED GAP (D199, V1): a single route-honesty contract re-authored over the
// shipped desktop app.js/cloud.js/command-centre.js seams (extract-and-run or
// import-with-stubbed-DOM) is a build item. This retirement is NOT a claim of
// full coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old face is absent; the approved desktop face stands with its route-naming law', () => {
  for (const old of ['src/ui/app.js', 'src/ui/http-client.js', 'src/ui/circuit/app.js', 'src/ui/nextgen/pair.js']) {
    assert.equal(fs.existsSync(path.join(REPO, old)), false, old + ' must not return without an owner decision');
  }
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/app.js')), 'the shipped desktop chat module exists');
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/cloud.js')), 'the shipped desktop cloud module exists');
  assert.match(read('src/ui/desktop/command-centre.js'), /ROUTE NOT READ/, 'the shipped face names an unread route');
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')), 'the approved face exists');
});

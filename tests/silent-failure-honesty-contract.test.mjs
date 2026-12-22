// RETIRED 2026-12-21 (D168 class, D199): silent-failure-honesty-contract.
//
// WHY: the contract evaluated the OLD face, which no longer exists. It read
//   src/ui/app.js, src/ui/index.html, src/ui/thinking-control.js,
//   src/ui/nextgen/pair.js
// with readFileSync at module load - every one of them deleted with the old UI
// (commit 556ca38, "remove the UI face and desktop shell"). The file failed at
// import time with ENOENT before a single test ran; it never evaluated the
// shipped face.
//
// WHAT IT ENCODED (2026-12-05): five places where the old deck swallowed a
// failed read instead of naming it - F1 loadHistory, F2 the boot senses, F3
// initCommission, F4 the thinking control, F5 pair.js blaming the offer route
// for a dead session. THE LAW: a route that could not be read is named in the
// visible render, and a control whose route could not be read never keeps the
// state shipped in the page.
//
// WHAT SURVIVES ON THE SHIPPED FACE (verified 2026-12-21): the desktop face
// (src/ui/desktop/) names the routes it could not read - command-centre.js
// renders 'The goals route could not be read...', 'The plan route could not be
// read.', 'ROUTE NOT READ', 'route not served' (9 naming sites). tests/
// run-engine-state-law.test.mjs EXECUTES the shipped command-centre.js against
// a stub DOM and proves the engine route is never invented from a dead probe;
// tests/desktop-model-lineup.test.mjs proves the lineup names an unreadable
// /api/models. The old F1-F5 subjects (senses/commission/thinking/pair) do not
// exist on the shipped face.
//
// FLAGGED GAP (D199, V1): there is no single contract over the shipped face
// that walks every 'could not be read' path the way the old F1-F5 walk did.
// This retirement is NOT a claim of full coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old face is absent; the approved desktop face names its unreadable routes', () => {
  for (const old of ['src/ui/app.js', 'src/ui/index.html', 'src/ui/thinking-control.js', 'src/ui/nextgen/pair.js']) {
    assert.equal(fs.existsSync(path.join(REPO, old)), false, old + ' must not return without an owner decision');
  }
  const cc = read('src/ui/desktop/command-centre.js');
  assert.match(cc, /could not be read/, 'the shipped face must keep naming routes it could not read');
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')), 'the approved face exists');
});

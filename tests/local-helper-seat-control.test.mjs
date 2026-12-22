// RETIRED 2026-12-20 (D168/D174): the local-helper seat-control contract.
//
// WHY: the contract tested the SURFACE half of the local-helper seat control -
// routingPayload() + the seat/job picker rendering in src/ui/local-helper-routing.js.
// That module is absent (ERR_MODULE_NOT_FOUND; the contract's own header says it
// was "tested before it is written" - a RED-first spec for a surface half that was
// never built, or removed with the old face). The approved v6 two-tab face ships NO
// seat control (verified: zero 'seat' hits in src/ui/desktop/).
//
// THE BACKEND HALF SURVIVES (verified 2026-12-20): /api/seats GET is registered;
// local_helper_create/cancel accept the seat/job routing; src/models/seats.mjs's
// seatProjection exists (the contract's own static import). So the server can route
// a helper turn to a seat or job - only the FACE control that lets the operator
// CHOOSE one is absent.
//
// FLAGGED GAP (D174, owner decision): whether the operator should be able to choose
// a seat/job for a local-helper turn FROM THE FACE is a product decision. If yes,
// the surface half is a build item (this contract was its spec); if no, the backend
// routing serves the harness/delegation path without an operator face control. The
// retirement records the choice point; it is NOT a claim that seat control is
// unwanted.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the face seat-control is absent; the backend seat/job routing survives', () => {
  // The surface-half module must stay absent (no resurrection without a decision).
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/local-helper-routing.js')), false,
    'local-helper-routing.js must not return without an owner decision');
  // The approved face ships no seat control.
  const face = ['src/ui/desktop/index.html', 'src/ui/desktop/cloud.html',
    'src/ui/desktop/app.js', 'src/ui/desktop/command-centre.js',
    'src/ui/desktop/work.js', 'src/ui/desktop/cloud.js']
    .map((f) => read(f)).join('\n');
  assert.equal(/seat/i.test(face), false, 'the approved face must not carry a seat control without an owner decision');
  // The BACKEND half survives (the retirement is about the FACE, not the routing).
  const server = read('src/server.mjs');
  assert.ok(server.includes('/api/seats'), 'the /api/seats route must remain registered');
  assert.ok(/local_helper_create/.test(server), 'the local_helper_create route must remain');
  assert.ok(fs.existsSync(path.join(REPO, 'src/models/seats.mjs')), 'the seat projection module must remain');
  // Control: the face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

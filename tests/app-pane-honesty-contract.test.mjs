// RETIRED 2026-12-20 (D168/D171): the app pane-honesty contract.
//
// WHY: the contract evaluated the OLD src/ui/app.js pane architecture (the LOADERS
// object + openSurface extracted from source and run against a fake route
// responder). The approved v6 face ships a different app.js (src/ui/desktop/app.js)
// with NO LOADERS/openSurface seams (verified 0 hits, 2026-12-20). The mechanism
// cannot evaluate the shipped module without re-authoring around its real seams.
//
// THE LAW SURVIVES AND IS COVERED: the shipped app.js states it ("a probe that did
// not answer is UNREACHABLE rather than not-ready"), and the PASSING
// chat-engine-card.test.mjs pins it directly ("an engine that did not answer is
// UNREACHABLE, and the pin is never printed as an observed" + BUSY keeps the stale
// reading with its age + a no-model-loaded engine says so). NO GAP: this law has a
// live covering contract on the shipped face.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old pane-loader architecture is gone; the law survives and is covered', () => {
  // The old source file must stay absent (no resurrection without an owner decision).
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/app.js')), false,
    'src/ui/app.js must not return without an owner decision');
  // The shipped app.js states the law.
  const app = read('src/ui/desktop/app.js');
  assert.ok(/UNREACHABLE rather than not-ready/.test(app),
    'the shipped app.js must keep stating the UNREACHABLE-not-not-ready law');
  // The old seams must not return.
  assert.equal(/LOADERS|openSurface/.test(app), false,
    'the retired LOADERS/openSurface seams must not return without an owner decision');
  // Control: the covering contract exists and names the law.
  const covering = read('tests/chat-engine-card.test.mjs');
  assert.ok(/UNREACHABLE/.test(covering), 'the covering chat-engine-card contract must pin UNREACHABLE');
});

// RETIRED 2026-12-20 (D168/D173): the panel source-honesty contract.
//
// WHY: the contract loaded the REAL shipped src/ui/desktop/command-centre.js via
// new Function(...) and drove four render seams (renderMissionRail,
// renderObjective, renderGates, renderCurrent). Verified 2026-12-20, two
// independent blockers:
//   1. MECHANISM: the shipped command-centre.js carries 2 ESM import statements
//      (pulse.js, lineup.js). new Function parses script-not-module, so it throws
//      "Cannot use import statement outside a module" before any test runs - the
//      D165 diagnosis. A future contract over this face must solve ESM loading in
//      Node (strip+stub the imports, or import the module properly).
//   2. SEAMS: all four render* seams the contract drives are ABSENT from the
//      shipped command-centre.js (verified by name). The face was refactored to
//      paintPlan + honest note panels (cc-goals-note, cc-current-note,
//      cc-objective-note, ...). The mechanism cannot evaluate the shipped module
//      without re-authoring around its real seams - contract authoring (a V1
//      item), not a retarget. Same situation as desktop-work-honesty (D170).
//
// PARTIAL COVERAGE (verified): the LAW's core - "an unreadable ledger is not an
// empty ledger; a plan route that did not answer is not a plan that does not
// exist" - is ALIVE in the shipped face: command-centre.js's paintPlan renders
// "The plan route could not be read." when the route dies (an unreadable plan
// route is named, never presented as an absent plan). The law is not dead; only
// this contract's mechanism and seams are.
//
// FLAGGED GAP (D173, V1): a new panel-source-honesty contract over the shipped
// seams (paintPlan + the note panels), solving the ESM-loading mechanism, is a V1
// build item. This retirement is NOT a claim of full coverage - the mission-rail /
// objective / gates "unreadable vs empty" law has no live contract on the shipped
// face until V1 authors it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old panel seams and the script-parse mechanism are gone; the law survives in paintPlan', () => {
  const centre = read('src/ui/desktop/command-centre.js');
  // The four dead render seams must stay absent (no resurrection without a decision).
  for (const seam of ['renderMissionRail', 'renderObjective', 'renderGates', 'renderCurrent']) {
    assert.equal(new RegExp('function\\s+' + seam + '\\s*\\(').test(centre), false,
      seam + ' must not return without an owner decision');
  }
  // The ESM-import mechanism blocker is recorded: the shipped face IS ESM (the
  // reason new Function cannot load it). Assert the imports are present so a
  // future reader understands why the old mechanism died.
  assert.ok(/^import /m.test(centre), 'the shipped command-centre.js must remain ESM (the old script-parse contract cannot load it)');
  // The law survives in the shipped paintPlan's honest note.
  assert.ok(/paintPlan/.test(centre), 'the shipped face must keep painting plan state');
  assert.ok(/could not be read/.test(centre), 'the plan note must keep naming an unreadable route (the unreadable-not-absent law)');
  // Control: the face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

// RETIRED 2026-12-20 (D168/D170): the desktop-work honesty contract.
//
// WHY: the contract evaluated the OLD work.html 24-panel composition through
// per-panel render* exports (renderMissionRail, renderObjective, ... renderTicker)
// against work.html's markup ids. The approved v6 face ships a DIFFERENT
// architecture: command-centre.js + work.js over index.html, painting flat ids
// (cc-*, res-*), with NO render* export seams and NO rc-* resource cards. The
// evidence (2026-12-20): none of the 16 renderer names the contract evaluates exists
// in the shipped command-centre.js; the rc-* ids exist nowhere on the face. The
// contract's mechanism cannot evaluate the shipped module without being re-authored
// around its real seams - that is contract authoring (a V1 build item), not a retarget.
//
// THE LAW SURVIVES IN THE MODULES THAT SHIP: command-centre.js states it ("a route
// that could not be read is NAMED, never shown as empty and never as a zero") and
// work.js states it ("A metric without a reading is NOT MEASURED, which is its own
// state and never a zero" + the tri-state show()). This retirement assertion locks
// the supersession. FLAGGED GAP (D170): a new honesty contract over the shipped
// command-centre.js/work.js seams is a V1 build item - this retirement is NOT a
// claim of coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old work.html composition is gone; the law survives in the shipped modules', () => {
  // The old markup subject must stay absent.
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/desktop/work.html')), false,
    'work.html must not return without an owner decision');
  // The shipped face states the law itself (locking the law's survival).
  const centre = read('src/ui/desktop/command-centre.js');
  const workJs = read('src/ui/desktop/work.js');
  assert.ok(/NAMED, never shown as empty and never as a zero/.test(centre),
    'command-centre.js must keep stating the named-not-empty law');
  assert.ok(/NOT MEASURED/.test(workJs) && /never a zero/.test(workJs),
    'work.js must keep stating the NOT MEASURED law');
  // The old per-panel render* architecture is absent (no resurrection without a decision).
  for (const fn of ['renderMissionRail', 'renderObjective', 'renderGates', 'renderTicker', 'renderResourceEngine']) {
    assert.equal(centre.includes(fn), false, fn + ' must not return without an owner decision');
  }
});

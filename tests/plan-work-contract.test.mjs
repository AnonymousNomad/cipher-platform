// RETIRED 2026-12-20 (D168/D171): the plan-work contract.
//
// WHY: the contract imported renderPlanCard/renderTimeline from
// src/ui/desktop/plan-ui.mjs - removed with the old face. The approved v6 face
// renders plan state through command-centre.js's paintPlan (an honest note:
// "No plan is awaiting approval." / "The plan route could not be read." / "The
// plan carries N step(s).") but renders NO decision controls. The dedicated plan
// decision card (revision binding, three decisions, RUN LOCKED UNTIL APPROVED,
// XSS-escaped objective) is gone.
//
// FLAGGED GAP (D171, corrected 2026-12-20): VERIFIED - plan approval is NOT routed
// through the generic approval card (nothing creates a pending record for a plan;
// the openPending paths are all tool/seam/workstation). A DEDICATED backend route
// exists instead: /api/goals/<id>/plan/approve POST (operator-only, version-
// protected, can_approve projection, PLAN_APPROVAL_REQUIRED errors). So the face
// can SHOW a plan awaiting approval but cannot APPROVE it - the dedicated decision
// card is a REAL PRODUCT GAP, not superseded by design. The shipped paintPlan's
// honesty (named fault when the route dies) survives; restoring the face's decision
// controls (or wiring the face to the dedicated route) is a V1/R3 build item.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the dedicated plan card is gone; the shipped face renders plan state honestly', () => {
  // The old renderer must stay absent.
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/desktop/plan-ui.mjs')), false,
    'plan-ui.mjs must not return without an owner decision');
  // The shipped face renders plan state through command-centre's honest note.
  const centre = read('src/ui/desktop/command-centre.js');
  assert.ok(/paintPlan/.test(centre), 'the shipped face must keep painting plan state');
  assert.ok(/could not be read/.test(centre), 'the plan note must keep naming an unreadable route');
  // The old dedicated decision-card ids must not return without a decision.
  const face = ['src/ui/desktop/index.html', 'src/ui/desktop/command-centre.js', 'src/ui/desktop/app.js']
    .map((f) => read(f)).join('\n');
  assert.equal(/id="plan-approve"|RUN LOCKED UNTIL THIS REVISION/.test(face), false,
    'the retired dedicated plan decision card must not return without an owner decision');
});

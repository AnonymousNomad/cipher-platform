// RETIRED 2026-12-20 (D168/D170): the surface-b composition contract.
//
// WHY: the contract composed surface-b from work.html's nine RUN_REGIONS (cc-*
// containers) and nine RESOURCE_CARDS (rc-* ids) over design-work-ui.css. The
// approved v6 face ships neither: work.html and design-work-ui.css are absent, the
// rc-* ids exist nowhere on the face (verified 0 hits, 2026-12-20), and the shipped
// composition is index.html (01 LOCAL) + cloud.html (02 CLOUD) with the cc-* leaf
// ids + work.js res-* tri-state cards. The composition subject is gone.
//
// This retirement assertion locks the supersession; the two-page composition is
// already locked by cloud-surface-contract + ui-icon-declared + ui-inline-script-csp.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: surface-b composition is gone; the approved two-page face stands', () => {
  // The old subject files must stay absent.
  for (const f of ['src/ui/desktop/work.html', 'src/ui/desktop/design-work-ui.css']) {
    assert.equal(fs.existsSync(path.join(REPO, f)), false, f + ' must not return without an owner decision');
  }
  // The rc-* resource-card ids exist nowhere on the shipped face.
  const face = ['src/ui/desktop/index.html', 'src/ui/desktop/cloud.html',
    'src/ui/desktop/app.js', 'src/ui/desktop/command-centre.js',
    'src/ui/desktop/work.js', 'src/ui/desktop/cloud.js', 'src/ui/desktop/lineup.js',
    'src/ui/desktop/live-control.js', 'src/ui/desktop/pulse.js']
    .map((f) => read(f)).join('\n');
  assert.equal(/id="rc-|getElementById\('rc-/.test(face), false,
    'the retired rc-* resource cards must not return without an owner decision');
  // The approved two-page face stands (control: the face exists).
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/cloud.html')));
});

// RETIRED 2026-12-20 (D168/D170): the WORK renderer contract.
//
// The subject (covert-panel.mjs's renderCovertPanel/covertBadge - the loopback-gated
// Covert workbench panel with its bounded navigation) was removed with the old face
// (556ca38 baseline + the approved two-tab v6 face). The shipped face renders no
// covert panel: work.js is the LIVE METRICS card, and the instrument panels live in
// command-centre.js over index.html.
//
// This retirement assertion LOCKS the supersession: the panel module stays absent,
// the shipped face renders no covert navigation, and the /api/covert/status route
// remains registered (the retirement is about the FACE, not the route - Covert Coder
// is a separate product that consumes Cipher's API per the release plan). The link
// law the old contract held is covered at face level by browser-egress-contract's
// anchor lock.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the covert work panel is gone from the face, its route remains', () => {
  // The panel module must stay absent (no resurrection without an owner decision).
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/desktop/covert-panel.mjs')), false,
    'covert-panel.mjs must not return without an owner decision');
  // The shipped face renders no covert navigation.
  const face = ['src/ui/desktop/index.html', 'src/ui/desktop/cloud.html',
    'src/ui/desktop/app.js', 'src/ui/desktop/command-centre.js',
    'src/ui/desktop/work.js', 'src/ui/desktop/cloud.js']
    .map((f) => read(f)).join('\n');
  assert.equal(/Open Covert/i.test(face), false, 'the face must not render the retired panel navigation');
  assert.equal(/renderCovertPanel/.test(face), false, 'the face must not reference the retired renderer');
  // The route remains registered (Covert Coder consumes Cipher's API).
  const server = read('src/server.mjs');
  assert.ok(server.includes('/api/covert/status'), 'the covert status route must remain registered');
});

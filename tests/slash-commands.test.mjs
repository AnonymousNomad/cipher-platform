// RETIRED 2026-12-20 (D168/D175): slash-commands.
//
// WHY: the contract imported the OLD src/ui/slash-commands.js (whole-file ERR_MODULE_NOT_FOUND). The approved face ships NO slash commands. OWNER DECISION 2026-12-20: slash commands ARE needed (every coding app has them; anti-congestion) - the new slash surface is a CONFIRMED BUILD ITEM (see CLOSED_LOOP_GAP_ANALYSIS section 5/5b: 20 commands bind existing routes, 6 NEW, /help client-side).
//
// The old slash module is retired; the NEW slash-command face is a confirmed owner-approved build item, not a dropped feature.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/slash-commands.js')), false,
    'src/ui/slash-commands.js must not return without an owner decision');
  // (no extra seam assertion for this retirement)
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});

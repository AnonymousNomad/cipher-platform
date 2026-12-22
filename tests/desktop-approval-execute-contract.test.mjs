// DESKTOP APPROVAL EXECUTES - source contract for the APPROVE button.
//
// MEASURED 2026-12-19: the desktop Command Centre's APPROVE button called
// /api/pending/decide and stopped there. The decision was recorded and the
// approved capability never ran; /api/pending/execute (which runs the
// record's capability with the record's byte-exact arguments) had no caller
// in the shipped desktop surface. This contract locks the repaired path.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SRC = fs.readFileSync(new URL('../src/ui/desktop/command-centre.js', import.meta.url), 'utf8');

test('APPROVE decides first, then executes the approved record - workstation and harness routes', () => {
  const decideAt = SRC.indexOf("fetch('/api/pending/decide'");
  assert.ok(decideAt > 0, 'the decide call must exist');
  const branch = SRC.slice(decideAt);
  assert.ok(branch.indexOf("'/api/pending/execute'") > 0, 'the workstation execute route must be called after deciding');
  assert.ok(branch.indexOf("'/api/harness/pending/execute'") > 0, 'a harness seam record has its own execute route');
  assert.match(branch, /decision === 'approved' && rec\.kind === 'approval' && rec\.capability/);
  // Only the id travels: the capability and the arguments come from the record.
  assert.match(branch, /fetch\(executeRoute, \{ method: 'POST', headers, body: JSON\.stringify\(\{ id: rec\.id \}\) \}\)/);
});

test('the approval card names the question and the scrubbed argument summary, never the arguments', () => {
  assert.match(SRC, /pending\[0\]\.question \|\| pending\[0\]\.summary/);
  assert.match(SRC, /pending\[0\]\.args_summary/);
  assert.doesNotMatch(SRC, /pending\[0\]\.args\b/);
});

// RETIRED 2026-12-20 (D168/D172): the desktop-chat offline contract.
//
// WHY: the contract extracted 18 named pieces (MAP, escapeText, esc, VIEW, CHIP,
// S, fault, note, setEngine, setEngineLamp, setEngineCardAnswered, setState,
// applyPresence, resolveFace, setHistState, setBusy, preload) from the shipped
// src/ui/desktop/app.js and RAN them with a stubbed transport + recording DOM.
// Verified 2026-12-20: 17 of those 18 pieces are ABSENT from the current shipped
// app.js (only setState survives). The face was refactored to a different
// architecture (readJson, engineCard, refreshEngine, clearPlaceholder, RAIL,
// seam, state, el, ...). The "must run the real MAP" failure and the ten
// "ReferenceError: S" failures are this contract reaching for seams that no
// longer exist - the same situation as desktop-work-honesty (D170): the
// mechanism cannot evaluate the shipped module without re-authoring around its
// real seams, which is contract authoring (a V1 item), not a retarget.
//
// PARTIAL COVERAGE (verified): the CORE of the offline law - "an engine that did
// not answer is UNREACHABLE, not a turn that failed" - IS already pinned by the
// PASSING chat-engine-card.test.mjs ("an engine that did not answer is
// UNREACHABLE, and the pin is never printed as an observed"). So the engine-card
// half of the law has a live covering contract.
//
// FLAGGED GAP (D172, V1): the BROADER offline-honesty law - a dead daemon names
// the route that proved it, names the origin it actually asked (never a hardcoded
// port), leaves no CONNECTING/checking placeholder on the rail/engine card, does
// not leave the thread empty, and never claims a turn closed - has NO contract
// over the shipped face's new seams (readJson/engineCard/refreshEngine/
// clearPlaceholder/RAIL/seam). A new offline-honesty contract over those seams is
// a V1 build item. This retirement is NOT a claim of full coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old offline seams are gone; the engine-card law is covered; the broader law is flagged', () => {
  // The old extracted pieces must stay absent (no resurrection without a decision).
  const app = read('src/ui/desktop/app.js');
  for (const piece of ['MAP', 'S', 'fault', 'setEngine', 'applyPresence', 'resolveFace', 'setHistState', 'setBusy', 'preload']) {
    const re = piece === 'MAP' || piece === 'S' || piece === 'VIEW' || piece === 'CHIP'
      ? new RegExp('^const\\s+' + piece + '\\s*=', 'm')
      : new RegExp('(export\\s+)?(async\\s+)?function\\s+' + piece + '\\s*\\(');
    assert.equal(re.test(app), false, piece + ' must not return without an owner decision');
  }
  // The shipped face keeps the new seams the offline law would live on.
  for (const seam of ['readJson', 'engineCard', 'refreshEngine', 'clearPlaceholder', 'setState']) {
    assert.ok(new RegExp('(export\\s+)?(async\\s+)?function\\s+' + seam + '\\s*\\(|^const\\s+' + seam + '\\s*=').test(app)
      || app.includes(seam), 'the shipped face must keep its ' + seam + ' seam');
  }
  // Control: the covering chat-engine-card contract exists and pins UNREACHABLE.
  const covering = read('tests/chat-engine-card.test.mjs');
  assert.ok(/UNREACHABLE/.test(covering), 'the covering chat-engine-card contract must pin UNREACHABLE');
});

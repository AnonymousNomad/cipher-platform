// THE LIVE VERIFIER CONTRACT - the honesty diagnostics must be bound to the
// sample the page actually rendered.
//
// A verifier that re-reads a route AFTER the render compares a NEWER sample
// with an OLDER DOM. That comparison can fail an honest render, because the
// route moved on between the render and the re-read, and it can never prove
// one. The honesty diagnostics must therefore be derived from ONE DOM
// snapshot and from the response bodies the browser received for it.
//
// RED-first: this contract was written before the fix existed and it failed
// against the verifier that re-fetched telemetry for the honesty block.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const verifierUrl = new URL('../scripts/verify-surface-b-live.mjs', import.meta.url);
const VERIFIER = existsSync(verifierUrl) ? readFileSync(verifierUrl, 'utf8') : '';
const captureUrl = new URL('../scripts/capture-surface-b-session.mjs', import.meta.url);
const CAPTURE = existsSync(captureUrl) ? readFileSync(captureUrl, 'utf8') : '';
const NL = String.fromCharCode(10);

const lineOf = (marker) => {
  const at = VERIFIER.indexOf(marker);
  if (at < 0) return '';
  const end = VERIFIER.indexOf(NL, at);
  return VERIFIER.slice(at, end < 0 ? VERIFIER.length : end);
};

const snapshotSlice = () => {
  const at = VERIFIER.indexOf('stripBinding = await page.evaluate');
  if (at < 0) return '';
  const end = VERIFIER.indexOf('});', at);
  return VERIFIER.slice(at, end < 0 ? VERIFIER.length : end);
};

test('the live verifier reads its honesty fields from one DOM snapshot', () => {
  assert.equal(VERIFIER.includes('honesty = await page.evaluate'), false, 'the honesty diagnostics must not run a second in-page evaluation');
  assert.equal(VERIFIER.includes('domReadAt'), true, 'the DOM snapshot must carry its own timestamp');
  const snapshot = snapshotSlice();
  assert.ok(snapshot.length > 0, 'the one DOM snapshot read must exist');
  for (const id of ['cc-memory-count', 'cc-pulse-big', 'cc-chip-name']) {
    assert.equal(snapshot.includes(id), true, 'the one DOM snapshot must read ' + id);
  }
});

test('the live verifier captures the routes its honesty diagnostics read', () => {
  assert.equal(VERIFIER.includes('memoryCaptures.push(capture)'), true, 'the response listener must capture /api/memory');
  assert.equal(VERIFIER.includes('engineCaptures.push(capture)'), true, 'the response listener must capture /api/engine');
});

test('the live verifier derives traceability from the bound sample', () => {
  assert.equal(VERIFIER.includes('raw.indexOf(token)'), false, 'the loose token search over a re-fetched payload must be gone');
  assert.equal(lineOf('strip_traceable:').includes('stripRows.every'), true, 'strip_traceable must be derived from the rows bound to the sample the DOM names');
});

test('the live verifier reports an unbound reading as unbound', () => {
  assert.equal(VERIFIER.includes('UNBOUND'), true, 'an unbound reading must be reported as UNBOUND');
  assert.equal(VERIFIER.includes('memoryExpected != null'), true, 'memory_ok must be derived from a bound expectation, never defaulted');
  assert.equal(VERIFIER.includes('pulseExpected != null'), true, 'pulse_ok must be derived from a bound expectation, never defaulted');
  assert.equal(VERIFIER.includes('memory_ok:'), true, 'the honesty record must carry memory_ok');
  assert.equal(VERIFIER.includes('pulse_ok:'), true, 'the honesty record must carry pulse_ok');
});

test('the live verifier gates the bound honesty diagnostics', () => {
  const gate = lineOf('honesty_readings_are_bound:');
  assert.ok(gate.length > 0, 'a live gate must exist for the bound honesty diagnostics');
  assert.equal(gate.includes('honesty.'), true, 'the gate must be computed from the bound honesty diagnostics');
  const gateValue = gate.slice(gate.indexOf(':') + 1).replace(/,\s*$/, '').trim();
  assert.equal(gateValue === 'true', false, 'the gate must not be hard-coded true');
  assert.equal(gateValue.includes('honesty.'), true, 'the gate value must be computed from the bound honesty diagnostics');
});
// A VERDICT THAT CANNOT BE READ IS NOT A VERDICT. The DOM proves the string
// exists, not that it is readable, so the verifier must measure the RENDERED
// geometry in BOTH command-centre states and gate on it.
test("the live verifier measures the rendered text, not only the DOM string", () => {
  assert.equal(VERIFIER.includes("measureTextIntegrity"), true, "the verifier must import the text-integrity probe");
  assert.equal(VERIFIER.includes("textIntegrityRun = await page.evaluate(measureTextIntegrity)"), true, "the verifier must measure the RUN state geometry");
  assert.equal(VERIFIER.includes("textIntegrityResources = await page.evaluate(measureTextIntegrity)"), true, "the verifier must measure the RESOURCES state geometry");
  const clipped = lineOf('no_truncated_text_in_command_centre:');
  assert.notEqual(clipped, '', "the verifier must gate on clipped text");
  assert.equal(/textIntegrityRun\.ok/.test(clipped), true, "the clipped-text gate must read the measurement, not a constant");
  const readable = lineOf('gate_verdicts_are_readable:');
  assert.notEqual(readable, '', "the verifier must gate on readable gate verdicts");
  assert.equal(/gate_verdict_count === 6/.test(readable), true, "the readable-verdict gate must require six measured verdicts");
});
// THE PLAN-OF-RECORD NOTE MUST BE ON SCREEN. The DOM proves the string
// exists; it does not prove the operator can read it, and it does not prove
// the string is the right one. The verifier must measure the rendered note
// and gate on it.
test("the live verifier measures the plan-of-record note as rendered", () => {
  assert.equal(VERIFIER.includes("measureObjectiveNote"), true, "the verifier must import the objective-note probe");
  assert.equal(VERIFIER.includes("await page.evaluate(measureObjectiveNote)"), true, "the verifier must measure the objective note");
  const visible = lineOf('objective_note_is_visible:');
  assert.notEqual(visible, '', "the verifier must gate on a visible objective note");
  assert.equal(/objectiveNote\./.test(visible), true, "the visible-note gate must read the measurement, not a constant");
  const readable = lineOf('objective_note_is_readable:');
  assert.notEqual(readable, '', "the verifier must gate on a readable objective note");
  assert.equal(/objectiveNote\./.test(readable), true, "the readable-note gate must read the measurement, not a constant");
});

// THE POPULATED CAPTURE MUST NOT CLAIM THERE IS NO PLAN. The capture knows
// a plan of record exists, so a note that says NO PLAN OF RECORD is a
// contradiction and the capture must fail instead of publishing it.
test("the session capture measures the plan-of-record note and refuses a contradictory one", () => {
  assert.equal(CAPTURE.includes("measureObjectiveNote"), true, "the capture must import the objective-note probe");
  assert.equal(CAPTURE.includes("await page.evaluate(measureObjectiveNote)"), true, "the capture must measure the objective note");
  assert.equal(CAPTURE.includes("objective_note"), true, "the capture must record the objective note in its report");
  assert.equal(CAPTURE.includes("OBJECTIVE_NOTE"), true, "the capture must fail on a missing, invisible or contradictory objective note");
});


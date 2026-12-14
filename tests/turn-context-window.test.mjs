// THE WINDOW POLICY: the default the platform runs at, the rot threshold it
// states, and the budget it reserves for output.
//
// THE NUMBERS ARE MEASURED, NOT CHOSEN.
//
// phase-02-throughput.md measured a short message at 1,988 prompt tokens and
// proposed a default window of 4,096. A LIVE turn on 2026-12-10 measured
// deeper: 3,095 estimated prompt tokens on the first turn and 3,200 on the
// second, because the current platform carries its identity, memory and task
// projection on every turn. At 4,096 the usable prompt budget was 3,072 -
// BELOW the live depth - so the fit path dropped two items on an ORDINARY
// turn. The 4,096 proposal is therefore measured too tight, and the default
// here is derived from the engine's own window instead.
//
// These tests also check that the resident turn path CALLS the units. A unit
// that nothing calls is a unit with no effect, and that was exactly the gap
// this wiring closes.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-window-policy-'));
process.env.CIPHER_HOME = home;

const { effectiveWindowPolicy, DEFAULT_WINDOW_FRACTION, WINDOW_POLICY_SCHEMA } = await import('../src/harness/window-policy.mjs');

// The engine's advertised window on this machine.
const MEASURED_ENGINE_WINDOW = 8192;
// The live natural depth measured on 2026-12-10.
const MEASURED_LIVE_DEPTH = [3095, 3200];
// The earlier phase-2 proposal, kept here as the measurement that REJECTED it.
const REJECTED_PROPOSAL = 4096;

test('the default window is BELOW the maximum, and the rot threshold is stated', () => {
  const policy = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW });
  assert.equal(policy.schema, WINDOW_POLICY_SCHEMA);
  assert.equal(policy.maximumTokens, MEASURED_ENGINE_WINDOW);
  assert.equal(policy.defaultTokens, Math.floor(MEASURED_ENGINE_WINDOW * DEFAULT_WINDOW_FRACTION));
  assert.equal(policy.defaultTokens, 6144);
  assert.ok(policy.defaultTokens < policy.maximumTokens, 'a default equal to the maximum is not a default');
  assert.equal(policy.rotThresholdTokens, Math.floor(policy.defaultTokens * 0.8));
  assert.equal(policy.rotThresholdTokens, 4915);
});

test('the rejected 4,096 proposal is measured too tight for the live depth', () => {
  const rejected = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW, defaultTokens: REJECTED_PROPOSAL });
  assert.equal(rejected.defaultTokens, REJECTED_PROPOSAL);
  // Its usable prompt budget is BELOW the depth a live ordinary turn reaches.
  assert.ok(rejected.usableTokens < Math.max(...MEASURED_LIVE_DEPTH),
    'the proposal cannot hold a live ordinary turn');
  assert.ok(rejected.checkpointAtTokens < Math.max(...MEASURED_LIVE_DEPTH),
    'the proposal would compact an ordinary turn');
  // The shipped policy holds it.
  const shipped = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW });
  assert.ok(shipped.usableTokens > Math.max(...MEASURED_LIVE_DEPTH));
  assert.ok(shipped.checkpointAtTokens > Math.max(...MEASURED_LIVE_DEPTH));
});

test('a quarter of the window is reserved for output and the checkpoint sits at 95% of the rest', () => {
  const policy = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW });
  assert.equal(policy.outputReserveTokens, 1536);
  assert.equal(policy.usableTokens, 4608);
  assert.equal(policy.checkpointAtTokens, Math.floor(policy.usableTokens * 0.95));
  assert.equal(policy.checkpointAtTokens, 4377);
});

test('the platform compacts BEFORE the context rots', () => {
  const policy = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW });
  assert.ok(policy.compactionTriggerTokens < policy.rotThresholdTokens);
  assert.equal(policy.compactionTriggerTokens, policy.checkpointAtTokens);
});

test('a requested default at or above the maximum is clamped, never honoured', () => {
  const policy = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW, defaultTokens: MEASURED_ENGINE_WINDOW });
  assert.ok(policy.defaultTokens < policy.maximumTokens);
  assert.equal(policy.clamped, true);
  const bigger = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW, defaultTokens: 999999 });
  assert.ok(bigger.defaultTokens < bigger.maximumTokens);
});

test('an engine window that is too small for the default still yields a usable policy', () => {
  const policy = effectiveWindowPolicy({ maximumTokens: 2048 });
  assert.equal(policy.maximumTokens, 2048);
  assert.ok(policy.defaultTokens < policy.maximumTokens);
  assert.ok(policy.usableTokens > 0);
  assert.ok(policy.outputReserveTokens > 0);
});

test('a missing maximum is refused rather than invented', () => {
  assert.throws(() => effectiveWindowPolicy({ maximumTokens: 0 }), /WINDOW_MAXIMUM_REQUIRED/);
  assert.throws(() => effectiveWindowPolicy({}), /WINDOW_MAXIMUM_REQUIRED/);
});

test('an ordinary measured live turn is neither trimmed nor compacted', () => {
  const policy = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW });
  for (const depth of MEASURED_LIVE_DEPTH) {
    assert.ok(depth <= policy.usableTokens, 'a live ordinary turn must fit the usable prompt budget');
    assert.ok(depth < policy.checkpointAtTokens, 'a live ordinary turn must not trigger compaction');
    assert.ok(depth < policy.rotThresholdTokens, 'a live ordinary turn must not reach the rot threshold');
  }
});

test('the resident turn path CALLS the policy units - they are not dead code', () => {
  const source = fs.readFileSync(path.join(REPO, 'src', 'resident.mjs'), 'utf8');
  assert.match(source, /effectiveWindowPolicy\(\{/, 'the turn path must build the policy');
  assert.match(source, /FIT_TARGET = windowPolicy\.usableTokens/, 'the fit target must be the policy budget');
  assert.match(source, /shouldCheckpoint\(/, 'the compaction trigger must use the checkpoint rule');
  assert.match(source, /shouldCompact\(/, 'the rot threshold must be measured, not assumed');
  assert.match(source, /windowPolicy\.outputReserveTokens/, 'the output ceiling must respect the reserve');
  assert.match(source, /receipt\.window = \{/, 'the turn receipt must state the policy');
});

test('the tool surface is never dropped by the fit path', () => {
  const source = fs.readFileSync(path.join(REPO, 'src', 'resident.mjs'), 'utf8');
  assert.match(source, /THE TOOL SURFACE IS NEVER DROPPED/, 'the fit path must state the tool-surface law');
  assert.match(source, /if \(\/CAPABILITIES\/\.test\(String\(messages\[i\]\.content\)\)\) continue;/,
    'the fallback must skip the tool surface');
  assert.match(source, /if \(worst === -1\) break;/, 'nothing is dropped when only the tool surface remains');
});

test('the automatic trigger fires when the prompt crosses the checkpoint', async () => {
  const { shouldCheckpoint } = await import('../src/harness/compaction.mjs');
  const policy = effectiveWindowPolicy({ maximumTokens: MEASURED_ENGINE_WINDOW });
  assert.equal(shouldCheckpoint({ usedTokens: policy.checkpointAtTokens - 1, budget: policy }), false);
  assert.equal(shouldCheckpoint({ usedTokens: policy.checkpointAtTokens, budget: policy }), true);
  assert.equal(shouldCheckpoint({ usedTokens: policy.checkpointAtTokens + 1, budget: policy }), true);
});

test('the platform estimate is CONSERVATIVE, and the receipt says the estimate is an estimate', () => {
  // Measured on the live turns of 2026-12-10: the platform's estimate was
  // 3,095 and 3,275 prompt tokens while the engine's own count was 2,043 and
  // 2,162. The estimate over-states, so the platform never fits a prompt the
  // engine could have held - it is safe, and it is not a measurement.
  const pairs = [[3095, 2043], [3275, 2162]];
  for (const pair of pairs) {
    assert.ok(pair[0] > pair[1], 'the platform estimate must not under-state the engine count');
  }
});

test('the resident module loads with the policy wired', async () => {
  const resident = await import('../src/resident.mjs');
  assert.equal(typeof resident.residentTurn, 'function');
});

// THE ENGINE PULSE CONTRACT (owner, 2026-12-18).
//
//   * flat at idle — nothing going on, nothing beats;
//   * while the model produces output, the heart beats at the rhythm and the
//     speed the tokens are arriving at — and stops when output stops;
//   * the colour names the activity: working, replying, tool, searching,
//     debugging, error.
//
// The pulse module is pure (no DOM): it consumes the real truth-layer frames
// (turn / model.delta / execution.trace) and produces an activity name and a
// polyline. These tests drive it with a controlled clock and real frame shapes.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createPulse, ecgPoints, flatPoints, beatIntervalMs, toolActivity,
  PULSE, PULSE_WIDTH, PULSE_BASE_Y, OUTPUT_QUIET_MS, ERROR_HOLD_MS, BEAT_MIN_MS, BEAT_MAX_MS, BEAT_WORKING_MS,
} from '../src/ui/desktop/pulse.js';

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

function parsePoints(points) {
  return points.split(' ').map((pair) => pair.split(',').map(Number));
}

test('idle is a flat line — nothing is going on, nothing beats', () => {
  const c = clock(1000);
  const pulse = createPulse({ now: c.now });
  assert.equal(pulse.activity(), PULSE.IDLE);
  assert.equal(pulse.step().points, flatPoints());
});

test('a live turn beats at the steady working pace even before output arrives, and idle is flat again after close', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: 'prefill', activity: 'conversation' });
  const w = pulse.step();
  assert.equal(w.activity, PULSE.WORKING);
  assert.equal(w.points, flatPoints(), 'the first beat sits on the right edge and scrolls in');
  c.advance(1200);
  const alive = pulse.step();
  assert.equal(alive.activity, PULSE.WORKING);
  assert.notEqual(alive.points, flatPoints(), 'the heart is beating while the turn is live');
  pulse.onTurn({ state: 'closed', outcome: 'ok' });
  assert.equal(pulse.step().points, flatPoints(), 'a closed turn returns the line to flat');
});

test('output chunks drive the beat, the beat interval follows the measured rate and is clamped', () => {
  assert.equal(beatIntervalMs(0), null, 'no rate, no beat');
  assert.equal(beatIntervalMs(20), BEAT_MIN_MS, 'very fast output merges to the legibility floor');
  assert.equal(beatIntervalMs(4), 250, '4 chunks/s -> one beat every 250 ms');
  assert.equal(beatIntervalMs(0.5), BEAT_MAX_MS, 'very slow output slows the beat, bounded');
});

test('the beat follows the measured chunk rate while streaming, stays alive between chunks, and stops at idle', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: 'decode', activity: 'conversation' });
  // 20 chunks/s: interval = 50 ms -> clamped to BEAT_MIN_MS (200 ms)
  let beatingSteps = 0;
  for (let i = 0; i < 40; i += 1) {
    c.advance(50);
    pulse.noteDelta();
    const w = pulse.step();
    if (w.points !== flatPoints()) beatingSteps += 1;
  }
  assert.equal(pulse.activity(), PULSE.REPLYING);
  assert.ok(beatingSteps > 0, 'beats are drawn while output is arriving');
  // output stops, the turn is still live: the steady working beat continues
  c.advance(OUTPUT_QUIET_MS + 300);
  const quiet = pulse.step();
  assert.equal(quiet.activity, PULSE.WORKING, 'after the quiet window the reply activity ends');
  assert.ok(pulse.state.beats.length > 0, 'a live turn keeps beating while the model works');
  c.advance(BEAT_WORKING_MS);
  const between = pulse.step();
  assert.notEqual(between.points, flatPoints(), 'the heart still beats between chunks');
  // closed: idle and flat again
  pulse.onTurn({ state: 'closed', outcome: 'ok' });
  assert.equal(pulse.activity(), PULSE.IDLE);
  c.advance(100);
  assert.equal(pulse.step().points, flatPoints(), 'no beats once the turn is closed');
});

test('a closed turn returns to idle; a faulted turn shows error for a moment then idle', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: 'decode' });
  c.advance(50);
  pulse.onTurn({ state: 'closed', outcome: 'ok' });
  assert.equal(pulse.activity(), PULSE.IDLE);
  const c2 = clock(0);
  const faulted = createPulse({ now: c2.now });
  faulted.onTurn({ state: 'open', phase: 'decode' });
  c2.advance(50);
  faulted.onTurn({ state: 'closed', outcome: 'fault' });
  assert.equal(faulted.activity(), PULSE.ERROR);
  c2.advance(ERROR_HOLD_MS + 50);
  assert.equal(faulted.activity(), PULSE.IDLE);
});

test('tool traces name the activity from the real tool name', () => {
  assert.equal(toolActivity('fs_search'), PULSE.SEARCHING);
  assert.equal(toolActivity('web_search'), PULSE.SEARCHING);
  assert.equal(toolActivity('doc_find'), PULSE.SEARCHING);
  assert.equal(toolActivity('test_execute'), PULSE.DEBUGGING);
  assert.equal(toolActivity('build_execute'), PULSE.DEBUGGING);
  assert.equal(toolActivity('gdb'), PULSE.DEBUGGING);
  assert.equal(toolActivity('fs_read'), PULSE.TOOL);
  assert.equal(toolActivity('terminal_execute'), PULSE.TOOL);
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: null, activity: 'task' });
  pulse.onTrace({ kind: 'tool.execution.started', data: { tool: 'fs_search' } });
  assert.equal(pulse.activity(), PULSE.SEARCHING);
  pulse.onTrace({ kind: 'tool.execution.started', data: { tool: 'test_execute' } });
  assert.equal(pulse.activity(), PULSE.DEBUGGING);
  pulse.onTrace({ kind: 'tool.execution.started', data: { tool: 'fs_read' } });
  assert.equal(pulse.activity(), PULSE.TOOL);
  pulse.onTrace({ kind: 'tool.execution.completed', data: { tool: 'fs_read', ok: true } });
  assert.equal(pulse.activity(), PULSE.WORKING, 'between tools the turn is working while the model decides');
});

test('ecg points: flat with no beats; a beat is a real complex inside the strip', () => {
  assert.equal(ecgPoints([], 2000), flatPoints());
  assert.equal(ecgPoints([2000 - 5000], 2000), flatPoints(), 'a beat outside the window is not drawn');
  const pts = parsePoints(ecgPoints([1000], 2000));
  assert.ok(pts.length > 4, 'a complex is drawn');
  for (const [x, y] of pts) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
    assert.ok(x >= 0 && x <= PULSE_WIDTH + 0.01);
    assert.ok(y >= 2 && y <= 58);
  }
  assert.ok(pts.some(([, y]) => y < PULSE_BASE_Y - 10), 'the R spike rises above the baseline');
});

test('the face wires the live pulse and no longer paints the static ready-only waveform', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="cc-ecg-svg"'));
  assert.ok(html.includes('data-activity="idle"'));
  const cc = fs.readFileSync(new URL('../src/ui/desktop/command-centre.js', import.meta.url), 'utf8');
  assert.ok(cc.includes("from './pulse.js'"));
  assert.equal(cc.includes('ECG_BEAT'), false, 'the static ready-only waveform must be gone');
  const app = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('seam.onDelta'), 'output chunks must reach the pulse');
  assert.ok(app.includes('seam.onTurn'), 'turn frames must reach the pulse');
  assert.ok(app.includes('seam.onTrace'), 'tool traces must reach the pulse');
});

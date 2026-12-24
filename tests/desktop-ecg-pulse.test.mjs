// THE ENGINE PULSE CONTRACT (owner, 2026-12-18; amended 2026-12-24).
//
//   * flat at idle — nothing going on, nothing beats;
//   * A BEAT IS AN EVENT, NEVER A CLOCK: the heart beats only while output
//     chunks arrive (reply or reasoning summary) or a tool starts or finishes;
//     a live turn that is prefilling or waiting is flat;
//   * while output arrives, beats are paced by the measured chunk rate, and
//     the line is flat again once output stops;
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
  PULSE, PULSE_WIDTH, PULSE_BASE_Y, OUTPUT_QUIET_MS, ERROR_HOLD_MS, BEAT_MIN_MS, BEAT_MAX_MS,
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

test('a live turn with nothing moving is flat: a beat is an event, never a clock', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: 'prefill', activity: 'conversation' });
  for (let i = 0; i < 50; i += 1) {
    c.advance(200);
    const w = pulse.step();
    assert.equal(w.activity, PULSE.WORKING, 'the colour still names what the model is doing');
    assert.equal(w.points, flatPoints(), 'nothing is moving and nothing is being output: the line stays flat');
  }
  assert.equal(pulse.state.beats.length, 0, 'a waiting turn produced no beat at all');
  assert.equal(pulse.beating(), false);
  pulse.onTurn({ state: 'closed', outcome: 'ok' });
  assert.equal(pulse.step().points, flatPoints());
});

test('output chunks drive the beat, the beat interval follows the measured rate and is clamped', () => {
  assert.equal(beatIntervalMs(0), null, 'no rate, no beat');
  assert.equal(beatIntervalMs(20), BEAT_MIN_MS, 'very fast output merges to the legibility floor');
  assert.equal(beatIntervalMs(4), 250, '4 chunks/s -> one beat every 250 ms');
  assert.equal(beatIntervalMs(0.5), BEAT_MAX_MS, 'very slow output slows the beat, bounded');
});

test('while output arrives the heart beats at the measured pace; when output stops the line is flat again', () => {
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
  const beats = pulse.state.beats.length;
  assert.ok(beats >= 9 && beats <= 11, 'two seconds at 20 chunks/s is ten legible beats, got ' + beats);
  assert.equal(pulse.beating(), true);
  // output stops, the turn is still live: nothing moves, so nothing beats.
  c.advance(OUTPUT_QUIET_MS + 300);
  const quiet = pulse.step();
  assert.equal(quiet.activity, PULSE.WORKING, 'after the quiet window the reply activity ends');
  c.advance(5000);
  const still = pulse.step();
  assert.equal(still.points, flatPoints(), 'a live turn with no output is flat again');
  assert.equal(pulse.state.beats.length, 0, 'the last beats scrolled out; no clock beat replaced them');
  // a last burst of output, then the turn closes: the beats it earned scroll out.
  c.advance(50); pulse.noteDelta();
  c.advance(50); pulse.noteDelta();
  pulse.onTurn({ state: 'closed', outcome: 'ok' });
  assert.equal(pulse.activity(), PULSE.IDLE);
  c.advance(200);
  assert.notEqual(pulse.step().points, flatPoints(), 'the beats just made are not wiped at close');
  c.advance(5000);
  assert.equal(pulse.step().points, flatPoints(), 'and they scroll out: an idle machine is flat');
});

test('a tool starting or finishing is something moving: it beats', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: null, activity: 'task' });
  assert.equal(pulse.step().points, flatPoints());
  pulse.onTrace({ kind: 'tool.execution.started', data: { tool: 'fs_read' } });
  assert.equal(pulse.activity(), PULSE.TOOL);
  c.advance(200);
  assert.notEqual(pulse.step().points, flatPoints(), 'a tool starting beats');
  assert.equal(pulse.beating(), true, 'a running tool is something moving');
  c.advance(6000);
  assert.equal(pulse.step().points, flatPoints(), 'a tool that reports nothing new does not beat on a clock');
  pulse.onTrace({ kind: 'tool.execution.completed', data: { tool: 'fs_read', ok: true } });
  c.advance(200);
  assert.notEqual(pulse.step().points, flatPoints(), 'a tool finishing beats');
  assert.equal(pulse.beating(), false, 'nothing is moving between tools');
});

test('a reasoning summary chunk is output and beats; an empty chunk is not output', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: 'decode', activity: 'conversation' });
  pulse.onTrace({ kind: 'model.reasoning_summary.delta', data: { text: '' } });
  c.advance(200);
  assert.equal(pulse.step().points, flatPoints(), 'an empty chunk is not output');
  assert.equal(pulse.state.beats.length, 0);
  pulse.onTrace({ kind: 'model.reasoning_summary.delta', data: { text: 'Plan: ' } });
  c.advance(200);
  assert.notEqual(pulse.step().points, flatPoints(), 'a summary chunk beats exactly as a reply chunk does');
  assert.equal(pulse.activity(), PULSE.REPLYING, 'a summary chunk is output');
  c.advance(6000);
  assert.equal(pulse.step().points, flatPoints());
  pulse.onTrace({ kind: 'model.reasoning_summary.completed', data: { text: 'Plan: answer.' } });
  c.advance(200);
  assert.notEqual(pulse.step().points, flatPoints(), 'the completed summary is output too');
});

test('a late event after the turn closed adds no beat', () => {
  const c = clock(0);
  const pulse = createPulse({ now: c.now });
  pulse.onTurn({ state: 'open', phase: 'decode' });
  pulse.onTurn({ state: 'closed', outcome: 'ok' });
  pulse.onTrace({ kind: 'tool.execution.completed', data: { tool: 'fs_read', ok: true } });
  pulse.noteDelta();
  c.advance(200);
  assert.equal(pulse.step().points, flatPoints(), 'nothing beats outside a live turn');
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
  assert.ok(cc.includes('pulse.beating'), 'the reduced-motion surface beats only while something moves');
  const app = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('seam.onDelta'), 'output chunks must reach the pulse');
  assert.ok(app.includes('seam.onTurn'), 'turn frames must reach the pulse');
  assert.ok(app.includes('seam.onTrace'), 'tool traces must reach the pulse');
});

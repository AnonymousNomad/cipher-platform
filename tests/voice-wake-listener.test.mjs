import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { startWakeListener, stopWakeListener, listenerStatus } from '../src/voice/wake-listener.mjs';

function scratchWav() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-wake-test-'));
  const file = path.join(dir, 'window.wav');
  fs.writeFileSync(file, 'RIFF');
  return file;
}

const tick = (ms) => new Promise((r) => setTimeout(r, Math.min(Number(ms) || 1, 5)));

test('the listener keeps listening until the operator turns LIVE off', async () => {
  const file = scratchWav();
  let captures = 0;
  const controller = startWakeListener({
    capture: async () => { captures += 1; return { ok: true, file, ms: 12 }; },
    detect: async () => ({ ok: true, detections: [] }),
    wait: tick,
    unlink: () => {},
  });
  await new Promise((r) => setTimeout(r, 80));
  stopWakeListener();
  await controller;
  const status = listenerStatus();
  assert.ok(captures >= 2, 'the listener did not keep listening');
  assert.equal(status.running, false, 'the listener is still running after the stop');
  assert.ok(status.windows >= 2, 'the listener did not count its windows');
});

test('one detection runs exactly one turn, and the captured window is deleted', async () => {
  const file = scratchWav();
  const deleted = [];
  let turns = 0;
  let first = true;
  const controller = startWakeListener({
    capture: async () => ({ ok: true, file, ms: 40 }),
    detect: async () => {
      if (first) { first = false; return { ok: true, detections: [{ keyword: 'HEY_CIPHER', start_s: 0.1, end_s: 0.9 }] }; }
      return { ok: true, detections: [] };
    },
    onWake: async () => { turns += 1; return { ok: true, schema: 'cipher-voice-turn/2' }; },
    wait: tick,
    unlink: (f) => deleted.push(f),
  });
  await new Promise((r) => setTimeout(r, 80));
  stopWakeListener();
  await controller;
  assert.equal(turns, 1, 'a detection must run exactly one turn');
  assert.ok(deleted.includes(file), 'the captured window was not deleted');
  const status = listenerStatus();
  assert.equal(status.detections, 1);
  assert.equal(status.last_detection.keyword, 'HEY_CIPHER');
  assert.equal(status.last_turn.ok, true);
});

test('the listener does not capture while Cipher is speaking', async () => {
  const file = scratchWav();
  let captures = 0;
  let suspended = true;
  const controller = startWakeListener({
    capture: async () => { captures += 1; return { ok: true, file, ms: 10 }; },
    detect: async () => ({ ok: true, detections: [] }),
    shouldSuspend: () => suspended,
    wait: tick,
    unlink: () => {},
  });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(captures, 0, 'the listener captured while the platform was speaking');
  suspended = false;
  await new Promise((r) => setTimeout(r, 60));
  stopWakeListener();
  await controller;
  assert.ok(captures >= 1, 'the listener never captured after the gate opened');
});

test('a capture failure is recorded and never counted as a detection', async () => {
  const controller = startWakeListener({
    capture: async () => ({ ok: false, error: 'CAPTURE_FAILED', detail: 'the microphone is not there' }),
    detect: async () => ({ ok: true, detections: [] }),
    wait: tick,
    unlink: () => {},
  });
  await new Promise((r) => setTimeout(r, 60));
  stopWakeListener();
  await controller;
  const status = listenerStatus();
  assert.equal(status.detections, 0);
  assert.ok(status.errors.length >= 1, 'the capture failure was not recorded');
  assert.equal(status.errors[status.errors.length - 1].error, 'CAPTURE_FAILED');
});

test('a named wake source file is copied, never handed over and never deleted', async () => {
  const source = scratchWav();
  const seen = [];
  const previous = process.env.CIPHER_WAKE_SOURCE_FILE;
  process.env.CIPHER_WAKE_SOURCE_FILE = source;
  try {
    const controller = startWakeListener({
      detect: async (file) => { seen.push(file); return { ok: true, detections: [] }; },
      wait: tick,
    });
    await new Promise((r) => setTimeout(r, 60));
    stopWakeListener();
    await controller;
  } finally {
    if (previous === undefined) delete process.env.CIPHER_WAKE_SOURCE_FILE;
    else process.env.CIPHER_WAKE_SOURCE_FILE = previous;
  }
  assert.ok(seen.length >= 1, 'the listener never captured a window');
  assert.notEqual(seen[0], source, 'the source file was handed over instead of a copy');
  assert.equal(fs.existsSync(source), true, 'the source file was deleted');
  assert.equal(fs.existsSync(path.dirname(seen[0])), false, 'the window directory was left behind');
});

test('the capture reality reports the wake detector listening, and stops claiming it is unimplemented', async () => {
  const { captureReality } = await import('../src/voice/live.mjs');
  const ears = { recording: { active: false, phase: null } };
  const listening = captureReality(ears, { running: true });
  assert.equal(listening.continuous_loop, 'WAKE_DETECTOR_LISTENING');
  assert.equal(listening.wake_detector_running, true);
  const stopped = captureReality(ears, { running: false });
  assert.equal(stopped.continuous_loop, 'STOPPED');
  assert.equal(stopped.wake_detector_running, false);
  const unreported = captureReality(ears, null);
  assert.equal(unreported.continuous_loop, 'NOT_IMPLEMENTED');
});

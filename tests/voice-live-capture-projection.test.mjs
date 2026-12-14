import test from 'node:test';
import assert from 'node:assert/strict';
import { captureReality } from '../src/voice/live.mjs';

test('capture reality reports an actual one-shot recording without implying a continuous loop', () => {
  assert.deepEqual(captureReality({ recording: { active: true, phase: 'CAPTURING' } }), {
    continuous_loop: 'NOT_IMPLEMENTED',
    audio_flowing: true,
    recording_active: true,
    recording_phase: 'CAPTURING',
    wake_detector_running: false,
  });
});

test('capture reality reports measured inactive recording separately from the absent loop', () => {
  assert.deepEqual(captureReality({ recording: { active: false, phase: null } }), {
    continuous_loop: 'NOT_IMPLEMENTED',
    audio_flowing: false,
    recording_active: false,
    recording_phase: null,
    wake_detector_running: false,
  });
});

test('capture reality does not turn an unreported recording state into a measured false', () => {
  assert.deepEqual(captureReality({}), {
    continuous_loop: 'NOT_IMPLEMENTED',
    audio_flowing: null,
    recording_active: null,
    recording_phase: null,
    wake_detector_running: false,
  });
});

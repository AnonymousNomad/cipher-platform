import test from 'node:test';
import assert from 'node:assert/strict';
const { runWakeTurn } = await import('../src/voice/live.mjs');

test('a detection hands the adaptive utterance, not the short wake window, to the turn', async () => {
  let captureCalls = 0;
  let seen = null;
  await runWakeTurn('wake-window.wav', {
    ms: 2000,
    duration_s: 2,
    source: 'file',
    capture_utterance: async (options) => {
      captureCalls += 1;
      assert.equal(options.max_s, 8);
      assert.equal(options.silence_ms, 900);
      return { ok: true, file: 'utterance.wav', ms: 3200, duration_s: 3.2, source: 'file', vad: { stopped_by: 'silence' } };
    },
    spoken_turn: async (args) => {
      seen = args;
      return { ok: true };
    },
  });
  assert.equal(captureCalls, 1);
  assert.equal(seen.audio_file, 'utterance.wav');
  assert.equal(seen.captured.vad.stopped_by, 'silence');
  assert.equal(seen.captured.duration_s, 3.2);
  assert.equal(seen.captured.source, 'file');
});

test('a failed adaptive capture falls back to the detected window and says why', async () => {
  let seen = null;
  await runWakeTurn('wake-window.wav', {
    ms: 2000,
    duration_s: 2,
    source: 'file',
    capture_utterance: async () => { throw new Error('NO_AUDIO_DEVICE'); },
    spoken_turn: async (args) => { seen = args; return { ok: true }; },
  });
  assert.equal(seen.audio_file, 'wake-window.wav');
  assert.equal(seen.captured.vad.stopped_by, 'fallback_wake_window');
  assert.match(seen.captured.vad.detail, /NO_AUDIO_DEVICE/);
});

test('a production-shaped context injects the governed router handler', async () => {
  let seen = null;
  await runWakeTurn('wake-window.wav', {
    ms: 2000,
    source: 'file',
    capture_utterance: async () => ({ ok: true, file: 'utterance.wav', ms: 1000, duration_s: 1, source: 'file', vad: { stopped_by: 'source_end' } }),
    spoken_turn: async (args) => { seen = args; return { ok: true }; },
  });
  assert.equal(typeof seen.handleMessage, 'function', 'the turn must not receive a null governed handler');
});

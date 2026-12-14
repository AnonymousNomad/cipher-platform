// PRESENCE IS NOT READINESS. A speech-to-text backend that is present and cannot
// load its model must be reported as not runnable, and a voice turn must refuse
// BEFORE it opens a microphone.
//
// These tests assert the shape and the fail-closed rule; they do not assume a
// particular machine. On a machine whose model loads, the conditional
// assertions simply do not fire.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-stt-runnable-'));
process.env.CIPHER_HOME = home;

const audio = await import('../src/capabilities/audio.mjs');
const live = await import('../src/voice/live.mjs');

test('the audio status reports a measured runnability verdict, never presence alone', async () => {
  const s = await audio.status();
  assert.equal(typeof s.stt_available, 'boolean');
  assert.ok(s.stt_runnable === true || s.stt_runnable === false || s.stt_runnable === null);
  if (s.stt_available) {
    assert.ok(s.stt_probe, 'a present backend must carry its probe record');
    assert.equal(typeof s.stt_probe.probed_at, 'string');
    if (s.stt_runnable === false) {
      assert.equal(s.reason, 'STT_NOT_RUNNABLE');
      assert.match(String(s.note), /cannot run/);
      assert.ok(s.stt_probe.error, 'a measured failure must name its error');
    }
  }
  assert.equal(s.local_only, true);
  assert.equal(s.recording.active, false);
});

test('a measured failure refuses a capture before the microphone opens', async () => {
  const probe = await audio.probeStt();
  if (probe.ok !== false) return;
  await audio.setMode('PUSH_TO_TALK');
  const r = await audio.listen_once({ duration_s: 1 });
  assert.equal(r.ok, false);
  assert.equal(r.error, probe.error);
  assert.equal(r.local_only, true);
  const s = await audio.status();
  assert.equal(s.recording.active, false, 'no microphone may be open after a refusal');
  await audio.setMode('OFF');
});

test('a measured failure refuses a file transcription with the same reason', async () => {
  const probe = await audio.probeStt();
  if (probe.ok !== false) return;
  const wav = path.join(home, 'silent.wav');
  fs.writeFileSync(wav, Buffer.alloc(44));
  const r = await audio.transcribe({ filePath: wav });
  assert.equal(r.ok, false);
  assert.equal(r.error, probe.error);
});

test('a missing file is still a missing file, whatever the probe says', async () => {
  const r = await audio.transcribe({ filePath: path.join(home, 'no-such-file.wav') });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'FILE_NOT_FOUND');
});

test('LIVE is qualified only when the speech-to-text runtime was measured to run', async () => {
  const s = await live.liveStatus();
  assert.equal(s.default_mode, 'PUSH_TO_TALK');
  if (s.ears.stt_runnable !== true) {
    assert.equal(s.qualified, false);
    assert.ok(s.missing.some((m) => /speech-to-text/.test(m)), 'the missing list must name the speech-to-text runtime');
  }
  assert.equal(s.on, false);
});

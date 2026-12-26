// THE WAKE-WORD RUNTIME, AS THE PRODUCT SEES IT.
//
// The voice loop used to require an npm module that does not exist here, so the
// wake-word runtime could never be detected. It now runs the real binary and
// reports what it measured.
//
// These tests are PORTABLE: on a machine without the runtime they assert that
// the probe says so and names what is missing. Where the runtime IS present,
// they additionally prove that the engine loads the model, that it detects the
// wake word in real audio, and that it does NOT fire on silence.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-kws-test-'));
process.env.CIPHER_HOME = home;

const kws = await import('../src/voice/kws-runtime.mjs');
const loop = await import('../src/voice/loop.mjs');

const paths = kws.kwsPaths();
const RUNTIME_PRESENT = fs.existsSync(paths.bin);
const RUNTIME_ABSENT_REASON = 'sherpa-onnx kws runtime not present at ' + paths.bin + '; the live wake-word runs are NOT_TESTED without it (the probe tests above still run and name what is missing)';

test('the probe reports the runtime honestly, and names what is missing', async () => {
  const probe = await kws.probeKws({ force: true });
  assert.equal(typeof probe.available, 'boolean');
  assert.ok(probe.probed_at, 'the probe must say when it ran');
  if (probe.available) {
    assert.equal(probe.reason, null);
    assert.ok(probe.version, 'a working runtime must report its version');
  } else {
    assert.ok(probe.reason, 'an unavailable runtime must say why');
  }
});

test('a missing keyword list is named, not guessed', async () => {
  const missingPath = path.join(home, 'no-such-keywords.txt');
  const previous = process.env.CIPHER_KWS_KEYWORDS;
  process.env.CIPHER_KWS_KEYWORDS = missingPath;
  try {
    const missing = kws.kwsMissing();
    assert.ok(missing.some((m) => /keyword list/i.test(m)), 'the keyword list must be named');
    const probe = await kws.probeKws({ force: true });
    assert.equal(probe.available, false);
    assert.match(probe.reason, /keyword list/i);
  } finally {
    if (previous === undefined) delete process.env.CIPHER_KWS_KEYWORDS;
    else process.env.CIPHER_KWS_KEYWORDS = previous;
  }
});

test('the health view opens no microphone and is local only', async () => {
  const health = await kws.kwsHealth();
  assert.equal(health.schema, 'cipher-voice-kws-runtime/1');
  assert.equal(health.local_only, true);
  assert.equal(health.opens_microphone, false);
  assert.equal(typeof health.available, 'boolean');
});

test('the engine does NOT fire on silence', async () => {
  if (!RUNTIME_PRESENT) { t.skip(RUNTIME_ABSENT_REASON); return; }
  const silent = path.join(home, 'silent.wav');
  const sampleRate = 16000;
  const samples = sampleRate * 0.25;
  const data = Buffer.alloc(samples * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(silent, Buffer.concat([header, data]));
  const result = await kws.detectKeyword(silent);
  assert.equal(result.ok, true);
  assert.equal(result.detections.length, 0, 'silence must not fire a keyword');
});

test('the engine DETECTS the wake word in real audio, when the runtime is present', async () => {
  if (!RUNTIME_PRESENT) { t.skip(RUNTIME_ABSENT_REASON); return; }
  // The model own positive-control audio, with the keyword list it ships with.
  const modelWav = path.join(paths.modelDir, 'test_wavs', 'en_0.wav');
  const modelKeywords = path.join(paths.modelDir, 'test_wavs', 'keywords.txt');
  if (!fs.existsSync(modelWav) || !fs.existsSync(modelKeywords)) return;
  const previous = process.env.CIPHER_KWS_KEYWORDS;
  process.env.CIPHER_KWS_KEYWORDS = modelKeywords;
  try {
    const result = await kws.detectKeyword(modelWav);
    assert.equal(result.ok, true);
    assert.ok(result.detections.length >= 1, 'the keyword audio must produce a detection');
    assert.equal(result.keyword, 'LIGHT_UP');
    assert.ok(Array.isArray(result.detections[0].timestamps));
  } finally {
    if (previous === undefined) delete process.env.CIPHER_KWS_KEYWORDS;
    else process.env.CIPHER_KWS_KEYWORDS = previous;
  }
});

test('a missing audio file is refused by name', { skip: RUNTIME_PRESENT ? false : RUNTIME_ABSENT_REASON }, async () => {
  const result = await kws.detectKeyword(path.join(home, 'nothing-here.wav'));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'AUDIO_FILE_NOT_FOUND');
});

test('the voice loop reports the wake-word runtime it MEASURED', async () => {
  const status = await loop.runtimeStatus();
  assert.ok(status.sherpa_onnx_kws);
  assert.equal(typeof status.sherpa_onnx_kws.available, 'boolean');
  if (!status.sherpa_onnx_kws.available) {
    assert.ok(status.sherpa_onnx_kws.reason, 'an unavailable runtime must say why');
  }
});

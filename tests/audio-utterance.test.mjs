import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { captureUtterance } = await import('../src/capabilities/audio.mjs');

function wav(file, segments) {
  const rate = 16000;
  const samples = [];
  for (const [kind, seconds] of segments) {
    const count = Math.round(rate * seconds);
    for (let i = 0; i < count; i++) samples.push(kind === 'tone' ? Math.round(10000 * Math.sin((2 * Math.PI * 440 * i) / rate)) : 0);
  }
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(v, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}
function seconds(file) { return Math.max(0, (fs.statSync(file).size - 44) / 2 / 16000); }

test('adaptive capture keeps a natural pause and stops on the final silence', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-utterance-'));
  const input = path.join(dir, 'input.wav');
  wav(input, [['tone', 1], ['silence', 0.5], ['tone', 1], ['silence', 2]]);
  const out = await captureUtterance({ sourceFile: input, max_s: 5, silence_ms: 700, noise_db: -40 });
  assert.equal(out.ok, true, out.error || out.detail);
  assert.equal(out.vad.stopped_by, 'silence');
  assert.ok(seconds(out.file) > 2.5, 'both speech segments survive');
  assert.ok(seconds(out.file) < 4.2, 'the trailing silence is not captured');
});

test('initial silence is not mistaken for the end of speech', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-utterance-'));
  const input = path.join(dir, 'input.wav');
  wav(input, [['silence', 1], ['tone', 1], ['silence', 1.5]]);
  const out = await captureUtterance({ sourceFile: input, max_s: 5, silence_ms: 700, noise_db: -40 });
  assert.equal(out.ok, true, out.error || out.detail);
  assert.equal(out.vad.stopped_by, 'silence');
  assert.ok(seconds(out.file) > 2, 'the speech after the initial silence survives');
  assert.ok(seconds(out.file) < 3.4, 'the trailing silence is not captured');
});

test('end of the source is reported as source_end, not a maximum-duration stop', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-utterance-'));
  const input = path.join(dir, 'input.wav');
  wav(input, [['tone', 1]]);
  const out = await captureUtterance({ sourceFile: input, max_s: 5, silence_ms: 700, noise_db: -40 });
  assert.equal(out.ok, true, out.error || out.detail);
  assert.equal(out.vad.stopped_by, 'source_end');
});

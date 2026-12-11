// PHASE 9 - what does the local transcriber do with silence?
//
// A near-silent window must not become a CONFIDENT sentence. This measures the
// level of a silent window and of a spoken one, and what the transcriber makes
// of each, so the threshold is measured rather than guessed.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-silence-probe-'));
const dir = path.join(home, 'audio');
fs.mkdirSync(dir, { recursive: true });

function silentWav(file, seconds = 3) {
  const sampleRate = 16000;
  const samples = Math.round(sampleRate * seconds);
  const data = Buffer.alloc(samples * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt16LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([header, data]));
  return file;
}

const silent = silentWav(path.join(dir, 'silence.wav'));
const piperDir = 'C:/CipherModels/tts/piper';
const spoken = path.join(dir, 'spoken.wav');
const p = spawnSync(path.join(piperDir, 'piper.exe'), ['--model', 'en_US-amy-medium.onnx', '--output_file', spoken], {
  input: 'Hey Cipher, what is the capital of Portugal?\n', cwd: piperDir, encoding: 'utf8', timeoutMs: 120000, windowsHide: true,
});

const ears = await import('file:///E:/pc-manager/src/capabilities/audio.mjs');
const out = { home, spoken_synthesis: { exit_code: p.status, bytes: fs.existsSync(spoken) ? fs.statSync(spoken).size : 0 } };
out.silence_level_db = ears.wavLevelDb(silent);
out.spoken_level_db = ears.wavLevelDb(spoken);
const sttSilent = await ears.transcribe({ filePath: silent });
const sttSpoken = await ears.transcribe({ filePath: spoken });
out.silence_transcript = { ok: sttSilent.ok, transcript: sttSilent.transcript ?? null, error: sttSilent.error ?? null, stt_ms: sttSilent.stt_ms ?? null };
out.spoken_transcript = { ok: sttSpoken.ok, transcript: sttSpoken.transcript ?? null, error: sttSpoken.error ?? null, stt_ms: sttSpoken.stt_ms ?? null };
fs.writeFileSync('E:/cipher-platform/evidence/phase-09-silence-probe.json', JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(out, null, 1));
process.exit(0);
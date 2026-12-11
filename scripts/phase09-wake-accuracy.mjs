// PHASE 9 - how well does the wake detector actually work?
//
// The detector was measured ONCE, on one synthesised wake utterance. This
// measures it over a CORPUS: several wake utterances and several ordinary ones,
// synthesised with the product's own voice, and run through the product's own
// keyword spotter.
//
// WHAT IT IS AND IS NOT: the corpus is SYNTHESISED SPEECH, not human speech.
// It measures the detector and the pipeline, and it says so. The accuracy of
// the wake word on a HUMAN voice is still unmeasured.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-09-wake-accuracy.json';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-wake-accuracy-'));
const piper = 'C:/CipherModels/tts/piper';

const WAKE = [
  'Hey Cipher, what is the capital of Portugal?',
  'Hey Cipher, how much free memory is left?',
  'Hey Cipher, open the local notes.',
  'Hey Cipher, tell me the time.',
  'Hey Cipher, read the mission file.',
  'Cipher, what is the capital of Portugal?',
  'Hey Cipher, summarise the repository.',
  'Hey Cipher, list the available tools.',
];
const ORDINARY = [
  'The capital of Portugal is Lisbon.',
  'Please close the window when you are finished.',
  'I would like a cup of tea.',
  'The train leaves at half past six in the morning.',
  'Cipher is the name of this project.',
  'The memory on that machine reads twelve gigabytes.',
  'Could you open the file for me, please.',
  'The engine is ready and the model is loaded.',
  'Turn off the lights in the kitchen.',
  'What is the weather like this afternoon?',
];

function synthesise(text, file) {
  const r = spawnSync(path.join(piper, 'piper.exe'), ['--model', 'en_US-amy-medium.onnx', '--output_file', file], {
    input: text + '\n', cwd: piper, encoding: 'utf8', timeoutMs: 120000, windowsHide: true,
  });
  return { ok: fs.existsSync(file) && fs.statSync(file).size > 1000, exit_code: r.status };
}

const { detectKeyword } = await import('file:///E:/pc-manager/src/voice/kws-runtime.mjs');

const record = { schema: 'cipher-phase09-wake-accuracy/1', at: new Date().toISOString(), corpus: 'SYNTHESISED speech from the product own voice; NOT human speech', results: [] };

for (const [kind, phrases] of [['wake', WAKE], ['ordinary', ORDINARY]]) {
  for (const [index, text] of phrases.entries()) {
    const file = path.join(dir, kind + '-' + index + '.wav');
    const syn = synthesise(text, file);
    if (!syn.ok) { record.results.push({ kind, text, error: 'NOT_SYNTHESISED' }); continue; }
    const started = Date.now();
    const det = await detectKeyword(file, { timeoutMs: 120000 });
    const detected = Array.isArray(det.detections) && det.detections.length > 0;
    record.results.push({
      kind, text, bytes: fs.statSync(file).size, ms: Date.now() - started,
      detected, keyword: det.keyword ?? null,
      detections: (det.detections || []).map((d) => ({ keyword: d.keyword, start_s: d.start_s ?? null, end_s: d.end_s ?? null })),
    });
  }
}

const wake = record.results.filter((r) => r.kind === 'wake' && !r.error);
const ordinary = record.results.filter((r) => r.kind === 'ordinary' && !r.error);
record.summary = {
  wake_utterances: wake.length,
  wake_detected: wake.filter((r) => r.detected).length,
  wake_missed: wake.filter((r) => !r.detected).length,
  ordinary_utterances: ordinary.length,
  ordinary_fired: ordinary.filter((r) => r.detected).length,
  ordinary_silent: ordinary.filter((r) => !r.detected).length,
};
record.not_proven = [
  'accuracy on a HUMAN voice: the corpus is synthesised speech',
  'accuracy across accents, noise and distance from the microphone',
];
fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ summary: record.summary, misses: record.results.filter((r) => r.kind === 'wake' && !r.detected && !r.error).map((r) => r.text), false_fires: record.results.filter((r) => r.kind === 'ordinary' && r.detected).map((r) => r.text) }, null, 1));
process.exit(0);
import fs from 'node:fs';

// Model admission. Cipher is ONE persistent system; the models are replaceable
// organs (brain / eyes / ears+voice). This laptop cannot hold them all at once
// (GTX 1060 6GB, 16GB RAM), so organs are lazy-loaded, resource-admitted, and
// released when idle. Identity/memory/authority live above this layer and are
// NEVER part of an organ — swapping an organ does not change who Cipher is.
//
// This module reports, honestly, which organs are currently runnable and why.

function has(p) {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

// Where candidate local model artifacts may live.
const MODEL_DIRS = ['L:\\models', 'L:\\', 'E:\\models', 'E:\\CipherHome\\models'];

function findModel(matchers) {
  for (const dir of MODEL_DIRS) {
    if (!has(dir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      const lower = name.toLowerCase();
      if (matchers.some((m) => lower.includes(m))) return `${dir}\\${name}`;
    }
  }
  return null;
}

export const ORGANS = ['brain', 'vision', 'audio'];

// tts is not a model organ here — it has a real local backend today (Windows SAPI).
export function tts() {
  return { admitted: true, engine: 'windows-sapi', note: 'Local Windows speech synthesis; no network.' };
}

export function organs() {
  const brainModel = findModel(['lfm2.5-2.6b', 'lfm2.5']);
  const visionModel = findModel(['lfm2.5-vl', '-vl-', 'vision', 'omni']);
  const audioRuntime = has('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');

  return {
    brain: brainModel
      ? { admitted: false, model: brainModel, reason: 'NO_BRAIN_SURFACE', note: 'Brain routed via certified Covert Engine post-B5 governed /v1/chat; inference via EngineHost::Chat. Covert Engine Resource Admission remains authoritative for inference runtime resources.' }
      : { admitted: false, model: null, reason: 'NO_BRAIN_MODEL', note: 'No LFM2.5-2.6B GGUF found locally; Cipher still works via deterministic routing.' },
    vision: visionModel
      ? { admitted: false, model: visionModel, reason: 'NO_VISION_RUNTIME', note: 'Covert Engine supports text-only (qwen2/lfm2); no VL/mmproj runtime present.' }
      : { admitted: false, model: null, reason: 'NO_VISION_MODEL', note: 'Screen capture works; interpreting pixels needs a VL model + runtime.' },
    audio: {
      admitted: false,
      model: null,
      reason: 'NO_AUDIO_RUNTIME',
      note: 'No local STT (whisper.cpp/ffmpeg) installed. Speech OUTPUT works via Windows SAPI.',
      output: tts(),
      powershell: audioRuntime,
    },
  };
}

// Admission plan for a request. One heavy organ at a time on this hardware.
export function plan(need) {
  const o = organs();
  const target = o[need];
  if (!target) return { ok: false, error: 'UNKNOWN_ORGAN', need };
  return { ok: target.admitted, need, organ: target, evictable: ORGANS.filter((x) => x !== need) };
}

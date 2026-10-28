import fs from 'node:fs';
import { COVERT_VISION_EXE } from '../config.mjs';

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

// The verified R1 vision organ (Stage 1 closure): InternVL3-2B Q4_K_M behind
// the engine-owned covert-vision CLI. The CLI enforces per-request Resource
// Admission (artifacts, backend, image envelope, RAM, measured VRAM,
// coexistence) before any inference — refusals surface as NOT_ADMITTED.
const VISION_CLI = COVERT_VISION_EXE;
const VISION_BACKEND = 'L:\\llama-cpp-vulkan\\llama-mtmd-cli.exe';
const VISION_MODEL = 'L:\\models\\internvl3-2b\\InternVL3-2B-Instruct-Q4_K_M.gguf';
const VISION_MMPROJ = 'L:\\models\\internvl3-2b\\mmproj-InternVL3-2B-Instruct-Q8_0.gguf';

export const ORGANS = ['brain', 'vision', 'audio'];

// Local STT whisper ggml candidates (mirrors capabilities/audio.mjs discovery
// order; admission only checks existence, never loads).
const WHISPER_MODELS = [
  'C:\\CipherModels\\whisper\\ggml-base.en.bin',
  'C:\\CipherModels\\whisper\\ggml-tiny.en.bin',
  'L:\\models\\whisper\\ggml-base.en.bin',
  'L:\\models\\whisper\\ggml-tiny.en.bin',
];

// tts is not a model organ here — it has a real local backend today (Windows SAPI).
export function tts() {
  return { admitted: true, engine: 'windows-sapi', note: 'Local Windows speech synthesis; no network.' };
}

export function organs() {
  const brainModel = findModel(['lfm2.5-2.6b', 'lfm2.5']);
  const audioRuntime = has('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  const whisperAdmitted = WHISPER_MODELS.some((p) => has(p));

  const visionParts = [VISION_CLI, VISION_BACKEND, VISION_MODEL, VISION_MMPROJ].filter((p) => !has(p));
  const vision = visionParts.length === 0
    ? {
        admitted: true,
        model: 'InternVL3-2B-Instruct-Q4_K_M via covert-vision (R1 organ)',
        reason: 'R1_VISION_ORGAN_READY',
        note:
          'Observe-only organ (no click/type/execute/apply/authorize). Per-request Resource Admission is ' +
          'enforced inside covert-vision before inference and cannot be bypassed; refusals surface as NOT_ADMITTED.',
      }
    : {
        admitted: false,
        model: null,
        reason: 'VISION_RUNTIME_INCOMPLETE',
        note: `R1 organ pieces missing: ${visionParts.join(', ')}. Screen capture still works; interpretation is refused.`,
      };

  return {
    brain: brainModel
      ? { admitted: false, model: brainModel, reason: 'NO_BRAIN_SURFACE', note: 'Brain routed via certified Covert Engine post-B5 governed /v1/chat; inference via EngineHost::Chat. Covert Engine Resource Admission remains authoritative for inference runtime resources.' }
      : { admitted: false, model: null, reason: 'NO_BRAIN_MODEL', note: 'No LFM2.5-2.6B GGUF found locally; Cipher still works via deterministic routing.' },
    vision,
    audio: {
      admitted: whisperAdmitted,
      model: whisperAdmitted ? 'whisper-base.en (local)' : null,
      reason: whisperAdmitted ? 'PTT_STT_LOCAL' : 'VOICE_INPUT_BLOCKED',
      note: whisperAdmitted
        ? 'PTT local STT model present; EARS reports the exact local backend at use and refuses honestly if none is runnable. KWS wake-word and continuous conversation are not qualified.'
        : 'VOICE_INPUT_BLOCKED — typed input + local SAPI speech output available; microphone STT/KWS/VAD not yet qualified',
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

import { senses, updateSenses } from './state.mjs';
import { organs } from '../engine/admission.mjs';
import { exec } from '../workstation/v0/proc.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

// EARS. Push-to-talk first: the microphone is NOT permanently hot.
// STT uses ffmpeg's built-in whisper filter (ffmpeg 9.0.2 has --enable-whisper).
// VAD uses whisper's built-in --vad-model (Silero ggml). One process does
// capture → VAD → STT → JSON. No cloud, no secondary model runtime.

export const MODES = ['OFF', 'PUSH_TO_TALK', 'CONVERSATION'];

// The whisper ggml model used for local STT. Prefers base.en (142 MiB disk,
// ~388 MB RAM) per the R3 research recommendation for CPU-only.
const WHISPER_MODEL_CANDIDATES = [
  'C:\\CipherModels\\whisper\\ggml-base.en.bin',
  'C:\\CipherModels\\whisper\\ggml-tiny.en.bin',
  'L:\\models\\whisper\\ggml-base.en.bin',
  'L:\\models\\whisper\\ggml-tiny.en.bin',
];
const VAD_MODEL_CANDIDATES = [
  'C:\\CipherModels\\whisper\\ggml-silero-v6.2.0.bin',
  'L:\\models\\whisper\\ggml-silero-v6.2.0.bin',
];

function findModel(candidates) {
  for (const p of candidates) { try { if (fs.existsSync(p)) return p; } catch { /* */ } }
  return null;
}

export function status() {
  const a = organs().audio;
  const whisperModel = findModel(WHISPER_MODEL_CANDIDATES);
  const vadModel = findModel(VAD_MODEL_CANDIDATES);
  return {
    mode: senses().audio.mode,
    hot: senses().audio.hot,
    stt_available: !!whisperModel,
    vad_available: !!vadModel,
    whisper_model: whisperModel,
    vad_model: vadModel,
    reason: a.reason,
    note: a.note,
  };
}

export function setMode(next) {
  if (!MODES.includes(next)) throw new Error(`audio mode must be one of ${MODES.join(', ')}`);
  updateSenses({ audio: { mode: next, hot: next === 'CONVERSATION' } });
  return status();
}

// Persist the operator-selected capture device (stable identity across boots).
export function setCaptureDevice(name) {
  if (!name) throw new Error('capture device name required');
  updateSenses({ audio: { capture_device: String(name) } });
  return status();
}

function noRuntime(op) {
  const st = status();
  return {
    ok: false, op,
    error: st.whisper_model ? 'STT_PIPELINE_ERROR' : 'WHISPER_MODEL_NOT_FOUND',
    note: st.whisper_model
      ? 'whisper model found but STT pipeline failed; see detail'
      : `VOICE_INPUT_BLOCKED — no whisper model found. Looked in: ${WHISPER_MODEL_CANDIDATES.join(', ')}`,
  };
}

// The whisper filter emits its segments ONLY to the `destination` file (one
// JSON object per line: {"start":..,"end":..,"text":"..."}). Paths inside the
// filtergraph must be forward-slashed and quoted with the drive colon escaped
// (`model='C\:/...'`) or the filtergraph parser rejects them.
function filterPath(p) {
  return `'${String(p).replace(/\\/g, '/').replace(/:/g, '\\:')}'`;
}

function whisperTranscript(outFile) {
  try {
    const raw = fs.readFileSync(outFile, 'utf8');
    const texts = [];
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (!m) continue;
      try { texts.push(JSON.parse(`"${m[1]}"`)); } catch { /* skip malformed line */ }
    }
    return texts.map((t) => t.trim()).filter(Boolean).join(' ').trim();
  } catch { return ''; }
}

function scratchOutFile(tag) {
  return path.join(homePath('scratchpad'), `${tag}-${Date.now()}.json`);
}

// Capture-device discovery (§6: no machine-specific microphone assumption).
// Parses `ffmpeg -list_devices` dshow output; returns {name, default} entries.
export async function listCaptureDevices() {
  const r = await exec('ffmpeg.exe', ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], { timeoutMs: 15000 });
  const devices = [];
  for (const line of String(r.stderr || '').split(/\r?\n/)) {
    if (/\(audio\)\s*$/.test(line)) {
      const m = line.match(/"([^"]+)"/);
      if (!m || devices.some((d) => d.name === m[1])) continue;
      devices.push({ name: m[1], default: devices.length === 0 });
    }
  }
  return { ok: true, devices, exit: r.code };
}

// Push-to-talk: capture from mic → VAD → STT → transcript text.
// Uses ffmpeg's built-in whisper filter in a single process.
export async function listen_once({ duration_s = 10, device } = {}) {
  if (senses().audio.mode === 'OFF') return { ok: false, error: 'AUDIO_OFF' };
  const st = status();
  if (!st.whisper_model) return noRuntime('listen_once');

  const captureDevice = device || senses().audio.capture_device || process.env.CIPHER_MIC_DEVICE;
  if (!captureDevice) {
    return { ok: false, op: 'listen_once', error: 'NO_CAPTURE_DEVICE', detail: 'no capture device selected; call listCaptureDevices() and configure one (senses.audio.capture_device or CIPHER_MIC_DEVICE)' };
  }
  const outFile = scratchOutFile('ptt');
  const vadArg = st.vad_model ? `:vad_model=${filterPath(st.vad_model)}` : '';
  const args = [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'dshow', '-i', `audio=${captureDevice}`,
    '-ar', '16000', '-ac', '1',
    '-af', `whisper=model=${filterPath(st.whisper_model)}:language=en:queue=1:format=json:destination=${filterPath(outFile)}${vadArg}`,
    '-f', 'null', '-',
    '-t', String(Math.max(1, Math.min(60, duration_s))),
  ];

  const r = await exec('ffmpeg.exe', args, { timeoutMs: (duration_s + 15) * 1000 });

  const transcript = whisperTranscript(outFile);

  if (!transcript) {
    return { ok: false, op: 'listen_once', error: 'NO_TRANSCRIPT', detail: r.stderr?.slice(-300) || 'whisper produced no text', exit: r.code };
  }

  return { ok: true, op: 'listen_once', transcript, duration_s, exit: r.code };
}

// Batch transcribe an existing audio file.
export async function transcribe({ filePath } = {}) {
  if (!filePath || !fs.existsSync(filePath)) return { ok: false, op: 'transcribe', error: 'FILE_NOT_FOUND' };
  const st = status();
  if (!st.whisper_model) return noRuntime('transcribe');

  const outFile = scratchOutFile('stt');
  const vadArg = st.vad_model ? `:vad_model=${filterPath(st.vad_model)}` : '';
  const args = [
    '-hide_banner', '-loglevel', 'error',
    '-i', filePath,
    '-af', `whisper=model=${filterPath(st.whisper_model)}:language=en:queue=1:format=json:destination=${filterPath(outFile)}${vadArg}`,
    '-f', 'null', '-',
  ];
  const r = await exec('ffmpeg.exe', args, { timeoutMs: 120000 });
  const transcript = whisperTranscript(outFile);
  if (process.env.CIPHER_AUDIO_DEBUG) {
    let dbg = '';
    try { dbg = fs.readFileSync(outFile, 'utf8').slice(0, 120); } catch (e) { dbg = `READ_ERR ${e.code}`; }
    console.error(`[audio-debug] outFile=${outFile} exists=${fs.existsSync(outFile)} head=${JSON.stringify(dbg)} transcript=${JSON.stringify(transcript)}`);
  }
  if (!transcript) return { ok: false, op: 'transcribe', error: 'NO_TRANSCRIPT', detail: r.stderr?.slice(-300), exit: r.code };
  return { ok: true, op: 'transcribe', transcript, exit: r.code };
}

// Continuous conversation: explicitly enabled, never silent, badge is shown.
export async function conversation_start() {
  if (senses().audio.mode !== 'CONVERSATION') return { ok: false, error: 'NOT_IN_CONVERSATION_MODE' };
  return noRuntime('conversation_start');
}

export async function conversation_stop() {
  updateSenses({ audio: { hot: false, mode: 'PUSH_TO_TALK' } });
  return { ok: true, hot: false };
}

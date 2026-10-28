import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { senses, updateSenses } from './state.mjs';
import { exec } from '../workstation/v0/proc.mjs';
import { homePath } from '../home.mjs';

// EARS. Push-to-talk first: the microphone is NOT permanently hot.
//
// Two local backends can turn speech into text:
//   1. whisper.cpp CLI  — preferred. A standalone CPU binary with no cloud use.
//   2. ffmpeg whisper filter — only when the installed ffmpeg was built with
//      --enable-whisper. Most "essentials" builds are not.
//
// Capture is always local ffmpeg DirectShow -> 16 kHz mono WAV. Nothing leaves
// the machine. The operator explicitly opens the microphone by entering
// PUSH_TO_TALK/CONVERSATION mode and pressing the mic button.

export const MODES = ['OFF', 'PUSH_TO_TALK', 'CONVERSATION'];

const DEFAULT_RECORDING_S = 10;
const MAX_RECORDING_S = 60;

// Prefer a measured, known-good binary over PATH. Env overrides are first so an
// installed edition can point at its own bundled runtime.
function candidates(envName, list) {
  return [process.env[envName], ...list].filter(Boolean);
}

const FFMPEG_CANDIDATES = candidates('CIPHER_FFMPEG', [
  'C:\\CipherModels\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe',
  'C:\\CipherModels\\ffmpeg\\bin\\ffmpeg.exe',
  'ffmpeg.exe',
]);

const WHISPER_CLI_CANDIDATES = candidates('CIPHER_WHISPER_CLI', [
  'C:\\CipherModels\\whisper-cli\\Release\\whisper-cli.exe',
  'C:\\CipherModels\\whisper-cli\\whisper-cli.exe',
  'whisper-cli.exe',
]);

const WHISPER_MODEL_CANDIDATES = candidates('CIPHER_WHISPER_MODEL', [
  'C:\\CipherModels\\whisper\\ggml-base.en.bin',
  'C:\\CipherModels\\whisper\\ggml-tiny.en.bin',
  path.join(homePath('tools', 'whisper'), 'ggml-base.en.bin'),
  path.join(homePath('models', 'whisper'), 'ggml-base.en.bin'),
]);

const VAD_MODEL_CANDIDATES = [
  'C:\\CipherModels\\whisper\\ggml-silero-v6.2.0.bin',
  path.join(homePath('tools', 'whisper'), 'ggml-silero-v6.2.0.bin'),
];

function findExisting(list) {
  for (const p of list) {
    try {
      if (path.isAbsolute(p) ? fs.existsSync(p) : true) return p;
    } catch { /* unreadable candidate */ }
  }
  return null;
}

function ffmpegPath() {
  return findExisting(FFMPEG_CANDIDATES) || 'ffmpeg.exe';
}

function modelPath() {
  return findExisting(WHISPER_MODEL_CANDIDATES);
}

function vadPath() {
  return findExisting(VAD_MODEL_CANDIDATES);
}

// One in-flight capture/transcription. Cancellation kills the live child; the
// UI never has to guess whether the microphone is still open.
let active = null;
// A cancel can arrive while the backend/device is still being resolved, before
// a child exists. Remember it so the pending listen aborts instead of opening
// the microphone afterwards.
let listenPending = false;
let cancelRequested = false;

function killTree(child) {
  if (!child || !child.pid) return;
  try {
    spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } catch {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
}

export function listeningState() {
  if (!active) return { active: false, phase: listenPending ? 'starting' : null };
  return {
    active: true,
    phase: active.sttChild ? 'transcribing' : 'recording',
    device: active.device,
    duration_s: active.duration_s,
    elapsed_ms: Date.now() - active.startedAt,
  };
}

// Cooperative cancel: safe to call even if the job just finished.
export function cancelListening() {
  const job = active;
  if (!job) {
    if (listenPending) {
      cancelRequested = true;
      return { ok: true, op: 'cancel', cancelled: true, phase: 'starting' };
    }
    return { ok: false, error: 'NOT_LISTENING' };
  }
  job.cancelled = true;
  cancelRequested = true;
  killTree(job.sttChild || job.child);
  return { ok: true, op: 'cancel', cancelled: true, phase: job.sttChild ? 'transcribing' : 'recording' };
}

// The ffmpeg build's filter list is probed once and cached. The CLI is
// preferred, so a working whisper-cli avoids this probe entirely.
let filterProbe = null;
async function hasWhisperFilter(ffmpeg) {
  if (!filterProbe) {
    filterProbe = exec(ffmpeg, ['-hide_banner', '-filters'], { timeoutMs: 15000 })
      .then((r) => r.code === 0 && /(^|\s)whisper(\s|$)/m.test(r.stdout))
      .catch(() => false);
  }
  return filterProbe;
}

async function backend() {
  const model = modelPath();
  const cli = findExisting(WHISPER_CLI_CANDIDATES);
  const ffmpeg = ffmpegPath();
  if (cli) return { backend: 'whisper.cpp-cli', cli, ffmpeg, model, filter: null };
  const filter = await hasWhisperFilter(ffmpeg);
  return { backend: filter ? 'ffmpeg-whisper-filter' : null, cli: null, ffmpeg, model, filter };
}

export async function status() {
  const b = await backend();
  const ready = !!(b.model && b.backend);
  return {
    mode: senses().audio.mode,
    hot: senses().audio.hot,
    stt_available: ready,
    stt_backend: b.backend,
    whisper_model: b.model,
    whisper_cli: b.cli,
    ffmpeg: b.ffmpeg,
    whisper_filter: b.filter,
    capture_device: senses().audio.capture_device || null,
    recording: listeningState(),
    reason: ready ? 'PTT_STT_LOCAL' : (b.model ? 'STT_BACKEND_NOT_FOUND' : 'WHISPER_MODEL_NOT_FOUND'),
    note: ready
      ? `PTT local STT ready via ${b.backend}; capture and transcription stay on this machine. Continuous conversation is not implemented.`
      : b.model
        ? 'The whisper model is present but no local STT backend is runnable; EARS will refuse instead of pretending to hear.'
        : 'No local whisper model was found; EARS will refuse instead of pretending to hear.',
    local_only: true,
  };
}

export async function setMode(next) {
  if (!MODES.includes(next)) throw new Error(`audio mode must be one of ${MODES.join(', ')}`);
  updateSenses({ audio: { mode: next, hot: next === 'CONVERSATION' } });
  return status();
}

// Persist the operator-selected capture device (stable identity across boots).
export async function setCaptureDevice(name) {
  if (!name) throw new Error('capture device name required');
  updateSenses({ audio: { capture_device: String(name) } });
  return status();
}

// Capture-device discovery (§6: no machine-specific microphone assumption).
// Parses `ffmpeg -list_devices` dshow output; returns {name, default} entries.
export async function listCaptureDevices() {
  const ffmpeg = ffmpegPath();
  const r = await exec(ffmpeg, ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], { timeoutMs: 15000 });
  const devices = [];
  for (const line of String(r.stderr || '').split(/\r?\n/)) {
    if (/\(audio\)\s*$/.test(line)) {
      const m = line.match(/"([^"]+)"/);
      if (!m || devices.some((d) => d.name === m[1])) continue;
      devices.push({ name: m[1], default: devices.length === 0 });
    }
  }
  if (!devices.length) {
    return {
      ok: false,
      op: 'list_devices',
      error: r.code === 0 ? 'NO_AUDIO_DEVICE' : 'CAPTURE_ENUMERATION_FAILED',
      devices,
      ffmpeg,
      detail: String(r.stderr || '').slice(-300),
    };
  }
  return { ok: true, op: 'list_devices', devices, ffmpeg };
}

async function defaultCaptureDevice() {
  const r = await listCaptureDevices();
  if (!r.ok) return { name: null, ...r };
  // Prefer a real microphone over loopback ("Stereo Mix", "What U Hear").
  const mic = r.devices.find((d) => /microphone/i.test(d.name))
    || r.devices.find((d) => !/stereo mix|what u hear|loopback|wave out/i.test(d.name))
    || r.devices[0];
  return { name: mic?.name || null, devices: r.devices, detail: null };
}

// Bounded process runner with a live child handle for cancellation.
function runChild(file, args, { timeoutMs, onChild } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      resolve({ code: -1, error: 'SPAWN_FAILED', stdout: '', stderr: String(err?.message || err), timedOut: false });
      return;
    }
    if (onChild) onChild(child);
    let stdout = '';
    let stderr = '';
    const cap = 16 * 1024;
    child.stdout?.on('data', (d) => { if (stdout.length < cap) stdout += d.toString(); });
    child.stderr?.on('data', (d) => { if (stderr.length < cap) stderr += d.toString(); });
    let timedOut = false;
    const timer = timeoutMs ? setTimeout(() => { timedOut = true; killTree(child); }, timeoutMs) : null;
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      resolve({ code: -1, error: 'SPAWN_FAILED', stdout, stderr: `${stderr}\n${String(err?.message || err)}`.trim(), timedOut });
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      resolve({ code: typeof code === 'number' ? code : -1, error: null, stdout, stderr, timedOut });
    });
  });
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
    return cleanTranscript(texts.join('\n'));
  } catch { return ''; }
}

// whisper-cli prints one text line per segment on stdout (with -nt), while
// model/loader diagnostics go to stderr. Strip any residual timestamp prefix.
function cleanTranscript(raw) {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\[[^\]]*\]\s*/, '').trim())
    .filter((line) => line && line !== '[BLANK_AUDIO]' && line !== '(silence)')
    .join(' ')
    .trim();
}

function scratchFile(ext) {
  const dir = homePath('scratchpad');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `ears-${Date.now()}.${ext}`);
}

function removeQuiet(p) {
  try { fs.rmSync(p, { force: true }); } catch { /* best effort */ }
}

// A captured 16-bit PCM WAV is inspected for actual level so a failed
// transcription can distinguish "no words" from "the microphone captured
// near-silence". This is a local, bounded read of the file Cipher just wrote.
function wavLevelDb(wav) {
  try {
    const st = fs.statSync(wav);
    if (st.size <= 44) return null;
    const buf = fs.readFileSync(wav);
    let sumSquares = 0;
    let samples = 0;
    let peak = 0;
    for (let i = 44; i + 1 < buf.length; i += 2) {
      const s = buf.readInt16LE(i);
      const v = Math.abs(s);
      sumSquares += s * s;
      samples += 1;
      if (v > peak) peak = v;
    }
    if (!samples) return null;
    const rms = Math.sqrt(sumSquares / samples) || 1;
    return {
      samples,
      peak_amplitude: peak,
      peak_db: Math.round(20 * Math.log10(Math.max(peak, 1) / 32768) * 10) / 10,
      rms_db: Math.round(20 * Math.log10(rms / 32768) * 10) / 10,
      near_silence: peak < 1200,
    };
  } catch {
    return null;
  }
}

async function runStt(wav, b) {
  const started = Date.now();
  if (b.backend === 'whisper.cpp-cli') {
    const threads = Math.max(1, Math.min(8, Number(process.env.CIPHER_STT_THREADS) || Math.min(4, os.cpus()?.length || 4)));
    const r = await runChild(b.cli, [
      '-m', b.model,
      '-f', wav,
      '-l', 'en',
      '-nt', '-np',
      '-t', String(threads),
    ], {
      timeoutMs: 120000,
      onChild: (child) => { if (active) active.sttChild = child; },
    });
    const transcript = cleanTranscript(r.stdout);
    return {
      ok: !!transcript && !r.timedOut,
      transcript,
      backend: b.backend,
      ms: Date.now() - started,
      exit: r.code,
      timed_out: r.timedOut,
      detail: transcript ? null : String(r.stderr || '').slice(-400) || 'whisper.cpp produced no text',
    };
  }

  // ffmpeg filter fallback.
  const outFile = scratchFile('json');
  const vad = vadPath() ? `:vad_model=${filterPath(vadPath())}` : '';
  const r = await runChild(b.ffmpeg, [
    '-hide_banner', '-loglevel', 'error',
    '-i', wav,
    '-af', `whisper=model=${filterPath(b.model)}:language=en:queue=1:format=json:destination=${filterPath(outFile)}${vad}`,
    '-f', 'null', '-',
  ], {
    timeoutMs: 120000,
    onChild: (child) => { if (active) active.sttChild = child; },
  });
  const transcript = whisperTranscript(outFile);
  removeQuiet(outFile);
  return {
    ok: !!transcript && !r.timedOut,
    transcript,
    backend: b.backend,
    ms: Date.now() - started,
    exit: r.code,
    timed_out: r.timedOut,
    detail: transcript ? null : String(r.stderr || '').slice(-400) || 'whisper filter produced no text',
  };
}

async function captureToWav({ device, duration_s, outFile }) {
  const started = Date.now();
  let child = null;
  const result = await runChild(ffmpegPath(), [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'dshow', '-i', `audio=${device}`,
    '-t', String(duration_s),
    '-ar', '16000', '-ac', '1',
    outFile,
  ], {
    timeoutMs: (duration_s + 12) * 1000,
    onChild: (c) => {
      child = c;
      active = { child, sttChild: null, cancelled: false, startedAt: started, device, duration_s };
    },
  });
  return { ...result, ms: Date.now() - started, child };
}

// Push-to-talk: capture from mic -> local STT -> transcript text.
export async function listen_once({ duration_s = DEFAULT_RECORDING_S, device } = {}) {
  if (senses().audio.mode === 'OFF') return { ok: false, op: 'listen_once', error: 'AUDIO_OFF', detail: 'microphone is OFF; set audio mode to PUSH_TO_TALK first' };
  if (active) return { ok: false, op: 'listen_once', error: 'ALREADY_LISTENING', recording: listeningState() };

  listenPending = true;
  cancelRequested = false;
  let wav = null;
  try {
    const cancelled = () => ({ ok: false, op: 'listen_once', error: 'CANCELLED', local_only: true });

    const b = await backend();
    if (cancelRequested) return cancelled();
    if (!b.model) {
      return {
        ok: false, op: 'listen_once', error: 'WHISPER_MODEL_NOT_FOUND',
        detail: `no local whisper model found. Looked in: ${WHISPER_MODEL_CANDIDATES.join(', ')}`,
        local_only: true,
      };
    }
    if (!b.backend) {
      return {
        ok: false, op: 'listen_once', error: 'STT_BACKEND_NOT_FOUND',
        detail: 'no local STT backend: whisper-cli is absent and this ffmpeg has no whisper filter',
        whisper_model: b.model, ffmpeg: b.ffmpeg, local_only: true,
      };
    }

    const seconds = Math.max(1, Math.min(MAX_RECORDING_S, Number(duration_s) || DEFAULT_RECORDING_S));
    let selected = device || senses().audio.capture_device || process.env.CIPHER_MIC_DEVICE;
    const deviceSource = selected ? 'configured' : 'auto';
    if (!selected) {
      const auto = await defaultCaptureDevice();
      if (cancelRequested) return cancelled();
      if (!auto.name) {
        return {
          ok: false, op: 'listen_once', error: auto.error || 'NO_CAPTURE_DEVICE',
          detail: auto.detail || 'no capture device selected and none could be enumerated',
          devices: auto.devices || [],
          local_only: true,
        };
      }
      selected = auto.name;
    }

    wav = scratchFile('wav');
    if (cancelRequested) return cancelled();
    const captured = await captureToWav({ device: selected, duration_s: seconds, outFile: wav });
    if (cancelRequested || active?.cancelled) return cancelled();
    if (captured.timedOut) {
      return { ok: false, op: 'listen_once', error: 'CAPTURE_TIMEOUT', detail: 'microphone capture did not stop in time', device: selected, local_only: true };
    }
    let size = 0;
    try { size = fs.statSync(wav).size; } catch { /* missing capture */ }
    if (captured.code !== 0 || size <= 44) {
      return {
        ok: false, op: 'listen_once', error: 'CAPTURE_FAILED',
        detail: String(captured.stderr || '').slice(-400) || 'ffmpeg produced no audio',
        device: selected, exit: captured.code, local_only: true,
      };
    }

    const stt = await runStt(wav, b);
    if (cancelRequested || active?.cancelled) return cancelled();
    if (!stt.ok) {
      const level = wavLevelDb(wav);
      return {
        ok: false, op: 'listen_once', error: stt.timed_out ? 'STT_TIMEOUT' : 'NO_TRANSCRIPT',
        detail: stt.detail, device: selected, backend: stt.backend, stt_ms: stt.ms,
        audio_level: level, local_only: true,
      };
    }
    const level = wavLevelDb(wav);
    return {
      ok: true, op: 'listen_once', transcript: stt.transcript,
      device: selected, device_source: deviceSource,
      duration_s: seconds, capture_ms: captured.ms, stt_ms: stt.ms,
      backend: stt.backend, whisper_model: b.model, audio_level: level, local_only: true,
    };
  } finally {
    listenPending = false;
    active = null;
    if (wav) removeQuiet(wav);
  }
}

// Batch transcribe an existing audio file (acceptance/evidence path).
export async function transcribe({ filePath } = {}) {
  if (!filePath || !fs.existsSync(filePath)) return { ok: false, op: 'transcribe', error: 'FILE_NOT_FOUND' };
  const b = await backend();
  if (!b.model) return { ok: false, op: 'transcribe', error: 'WHISPER_MODEL_NOT_FOUND', local_only: true };
  if (!b.backend) return { ok: false, op: 'transcribe', error: 'STT_BACKEND_NOT_FOUND', local_only: true };
  const stt = await runStt(filePath, b);
  if (!stt.ok) return { ok: false, op: 'transcribe', error: stt.timed_out ? 'STT_TIMEOUT' : 'NO_TRANSCRIPT', detail: stt.detail, backend: stt.backend, local_only: true };
  return { ok: true, op: 'transcribe', transcript: stt.transcript, backend: stt.backend, stt_ms: stt.ms, whisper_model: b.model, local_only: true };
}

// Continuous conversation remains explicitly unimplemented rather than
// pretending a hot microphone exists. Push-to-talk is the accepted path.
export async function conversation_start() {
  if (senses().audio.mode !== 'CONVERSATION') return { ok: false, error: 'NOT_IN_CONVERSATION_MODE' };
  return {
    ok: false,
    error: 'CONVERSATION_NOT_IMPLEMENTED',
    note: 'continuous listening is not implemented; use push-to-talk so the microphone is only open on explicit request',
  };
}

export async function conversation_stop() {
  updateSenses({ audio: { hot: false, mode: 'PUSH_TO_TALK' } });
  return { ok: true, hot: false };
}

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

// ---- measured runnability --------------------------------------------------
//
// PRESENCE IS NOT READINESS. Measured 2026-12-08: the only whisper model on
// this machine is present, is the right size and carries a valid header, and
// still cannot be loaded by whisper.cpp 1.9.5 - the loader reads the hparams,
// the vocabulary and 99 languages, then fails on "unknown tensor '' in model
// file". EARS reported stt_available from the file's presence alone, so a
// voice turn could be admitted that cannot transcribe.
//
// The probe runs the real backend once on a silent WAV and classifies the
// answer. It opens no microphone, writes one small file, and is cached.
let sttProbeCache = null;

const LOAD_FAILURE = /failed to initialize whisper context|failed to load model|invalid model data|unknown tensor/i;

function writeSilentWav(file, seconds = 0.1) {
  const sampleRate = 16000;
  const samples = Math.max(1, Math.round(sampleRate * seconds));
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
  fs.writeFileSync(file, Buffer.concat([header, data]));
}

export async function probeStt({ force = false } = {}) {
  const ttl = Number(process.env.CIPHER_STT_PROBE_TTL_MS) || 600000;
  if (!force && sttProbeCache && Date.now() - sttProbeCache.at < ttl) return sttProbeCache.result;
  const started = Date.now();
  const b = await backend();
  let result;
  if (!b.model) {
    result = { ok: false, error: 'WHISPER_MODEL_NOT_FOUND', detail: 'no local whisper model was found', backend: b.backend, model: b.model };
  } else if (!b.backend) {
    result = { ok: false, error: 'STT_BACKEND_NOT_FOUND', detail: 'no local STT backend: whisper-cli is absent and this ffmpeg has no whisper filter', backend: null, model: b.model };
  } else if (b.backend !== 'whisper.cpp-cli') {
    result = { ok: null, error: 'STT_PROBE_UNSUPPORTED', detail: 'the runnability probe covers the whisper.cpp CLI only; this backend was not probed', backend: b.backend, model: b.model };
  } else {
    const wav = scratchFile('wav');
    try {
      writeSilentWav(wav);
      const r = await runChild(b.cli, ['-m', b.model, '-f', wav, '-l', 'en', '-nt', '-np', '-t', '1'], { timeoutMs: 60000 });
      const text = String(r.stdout || '') + String(r.stderr || '');
      const loadFailed = LOAD_FAILURE.test(text);
      const blank = /\[BLANK_AUDIO\]|\(silence\)/i.test(text);
      const ok = !loadFailed && (r.code === 0 || blank);
      result = {
        ok,
        error: ok ? null : (loadFailed ? 'STT_MODEL_NOT_LOADABLE' : 'STT_PROBE_FAILED'),
        detail: ok ? null : String(r.stderr || r.stdout || '').slice(-400),
        backend: b.backend,
        model: b.model,
        exit: r.code,
        ms: Date.now() - started,
      };
    } catch (err) {
      result = { ok: false, error: 'STT_PROBE_FAILED', detail: String(err && err.message ? err.message : err), backend: b.backend, model: b.model };
    } finally {
      removeQuiet(wav);
    }
  }
  result.probed_at = new Date().toISOString();
  sttProbeCache = { at: Date.now(), result };
  return result;
}

export async function status() {
  const b = await backend();
  const ready = !!(b.model && b.backend);
  // A measured failure is reported as a failure; an unprobed backend is said
  // to be unprobed. Neither is ever reported as ready.
  const probe = ready ? await probeStt() : null;
  const runnable = probe ? probe.ok : false;
  const reason = !ready
    ? (b.model ? 'STT_BACKEND_NOT_FOUND' : 'WHISPER_MODEL_NOT_FOUND')
    : (runnable === true ? 'PTT_STT_LOCAL' : (runnable === false ? 'STT_NOT_RUNNABLE' : 'STT_NOT_PROBED'));
  const note = !ready
    ? (b.model
        ? 'The whisper model is present but no local STT backend is runnable; EARS will refuse instead of pretending to hear.'
        : 'No local whisper model was found; EARS will refuse instead of pretending to hear.')
    : (runnable === true
        ? 'PTT local STT ready via ' + b.backend + '; capture and transcription stay on this machine. Continuous conversation is not implemented.'
        : (runnable === false
            ? 'The local STT backend is present but cannot run: ' + (probe.error || 'unknown') + '. ' + (probe.detail || '')
            : 'The local STT backend was not probed; EARS will refuse at use if it cannot run.'));
  return {
    mode: senses().audio.mode,
    hot: senses().audio.hot,
    stt_available: ready,
    stt_runnable: runnable,
    stt_probe: probe,
    stt_backend: b.backend,
    whisper_model: b.model,
    whisper_cli: b.cli,
    ffmpeg: b.ffmpeg,
    whisper_filter: b.filter,
    capture_device: senses().audio.capture_device || null,
    recording: listeningState(),
    reason,
    note,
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
  const dir = homePath('captures');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `ears-${Date.now()}.${ext}`);
}

function removeQuiet(p) {
  try { fs.rmSync(p, { force: true }); } catch { /* best effort */ }
}

// A captured 16-bit PCM WAV is inspected for actual level so a failed
// transcription can distinguish "no words" from "the microphone captured
// near-silence". This is a local, bounded read of the file Cipher just wrote.
export function wavLevelDb(wav) {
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

async function captureToWav({ device, duration_s, outFile, keepActive = false }) {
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
  // THE CAPTURE IS OVER: the module's recording state must say so. Before this
  // line a wake window left active set forever, so listeningState() reported
  // audio_flowing: true long after LIVE was off and the microphone was closed.
  // keepActive is for listen_once only: it re-uses active through STT so a
  // cancel can still kill the STT child, and its finally block clears it.
  if (!keepActive && active && active.child === child) active = null;
  return { ...result, ms: Date.now() - started, child };
}

// A WINDOW FROM A FILE, not from the microphone. This is the wake listener's
// measurement seam: the capture boundary can be pointed at a WAV file so the
// wake path can be proven without a microphone. The file is COPIED, because the
// listener deletes every window it captures and the source must survive.
export async function captureFromFile(source, { duration_s = 2 } = {}) {
  try {
    if (!source || !fs.existsSync(source)) {
      return { ok: false, error: 'AUDIO_FILE_NOT_FOUND', detail: String(source || '') };
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-wake-file-'));
    const outFile = path.join(dir, 'window-' + Date.now() + '.wav');
    fs.copyFileSync(source, outFile);
    return { ok: true, file: outFile, dir, ms: 0, device: null, duration_s, source: 'file' };
  } catch (error) {
    return { ok: false, error: 'AUDIO_FILE_COPY_FAILED', detail: String(error && error.message ? error.message : error) };
  }
}

// A WINDOW FOR THE WAKE LISTENER. The listener needs the CAPTURED AUDIO, not
// a transcript, because the keyword spotter must run on the same bytes the
// microphone produced. This is the raw capture only: no transcription, and the
// caller owns the file it is handed.
export async function captureWindow({ duration_s = 2, device } = {}) {
  // THE DEVICE IS RESOLVED THE SAME WAY THE PRODUCT RESOLVES IT. A capture
  // that names a null device is not a capture; it is a failure that looks like
  // a microphone.
  let selected = device || senses().audio.capture_device || process.env.CIPHER_MIC_DEVICE || null;
  if (!selected) {
    const auto = await defaultCaptureDevice();
    selected = auto.name || null;
  }
  if (!selected) {
    return { ok: false, error: 'NO_CAPTURE_DEVICE', detail: 'no capture device is configured and none was discovered' };
  }
  if (senses().audio.mode === 'OFF') {
    return { ok: false, error: 'AUDIO_OFF', detail: 'microphone is OFF; set audio mode to PUSH_TO_TALK first' };
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-wake-window-'));
  const outFile = path.join(dir, 'window-' + Date.now() + '.wav');
  const started = Date.now();
  const result = await captureToWav({ device: selected, duration_s, outFile });
  if (result.code !== 0) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    return { ok: false, error: 'CAPTURE_FAILED', detail: String(result.stderr || '').slice(-200) };
  }
  return { ok: true, file: outFile, dir, ms: Date.now() - started, device: selected, duration_s };
}

// AN UTTERANCE FOR THE FOLLOW-ON QUESTION. The wake window stays short, but
// the question after it need not be clipped to a fixed number of seconds.
// ffmpeg reports silence boundaries; 'q' closes the WAV cleanly after a pause.
// Initial silence is not an end-of-speech event, and a natural short pause does
// not end the capture. The maximum is bounded and every path closes the child.
export async function captureUtterance({ max_s = 8, silence_ms = 900, noise_db = -40, device, sourceFile = null } = {}) {
  if (sourceFile && !fs.existsSync(sourceFile)) return { ok: false, error: 'AUDIO_FILE_NOT_FOUND', detail: String(sourceFile) };
  let selected = device || senses().audio.capture_device || process.env.CIPHER_MIC_DEVICE || null;
  if (!sourceFile) {
    if (senses().audio.mode === 'OFF') return { ok: false, error: 'AUDIO_OFF', detail: 'microphone is OFF; set audio mode to PUSH_TO_TALK first' };
    if (!selected) {
      const auto = await defaultCaptureDevice();
      if (!auto.name) return { ok: false, error: 'NO_AUDIO_DEVICE', detail: auto.error || 'no capture device was found' };
      selected = auto.name;
    }
  }
  const maxSeconds = Math.max(1, Math.min(60, Number(max_s) || 8));
  const silenceSeconds = Math.max(0.1, Math.min(5, Number(silence_ms) / 1000 || 0.9));
  const noise = Math.max(-80, Math.min(0, Number(noise_db) || -40));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-utterance-'));
  const outFile = path.join(dir, 'utterance-' + Date.now() + '.wav');
  const args = ['-hide_banner', '-loglevel', 'info', '-y'];
  // FILE INPUT RUNS AT REAL TIME for the same stop semantics as the
  // microphone. Without -re ffmpeg finishes the file before 'q' can arrive.
  if (sourceFile) args.push('-re', '-i', sourceFile);
  else args.push('-f', 'dshow', '-i', 'audio=' + selected);
  args.push('-af', 'silencedetect=noise=' + noise + 'dB:d=' + silenceSeconds, '-t', String(maxSeconds), '-ar', '16000', '-ac', '1', outFile);
  const started = Date.now();
  const child = spawn(ffmpegPath(), args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  active = { child, sttChild: null, cancelled: false, startedAt: started, device: selected, duration_s: maxSeconds };
  return new Promise((resolve) => {
    let stderr = '';
    let heardSpeech = true;
    let stoppedBy = 'source_end';
    let quitSent = false;
    let settled = false;
    let quitTimer = null;
    const watchdog = setTimeout(() => { stoppedBy = 'watchdog_timeout'; killTree(child); }, (maxSeconds + 15) * 1000);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      if (quitTimer) clearTimeout(quitTimer);
      if (active?.child === child) active = null;
      resolve(result);
    };
    child.stdout.on('data', () => {});
    child.stdin.on('error', () => {});
    child.stderr.on('data', (chunk) => {
      const text = String(chunk || '');
      stderr = (stderr + text).slice(-4000);
      for (const match of text.matchAll(/silence_(start|end):\s*([0-9.]+)/g)) {
        const kind = match[1];
        const at = Number(match[2]);
        if (kind === 'end') { heardSpeech = true; continue; }
        // silence_start: 0 is INITIAL silence. A later start after speech is
        // the point at which the trailing pause has lasted long enough.
        if (at === 0) { heardSpeech = false; continue; }
        if (heardSpeech && !quitSent) {
          stoppedBy = 'silence';
          quitSent = true;
          try { child.stdin.write('q\n'); } catch { /* already closing */ }
          quitTimer = setTimeout(() => killTree(child), 3000);
        }
      }
    });
    child.on('error', (error) => finish({ ok: false, error: 'CAPTURE_SPAWN_FAILED', detail: String(error && error.message ? error.message : error), file: outFile, dir }));
    child.on('close', (code) => {
      let size = 0;
      try { size = fs.statSync(outFile).size; } catch { /* missing output */ }
      if (code !== 0 || size <= 44) {
        return finish({ ok: false, error: 'CAPTURE_FAILED', detail: String(stderr || '').slice(-400) || ('ffmpeg exit ' + code), exit: code, file: outFile, dir });
      }
      const actualSeconds = Math.max(0, (size - 44) / 2 / 16000);
      if (stoppedBy === 'source_end' && actualSeconds >= maxSeconds - 0.05) stoppedBy = 'max_duration';
      finish({
        ok: true,
        file: outFile,
        dir,
        ms: Date.now() - started,
        duration_s: actualSeconds,
        device: selected,
        source: sourceFile ? 'file' : 'microphone',
        vad: {
          stopped_by: stoppedBy,
          silence_ms: Math.round(silenceSeconds * 1000),
          noise_db: noise,
          max_s: maxSeconds,
          speech_seen: heardSpeech,
          initial_silence_rule: 'silence_start: 0 is not end-of-speech',
        },
      });
    });
  });
}

// Push-to-talk: capture from mic -> local STT -> transcript text.
export async function listen_once({ duration_s = DEFAULT_RECORDING_S, device } = {}) {
  if (senses().audio.mode === 'OFF') return { ok: false, op: 'listen_once', error: 'AUDIO_OFF', detail: 'microphone is OFF; set audio mode to PUSH_TO_TALK first' };
  if (active) return { ok: false, op: 'listen_once', error: 'ALREADY_LISTENING', recording: listeningState() };

  // A MEASURED FAILURE REFUSES BEFORE THE MICROPHONE OPENS. The operator is
  // never recorded into a turn that cannot be transcribed.
  const probe = await probeStt();
  if (probe.ok === false) {
    return { ok: false, op: 'listen_once', error: probe.error, detail: probe.detail, local_only: true, probe };
  }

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
    const captured = await captureToWav({ device: selected, duration_s: seconds, outFile: wav, keepActive: true });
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
  const probe = await probeStt();
  if (probe.ok === false) return { ok: false, op: 'transcribe', error: probe.error, detail: probe.detail, local_only: true, probe };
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

// THE WAKE-WORD RUNTIME.
//
// The voice loop detects a wake-word runtime by requiring an npm module that
// this platform does not have and does not want: the product declares NO
// dependencies, and its other runtimes (whisper.cpp, Piper, ffmpeg) are
// standalone binaries under the model store, probed by RUNNING them.
//
// This module does the same for sherpa-onnx keyword spotting: a binary, a
// model and a keyword list under the model store, probed by running the real
// engine.
//
// PRESENCE IS NOT READINESS. The probe runs the actual keyword spotter on a
// short SILENT waveform and requires it to finish cleanly with no detection.
// That proves three things at once: the binary runs, the encoder and decoder
// LOAD, and the keyword list parses. A file that exists but cannot load is
// reported as unavailable with the runtime own reason, exactly as the
// speech-to-text probe does.
//
// IT OPENS NO MICROPHONE. The probe writes one small silent file and reads
// it back; the microphone belongs to the capture path alone.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exec } from '../workstation/v0/proc.mjs';
import { homePath } from '../home.mjs';

export const KWS_RUNTIME_SCHEMA = 'cipher-voice-kws-runtime/1';

// THE RUNTIME IS FOUND WHERE IT IS. The model store convention is C:/CipherModels,
// and that is where the whisper and Piper runtimes live. But C: is a small
// volume on this machine (1.55 GB free when measured), and the wake-word
// runtime and its model are a larger install, so the store is searched on BOTH
// drives and the first root that actually holds the binary wins. The product
// then reports the path it used, so nobody has to guess which one is live.
const DEFAULT_ROOTS = ['C:/CipherModels/sherpa', 'E:/CipherModels/sherpa'];
const RUNTIME_DIR = 'sherpa-onnx-v2.0.4-win-x64-shared-MD-Release-no-tts';
const MODEL_DIR = 'kws-model/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20';
const BIN_NAME = 'sherpa-onnx-keyword-spotter.exe';
const VERSION_NAME = 'sherpa-onnx-version.exe';

function firstExisting(candidates) {
  for (const candidate of candidates) {
    try { if (candidate && fs.existsSync(candidate)) return candidate; } catch { /* unreadable */ }
  }
  return null;
}

/**
 * Every path the runtime needs, resolved from the model store with the same
 * environment-override convention the other runtimes use.
 */
export function kwsPaths() {
  const override = process.env.CIPHER_KWS_ROOT;
  const roots = override ? [override] : DEFAULT_ROOTS;
  // The first root that actually holds the runtime binary is the live one.
  const root = roots.find((candidate) => {
    try { return fs.existsSync(path.join(candidate, RUNTIME_DIR, 'bin', BIN_NAME)); } catch { return false; }
  }) || roots[0];
  const bin = process.env.CIPHER_KWS_BIN
    || path.join(root, RUNTIME_DIR, 'bin', BIN_NAME);
  const versionBin = process.env.CIPHER_KWS_VERSION_BIN
    || path.join(root, RUNTIME_DIR, 'bin', VERSION_NAME);
  const modelDir = process.env.CIPHER_KWS_MODEL_DIR
    || path.join(root, MODEL_DIR);
  const keywords = process.env.CIPHER_KWS_KEYWORDS
    || path.join(root, 'keywords-cipher.txt');
  let encoder = null;
  let decoder = null;
  let joiner = null;
  let tokens = null;
  try {
    const files = fs.readdirSync(modelDir);
    const pick = (re) => files.filter((f) => re.test(f)).sort()[0] || null;
    encoder = pick(/^encoder-.*chunk-16-left-64\.onnx$/);
    decoder = pick(/^decoder-.*chunk-16-left-64\.onnx$/);
    joiner = pick(/^joiner-.*chunk-16-left-64\.onnx$/);
  } catch { /* the model directory is missing or unreadable */ }
  return {
    root,
    searched_roots: roots,
    bin,
    versionBin,
    modelDir,
    keywords,
    encoder: encoder ? path.join(modelDir, encoder) : null,
    decoder: decoder ? path.join(modelDir, decoder) : null,
    joiner: joiner ? path.join(modelDir, joiner) : null,
    tokens: fs.existsSync(path.join(modelDir, 'tokens.txt')) ? path.join(modelDir, 'tokens.txt') : null,
  };
}

/** What is missing, named. The reason never guesses. */
export function kwsMissing(p = kwsPaths()) {
  const missing = [];
  if (!fs.existsSync(p.bin)) missing.push('the sherpa-onnx keyword-spotter binary');
  if (!p.encoder) missing.push('the keyword-spotter encoder model');
  if (!p.decoder) missing.push('the keyword-spotter decoder model');
  if (!p.joiner) missing.push('the keyword-spotter joiner model');
  if (!p.tokens) missing.push('the keyword-spotter tokens file');
  if (!fs.existsSync(p.keywords)) missing.push('the wake-word keyword list');
  return missing;
}

/** A short SILENT 16 kHz mono WAV. It is written, read, and never a recording. */
function silentWav(file) {
  const sampleRate = 16000;
  const samples = Math.round(sampleRate * 0.25);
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
  return file;
}

function scratchFile(ext) {
  const dir = homePath('scratchpad');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'kws-probe-' + Date.now() + '.' + ext);
}

let probeCache = null;

/**
 * Run the real keyword spotter once and report whether the runtime can load
 * the model. Cached, because the answer changes only when the store changes.
 */
export async function probeKws({ force = false } = {}) {
  const ttl = Number(process.env.CIPHER_KWS_PROBE_TTL_MS) || 600000;
  if (!force && probeCache && Date.now() - probeCache.at < ttl) return probeCache.result;
  const p = kwsPaths();
  const missing = kwsMissing(p);
  if (missing.length) {
    const result = { available: false, reason: 'MISSING: ' + missing.join('; '), missing, probed_at: new Date().toISOString() };
    probeCache = { at: Date.now(), result };
    return result;
  }
  const wav = scratchFile('wav');
  let result;
  try {
    silentWav(wav);
    const r = await exec(p.bin, [
      '--tokens=' + p.tokens,
      '--encoder=' + p.encoder,
      '--decoder=' + p.decoder,
      '--joiner=' + p.joiner,
      '--keywords-file=' + p.keywords,
      '--num-threads=2',
      '--provider=cpu',
      wav,
    ], { timeoutMs: 60000 });
    const out = String(r.stdout || '');
    const err = String(r.stderr || '');
    // A detection on SILENCE would mean the engine is firing on nothing, which is
    // a false-positive factory and must not be reported as a working runtime.
    const detected = /"keyword"\s*:/.test(out);
    if (r.code !== 0) {
      result = {
        available: false,
        reason: 'RUNTIME_FAILED: ' + (err.trim() || out.trim() || ('exit ' + r.code)).slice(-300),
        missing: [], exit_code: r.code, probed_at: new Date().toISOString(),
      };
    } else if (detected) {
      result = {
        available: false,
        reason: 'FALSE_POSITIVE_ON_SILENCE: the engine fired a keyword on a silent waveform',
        missing: [], exit_code: r.code, probed_at: new Date().toISOString(),
      };
    } else {
      let version = null;
      try {
        const v = await exec(p.versionBin, [], { timeoutMs: 15000 });
        const line = String(v.stdout || '').split(/\r?\n/).find((l) => /version/i.test(l));
        version = line ? line.trim() : null;
      } catch { /* the version binary is optional */ }
      result = {
        available: true,
        reason: null,
        missing: [],
        exit_code: r.code,
        version,
        keyword_list: p.keywords,
        probed_at: new Date().toISOString(),
      };
    }
  } catch (error) {
    result = {
      available: false,
      reason: 'RUNTIME_FAILED: ' + String(error && error.message ? error.message : error).slice(-300),
      missing: [], probed_at: new Date().toISOString(),
    };
  } finally {
    try { fs.rmSync(wav, { force: true }); } catch { /* best effort */ }
  }
  probeCache = { at: Date.now(), result };
  return result;
}

/**
 * The last measured verdict, or null when nothing has been measured yet.
 *
 * A synchronous caller can read this so that no part of the product has to
 * CARRY A HARDCODED CLAIM about the wake-word runtime. The engine admission
 * layer reads it to say what was measured, and it says so plainly when
 * nothing has been measured yet.
 */
export function kwsLastKnown() {
  return probeCache ? probeCache.result : null;
}

/**
 * Look for the wake word in an audio file. Returns the detections the engine
 * reported, with their timestamps. This is the call a live listener makes.
 */
export async function detectKeyword(audioFile, { timeoutMs = 60000 } = {}) {
  const p = kwsPaths();
  const missing = kwsMissing(p);
  if (missing.length) return { ok: false, error: 'KWS_RUNTIME_MISSING', missing, detections: [] };
  if (!audioFile || !fs.existsSync(audioFile)) {
    return { ok: false, error: 'AUDIO_FILE_NOT_FOUND', detections: [] };
  }
  const r = await exec(p.bin, [
    '--tokens=' + p.tokens,
    '--encoder=' + p.encoder,
    '--decoder=' + p.decoder,
    '--joiner=' + p.joiner,
    '--keywords-file=' + p.keywords,
    '--num-threads=2',
    '--provider=cpu',
    audioFile,
  ], { timeoutMs });
  const out = String(r.stdout || '');
  const detections = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/\{.*\}/);
    if (!m) continue;
    try {
      const parsed = JSON.parse(m[0]);
      if (parsed && parsed.keyword) detections.push(parsed);
    } catch { /* not a detection line */ }
  }
  return {
    ok: r.code === 0,
    error: r.code === 0 ? null : ('KWS_RUNTIME_FAILED: ' + String(r.stderr || '').slice(-300)),
    detections,
    keyword: detections.length ? detections[0].keyword : null,
  };
}

/** The health view the face and the receipt can show. */
export async function kwsHealth() {
  const p = kwsPaths();
  const probe = await probeKws();
  return {
    schema: KWS_RUNTIME_SCHEMA,
    available: probe.available,
    reason: probe.reason,
    version: probe.version ?? null,
    keyword_list: p.keywords,
    model_dir: p.modelDir,
    binary: p.bin,
    local_only: true,
    opens_microphone: false,
    probed_at: probe.probed_at,
  };
}

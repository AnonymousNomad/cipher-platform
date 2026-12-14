import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { senses, updateSenses } from './state.mjs';
import { bus } from '../events.mjs';
import { tts } from '../engine/admission.mjs';
import { exec } from '../workstation/v0/proc.mjs';
import fs from 'node:fs';
import { homePath } from '../home.mjs';

const PS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');
const SCRIPT = path.join(PS, 'speak.ps1');

let current = null; // { child, text, started, backend }

// Backend policy (addendum §7): primary local neural TTS (piper) ->
// SAPI emergency fallback. No cloud. Health is probed from disk
// (executable + model), never assumed.
const PIPER_DIR = process.env.CIPHER_TTS_PIPER || 'C:/CipherModels/tts/piper';
const PIPER_MODEL = process.env.CIPHER_TTS_PIPER_MODEL || 'en_US-amy-medium.onnx';

function piperHealth() {
  const exe = path.join(PIPER_DIR, 'piper.exe');
  const model = path.join(PIPER_DIR, PIPER_MODEL);
  return {
    available: fs.existsSync(exe) && fs.existsSync(model),
    exe_present: fs.existsSync(exe),
    model_present: fs.existsSync(model),
    dir: PIPER_DIR,
    model: PIPER_MODEL,
  };
}

export function ttsBackendStatus() {
  const piper = piperHealth();
  return {
    ok: true,
    policy: 'piper-neural -> windows-sapi (emergency fallback)',
    primary: { backend: 'piper-neural', ...piper, license: 'MIT (piper); voice MIT (rhasspy/piper-voices)' },
    fallback: { backend: 'windows-sapi', always_present: true },
    last: lastSpeak,
  };
}

let lastSpeak = null;

export function available() {
  return tts();
}

export function profile() {
  return senses().voice;
}

export function setProfile(patch = {}) {
  const allowed = ['voice_profile', 'speech_rate', 'expressiveness', 'volume', 'muted'];
  const clean = {};
  for (const k of allowed) if (k in patch) clean[k] = patch[k];
  return updateSenses({ voice: clean }).voice;
}

export function isSpeaking() {
  return !!current;
}

// Speak text aloud. Backend policy: piper neural (offline, primary) ->
// windows-sapi emergency fallback, reported truthfully. One utterance at a
// time. Piper's Windows build writes output only relative to its own cwd.
async function piperSynthesize(text, rate, outName) {
  // length_scale <1 = faster, >1 = slower; speech_rate 0 -> 1.0
  const ls = Math.max(0.5, Math.min(2, 1 - (rate || 0) * 0.15));
  const t0 = Date.now();
  const args = ['--model', PIPER_MODEL, '--length_scale', String(ls), '--output_file', outName];
  const r = await exec(path.join(PIPER_DIR, 'piper.exe'), args, {
    timeoutMs: 30000, input: String(text) + '\n', cwd: PIPER_DIR,
  });
  const synthesis_ms = Date.now() - t0;
  const outWav = path.join(PIPER_DIR, outName);
  if (r.code !== 0 || !fs.existsSync(outWav) || fs.statSync(outWav).size < 1000) {
    return { ok: false, synthesis_ms, detail: (r.stderr || '').slice(-200) || 'no wav produced' };
  }
  return { ok: true, synthesis_ms, outWav };
}

export function speak(text, opts = {}) {
  const v = { ...senses().voice, ...opts };
  if (v.muted) return { ok: false, error: 'MUTED' };
  if (!text) return { ok: false, error: 'EMPTY' };
  stop();

  // Primary: piper neural voice (offline). Fallback: SAPI (existing path),
  // reported truthfully as fallback — never disguised as the primary.
  if (piperHealth().available) {
    return (async () => {
      const outName = `tts-${Date.now()}.wav`;
      try {
        const synth = await piperSynthesize(text, v.speech_rate ?? 0, outName);
        if (synth.ok) {
          const play = spawn(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command',
              `(New-Object Media.SoundPlayer '${synth.outWav}').PlaySync()`],
            { windowsHide: true },
          );
          const started = Date.now();
          current = { child: play, text: String(text), started, backend: 'piper-neural' };
          lastSpeak = { backend: 'piper-neural', synthesis_ms: synth.synthesis_ms, first_audio_ms: synth.synthesis_ms, ts: new Date().toISOString() };
          bus.publish({ type: 'voice', speaking: true, text: String(text), backend: 'piper-neural' });
          bus.state('speaking');
          play.on('exit', () => {
            try { fs.unlinkSync(synth.outWav); } catch { /* transient file */ }
            if (current && current.child === play) {
              const ms = Date.now() - started;
              current = null;
              bus.publish({ type: 'voice', speaking: false, duration_ms: ms, backend: 'piper-neural' });
              bus.state('idle');
            }
          });
          play.on('error', () => {
            if (current && current.child === play) current = null;
          });
          return { ok: true, speaking: true, backend: 'piper-neural', fallback: false, synthesis_ms: synth.synthesis_ms };
        }
        lastSpeak = { backend: 'windows-sapi', fallback: true, reason: 'piper-synth-failed: ' + synth.detail, ts: new Date().toISOString() };
      } catch (e) {
        lastSpeak = { backend: 'windows-sapi', fallback: true, reason: 'piper-error: ' + String(e?.message || e), ts: new Date().toISOString() };
      }
      return sapiSpeak(text, v);
    })();
  }
  lastSpeak = { backend: 'windows-sapi', fallback: true, reason: 'piper-unavailable', ts: new Date().toISOString() };
  return sapiSpeak(text, v);
}

// SAPI emergency fallback (the original local backend).
function sapiSpeak(text, v) {
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT,
      '-Text', String(text), '-Rate', String(v.speech_rate ?? 0), '-Volume', String(v.volume ?? 90),
      '-Voice', String(v.voice_profile || '')],
    { windowsHide: true },
  );
  current = { child, text: String(text), started: Date.now(), backend: 'windows-sapi' };
  bus.publish({ type: 'voice', speaking: true, text: String(text), backend: 'windows-sapi', fallback: true });
  bus.state('speaking');

  child.on('exit', () => {
    if (current && current.child === child) {
      const ms = Date.now() - current.started;
      current = null;
      bus.publish({ type: 'voice', speaking: false, duration_ms: ms });
      bus.state('idle');
    }
  });
  child.on('error', () => {
    if (current && current.child === child) current = null;
  });

  return { ok: true, speaking: true, voice: v.voice_profile, backend: 'windows-sapi', fallback: true };
}

// Interrupt: kill the utterance so the operator can speak over Cipher.
export function stop() {
  if (!current) return { ok: true, was_speaking: false };
  const child = current.child;
  current = null;
  try {
    child.kill();
  } catch {
    /* already gone */
  }
  bus.publish({ type: 'voice', speaking: false, interrupted: true });
  bus.state('idle');
  return { ok: true, was_speaking: true, interrupted: true };
}

export const interrupt = stop;

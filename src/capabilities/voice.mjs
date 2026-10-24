import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { senses, updateSenses } from './state.mjs';
import { bus } from '../events.mjs';
import { tts } from '../engine/admission.mjs';

const PS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');
const SCRIPT = path.join(PS, 'speak.ps1');

let current = null; // { child, text, started }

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

// Speak text aloud with the local Windows voice. One utterance at a time.
export function speak(text, opts = {}) {
  const v = { ...senses().voice, ...opts };
  if (v.muted) return { ok: false, error: 'MUTED' };
  if (!text) return { ok: false, error: 'EMPTY' };
  stop();

  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT,
      '-Text', String(text), '-Rate', String(v.speech_rate ?? 0), '-Volume', String(v.volume ?? 90),
      '-Voice', String(v.voice_profile || '')],
    { windowsHide: true },
  );
  current = { child, text: String(text), started: Date.now() };
  bus.publish({ type: 'voice', speaking: true, text: String(text) });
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

  return { ok: true, speaking: true, voice: v.voice_profile };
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

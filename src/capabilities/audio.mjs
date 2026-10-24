import { senses, updateSenses } from './state.mjs';
import { organs } from '../engine/admission.mjs';

// EARS. Push-to-talk first: the microphone is NOT permanently hot.
// Interpretation (STT) needs a local audio runtime; until one is admitted these
// operations fail closed with an honest reason.

export const MODES = ['OFF', 'PUSH_TO_TALK', 'CONVERSATION'];

export function status() {
  const a = organs().audio;
  return {
    mode: senses().audio.mode,
    hot: senses().audio.hot,
    stt_available: a.admitted,
    reason: a.reason,
    note: a.note,
  };
}

export function setMode(next) {
  if (!MODES.includes(next)) throw new Error(`audio mode must be one of ${MODES.join(', ')}`);
  updateSenses({ audio: { mode: next, hot: next === 'CONVERSATION' } });
  return status();
}

function noRuntime(op) {
  const a = organs().audio;
  return { ok: false, op, error: a.reason, note: a.note };
}

// Push-to-talk: record once, transcribe, return text. Requires an STT runtime.
export async function listen_once() {
  if (senses().audio.mode === 'OFF') return { ok: false, error: 'AUDIO_OFF' };
  return noRuntime('listen_once');
}

export async function transcribe() {
  return noRuntime('transcribe');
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

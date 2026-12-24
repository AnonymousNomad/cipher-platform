// Cipher Voice Loop — integrates session state, transcript resolution,
// vocabulary, confidence policy, and runtime detection into a governed
// hands-free interaction pipeline.
//
// ARCHITECTURE:
//   microphone → ffmpeg dshow capture → whisper filter (VAD + STT) → raw transcript
//   → vocabulary resolver → normalized transcript → intent resolver → confidence policy
//   → Authority/Admission → existing handleMessage → response → TTS (SAPI)
//
// DEVELOPMENT ACTIVATION: when the whisper/KWS runtimes are not installed,
// the session can be driven via text input (`submitText()`) — the full
// transcript → intent → Authority → response pipeline runs identically, so
// the logic is testable end-to-end without a microphone.
//
// RUNTIME DETECTION (honest, fail-closed):
//   ffmpeg whisper filter → checked at init; absent = STT BLOCKED
//   sherpa-onnx KWS → checked at init; absent = wake BLOCKED
//   Silero VAD model → checked at init; absent = VAD BLOCKED
//
// TRANSCRIPT != INTENT: raw transcript preserved unchanged.
// AWARENESS != AUTHORITY: detected intent does not grant execution.

import fs from 'node:fs';
import { exec } from '../workstation/v0/proc.mjs';
import { createSession, transition, canAcceptInput, conversationActive, recordTurn, isExitPhrase, summary } from './session.mjs';
import { resolveTranscript, VOCABULARY } from './vocabulary.mjs';
import { resolveIntent, THRESHOLDS } from './confidence.mjs';
import { probeKws } from './kws-runtime.mjs';

// ---- runtime detection (honest, at init) -----------------------------------

let _runtimes = null;

async function detectRuntimes() {
  if (_runtimes) return _runtimes;
  const out = {
    ffmpeg_whisper: { available: false, reason: null },
    whisper_server: { available: false, reason: null },
    sherpa_onnx_kws: { available: false, reason: null },
    silero_vad: { available: false, reason: null },
    sapi_tts: { available: true, reason: null }, // Windows OS component
  };
  // ffmpeg whisper filter
  try {
    const r = await exec('ffmpeg.exe', ['-h', 'filter=whisper'], { timeoutMs: 10000 });
    out.ffmpeg_whisper.available = r.stdout.includes('whisper') || r.stdout.includes('VAD');
    if (!out.ffmpeg_whisper.available) out.ffmpeg_whisper.reason = 'whisper filter not found in ffmpeg build';
  } catch (e) {
    out.ffmpeg_whisper.reason = `ffmpeg probe failed: ${e.message}`;
  }
  // whisper-server binary
  try {
    const r = await exec('where.exe', ['whisper-server.exe'], { timeoutMs: 5000 });
    out.whisper_server.available = r.code === 0;
    if (!out.whisper_server.available) out.whisper_server.reason = 'whisper-server.exe not on PATH';
  } catch (e) {
    out.whisper_server.reason = `probe failed: ${e.message}`;
  }
  // sherpa-onnx KWS. The runtime is a standalone binary with a model and a
  // keyword list under the model store, the same shape as whisper.cpp and
  // Piper, and it is probed by RUNNING it: the probe loads the real model on
  // a silent waveform and fails closed if the engine fires on silence. The old
  // probe required an npm module this platform does not have and does not
  // want, so it could never succeed here.
  try {
    const probe = await probeKws();
    out.sherpa_onnx_kws.available = probe.available === true;
    out.sherpa_onnx_kws.reason = probe.reason ?? null;
    out.sherpa_onnx_kws.version = probe.version ?? null;
    out.sherpa_onnx_kws.keyword_list = probe.keyword_list ?? null;
  } catch (e) {
    out.sherpa_onnx_kws.reason = `probe failed: ${e.message}`;
  }
  // Silero VAD model file
  const vadPaths = [
    'L:\\models\\silero-vad\\silero_vad.onnx',
    'E:\\models\\silero-vad\\silero_vad.onnx',
  ];
  out.silero_vad.available = vadPaths.some((p) => fs.existsSync(p));
  if (!out.silero_vad.available) out.silero_vad.reason = 'silero_vad.onnx not found in known model paths';

  _runtimes = out;
  return out;
}

export async function runtimeStatus() {
  return { ...await detectRuntimes() };
}

// ---- the voice loop ---------------------------------------------------------

let _session = null;

export function getSession() {
  if (!_session) _session = createSession();
  return _session;
}

export function resetSession() {
  _session = createSession();
  return _session;
}

// Enable Always-Ready Voice Mode (operator action, never automatic).
export async function enableAlwaysReady({ runtimes = null } = {}) {
  const s = getSession();
  const rt = runtimes || await detectRuntimes();
  s.mode = 'CONVERSATION';
  // AN EXPLICIT TURN-ON CLEARS THE MUTE A PREVIOUS TURN-OFF LEFT BEHIND.
  // disableAlwaysReady() sets muted=true; without clearing it here, LIVE
  // off->on armed the session and every later wake turn failed MUTED.
  s.muted = false;
  s.stt_available = rt.ffmpeg_whisper.available || rt.whisper_server.available;
  s.kws_available = rt.sherpa_onnx_kws.available;
  s.vad_available = rt.silero_vad.available;
  s.runtime_reason = s.stt_available ? null : 'whisper STT runtime not available';
  if (!s.stt_available) {
    s.state = 'WAKE_READY'; // can be ready but can't transcribe yet
  } else {
    transition(s, 'WAKE_READY');
  }
  return summary(s);
}

// Disable Always-Ready Voice Mode (operator action).
export function disableAlwaysReady() {
  const s = getSession();
  s.mode = 'OFF';
  s.listening = false;
  s.muted = true;
  if (s.state !== 'SLEEPING') transition(s, 'SLEEPING');
  return summary(s);
}

// Mute: immediately stop capture, transition to a non-listening state.
export function mute() {
  const s = getSession();
  s.muted = true;
  s.listening = false;
  if (s.state === 'LISTENING' || s.state === 'TRANSCRIBING') {
    transition(s, s.mode === 'CONVERSATION' ? 'WAKE_READY' : 'SLEEPING');
  }
  return summary(s);
}

export function unmute() {
  const s = getSession();
  s.muted = false;
  return summary(s);
}

// AN EXPLICIT OPERATOR ACTION IS THE WAKE EVENT.
//
// The wake word exists so a hands-free session can start without one. Push-to-talk
// is the DEFAULT mode, so it must not depend on the wake-word runtime: the
// operator pressing the button is the wake event. Before this, the only way out
// of SLEEPING was enableAlwaysReady(), which LIVE refuses while the KWS runtime
// is missing - so push-to-talk captured audio and then refused to answer.
//
// THIS OPENS NO MICROPHONE. Only listen_once() does that, and nothing here
// calls it. It does not enable the always-ready mode either.
export function operatorWake() {
  const s = getSession();
  if (s.state === 'SLEEPING') transition(s, 'WAKE_READY');
  return summary(s);
}

// The turn is over: a session that is not in the always-ready mode goes back to
// sleep, so no state is left open behind a turn that has finished.
export function operatorRelease() {
  const s = getSession();
  if (s.mode === 'CONVERSATION') return summary(s);
  if (s.state === 'WAKE_READY' || s.state === 'CONVERSATION_READY') transition(s, 'SLEEPING');
  // THE MICROPHONE IS NOT OPEN WHEN THE SESSION SLEEPS. submitText leaves
  // listening true behind a completed turn, and droidVoiceState would then
  // report a listening microphone that does not exist. Measured 2026-12-08: a
  // completed text turn reported mic "listening" while the state was SLEEPING.
  if (s.state === 'SLEEPING') s.listening = false;
  return summary(s);
}

// Submit text through the voice pipeline (development activation path).
// The full transcript → vocabulary → intent → confidence → Authority →
// response pipeline runs identically to speech input, so the logic is
// testable end-to-end without a microphone.
export async function submitText(text, { handleMessage } = {}) {
  const s = getSession();
  if (s.muted) return { ok: false, error: 'MUTED', detail: 'microphone is muted; unmute to interact' };
  if (s.state === 'SLEEPING') return { ok: false, error: 'SLEEPING', detail: 'voice session is sleeping; enable Always-Ready first' };

  // LISTENING
  transition(s, 'LISTENING');
  s.listening = true;

  // TRANSCRIBING — in production this is the STT output; in development
  // activation the text IS the transcript (no rewriting).
  transition(s, 'TRANSCRIBING');
  const raw = String(text || '').trim();
  s.last_raw_transcript = raw;

  // THINKING — interpretation (including exit-phrase check) happens in the
  // thinking phase. This also fixes the illegal TRANSCRIBING → WAKE_READY
  // transition that occurred when exit-phrase checking preceded THINKING.
  transition(s, 'THINKING');

  // Exit phrase check
  if (isExitPhrase(s, raw)) {
    recordTurn(s, { raw, normalized: raw, intent: 'voice_sleep', confidence: 1.0 });
    if (s.state === 'THINKING') transition(s, 'CONVERSATION_READY');
    if (s.mode === 'OFF') { transition(s, 'WAKE_READY'); transition(s, 'SLEEPING'); }
    else { transition(s, 'WAKE_READY'); }
    s.listening = false;
    return {
      ok: true,
      action: 'EXIT_CONVERSATION',
      raw_transcript: raw,
      detail: 'exiting conversation mode',
    };
  }

  // Vocabulary resolution (normalize transcript)
  const { normalized, corrections } = resolveTranscript(raw);

  // Authoritative state for the vocabulary/intent resolver
  let authoritativeState = null;
  let chatResponse = null;
  if (handleMessage) {
    // Route through the existing governed pipeline
    // (assignment gate → Authority → preflight → handler)
    // A VOICE TURN STAYS ON THIS MACHINE BY DEFAULT. The router's delegation
    // gate reads ctx.delegationMode; passing OFF explicitly keeps the voice
    // path network-free even when CIPHER_DELEGATION_MODE=D1/ASK is set for
    // chat turns. The chat default itself is unchanged.
    chatResponse = await handleMessage(normalized, { delegationMode: 'OFF' });
    if (chatResponse?.data?.workers) authoritativeState = { workers: chatResponse.data.workers };
  }

  // Intent resolution (uses the normalized transcript, not the raw)
  const intent = resolveIntent(normalized, {
    confidence: 0.9, // text activation has perfect "recognition"
    conversationContext: s.conversation_context,
    authoritativeState,
  });
  s.last_interpreted_intent = intent.interpreted_intent;
  s.last_confidence = intent.confidence;

  // Conversation state management
  const wasConversation = conversationActive(s);
  if (!wasConversation) {
    transition(s, 'CONVERSATION_READY');
    s.conversation_started_at = new Date().toISOString();
    s.conversation_turns = 0;
  } else {
    transition(s, 'CONVERSATION_READY');
  }

  recordTurn(s, {
    raw,
    normalized,
    intent: intent.interpreted_intent,
    confidence: intent.confidence,
    targets: intent.targets,
  });

  // Conversation context for follow-ups
  if (intent.targets.length) s.conversation_context.last_target = intent.targets[0];

  // Exit phrase check on normalized transcript
  if (isExitPhrase(s, normalized)) {
    transition(s, 'WAKE_READY');
    return { ok: true, action: 'EXIT_CONVERSATION', raw_transcript: raw, normalized_transcript: normalized, intent, corrections };
  }

  return {
    ok: true,
    action: 'PROCESSED',
    raw_transcript: intent.raw_transcript ?? raw,
    normalized_transcript: normalized,
    interpreted_intent: intent,
    vocabulary_corrections: corrections,
    cipher_response: chatResponse?.reply ?? null,
    cipher_intent: chatResponse?.intent ?? null,
    session: summary(s),
  };
}

// Real push-to-talk: one microphone capture → local STT → the identical
// transcript pipeline as submitText. Fails closed with the capture error.
export async function pttOnce({ duration_s = 10, device, handleMessage } = {}) {
  const { listen_once } = await import('../capabilities/audio.mjs');
  const cap = await listen_once({ duration_s, device });
  if (!cap.ok) {
    const s = getSession();
    recordTurn(s, { raw: null, normalized: null, intent: 'ptt_failed', confidence: 0, error: cap.error });
    return { ok: false, op: 'ptt_once', error: cap.error, detail: cap.detail || cap.note, stage: 'CAPTURE' };
  }
  const result = await submitText(cap.transcript, { handleMessage });
  return { ...result, ptt: { duration_s: cap.duration_s, exit: cap.exit } };
}

// Barge-in: operator speech during Cipher TTS.
// In production, the VAD detects operator speech while TTS is active.
// The wake detector is suspended (wake_suspended_for_tts) so Cipher's own
// speaker output doesn't self-trigger.
export function bargeIn() {
  const s = getSession();
  if (s.state !== 'SPEAKING') return { ok: false, detail: 'not currently speaking' };
  s.barge_in_pending = true;
  transition(s, 'LISTENING');
  s.listening = true;
  return { ok: true, detail: 'TTS interrupted, listening for operator speech', barge_in: true };
}

// Session state summary for the Droid/UI.
export function droidVoiceState() {
  const s = getSession();
  return {
    state: s.state,
    mic: s.muted ? 'muted' : s.listening ? 'listening' : s.mode === 'CONVERSATION' ? 'wake_ready' : 'muted',
    muted: s.muted,
    speaking: s.speaking,
    conversation_active: conversationActive(s),
    conversation_turns: s.conversation_turns,
    stt_available: s.stt_available,
    runtime_reason: s.runtime_reason,
    last_transcript: s.last_raw_transcript,
    last_intent: s.last_interpreted_intent,
  };
}

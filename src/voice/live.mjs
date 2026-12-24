// LIVE — the visible operator control for the always-ready voice mode.
//
// This is not a new pipeline. src/voice/loop.mjs already implements the
// always-ready session (enableAlwaysReady / disableAlwaysReady / mute /
// unmute), and D27 records the owner's decision: the control is bound to those
// functions, push-to-talk stays the default, and the microphone stays OFF until
// the operator turns LIVE on.
//
// THE PRECONDITION IS THE RUNTIME, MEASURED. A wake-word mode needs a wake-word
// runtime and a speech-to-text runtime; the loop detects both at init and fails
// closed. While either is missing, turning LIVE on REFUSES and the microphone
// stays closed. Admission's own note is reported verbatim beside the verdict,
// so the operator reads the product's position and not a paraphrase of it.

import { enableAlwaysReady, disableAlwaysReady, unmute, droidVoiceState, runtimeStatus, getSession } from './loop.mjs';
import { startWakeListener, stopWakeListener, listenerStatus } from './wake-listener.mjs';
import { organs } from '../engine/admission.mjs';
import { latestVoiceReceipt } from './receipts.mjs';
import * as ears from '../capabilities/audio.mjs';

export const LIVE_SCHEMA = 'cipher-voice-live/1';

// Recording activity is measured independently from continuous-capture support.
// A one-shot push-to-talk recording can be active while the always-ready capture
// loop remains unimplemented; an absent reading stays null rather than false.
export function captureReality(earsStatus, listener = null) {
  const active = earsStatus?.recording?.active;
  const phase = earsStatus?.recording?.phase;
  const running = listener?.running === true;
  return {
    // THE LOOP IS IMPLEMENTED, AND IT RUNS ONLY WHEN THE OPERATOR ASKS.
    continuous_loop: listener == null ? 'NOT_IMPLEMENTED' : (running ? 'WAKE_DETECTOR_LISTENING' : 'STOPPED'),
    audio_flowing: active === true ? true : active === false ? false : null,
    recording_active: active === true ? true : active === false ? false : null,
    recording_phase: typeof phase === 'string' ? phase : null,
    wake_detector_running: running,
  };
}

export async function liveStatus() {
  const runtimes = await runtimeStatus();
  const session = getSession();
  const droid = droidVoiceState();
  const audio = organs().audio;
  // SPEECH-TO-TEXT IS READ FROM BOTH VIEWS. The loop's own detector knows only
  // the ffmpeg whisper filter and whisper-server; the product's EARS also runs the
  // whisper.cpp CLI, and on this machine that is the one that exists. Reading only
  // the loop's detector made the control claim a missing STT runtime that EARS
  // reports as available. (MEASURED 2026-12-08.)
  const earsStatus = await ears.status();
  const listener = listenerStatus();
  const sttPresent = Boolean(
    earsStatus?.stt_available === true
    || runtimes.ffmpeg_whisper?.available
    || runtimes.whisper_server?.available,
  );
  // PRESENCE IS NOT READINESS. A voice mode is qualified only when the local
  // speech-to-text backend was MEASURED to run. A model that is present and
  // unloadable must never admit a turn.
  const stt = earsStatus?.stt_runnable === true;
  const kws = Boolean(runtimes.sherpa_onnx_kws?.available);
  const missing = [];
  if (!kws) missing.push('sherpa-onnx KWS wake-word runtime');
  if (!stt) {
    missing.push(sttPresent
      ? 'a local speech-to-text runtime that is present but cannot run (' + (earsStatus?.stt_probe?.error ?? 'reason not measured') + ')'
      : 'local speech-to-text runtime (whisper.cpp CLI, ffmpeg whisper filter or whisper-server)');
  }
  return {
    schema: LIVE_SCHEMA,
    on: session.mode === 'CONVERSATION',
    mic: droid.mic,
    muted: droid.muted,
    state: droid.state,
    speaking: droid.speaking,
    qualified: missing.length === 0,
    missing,
    runtimes,
    ears: {
      mode: earsStatus?.mode ?? null,
      hot: earsStatus?.hot ?? null,
      stt_available: earsStatus?.stt_available ?? null,
      stt_runnable: earsStatus?.stt_runnable ?? null,
      stt_probe_error: earsStatus?.stt_probe?.error ?? null,
      stt_backend: earsStatus?.stt_backend ?? null,
      local_only: earsStatus?.local_only ?? null,
    },
    capture: captureReality(earsStatus, listener),
    listener,
    admission: { admitted: audio.admitted, reason: audio.reason, note: audio.note },
    default_mode: 'PUSH_TO_TALK',
    // The latest spoken-turn receipt (stages + timings, NOT RUN + reason where
    // a stage did not run), so the face and the terminal read the same record.
    latest_turn: latestVoiceReceipt(),
  };
}

// Turning LIVE off is always allowed. Turning it on is refused while the
// runtime is missing, and the refusal names what is missing.
// THE QUESTION COMES AFTER THE WAKE WORD. The follow-on capture is bounded
// but SILENCE-AWARE: a short natural pause does not clip it, and the final
// pause closes the WAV cleanly. The receipt names the stop reason and duration.
export async function runWakeTurn(file, ctx) {
  let turnFile = file;
  let captured = { ms: ctx.ms ?? null, duration_s: ctx.duration_s ?? null, source: ctx.source ?? 'microphone', vad: ctx.vad ?? null };
  const capture = ctx.capture_utterance || (async (options) => ears.captureUtterance(options));
  try {
    // THE SOURCE IS THE SAME as the wake window: the measurement file when one
    // is named, otherwise the real microphone. A short wake window is never
    // substituted for the question when the adaptive capture succeeds.
    const follow = await capture({ max_s: 8, silence_ms: 900, sourceFile: process.env.CIPHER_WAKE_SOURCE_FILE || null });
    if (follow && follow.ok === true) {
      turnFile = follow.file;
      captured = { ms: follow.ms ?? null, duration_s: follow.duration_s ?? null, source: follow.source ?? 'microphone', vad: follow.vad ?? null };
    }
  } catch (error) {
    captured.vad = { stopped_by: 'fallback_wake_window', detail: String(error && error.message ? error.message : error) };
  }
  try {
    const turn = ctx.spoken_turn || (async (args) => {
      const { spokenTurn } = await import('./turn.mjs');
      return spokenTurn(args);
    });
    // PRODUCTION GOVERNS THE TURN. A test may inject its own turn, but the
    // handler must still be the real router unless the caller named another.
    const handleMessage = ctx.handleMessage ?? (await import('../router.mjs')).handleMessage;
    return await turn({ audio_file: turnFile, captured, handleMessage, speak: true });
  } finally {
    if (turnFile !== file) {
      try { (await import('node:fs')).rmSync(turnFile, { force: true }); } catch { /* best effort */ }
    }
  }
}

function startListening() {
  if (listenerStatus().running) return listenerStatus();
  const promise = startWakeListener({
    onWake: runWakeTurn,
    shouldSuspend: () => {
      try { return getSession().state === 'SPEAKING'; } catch { return false; }
    },
  });
  // The listener records its own failures; an unhandled rejection here would
  // take the daemon down for a microphone problem.
  promise.catch(() => { /* recorded by the listener */ });
  return listenerStatus();
}

// NO LISTENER, NO MICROPHONE: the daemon's exit closes them both.
process.once('exit', () => {
  try { stopWakeListener(); ears.cancelListening(); } catch { /* already gone */ }
});

// The injected dependencies are a measurement seam for tests: the production
// path passes none and uses the real status, enable, start and stop functions.
export async function setLive(on, deps = {}) {
  const statusOf = deps.status || liveStatus;
  const enable = deps.enable || enableAlwaysReady;
  const start = deps.start || startListening;
  const stop = deps.stop || stopWakeListener;
  if (!on) {
    disableAlwaysReady();
    stop();
    return { ok: true, ...(await statusOf()) };
  }
  const status = await statusOf();
  if (!status.qualified) {
    return { ok: false, error: 'LIVE_NOT_QUALIFIED', missing: status.missing, ...status };
  }
  await enable();
  // A TURN-ON ALWAYS ARMS AN UNMUTED SESSION, whatever ended the previous one.
  unmute();
  start();
  return { ok: true, ...(await statusOf()) };
}

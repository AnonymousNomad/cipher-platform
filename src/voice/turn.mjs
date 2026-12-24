// A VOICE TURN, WITH EVERY STAGE TIMED.
//
// The goal asks for a spoken answer with no network call and every stage timing
// recorded. This module produces the receipt: one row per stage, each carrying
// whether the stage ran, how long it took, and - when it did not run - why.
//
// A STAGE THAT DID NOT RUN IS RECORDED AS NOT RUN. It is never given a timing
// it did not have, and the receipt is the record of what actually happened.
//
// THE TURN OPENS NO MICROPHONE. Microphone capture belongs to listen_once() and
// to the operator's own press; a turn driven from text or from an audio file
// never opens one, and the receipt names the input it used.
//
// AN EXPLICIT OPERATOR ACTION IS THE WAKE EVENT. The turn is an operator-approved
// capability, so it enters the session the way a push-to-talk press does and
// leaves it asleep again afterwards. It does not enable the always-ready mode,
// so LIVE's own refusal is not bypassed here.

import { submitText, droidVoiceState, operatorWake, operatorRelease } from './loop.mjs';
import * as voice from '../capabilities/voice.mjs';
import * as ears from '../capabilities/audio.mjs';
import { recordVoiceReceipt } from './receipts.mjs';

export const VOICE_TURN_SCHEMA = 'cipher-voice-turn/2';

function notRun(stage, reason) {
  return { stage, ran: false, ms: null, reason };
}

export async function spokenTurn({ text, audio_file = null, captured = null, handleMessage = null, speak = true } = {}) {
  const started = Date.now();
  const stages = [];
  let raw = String(text || '').trim();
  let input_source = raw ? 'text' : null;
  let stt = null;

  if (audio_file) {
    // The file is the operator's own input. Transcription runs through the
    // product's own local transcriber, so the STT stage is real and timed.
    // A CAPTURED WINDOW IS NOT A SUPPLIED FILE. The listener really did open
    // the microphone for that window, so the receipt records the measured
    // capture instead of claiming that no capture ran.
    if (captured && typeof captured.ms === 'number') {
      stages.push({ stage: 'CAPTURE', ran: true, ms: captured.ms, ok: true, source: captured.source ?? 'microphone', duration_s: captured.duration_s ?? null, vad: captured.vad ?? null });
    } else {
      stages.push(notRun('CAPTURE', 'an audio file was supplied: this turn opens no microphone'));
    }
    // NEAR SILENCE IS NOT SPEECH. MEASURED 2026-12-11: three seconds of
    // silence transcribes as the confident word "you" (rms -90.3 dB), while
    // speech sits at -17.3 dB rms. The audio is therefore measured FIRST and the
    // turn is refused before the model is asked to answer a noise.
    const level = ears.wavLevelDb ? ears.wavLevelDb(audio_file) : null;
    if (level && level.near_silence === true) {
      stt = {
        ok: false,
        error: 'NO_SPEECH_IN_AUDIO',
        detail: 'the captured audio is near silence (' + level.rms_db + ' dB rms); nothing was transcribed',
        level,
      };
      stages.push(notRun('STT', 'the captured audio carried no speech (near silence), so nothing was transcribed'));
      raw = '';
    } else {
      const sttStart = Date.now();
      stt = await ears.transcribe({ filePath: audio_file });
      stages.push({
        stage: 'STT',
        ran: true,
        ms: Date.now() - sttStart,
        ok: stt.ok === true,
        backend: stt.backend ?? null,
        model: stt.whisper_model ?? null,
        source: 'audio_file',
        error: stt.ok === true ? null : (stt.error ?? null),
        detail: stt.ok === true ? null : (stt.detail ?? null),
      });
      if (stt.ok === true) {
        raw = String(stt.transcript || '').trim();
        input_source = 'audio_file';
      } else {
        raw = '';
      }
    }
  } else {
    stages.push(notRun('CAPTURE', 'text activation: this turn opens no microphone'));
    stages.push(notRun('STT', 'text activation: the text is the transcript'));
  }

  if (!raw) {
    const sttFailed = Boolean(stt) && stt.ok !== true;
    stages.push(notRun('THINK', 'there is no transcript to answer'));
    stages.push(notRun('TTS', 'the turn produced no answer to speak'));
    const receipt = {
      schema: VOICE_TURN_SCHEMA,
      ok: false,
      error: sttFailed ? (stt.error ?? 'STT_FAILED') : 'TEXT_REQUIRED',
      detail: sttFailed ? (stt.detail ?? null) : 'no text and no audio file were supplied',
      total_ms: Date.now() - started,
      stages,
      input_source,
      microphone_opened: Boolean(captured) && captured.source !== 'file',
      pipeline: handleMessage ? 'governed' : 'none',
      stt,
      raw_transcript: null,
      normalized_transcript: null,
      interpreted_intent: null,
      answer: null,
      spoken: null,
      session: droidVoiceState(),
    };
    // THE RECEIPT IS RECORDED THROUGH THE PRODUCT'S OWN EVIDENCE LEDGER.
    recordVoiceReceipt(receipt);
    return receipt;
  }

  const session_before = operatorWake();
  const thinkStart = Date.now();
  const result = await submitText(raw, { handleMessage });
  stages.push({
    stage: 'THINK',
    ran: true,
    ms: Date.now() - thinkStart,
    ok: result.ok === true,
    error: result.ok === true ? null : (result.error ?? null),
    detail: result.ok === true ? null : (result.detail ?? null),
  });

  const answer = result.ok === true ? (result.cipher_response ?? null) : null;
  let spoken = null;
  if (speak && answer) {
    const ttsStart = Date.now();
    spoken = await voice.speak(String(answer));
    stages.push({
      stage: 'TTS',
      ran: true,
      ms: Date.now() - ttsStart,
      ok: spoken?.ok === true,
      backend: spoken?.backend ?? null,
      fallback: spoken?.fallback ?? null,
      error: spoken?.ok === true ? null : (spoken?.error ?? null),
    });
  } else {
    stages.push(notRun('TTS', answer ? 'speaking was not requested' : 'the turn produced no answer to speak'));
  }

  const session_after = operatorRelease();

  const receipt = {
    schema: VOICE_TURN_SCHEMA,
    ok: result.ok === true,
    // THE RECEIPT NAMES ITS OWN FAILURE. Without this the bus reported the
    // capability as CAPABILITY_FAILED instead of returning the receipt.
    error: result.ok === true ? null : (result.error ?? 'TURN_FAILED'),
    detail: result.ok === true ? null : (result.detail ?? null),
    total_ms: Date.now() - started,
    stages,
    input_source,
    microphone_opened: Boolean(captured) && captured.source !== 'file',
    pipeline: handleMessage ? 'governed' : 'none',
    stt,
    raw_transcript: result.raw_transcript ?? null,
    normalized_transcript: result.normalized_transcript ?? null,
    interpreted_intent: result.interpreted_intent ?? null,
    answer,
    spoken,
    session: droidVoiceState(),
    session_entry: { before: session_before, after: session_after },
  };
  recordVoiceReceipt(receipt);
  return receipt;
}

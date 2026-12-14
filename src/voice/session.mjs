// Cipher Voice Session — bounded state machine for hands-free interaction.
//
// States: SLEEPING -> WAKE_READY -> LISTENING -> TRANSCRIBING -> THINKING
//         -> SPEAKING -> CONVERSATION_READY -> (loop or exit to WAKE_READY)
//
// Session law: the wake word is required to enter; a conversation window
// follows up without repeating it; an idle timeout or explicit exit phrase
// returns to WAKE_READY (or SLEEPING if Always-Ready is disabled).
//
// Barge-in: operator speech during SPEAKING stops TTS and returns to
// LISTENING. Cipher's own TTS output does NOT self-trigger the wake path
// (the wake detector is suspended while Cipher speaks).
//
// TRANSCRIPT != INTENT: the raw transcript is preserved unchanged; the
// normalized and interpreted layers are derived and carry their own evidence.
//
// AWARENESS != AUTHORITY: detecting intent does not grant execution.
// Mutating intents still pass through the existing Authority/Admission chain.

import { exec } from '../workstation/v0/proc.mjs';

export const STATES = [
  'SLEEPING', 'WAKE_READY', 'LISTENING', 'TRANSCRIBING',
  'THINKING', 'SPEAKING', 'CONVERSATION_READY',
];

const DEFAULT_CONFIG = {
  endpoint_silence_ms: 1750,        // conservative; operator pauses mid-sentence
  conversation_idle_timeout_ms: 30000,
  max_conversation_turns: 20,
  exit_phrases: ["that's all", 'go to sleep', 'stop listening', 'never mind'],
};

// Session state (bounded, not a leaky global — cleared on SLEEPING)
export function createSession(config = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  return {
    schema: 'cipher-voice-session/1',
    state: 'SLEEPING',
    previous_state: null,
    mode: 'OFF', // OFF | PUSH_TO_TALK | CONVERSATION (Always-Ready)
    config: cfg,
    conversation_turns: 0,
    conversation_started_at: null,
    last_activity: null,
    last_raw_transcript: null,
    last_normalized_transcript: null,
    last_interpreted_intent: null,
    last_confidence: null,
    conversation_context: {}, // last_target, last_project, etc.
    transcript_history: [], // bounded: last 10 turns
    barge_in_pending: false,
    speaking: false,
    listening: false,
    muted: false,
    wake_suspended_for_tts: false,
    stt_available: false,
    kws_available: false,
    vad_available: false,
    runtime_reason: 'no local STT/KWS/VAD runtime installed',
  };
}

// Transition the session state. Validates against the legal transitions.
const LEGAL = {
  SLEEPING: ['WAKE_READY'],
  WAKE_READY: ['LISTENING', 'SLEEPING'],
  LISTENING: ['TRANSCRIBING', 'WAKE_READY'],
  TRANSCRIBING: ['THINKING', 'LISTENING'],
  THINKING: ['SPEAKING', 'CONVERSATION_READY', 'LISTENING'],
  SPEAKING: ['CONVERSATION_READY', 'LISTENING', 'WAKE_READY'],
  CONVERSATION_READY: ['LISTENING', 'WAKE_READY', 'SLEEPING'],
};

export function transition(session, next) {
  if (!STATES.includes(next)) throw new Error(`unknown voice state: ${next}`);
  const legal = LEGAL[session.state] || [];
  if (!legal.includes(next)) {
    throw new Error(`illegal voice transition: ${session.state} -> ${next} (legal: ${legal.join(', ')})`);
  }
  session.previous_state = session.state;
  session.state = next;
  session.last_activity = new Date().toISOString();
  return session;
}

// Is the session in a state where it can accept new operator input?
export function canAcceptInput(session) {
  return ['LISTENING', 'CONVERSATION_READY'].includes(session.state);
}

// Is the conversation window still active?
export function conversationActive(session) {
  if (session.state === 'SLEEPING') return false;
  if (session.conversation_turns >= session.config.max_conversation_turns) return false;
  if (!session.last_activity) return session.state !== 'SLEEPING';
  const idle = Date.now() - new Date(session.last_activity).getTime();
  return idle < session.config.conversation_idle_timeout_ms;
}

// Record a turn (text-based development activation or STT transcript).
export function recordTurn(session, { raw, normalized, intent, confidence, targets }) {
  session.last_raw_transcript = raw;
  session.last_normalized_transcript = normalized;
  session.last_interpreted_intent = intent;
  session.last_confidence = confidence;
  session.conversation_turns++;
  session.last_activity = new Date().toISOString();
  session.transcript_history.push({
    raw, normalized, intent, confidence,
    targets: targets || [],
    ts: session.last_activity,
  });
  // bounded history
  if (session.transcript_history.length > 10) session.transcript_history.shift();
  return session;
}

// Check if the transcript is an explicit exit phrase.
export function isExitPhrase(session, normalized) {
  return session.config.exit_phrases.some((p) => normalized.toLowerCase().includes(p));
}

// Session summary for evidence / UI.
export function summary(session) {
  return {
    state: session.state,
    mode: session.mode,
    conversation_turns: session.conversation_turns,
    listening: session.listening,
    muted: session.muted,
    stt_available: session.stt_available,
    kws_available: session.kws_available,
    runtime_reason: session.runtime_reason,
    last_intent: session.last_interpreted_intent,
    last_confidence: session.last_confidence,
  };
}

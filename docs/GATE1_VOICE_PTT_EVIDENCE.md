# GATE 1F — VOICE / PTT EVIDENCE RECORD

Date: 2026-10-26 · Record: glm-zcode · Repo: E:\pc-manager @ 7abe93a (audio work)

## Verdict block

```text
PTT_PIPELINE_FUNCTIONAL          = PASS
HUMAN_PTT_ENDURANCE_ACCEPTANCE   = PENDING_OPERATOR
CONTINUOUS_CONVERSATION_MODE     = NOT_QUALIFIED (second voice gate, later)
WAKE_WORD_KWS                    = NOT_QUALIFIED
```

## Automated evidence (no human utterances involved)

- Local STT chain: ffmpeg 9.0.2 built-in whisper filter (`ggml-base.en.bin`,
  147,964,211 bytes, SHA-256 a03779c8…d002 at C:\CipherModels\whisper\).
  Output via filter `destination` JSON-lines file; segments parsed as
  {"start","end","text"}. No cloud STT. No silent egress. Capture is
  explicitly started per interaction; mic is never permanently hot.
- Synthesized-audio check (SAPI → WAV → transcribe()): "What is the worker
  status" → "What is the workers? status." (coherent; base.en quality).
- Device discovery: listCaptureDevices() enumerates dshow audio devices
  (found: Microphone + Stereo Mix, Realtek). Operator-selected device is
  persisted (senses.audio.capture_device); no machine-specific default.
- LIVE MICROPHONE PROOF: 6-second pttOnce() capture through the real mic —
  ambient room speech was captured, transcribed, and routed through the full
  pipeline: raw transcript preserved verbatim → vocabulary resolution (0
  corrections) → intent resolution → LOW confidence 0.44 →
  needs_clarification=true → authority_requirement=READ_ONLY. No mutation
  occurred. TRANSCRIPT != INTENT and VOICE != PERMISSION held in the first
  real interaction.
- Suites: voice-loop-tests 98/98, s3-regression 72/72 (HEAD fe59793).

## Human battery (operator-present, to be run)

Exercises: quiet/normal/loud speech, short command, long request, project
names, model names, noisy room, false start, correction, ambiguous command,
low-confidence clarification, mutating-sounding request, barge-in (when
supported). Measures: capture success, transcription accuracy,
normalization, intent, confidence, clarification behavior, no accidental
mutation, microphone-state truth. Synthesized audio is NOT acceptable for
this battery.

## Next actions

1. Operator availability → run the human battery above.
2. After resident-brain closure (Gate 1B–1D): implement continuous
   conversation (visible hot-mic state, VAD, stop/start, half-duplex,
   SAPI self-trigger protection). Wake-word KWS stays later.

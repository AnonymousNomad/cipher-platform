# Phase 9 — a spoken turn, measured: the answer, every stage, and no network call

**Date:** 2026-12-08 · **Status: MEASURED for a text-driven turn. The audio-driven turn is measured to REFUSE, and
this file says exactly why. LIVE's own wake-word admission is still refused on this host.**
**Evidence:** this file, evidence/phase-09-turn-run.json, evidence/phase-09-turn-egress.json,
evidence/phase-09-turn-run-before-mic-fix.json
**Probe:** scripts/phase09-turn-probe.mjs
**Product, uncommitted:** E:\pc-manager\src\voice\turn.mjs, src\voice\loop.mjs, src\voice\live.mjs,
src\capabilities\audio.mjs, src\workstation\index.mjs, src\task-context.mjs, src\server.mjs

## What was built

src/voice/turn.mjs produces the receipt the goal asks for: one row per stage — CAPTURE, STT, THINK, TTS — each
carrying whether it ran, how long it took, and, when it did not run, why. **A stage that did not run is recorded
as not run and is never given a timing it did not have.** The turn opens no microphone, and the receipt names
the input it used.

Two defects made a spoken answer impossible before this session, and both are fixed (D56):

1. **Push-to-talk could not complete a turn.** The session starts SLEEPING and the only way out was
   enableAlwaysReady(), which LIVE refuses while the wake-word runtime is missing. So the DEFAULT mode captured
   audio and then refused to answer. loop.mjs now exports operatorWake() and operatorRelease(): an explicit
   operator action is the wake event, the turn enters and leaves the session asleep, and neither opens a
   microphone.
2. **The turn's THINK stage reached no pipeline.** The bus capability passed no handleMessage, so THINK resolved
   vocabulary and intent and produced no answer. It now imports the governed handler at call time, because
   router.mjs already imports the bus and a static import would be a cycle.

## What the probe measured, against the real daemon and the real resident model

**The spoken answer (text-driven turn).** Receipt 81222eb0-2051-4642-a9d2-846153b5765f, total 16,508 ms:

| stage | ran | ms | note |
|---|---|---|---|
| CAPTURE | no | — | text activation: this turn opens no microphone |
| STT | no | — | text activation: the text is the transcript |
| THINK | yes | 14,674 | the governed pipeline and the resident model |
| TTS | yes | 1,834 | piper-neural, fallback false, synthesis 1,807 ms |

The answer was "The capital city of Portugal is Lisbon.", the turn reported microphone_opened false and
pipeline governed, and the session went WAKE_READY before the turn and SLEEPING after it, with the microphone
reported closed.

**The audio-driven turn refuses, and names why.** Receipt 1514e03d-cea5-461a-86de-87d718bcd3e0, refused in 4 ms
with STT_MODEL_NOT_LOADABLE and the runtime's own detail, "error: failed to initialize whisper context".

**No network call.** Under an ETW capture attributed by process id and a socket-table sampler, the verdict was
ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE (both instruments), with both controls detected.

**The instrument watched the binaries that did the work.** The probe polls the process table while the turn
runs, because the shared analyser attributes events only to the pids named in the run record and a turn spawns
short-lived children. The watched tree in this run was node.exe (the daemon), covert-engine.exe, piper.exe, two
powershell.exe (the playback shells) and four conhost.exe. Without that, a clean verdict would have said nothing
about the speech binaries.

**Teardown:** the daemon stopped, both ports are closed, no engine process remains, and no ETW session is left.

## The root cause of the speech-to-text refusal

Measured, not guessed. The only ASR model on this machine is
C:\CipherModels\whisper\ggml-base.en.bin, 147,964,211 bytes. Its header is valid GGML — magic 0x67676d6c,
n_vocab 51864, n_audio_ctx 1500, type 2 (base), 99 languages — and whisper.cpp 1.9.5 still cannot load it: the
loader reads the hparams, the vocabulary and the languages, then fails on "unknown tensor '' in model file" and
exits 3. The tensor table in the file is misaligned. No other whisper model and no other ASR model is on disk.

## The product defect this exposed, and the fix

EARS reported stt_available true with stt_backend whisper.cpp-cli from the FILE'S PRESENCE alone, so a voice
mode could have been admitted that cannot transcribe — which breaks this phase's own exit condition, that voice
refuses to start if a stage cannot run locally. Fixed (D57): src/capabilities/audio.mjs exports probeStt(),
which runs the real backend once on a 0.1 s silent WAV and caches the verdict; status() reports stt_runnable
and the probe record; listen_once() and transcribe() refuse BEFORE any capture when the probe measured a
failure; and LIVE's qualification requires stt_runnable === true. Tests: 5 of 5 in
tests/audio-stt-runnable.test.mjs.

## A second defect, found in a measured receipt and fixed

The first run's receipt reported session.mic "listening" while the state was SLEEPING and no microphone had
been opened. operatorRelease() now clears the listening flag when the session sleeps (D59); the run that
exposed it is preserved as evidence/phase-09-turn-run-before-mic-fix.json, and the corrected run reports mic
"muted" with listening false.

## What is NOT claimed

- **LIVE did not produce this answer.** LIVE's own admission is still refused on this host: the wake-word
  runtime (sherpa-onnx KWS) is missing, and downloading is out of scope for this lane.
- **No microphone was opened**, so CAPTURE never ran and no recogniser latency, hot-word accuracy or
  first-audio-with-model-loaded figure was measured. The input was text.
- **Speech-to-text cannot run on this host** with the only model present. That is a machine fact, measured
  above; the product now refuses before a microphone opens instead of after.
- **The TTS timing in a receipt is the time for the speech call to start playback**, not the playback itself;
  the backend's own synthesis time is reported beside it.
- **The refused audio turn's stage rows are not in the bus envelope**: the bus returns a typed failure carrying
  the error and the detail, and the four stage rows stay inside the capability.

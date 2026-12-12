# Phase 9 — adaptive utterance capture

Date: 2026-12-12. Status: IMPLEMENTED and contract-TESTED; live verification in progress.

## What changed

`src/capabilities/audio.mjs` adds `captureUtterance`: a bounded ffmpeg capture that uses
`silencedetect` and closes the WAV with `q` after the final pause. Initial silence is not an
end-of-speech event; natural pauses shorter than the configured 900 ms survive; the maximum is
bounded. File inputs use `-re` so file and microphone stop semantics agree.

`src/voice/live.mjs` replaces the fixed 3-second follow-on with this capture (maximum 8 s, 900 ms
silence). The detected wake window is the fallback, with `fallback_wake_window` and the failure
named. `src/voice/turn.mjs` carries duration and VAD metadata in the CAPTURE stage.

## Contract evidence

Focused voice suite: **21/21 passed**. New tests prove:

- a 500 ms natural pause does not clip the second speech segment, while the final 2 s silence ends
  capture;
- 1 s initial silence does not end capture before speech arrives;
- the wake turn receives the adaptive file, duration and stop reason, not the short detection window;
- an adaptive failure falls back to the detected window and names the failure.

No test-started ffmpeg or engine process remained after the adaptive tests.

## First production failure and correction

The first real wake run was NOT a success: `answer: null`, THINK 5 ms, TTS not run. `runWakeTurn`
passed a null handler instead of the governed router. The handler is now injected explicitly and a
production-shaped regression requires a function, never null. The same receipt also showed
`max_duration` at 3.2545 s under an 8 s cap; source EOF is now labelled `source_end`, with a separate
regression. Focused voice contracts now pass **23/23**.

## Live verification — PASSED through the FILE SEAM; physical microphone NOT VERIFIED; egress NOT clean

The rerun through the product route using a synthesised measurement FILE passed all six checks: non-null
answer, governed THINK, TTS ran, spoken output, coherent capture-stop reporting and truthful file source.
The receipt says `source: file` and `microphone_opened: false`. A separate physical-microphone probe
(`phase-09-adaptive-mic-probe.json`) then measured an adaptive **silence stop at 1.0010625 s** under a
2 s cap on `Microphone (Realtek High Definition Audio)`, with all six checks passing and no ffmpeg
process left. **No human speech and no human-voice wake was measured.** The spoken answer is “The capital of
Portugal is Lisbon.” CAPTURE reports `source_end` at 3.17325 s, not a maximum stop. STT 5,055 ms,
THINK 11,509 ms (governed), TTS 1,986 ms (piper-neural), total 18,574 ms. Three KWS children were
covered, and daemon and engine stopped.

The latest egress verdict is **NOT clean**: an external route lookup to `2603:1030:807:3::1f` remains
with a tree pid only as ETW context. No parsed external connection is owned by the tree and both socket
and UDP controls were detected, but this run does not independently resolve that route requester.
**No network call is NOT VERIFIED for this adaptive run.**

## Full suite and process hygiene

From the product root: **1,514 tests, 1,440 pass, 68 fail, 6 skipped**. The per-file failure-set delta
against the prior accepted baseline is EMPTY, with no voice failures. Final inventory found 0
test-attributable processes, 0 test-owned browsers and no active trace session. Receipts:
`full-suite-after-adaptive-utterance.log`, `full-suite-classification-after-adaptive-utterance.json`,
`phase-09-adaptive-utterance-process-hygiene.json`.

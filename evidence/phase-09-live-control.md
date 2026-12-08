# Phase 9 — the LIVE control: built, measured, and refusing honestly on this host

**Date:** 2026-12-08 · **Status: IN PROGRESS — the daemon-side control is IMPLEMENTED and MEASURED. The visible
control on the face is NOT built, and the spoken-answer proof is not measured.**
**Evidence:** this file, evidence/phase-09-live-probe.json
**Probe:** scripts/phase09-live-probe.mjs
**Product, uncommitted:** E:\pc-manager\src\voice\live.mjs, src\workstation\index.mjs, src\server.mjs

## What was built

D27 records the owner's decision: LIVE is a visible operator control bound to the existing always-ready voice
mode, push-to-talk stays the default, and the microphone stays OFF until the operator turns LIVE on. The mode
itself already existed in src/voice/loop.mjs and nothing exposed it.

- **src/voice/live.mjs** — composes the loop's own runtime detection, the product's EARS status and admission's
  verdict into one status, and turns the mode on or off.
- **Bus capabilities** — voice_live_status (class 0, read) and voice_live_set (class 1, operator-approved).
- **Routes** — GET /api/voice/live and POST /api/voice/live with a body of { on: true|false }.

## The rules the control follows

1. **Off by default.** Push-to-talk is the default mode and the microphone is closed until LIVE is on.
2. **The precondition is the runtime, measured.** A wake-word mode needs a wake-word runtime and a
   speech-to-text runtime; while either is missing, turning LIVE on REFUSES and the microphone stays closed.
3. **The refusal names what is missing**, and admission's own note is reported verbatim beside the verdict.
4. **Turning LIVE off is always allowed.**

## What the probe measured, against the real daemon

- **Status before:** on false, mic muted, state SLEEPING, qualified false, missing exactly one thing —
  the sherpa-onnx KWS wake-word runtime. EARS: hot false, stt_available true, stt_backend whisper.cpp-cli.
  The loop's own detector reports the ffmpeg whisper filter, whisper-server, KWS and Silero VAD all unavailable
  and SAPI speech available. Admission: admitted true, reason PTT_STT_LOCAL, note "KWS wake-word and continuous
  conversation are not qualified."
- **Turning it on:** refused with LIVE_NOT_QUALIFIED through the operator-approval path, with a receipt id.
  Afterwards the microphone was still closed — hot false, no recording active.
- **Turning it off:** on false.
- **Teardown:** the daemon stopped and both ports are closed.

## Two defects found while measuring, and fixed

1. **The control first claimed a missing speech-to-text runtime that exists.** The loop's detector knows only
   the ffmpeg whisper filter and whisper-server; the product's EARS runs the whisper.cpp CLI, and on this
   machine that is the one present. The qualification now reads both views.
2. **The first fix read a Promise.** audio.status() is asynchronous, so the EARS block came back null; it is
   now awaited.

After both fixes the missing list names only what is actually missing.

## What is NOT done

- **The visible control on the face is not built.** It is blocked behind phase 7's acceptance: adding to the
  face would change the very thing the operator is being asked to accept, so the face is not touched.
- **The spoken answer is not measured.** The goal asks for a spoken answer with no network call and every stage
  timing recorded; no stage timings are recorded today and no such run was made. This does not depend on the
  face, and it is the next increment.

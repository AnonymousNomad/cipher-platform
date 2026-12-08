# Phase 9 — a spoken answer under capture: the speech stage makes no network call

**Date:** 2026-12-08 · **Status: MEASURED for the speech output stage. The LIVE turn itself was NOT produced, and
this file says exactly why.**
**Evidence:** this file, evidence/phase-09-spoken-run.json, evidence/phase-09-spoken-egress.json
**Probe:** scripts/phase09-spoken-probe.mjs
**Product, uncommitted:** E:\pc-manager\src\voice\turn.mjs, src\workstation\index.mjs, src\server.mjs

## What was built

src/voice/turn.mjs produces the receipt the goal asks for: one row per stage — CAPTURE, STT, THINK, TTS — each
carrying whether the stage ran, how long it took, and, when it did not run, why. **A stage that did not run is
recorded as not run; it is never given a timing it did not have.** The turn opens no microphone and does not
enable the always-ready mode: LIVE's own control decides that, and its refusal is not bypassed here.

The bus carries voice_spoken_turn (class 1, operator-approved) and the daemon serves POST /api/voice/turn.

## What was measured

- **The turn refuses, and says so.** With the session asleep the receipt reports THINK as run and refused —
  error SLEEPING, detail "voice session is sleeping; enable Always-Ready first" — with CAPTURE and STT not run and
  TTS not run. The refusal carries a receipt id through the approval path.
- **The speech output stage, on its own.** POST /api/voice/speak answered with backend piper-neural, fallback
  false, and a synthesis time of 18.2 s in this run (6.9 s in the previous one).
- **No network call.** Under an ETW capture attributed by process id and a socket-table sampler, the verdict was
  ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE (both instruments), with both controls detected — the hold control's
  external connection was seen five times in the socket table while the daemon's tree showed loopback only.
- **Teardown:** the daemon stopped and both ports are closed.

## A defect found while measuring, and fixed

The receipt first omitted an error field when the turn refused, so the bus reported the capability as
CAPABILITY_FAILED instead of returning the receipt. The receipt now names its own failure.

## What is NOT claimed

- **LIVE did not produce a spoken answer.** It cannot on this host: the wake-word runtime is missing, so LIVE
  refuses, and the turn refuses behind it. The goal's item is not met.
- **The full turn's stage timings were not measured in one run**, because the turn refuses before any stage can
  produce an answer.
- **The TTS timing in a receipt is the time for the speech call to start playback**, not the playback itself; the
  backend's own synthesis time is reported separately.

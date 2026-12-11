# Visible LIVE Control Implementation Plan

> **Status: EXECUTED 2026-12-11.** Outcome and evidence: `evidence/phase-09-live-control.md`.
> The card was first built in the RIGHT rail, the real render measured that placement as broken, and it was
> moved into the LEFT rail's void. The plan below is corrected to what was actually built.

**Goal:** Add one operator-controlled LIVE card to the accepted LOCAL face without implying that armed wake-word mode means microphone audio is flowing.

**Architecture:** Extend the existing `/api/voice/live` projection with an explicit capture-reality block. Add a focused browser module that reads GET and writes POST through the existing same-origin session and CSRF path; leave the continuous capture loop out of this increment.

**Tech Stack:** dependency-free Node.js ES modules, browser JavaScript, existing instrument CSS, node:test, the existing real-daemon Edge render/drift instruments.

## Global Constraints

- Push-to-talk remains the default; microphone OFF until LIVE is enabled.

- Never render `wake_ready`, `hot`, or runtime presence as live capture evidence.

- Preserve the two-tab accepted face and existing product files; no refactor or product commit.

- Test with a scratch CIPHER_HOME; preflight resources; stop every spawned process.

## Task 1 — Behavioral contract (DONE)

- `E:/pc-manager/tests/desktop-live-control.test.mjs` — 8 assertions: unreadable route, unqualified runtime,
  armed-but-not-capturing, a real one-shot recording, an unreported capture projection, the CSRF POST, a
  refused POST painting the real refusal, and the two-tab markup with the LIVE card shipped.
- `E:/pc-manager/tests/voice-live-capture-projection.test.mjs` — 3 assertions: an active recording, an inactive
  one, and an unreported recording that must stay unreported rather than read as `false`.
- Both were written before the implementation and observed red. Both now pass: 11 of 11.

## Task 2 — Minimal implementation (DONE)

- `src/voice/live.mjs`: `captureReality(earsStatus)` exposes `continuous_loop: "NOT_IMPLEMENTED"` separately
  from the measured `recording.active` / `recording.phase`; an absent recording state stays `null`.
- `src/ui/desktop/live-control.js`: `liveControlModel(answer)` is pure; `createLiveController` polls
  `GET /api/voice/live`, POSTs `{ on: true|false }` with `x-cipher-csrf` taken from `/api/session`, and manages
  the disabled and busy states. Only `textContent` is written.
- `src/ui/desktop/index.html`: one LIVE card with `live-state`, `live-capture`, `live-note` and `live-toggle`.
- `src/ui/desktop/design-instrument.css`: compact LIVE styling in the instrument language, no independent animation.

## Task 3 — Placement, measured (DONE, and corrected once)

- The card was first inserted into the RIGHT rail between MODEL IDENTITY and LIVE METRICS.
- The real render measured that placement as broken: the rail needed 871 px of a 780 px column, MEMORY
  overlapped the footer and ran past the viewport, and the transcript grew from 579 to 672 px.
- Measured correction: the RIGHT rail is 91% full, the LEFT rail is 63% full with a ~300 px void below
  AUTHORITY. The card was moved into that void. 11 of the 15 accepted regions keep the same rectangle and the
  same drift delta; the right rail's markup was not touched.

## Task 4 — Real render, round trip and evidence (DONE)

- `scripts/phase07-render-face.mjs` now captures OFF, clicks the real LIVE button, captures ARMED, then clicks
  back and captures the return to OFF, recording the state and the wait at each step.
- `scripts/phase07-drift.mjs` measures the per-region drift against `references/ui-benchmark-face.png`.
- `scripts/phase09-layout-measure.mjs` measures the shipped face's layout without a daemon, for the layout work.
- All three browser instruments now kill and count only their own profile's processes (D74).
- Evidence written: `evidence/phase-09-live-control.md`.

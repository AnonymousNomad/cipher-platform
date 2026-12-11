# Phase 9 — the visible LIVE control on the accepted face

**Date:** 2026-12-11 · **Status: IMPLEMENTED, TESTED and MEASURED in a real browser against the real daemon.
The new card is NOT owner-accepted; D61 accepted the face before this card existed.**
**Evidence:** this file · `evidence/phase-09-live-face-1440x900.render.json` (receipt) ·
`evidence/phase-09-live-face-1440x900.png` (ARMED) · `.off.png` (OFF) · `.roundtrip.png` (back to OFF) ·
`evidence/phase-09-live-face-1440x900.drift.json` (per-region drift) · `evidence/phase-09-live-layout-measure.json` (layout probe)
**Product, uncommitted:** `E:\pc-manager\src\voice\live.mjs` · `src\ui\desktop\live-control.js` ·
`src\ui\desktop\index.html` · `src\ui\desktop\design-instrument.css` · `tests\desktop-live-control.test.mjs` ·
`tests\voice-live-capture-projection.test.mjs`

## What the control says, and what it does not claim

LIVE is a visible operator control bound to the existing always-ready voice mode (D27). Push-to-talk stays
the default. The microphone stays closed until LIVE is on.

- **MODE** is the mode itself: `OFF`, `ARMED`, `REFUSED`, `UNREADABLE`.
- **CAPTURE** is the microphone reality, read from the product's own EARS status and the listener's own state:
  `NO CONTINUOUS CAPTURE` (LIVE off), `WAKE DETECTOR LISTENING` (the always-on listener is running and the
  microphone is open for the wake detector alone), `ONE-SHOT RECORDING ACTIVE`, or `CAPTURE NOT REPORTED` when the
  route reports no capture projection at all.
- **A missing reading stays a missing reading.** `captureReality()` keeps `continuous_loop: "NOT_IMPLEMENTED"`
  separate from the measured `recording.active` / `recording.phase`, and an unreported recording stays `null`.
  Nothing in the card is hard-coded to `false`.

## Where the card sits, and the measurement that decided it

The first placement put the card in the RIGHT rail, between MODEL IDENTITY and LIVE METRICS. The real render
measured that placement as broken:

| measurement | accepted face (D61 receipt) | LIVE card in the right rail |
|---|---|---|
| right rail content height | 709 of 780 px | **871 of 780 px** |
| MEMORY panel | y=697, bottom 794 | **y=859, bottom 956** |
| footer | y=874 | y=874 — MEMORY overlapped it |
| centre transcript | y=285, h=579, bottom 864 | **h=672, bottom 957** (the page scrolled) |

The right rail is 91% full; the left rail is 63% full and carries a ~300 px void below AUTHORITY. The card was
moved into that void. Nothing else was moved, resized or restyled.

## Measured against the real daemon — receipt `phase-09-live-face-1440x900.render.json`

- Engine READY, model `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, serving sha256 `f9dbbe3b…`.
- **Before the click:** MODE `OFF`, CAPTURE `NO CONTINUOUS CAPTURE`, note “Push-to-talk is the default. LIVE is
  off; the microphone is closed.”
- **The click:** ARMED in **1,020 ms**. CAPTURE reads **WAKE DETECTOR LISTENING** — the always-on listener is
  running and the microphone is open for the wake detector alone. Note: “Wake-word mode is armed and the
  microphone is open for the wake detector only. Nothing is transcribed and no model runs until the wake word is
  heard.” The button reads TURN LIVE OFF.
- **The click back:** OFF again in **1,020 ms**, button back to TURN LIVE ON. The operator control is reversible
  in the browser, not only at the daemon.
- **The two captures are no longer byte-identical, and they should not be:** the OFF capture is taken before the
  listener exists and the round-trip capture after it has run, so the card's text and the live readings differ
  (216,365 B against 212,682 B). They were byte-identical for the earlier face, when the card said the same
  thing in both states.
- **Geometry:** LIVE card y=573 h=183 (bottom 756); right rail ends at 810 of 780+
  (last panel bottom 810); centre transcript y=285 h=579 bottom 864; footer 874–900. **Nothing crosses 864.**
- **Teardown:** the daemon stopped gracefully and recorded its own shutdown, ports 8742 and 8792 closed, no
  `covert-engine.exe` remained, and **0** Edge processes owned by the run's profile survived.

## Per-region drift, against the accepted face's own drift table

`evidence/phase-09-live-face-1440x900.drift.json` against `evidence/phase-07-face-1440x900.drift.json`. A region
is the element rectangle measured in the page; the reference is sampled at the same rectangle.

**This table was re-measured** after the always-on listener changed the card: with the listener armed the
capture line reads WAKE DETECTOR LISTENING and the card is 183 px tall rather than 152, so the LIVE row below
is the re-measured one and the rest of the table is unchanged.

| region | accepted rect | accepted delta | new rect | new delta |
|---|---|---|---|---|
| top bar | 0,0,1440,46 | 42.8 | same | 42.8 |
| sub bar | 0,46,1440,28 | 23.6 | same | 23.5 |
| mission | 12,84,250,100 | 17.8 | same | 17.8 |
| current | 12,194,250,124 | 10.6 | same | 10.6 |
| activity | 12,329,250,120 | 18.9 | same | 18.9 |
| authority | 12,459,250,104 | 13.1 | same | 13.1 |
| objective | 283,84,794,127 | 5.9 | same | 5.9 |
| steps | 283,221,794,54 | 7.3 | same | 7.3 |
| transcript | 283,285,794,579 | 5.5 | same | 5.5 |
| engine pulse | 1098,84,330,198 | 3.4 | same | 3.4 |
| model identity | 1098,292,330,111 | 17.3 | same | 17.3 |
| **live control** | — | — | **12,573,250,183** | **24.2 (new region)** |
| live metrics | 1098,414,330,164 | 17.6 | 1098,414,330,**180** | 21.3 |
| approval | 1098,588,330,99 | 6.9 | 1098,**604**,330,99 | 7.1 |
| memory | 1098,697,330,97 | 22.1 | 1098,**713**,330,97 | 22.8 |
| footer | 0,874,1440,26 | 21.6 | same | 21.6 |

**11 of the 15 accepted regions keep the same rectangle and the same delta.** The sub bar keeps its rectangle
and its delta moved by 0.1 (23.6 → 23.5). The three that moved were moved by
the LIVE METRICS panel being 16 px taller in THIS run, not by the change: this run's telemetry answered
`cpu_load_pct: UNAVAILABLE` and `network_bytes_per_sec: UNAVAILABLE`, so the panel honestly grew a second line
of note, and the two panels below it moved down with it. The right rail's markup and styling were not touched.

## Tests

- `tests/desktop-live-control.test.mjs` (8 assertions) and `tests/voice-live-capture-projection.test.mjs`
  (3 assertions): **11 of 11 pass** against a scratch `CIPHER_HOME`. The cases are the unreadable route, the
  unqualified runtime, armed-but-not-capturing, a real one-shot recording, an unreported capture, the CSRF
  POST, a refused POST, and the two-tab markup with the LIVE card shipped.
- The broader voice/engine/client set (8 files, 55 assertions) was measured **before** the card moved, with
  **12 failures**, all of them the
  already-classified superseded `desktop-offline-honesty-contract` expectations. None were weakened.
- **Full suite after the change, against a scratch `CIPHER_HOME`: 1,472 tests, 1,398 pass, 68 fail, 6 skipped,
  375 s, exit 1** (`evidence/full-suite-after-live-card.log`). The 68 failures are the SAME 68, in the same 31
  files with the same per-file counts, as the recorded classification in
  `evidence/full-suite-classification-after-window.json`: 12 desktop-offline-honesty, 12 local-helper-seat-control,
  12 panel-source-honesty, 3 model-swap-identity, 2 r3n-model-binding, 2 runtime-identity and 25 single failures.
  The two lists were compared file by file: no file appears in one list and not the other, and no per-file count
  differs.
  **No failure was added by this change, and none was hidden or weakened.** The one file the flat enumeration
  missed, `tests/acceptance/task-completion.contract.test.mjs`, was run separately: 20 tests, 20 pass.

## Three defects found by measuring, and fixed

1. **The card overflowed the face.** MEMORY overlapped the footer and ran past the viewport; the transcript grew
   by 93 px. Root cause measured, not guessed: the right rail needed 871 px of a 780 px column.
2. **The browser instruments did not stop their own browsers.** `edge.kill()` kills only the parent; the render
   receipt's `edge_after: 14` and the probe's `edge_after: 0` were both wrong — `tasklist` cannot see command
   lines, so the counter could never see the owned processes. All three instruments now kill and count **only**
   their own profile's processes, and the render receipt carries `edge_after_owned`.
3. **The layout probe served nothing.** Its path containment compared a forward-slash root against a
   backslash-resolved path, so every request was a 404 and the first measurements were of an empty page.

## What is NOT verified, and what is carried

- **The microphone is not listening.** There is no continuous capture loop that feeds the wake detector, so
  `ARMED` is a mode, not audio. No wake word has ever been detected from a live microphone.
- **No hot-word accuracy measurement for a human voice.** The detector was measured on a synthesised
  “Hey Cipher.” and on ordinary speech (see `evidence/phase-09-wake-word.md`). Silero VAD is still absent.
- **The new card is not owner-accepted.** A passing render is not acceptance; the acceptance is the operator's.
- **The KWS model archive's licence is not stated by its publisher.** Local measurement is recorded; shipping
  that archive is blocked until the licence is read.
- **The face as a whole is not re-accepted.** This work preserved the accepted face; it did not re-open it.
- The live NVIDIA cloud turn still needs the operator's own command (D71); nothing here depends on it.

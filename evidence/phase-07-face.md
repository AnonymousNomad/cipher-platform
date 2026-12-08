# Phase 7 — the client face: rendered, measured, not yet accepted

**Date:** 2026-12-08 · **Status: IN PROGRESS — rendered against the real daemon, drift measured per region,
the metrics defect diagnosed and fixed; NOT ACCEPTED: the acceptance is the operator's eye**
**Evidence:** `evidence/phase-07-face-1440x900.png`, `.render.json`, `.drift.json`,
`evidence/phase-07-telemetry-probe.json`
**Scripts:** `scripts/phase07-render-face.mjs`, `scripts/phase07-drift.mjs`,
`scripts/phase07-telemetry-probe.mjs`, `scripts/phase07-evidence-table.mjs`

**Gate (ledger row 7):** rendered images compared by eye against `references/ui-benchmark-face.png`, with
per-region drift measured and reported. A green test run is not acceptance.

## What was built

`E:\pc-manager\src\ui\desktop\`: `index.html`, `design-instrument.css`, `app.js`, `command-centre.js`,
`work.js`, `cloud.html`, `cloud.js`, `design-cloud-ui.css`, `cloud-task.mjs`, `icon.svg`. Two tabs, exactly:
`01 LOCAL` and `02 CLOUD`. The terminal line (`┌─[operator@cipher]─[~]` / `└──╼ $`) sits inside the
instrument face, and talk / plan / build are composer modes, never tabs.

## How it was rendered

The product's own daemon on a scratch home (port 8742, engine 8792); the certified resident READY, live digest
`f9dbbe3b…`; a headless browser on its own profile directory, driven over the DevTools protocol at 1440x900;
every panel's rectangle measured in the page before the capture. The daemon was stopped through its own stop
path, both ports closed, 0 `covert-engine` processes, and the browser process count was the same before and
after.

## LIVE METRICS — diagnosed and fixed

The card's cells stayed `NOT MEASURED` although the route answered. A direct read of
`/api/workshop/telemetry` settled it (`evidence/phase-07-telemetry-probe.json`): HTTP 200, 48,184 ms on a
cold probe, body `{ schema, sampled_at, signals }`. **The readings live under `signals`**, and the reader
looked for `cpu_load_pct` at the top level, found nothing, and printed NOT MEASURED for a machine that can
measure. The reader now reads `body.signals`, so each cell shows the product's own tri-state — a value,
`UNAVAILABLE`, `UNSUPPORTED` or `STALE` with its age — and the card names any sensor that did not answer.
The capture after the fix shows a real CPU reading.

The first read takes about 48 seconds on a cold probe, far longer than the ten seconds its module predicts,
so the capture waits for the cell to leave its initial state rather than for a fixed delay.

## By eye, against the reference

**What matches.** The three-column command-centre layout; MISSION / CURRENT / ACTIVITY / AUTHORITY on the
left; the objective card, the six-step row and the transcript with its state rail and composer in the centre;
ENGINE PULSE with its pulse line, MODEL IDENTITY, LIVE METRICS, APPROVAL and MEMORY SUBSTRATE on the right;
the top bar with emblem, tabs, engine chip and OPERATOR pill; the sub bar and the footer. The violet, cyan and
copper edge bars are present, and so are the cyan rails beside the centre column.

**What differs, named plainly.**

- **The plate is flatter.** The reference is a brushed plate with a visible value range; mine reads as a
  near-flat dark surface with a fine streak. The streak was strengthened once and the range is still narrower.
- **The top bar is the largest measured difference.** The reference's bar carries three tabs, a brighter
  wordmark and a wider pill row; mine carries two tabs by the owner's decision, so its mean colour sits well
  below the reference's at the same rectangle.
- **The pulse card's big word is the verdict** (`READY`), with tokens-per-second and first-token beside it as
  NOT MEASURED, because the product's `/api/turn` carries no measurement when no turn has run. This follows
  the platform's own rule that the face shows verdicts rather than confidence.
- **The transcript is empty**, because a scratch home has no turns. It says so in a sentence.
- **The model name is the real artifact name** (fifty characters) where the reference shows a short one. It
  wraps at its own separators rather than mid-word.
- **The reference's amber "INSTRUMENT STUDY - NOT BUILT - SAMPLE READINGS" stamp is absent.** That stamp is
  the reference's own label for sample data, and this render is not sample data.
- **Two tabs, not three**, by the owner's decision.

## The cloud tab, captured

`evidence/phase-07-cloud-1440x900.png` is the same capture method on `/desktop/cloud.html`. It shows the
four slots the product declares — MiniMax, NVIDIA NIM, AMD Token Lab (plan) and AMD Token Lab (plan 2) —
each reading `OFF - CREDENTIAL ABSENT - CEILING NOT SET - EGRESS DECLARED - NOT DISCOVERED`; the honesty
block derived from the receipts (`FIXTURE`, `NOT_A_MODEL_RESULT`, `NOT_RUN`, `NONE`, `0` credits,
`NONE_SPENT`, `UNVERIFIED`); the mission seat, which says "Choose a slot before a mission can run." and
offers no run until one is chosen; receipts `NONE RECORDED`; discovery `NOT DISCOVERED`; and typed limits
`no typed limit recorded`. No key value appears anywhere on the surface: it renders presence only.

This is the cloud tier on a machine with no credential, so every cell is a true state rather than an empty
one. It is not a capture of a cloud turn; no provider was contacted.

## The contracts

40 of 43 pass across the eight client contract files. The three failures are assertions the two-tab decision
supersedes:

- `cloud-surface-contract`: the navigation must label a third tab `<i>03</i>CLOUD`. The face has
  `01 LOCAL` and `02 CLOUD`.
- `ui-icon-declared` and `ui-inline-script-csp`: "expected several shipped UI pages, found 2". The removed
  client shipped nine pages across five surfaces.

Nothing was weakened to make a test pass. The properties those two tests also check were read directly: both
pages declare `icon.svg`, which exists on disk, and neither page carries an inline script or an inline
handler.

## What is NOT established

- **Acceptance.** A passing run is not acceptance, and this agent's eye is not the operator's.
- **No pairing page exists.** The removed client shipped `src/ui/nextgen/pair.html`; it was not rebuilt. The
  face never shows pairing UI on this device.
- **The drift is a colour-and-structure measure at fixed rectangles**, not a judgement of likeness.

## The capture after the fix

Readings the page showed at capture: chip `READY` - pulse `READY` - model `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` - build `covert-engine-inprocess-b11946-gemma4-r7-20261117` - "The engine is ready." - CPU `14 %` - memory `1` records - events `NONE REPORTED` - authority `0 decisions`.

Engine at capture: `{"ready":true,"phase":"READY","model":"E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf","serving_sha256":"f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc"}`. The capture waited 5031 ms for the metrics cell to leave its initial state.

| region | rectangle (x, y, w, h) | render mean RGB | reference mean RGB | delta | render luminance spread | reference luminance spread |
|---|---|---|---|---|---|---|
| top bar | 0, 0, 1440, 46 | 25.8, 31, 37.1 | 52.4, 55.5, 60.1 | 42.8 | 17.8 | 24.2 |
| sub bar | 0, 46, 1440, 28 | 30.4, 35.6, 40.9 | 47.4, 48.6, 51 | 23.6 | 25.7 | 22.5 |
| mission | 12, 84, 250, 100 | 28.4, 32.9, 42.3 | 39.1, 43.8, 51.6 | 17.8 | 22.9 | 36.3 |
| current | 12, 194, 250, 124 | 32.1, 38.4, 46.6 | 39.1, 44.5, 51.8 | 10.6 | 34.5 | 36.4 |
| activity | 12, 329, 250, 120 | 31.6, 37.6, 46.4 | 23, 27.7, 32.8 | 18.9 | 32.9 | 29 |
| authority | 12, 459, 250, 104 | 31.2, 35.6, 44.6 | 25.4, 28.7, 35.1 | 13.1 | 29.3 | 34.6 |
| objective | 283, 84, 794, 127 | 29.2, 34.5, 40.6 | 28.2, 30.6, 36.3 | 5.9 | 27.6 | 48.2 |
| steps | 283, 221, 794, 54 | 23.5, 28.7, 34.3 | 28.7, 32.5, 37.5 | 7.3 | 7.1 | 27.4 |
| transcript | 283, 285, 794, 579 | 17.6, 22.2, 26.7 | 21.6, 24.6, 29.6 | 5.5 | 11.2 | 31.3 |
| engine pulse | 1098, 84, 330, 198 | 28.8, 33, 41.1 | 29.8, 30.1, 39.6 | 3.4 | 29.5 | 39.9 |
| model identity | 1098, 292, 330, 111 | 34.3, 41.4, 47.4 | 26.4, 30.3, 36.6 | 17.3 | 40.8 | 39.3 |
| live metrics | 1098, 414, 330, 164 | 29.2, 35.4, 42.6 | 21.3, 25, 30.8 | 17.6 | 28.6 | 29.4 |
| approval | 1098, 588, 330, 99 | 30.2, 34.9, 39.9 | 33.6, 29.5, 42.6 | 6.9 | 28.2 | 37.7 |
| memory | 1098, 697, 330, 97 | 28.9, 33.1, 42.7 | 19.7, 21.2, 26.5 | 22.1 | 23.8 | 25 |
| footer | 0, 874, 1440, 26 | 24, 28.9, 33.5 | 13.6, 16.2, 19.4 | 21.6 | 20.1 | 18.3 |

Images: render 1440x900, reference 1440x900.

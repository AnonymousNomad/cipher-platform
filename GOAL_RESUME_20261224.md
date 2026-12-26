# Goal resume brief — Cipher Platform

Goal `tg_tg6ew1p33vmxeph0k1`. Written 2026-12-24 by minimax (MCode) while the lane is parked by the
owner and nothing Cipher is running. Every line below was checked against files on disk this
session, not against memory.

## 1. The objective's own DONE-WHEN list, against evidence

| Item | State | Evidence |
|---|---|---|
| A local turn and a cloud turn emit the same evidence schema in the same UI | MET | one turn-evidence shape (D222) |
| A model is served from measured evidence; an unmeasured model is never served silently | PARTIAL | the certified gate and the model certification record refuse an unmeasured model; but the repository README states `cipher` and `cipher-omni` "were measured before the r8 cutover and their r8 battery has not been re-run" |
| An approval executes at most once per durable record, across processes | MET | `b923ba1` (WS-2 item 2) |
| No key value is ever read, logged, hashed or stored | MET | product law; also honoured in this session's provider diagnosis |
| The client renders the approved face and the drift is measured per region and reported | NOT MET | `plans/FINISH_LINE_PLAN_20261223.md:70` and `:183` |
| LIVE produces a spoken answer with no network call, and every stage timing is recorded | PARTIAL | the listener, the microphone capture and the timings all exist and are tested; what is missing is one live run from a real microphone |
| A clean install from the artifact passes, keyed to the artifact hash | MET | clean-install gate 9/9 on the tracked tree; portable acceptance 7/7 keyed to zip SHA-256 `c9649eef…` (`evidence/portable-acceptance-20261224.json`) |
| The record states what is implemented, tested, verified and not verified | MET | D224, D225 |

## 2. What the two open items actually need

### Face drift (per region, measured and reported)

The plan's own words (`FINISH_LINE_PLAN_20261223.md:183`): "no reference capture, region map, metric
or report exists (`scripts/capture-desktop-face*.mjs` are CDP screenshots only). To satisfy it:
freeze a reference capture at a fixed viewport, bind a region map to the stable element ids in
`index.html`, choose a per-region metric + threshold, and emit a report that names intended
changes."

- **Exists:** `scripts/capture-crops.ps1` with `scripts/capture-crops.regions.json` (two region
  sets, declared as fractions of the source image; it records the pixel rect, the source hash and
  the crop hash), the CDP screenshot scripts, and audit shots under `audit-20261223/ui/`.
- **Missing:** a frozen reference capture, a region map bound to element ids, a metric with a
  threshold, and the report.
- **Owner decision pending** (`FINISH_LINE_PLAN_20261223.md:326`, item 8): "Face drift measurement
  (master goal item): in scope after the receipts render, or drop the item?"

### LIVE voice

- **Exists, verified in the files today:** `src/voice/wake-listener.mjs` is the always-on
  listener - it captures short windows, runs the local keyword spotter, hands a detection to the
  voice turn, suspends while Cipher is speaking and deletes each window. `src/voice/live.mjs` wires
  it to the operator's LIVE switch and reports `continuous_loop` as implemented. Microphone capture
  is local ffmpeg DirectShow in `src/capabilities/audio.mjs` ("nothing leaves the machine"). The
  KWS runtime is installed and probed by running it (D72). Stage timings are recorded and shown.
- **Correction to what the earlier note said:** D72 (2026-12-11) stated that no capture loop fed the
  detector. That is no longer true - the loop exists, and it has tests
  (`tests/voice-wake-listener.test.mjs`, `voice-wake-utterance.test.mjs`,
  `voice-live-capture-projection.test.mjs`, `voice-live-off-on.test.mjs`). The gate runs
  `tests/**/*.test.mjs`, so they are inside today's 2,094/2,094 run - that follows from the command
  shape, because the gate log prints test titles rather than file names.
- **Missing:** one live run in which a real microphone capture produces a detection and a spoken
  answer with no network call. The listener's own comment says the wake path is proven through a
  file seam (`CIPHER_WAKE_SOURCE_FILE`) - "how the wake path is proven without a microphone". That
  is what the evidence shows; the microphone run is not on record.
- **Do not cite as green:** `evidence/full-suite-after-wake-listener.log` (2026-12-11 14:55) is a
  historical RED run - 1,501 tests, 1,427 pass, 68 fail, 6 skipped.

### Model serving truth

The resident tier is served on r8 under a digest pin whose 4/4 battery was run on an earlier engine
build. Re-running the r8 battery for `cipher` and `cipher-omni` is what would close the "served
from measured evidence" item. Detail and a second finding:
`evidence/model-certification-record-20261224.md` — the live record dates `cipher` to 2026-11-17 and
`cipher-omni` to 2026-11-20, both before the r8 cutover (2026-12-22), and `recordCertification`
writes no engine field at all, so a certification is bound to a model digest and a date but not to
the engine it was measured on. Adding `engine_build_id` to the recorded entry is the small change
that makes the record answer the question without inferring it from dates.

## 3. Preconditions to resume

- The Cipher daemon is stopped at the owner's request (ports 8741 and 8788 closed at 09:38, 8.5 GB
  RAM free). Every open item above needs the daemon and the engine back up.
- The lane is parked; the owner is starting the game-engine project in a new session.

## 4. What this session added toward the objective

- The portable artifact: builder, first-run bootstrap, and an acceptance run keyed to the artifact
  hash (D225). That closes the "clean install from the artifact" item in substance.
- Delegation Mode in the Advisor shape (D224).
- `THIRD_PARTY_NOTICES.md` for what actually ships. Licence gate: `libomp.dll` is NOT VERIFIED and
  the engine licence has a recorded conflict (crate manifest MIT vs an older Apache-2.0 row) - both
  must be settled before any public release.
- Licence-gate reading for `libomp.dll`: `evidence/libomp-licence-reading-20261224.md`. The upstream
  ggml/llama.cpp build installs `LICENSE-LLVM-OpenMP` beside `libomp.dll`; our runtime directory has
  no licence file, so the text that belongs with this DLL is missing from the artifact. That is the
  concrete gap, and it does not need a new model or engine download to close.
- Engine licence conflict, with what each side rests on: `evidence/engine-licence-reading-20261224.md`.
  The MIT claim is a declaration in the crate manifest; the Apache-2.0 row in the notices file has
  "n/a — not in this repo" as its source and no reading behind it. One line from the operator settles it.

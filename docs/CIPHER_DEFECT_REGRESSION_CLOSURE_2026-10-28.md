# CIPHER — DEFECT AND REGRESSION CLOSURE REPORT

**Date:** 2026-10-28
**Scope:** operator-reported voice-input failure plus defects found during the complete functional audit.
**Source:** `E:\pc-manager` (`main`)
- Audit source checkpoint: `0d61817`
- Operator installed build after first repair: `2.0.0-barry-rc1`, package commit `720c3f0`, settings/marker edition `operator`
- Corrected RC artifact: being rebuilt at/after `0d61817` as `2.0.1-barry-rc1` (pending Resource Admission)
- Evidence: `artifacts/barry-capabilities-20261028/`, `C:\Users\Public\CipherRC1Evidence`, private mirror under `C:\NomadicLabs\control-plane\private\barry\evidence\`

## 1. Operator-reported voice-input failure (P1)

### Observed
The talk/record button responded, the operator spoke, and no usable transcription reached the conversation.

### Root cause
The **live operator backend was an older build** than the EARS implementation:

- Backend process: `node.exe src/main.mjs` from `C:\Users\Grey_\AppData\Local\Programs\Cipher\backend`
- Installed `audio.mjs` mtime `2026-10-26 14:54`, size 7,438 bytes, **no whisper-cli candidates**, ffmpeg-whisper-filter only
- The installed ffmpeg 9.0.2 essentials build has **no whisper filter**
- Live `/api/audio/listen` reproduced the failure: `ok:false`, `NO_TRANSCRIPT`, `whisper produced no text`, **~0.3 s**, meaning it never performed a real capture/STT cycle
- The desktop host and UI were also the older app, so the new EARS UI path was not present

This was a **stale deployment**, not a defect in the new EARS implementation.

### Correction
1. Repaired the operator installation in place from the private RC package with `-Edition operator`, preserving `E:\CipherHome`, settings, ports and provider.
2. Verified the repaired backend:
   - `stt_backend: "whisper.cpp-cli"`
   - `whisper_model: "C:\CipherModels\whisper\ggml-base.en.bin"`
   - `capture_device: "Microphone (Realtek High Definition Audio)"`
   - `reason: "PTT_STT_LOCAL"`
3. Re-ran `/api/audio/listen` on the repaired backend: **~8.8 s**, honest `NO_TRANSCRIPT` because no speech was spoken during the test; this proves the capture → STT path now actually runs instead of failing instantly.

### Physical-microphone verification status
- The physical microphone endpoint is **not muted** (volume 0.941) and capture produces real samples.
- A 5 s no-speech capture peaked around −43.9 dB / RMS −54.9 dB, i.e. ambient level.
- An acoustic speech test through local TTS was attempted, but the **default output device is muted**, so no speech could be injected without changing system state. No system audio settings were altered.
- Therefore **spoken-words end-to-end verification remains BLOCKED** until the operator speaks into the mic or unmutes output for a TTS-based test. The STT pipeline itself is proven with real speech audio via whisper.cpp (Stereo Mix round trip and batch transcription).

## 2. Additional defects found and corrected

| ID | Defect | Severity | Correction | Verification |
|---|---|---|---|---|
| BUG02 | Installed `BUILD.json` could show the package default edition (`barry`) even when settings/marker say `operator` | P2 | Installer now writes `installed_edition`/`installed_at` into the installed `BUILD.json` | code fix; rebuild/deploy pending |
| BUG03 | Deck MIND/SETTINGS claimed “no local STT / STT not installed” after EARS shipped | P2 | Corrected capability text | `scripts/ui-surface-smoke.mjs` 24/24 |
| BUG04 | Failed mic transcription did not distinguish “no words” from “near-silence” | P2 | `listen_once` now returns `audio_level` (peak/RMS/near_silence) and the UI explains near-silence | EARS regression 11/11; level probe on Stereo Mix |
| BUG05 | EARS UI harness could leave a recording active after a failed attempt | P2 test-harness | Clean-user harness now cancels via API and retries up to 3 times | final rerun pending |
| BUG06 | UI surfaces were not smoke-tested as a whole | P3 | Added `scripts/ui-surface-smoke.mjs` covering 10 surfaces + 9 deck sections | 24/24 PASS |

## 3. Regression results after corrections

| Suite | Result |
|---|---|
| `node scripts/ears-tests.mjs` | 11/11 PASS |
| Stereo Mix live round trip | PASS (known clip → local STT → Resident) |
| `node scripts/ui-surface-smoke.mjs` | 24/24 PASS |
| `node scripts/ui-assessment-acceptance.mjs` | 25/25 PASS (synthetic letter fixture; real letter pending approval) |
| `node scripts/model-profile-tests.mjs` | 24/24 PASS |
| `node scripts/model-profile-ui-acceptance.mjs` | 15/15 PASS |
| `node scripts/cyber-sop-adapter-tests.mjs` | 17/17 PASS |
| `node scripts/cyber-sop-ui-acceptance.mjs` | 13/13 PASS |
| `node scripts/letter-gate-tests.mjs` + pending-approval test | PASS |
| `node scripts/first-run-empty-acceptance.mjs` | 20/20 PASS |
| `node scripts/first-run-letter-acceptance.mjs` | 13/13 PASS (synthetic letter fixture) |
| Clean-user Phase 3 (Cyber SOP Harness) | 23/23 PASS under password-authenticated user |
| Clean-user RC installer journey | install → fixtures → launch → UI 28/28 → stop/restart → upgrade → uninstall PASS (run 1) |

## 4. Remaining open issues

1. **Physical-mic spoken-words verification (P1 verification gap):** BLOCKED because speakers are muted and no human speech was available. The repaired backend and STT pipeline are otherwise verified.
2. **Corrected RC artifact rebuild (P2):** pending Resource Admission; the current RC artifact predates the silence-feedback/deck/BUILD.json fixes.
3. **Operator install refresh (P2):** after the corrected artifact is built, refresh the operator install again so the UI includes the deck/silence fixes and `BUILD.json` shows the installed edition.
4. **Barry-machine acceptance:** NOT_EVALUATED; procedure prepared.
5. **Personal letter:** `PENDING_OPERATOR_APPROVAL`; excluded from all candidates and not displayed.
6. **Cyber SOP external execution:** remains hard-disabled; no live security work authorized.

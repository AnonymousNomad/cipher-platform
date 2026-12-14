# CIPHER — BARRY CAPABILITY CHECKPOINT: ASSESSMENT + EARS

**Date:** 2026-10-28
**Base checkpoint:** `d3b46ef` (main)
**Certified release preserved:** source `57a2591`, desktop `b7f632d`, artifact SHA-256 `646c6bfc4447307cb36d8873b42bdf826208daa83243c7c44a47e870b04c590c`
**Barry RC1:** NOT ISSUED. Private letter: gated, not in this repository.

## Delivered in this checkpoint

### Evolving Collaborator Assessment
- `src/assessment/assessment.mjs`: work-evidence-only assessment with R/Y/G items, confidence, provenance, revision/freshness, local persistence, and accept/correct/reject/delete controls.
- Integrated into commissioning (`refreshAssessment` after registry/initiative), the Resident projection, the deterministic `collaborator_assessment` route, and the UI Assessment surface.
- Corrections are local audit records; the assessment cannot grant Authority, execute work, or mutate projects.
- Evidence basis requires real registry/Git evidence; insufficient evidence returns `NOT_READY`/`INSUFFICIENT_EVIDENCE` rather than a fabricated profile.

### Cipher's Ears
- Real local STT: DirectShow capture → 16 kHz mono WAV → local `whisper.cpp` CLI (`ggml-base.en.bin`) with an ffmpeg-whisper-filter fallback.
- Push-to-talk only; microphone is not permanently hot. Visible recording state, elapsed timer, second-press cancel, honest error recovery, and explicit local-only result flags.
- Transcript is inserted into the existing Resident composer and submitted through the normal chat path.
- Streaming/continuous conversation remains explicitly unimplemented and refuses truthfully.

### Private Barry letter gate
- Approved letter remains outside the repository, byte-checked against SHA-256 `b4570345…f233f9a` (2895 bytes).
- Status endpoints never contain letter text. Reading requires the Barry edition, a completed assessment from the Barry workspace, ≥1 project, ≥1 readable Git repository, and ≥1 recommendation.
- Read responses are `Cache-Control: no-store`; evidence records only hash/size/revision. The UI shows the gate first and opens the letter only on an explicit action.

## Verification

Commands run in `E:\pc-manager`:

| Check | Result |
|---|---|
| `node scripts/assessment-tests.mjs` | PASS — 4 strengths, 7 risks, 2 habits, 1 recommendation; R7/Y3/G4; corruption/correction persistence |
| `node scripts/letter-gate-tests.mjs` | PASS — gated before assessment, eligible after complete assessment, hash mismatch fails closed, no content in status |
| `node scripts/assessment-commission-test.mjs` | PASS — briefing includes assessment |
| `node scripts/ears-tests.mjs` | PASS 12/12 — local backend, batch STT, physical microphone capture, cancel, no network egress |
| `node scripts/ui-assessment-acceptance.mjs` | PASS 25/25 — API gating, UI Assessment, Accept correction, letter gate/exact display/no chat leak, EARS recording/cancel, no console errors |
| `node scripts/ears-roundtrip-test.mjs` | EARS_ROUNDTRIP_ACCEPTED — known clip via Stereo Mix → local STT → Resident, 19 chars, no console errors |

### Measured STT performance
10-second 16 kHz mono WAV, `whisper.cpp` base.en, 4 threads, Intel i7-8750H / 15.9 GB RAM:
- Wall: 2.47–3.72 s
- CPU: ~8.25–8.39 s
- Peak working set: ~297.5–298.6 MB
- Backend: `whisper.cpp-cli` (the installed ffmpeg 9.0.2 essentials build has no whisper filter; verified by filter probe)

Evidence copies (private, local): `C:\NomadicLabs\control-plane\private\barry\evidence\20261028\`.

## Truthful limitations
- The UI round-trip used a known non-speech test clip through the Stereo Mix capture device; the physical microphone path was separately exercised and transcribed locally. No private ambient transcript was printed.
- Barry's hardware, model licensing/availability, and personalized model configuration are not yet evaluated.
- Cyber SOP Harness is not yet integrated.
- The Barry edition package, first-run acceptance on Barry's hardware, and any distribution remain gated on operator approval.
- No public GitHub release, public artifact, letter delivery, or letter screenshot was produced.

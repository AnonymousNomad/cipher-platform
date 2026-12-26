# CIRA AND THE LOCAL MODEL LINEUP — plan for the owner's review

**Date:** 2026-12-23 (written while the owner slept; he asked for it to be worked out properly, not taken literally).
**Status:** PLAN. Nothing in this document is built. The decisions are made where the evidence allows; the open questions are numbered in section 6 and each carries a recommendation.
**Evidence:** `E:\cipher-platform\research\MODEL_LINEUP_TEXT_20261223.md`, `E:\cipher-platform\research\MODEL_LINEUP_MEDIA_20261223.md` (every size read from the publisher; fit on this host is arithmetic until a load is measured).

---

## 1. What the owner asked for (2026-12-23, verbatim intent)

Three tabs — 01 LOCAL, 02 CLOUD, 03 CIRA. The CLOUD tab is where he sets up his API endpoints; everything happens locally on the PC. CIRA is the assistant (the equivalent of MiniMax Code's Bunny mode, for local assistant work) that sits above the platform and helps him manage everything, while the chat window is for building and planning. He wants help finding the best models he can run locally for video game development (Bolt is already the NPC model; what else for 3D assets and image generation) and the best model behind CIRA. His lineup principle: the fewest models, each the strongest for one purpose.

## 2. The lineup

### 2.1 Text models (one per purpose)

| Purpose | Model | Size | Licence | State | Evidence |
|---|---|---|---|---|---|
| Resident + vision | Gemma 4 12B Heretic Q4_K_M + mmproj | 8.12 GiB | Apache-2.0 | **download** | Base Gemma 4 12B: MMLU-Pro 77.2, LiveCodeBench 72.0, Tau2 69.0, MMMU-Pro 69.1 against the E4B's 69.4 / 52.0 / 42.2 / 52.6. Heretic MMLU 73.02% against the original's 76.17%; publisher claims 94% fewer refusals. Decode speed unmeasured. |
| Code + planning/debugging | GLM-4.7-Flash-REAP-23B-A3B UD-Q3_K_XL | 10.67 GiB | MIT (declared; full text not read) | on disk, certified 4/4 | Measured here: ngl 22, load 261 s, 15.0 s for one token. SWE-bench Verified 59.2, tau2 79.5, LiveCodeBench 64.0, 202K context. |
| Deep generalist | Gemma 4 26B-A4B UD-Q3_K_XL | 12.02 GiB (+1.11 projector) | Apache-2.0 | on disk, certified 4/4 | MMLU-Pro 82.6, GPQA 82.3, LiveCodeBench 77.1, MMMU-Pro 73.8. Costs the memory window and a ~530 s swap load. |
| NPC / persona + CIRA fast default | Nemotron 3.5 Bolt E4B UD-Q4_K_XL | 4.71 GiB (+0.92 projector) | OpenMDW-1.1 | on disk, certified 4/4 | Measured here: 410 ms reply, 65 s load. Tau2 52.3, ToolSandbox 74.1, instruction following 45.3. |
| Sensory (only if media/voice uses it) | LFM3-Omni-2B | 1.10 GiB | LFM Open License v1.0 (commercial use only below $10M revenue) | on disk, certified | Text-certified on r7 (CPU); ngl 99 unmeasured. |

The E4B resident stays until the 12B passes the 4/4 battery **and** a speed check — a stronger model that answers slowly is a worse resident.

**Vision:** probe the on-disk 26B with its projector first (zero download, strongest vision table). Every projector load is unverified; if it fails, the fallback is the 12B Heretic projector (0.16 GiB).

### 2.2 Media models

| Purpose | Artifact | New disk | Licence | Runtime | Cost here |
|---|---|---|---|---|---|
| Image generation | Z-Image-Turbo Q4_K_M (already on disk, 3.85 GB) + Qwen3-4B text encoder 2.38 GB + VAE 0.32 GB | 2.74 GB | Apache-2.0 | stable-diffusion.cpp (MIT), Windows Vulkan build 31 MB; its doc says 4 GB VRAM | ESTIMATE 1–3 min per 1024x1024 at 8 steps — unmeasured |
| Speech in | whisper small.en 465 MB | 0.47 GB | MIT | whisper.cpp (MIT), 8.7 MB, CPU | ESTIMATE 1–4 s per utterance |
| Speech out | Piper 21 MB + a voice (kristin 61 MB, public domain; or libritts_r 75 MB, CC BY 4.0, 904 speakers) | 0.08 GB | MIT | Piper (already probed by the product) | ESTIMATE 0.1–0.5 s per sentence |
| 3D | TripoSR (keep) | 0 | MIT | already wired | measured 40.7 s per mesh |
| 3D, stronger trial | TRELLIS.2-4B GGUF q4 + shape encoder | 6.92 GB | MIT + Meta DINOv3 for the encoder | trellis.cpp (MIT), Windows Vulkan 13.5 MB | unverified on 6 GB Pascal |

The official Python TRELLIS.2 needs 24 GB of VRAM and is out. No local model does rigging; that stays in Blender.

### 2.3 Disk budget (E: 23.96 GB free today)

12B resident 8.12 + media 3.3 = **11.4 GB**, leaving about 12.5 GB. Adding the TRELLIS.2 trial leaves about 5.6 GB. Nothing is ever downloaded to C: (5.02 GB free).

### 2.4 What to drop, and what never to add

- Remove from the active list (delete only on his named go): Qwen4-35B-A3B 26.76 GB, Swift Qwen4 12.47 GiB, Inkling 11.46 GiB, the 26B heretic 13.48 GiB. None of them can serve on this host.
- Do not add: Qwen3.8-Flash-Next (61.81 GiB minimum), GLM-5.3-Flash (86.69 GiB minimum), any Qwen4 (19.32 GiB minimum complete), or a second coder or vision specialist. One strong model per purpose is the rule.
- The two dead sidecar seats (coder-split, distill-cpu) point at artifacts that no longer exist — decide: re-download the coder model or drop both seats.

## 3. CIRA — what it is

An operations assistant above the platform. It holds his goals, dispatches work to the platform's governed capabilities (goals, missions, subagents), follows up, verifies results and reports. The LOCAL tab's chat stays the builder and planner surface; CIRA is the assistant surface.

What already exists to build on: the goal loop (plans, approvals, receipts, budgets), subagents (spawn, stop, send), pending questions he can answer when he wakes, the evidence ledger, memory layers, the identity chain, the authority matrix, the roster and swap, the sidecar seats, the wake-word stack, the terminal client and the face.

## 4. CIRA — the shape (decisions)

1. **Surface.** A third tab `03 CIRA`. The CLOUD tab becomes endpoint configuration only (slots, keys by name, ceilings, discovery). A cloud turn is an explicit, confirmed action — never a silent pick in the composer.
2. **Service.** `src/cira/*` inside the daemon: its own instruction set, a matters ledger for ongoing work, routines, and a model slot. It calls the platform through the same governed seams, so it has no wider envelope than his own turns.
3. **Model slot.** Switchable at any time (D126). Default: Bolt E4B (fast, measured 410 ms) with escalation to GLM for long or deep turns (202K context, stronger agentic scores). A bake-off battery decides the default by measurement, not by label.
4. **Concurrency.** The engine serves one model at a time. CIRA starts on the resident model and yields to his chat; whether a dedicated sidecar seat for CIRA is worth the VRAM is measured, not assumed.
5. **Authority.** Same matrix as everything else. Class-1 actions need his approval; CIRA opens pending questions and waits; every autonomous run is bounded by a budget (steps, tool calls, time, defers).
6. **Memory.** Shares the platform's memory layers and identity chain; its own matters ledger for ongoing work.
7. **Routines.** Opt-in and bounded. Nothing runs while he sleeps unless he enabled it.
8. **Voice.** CIRA is the voice persona: wake word, a local turn, Piper speech. Voice turns are pinned local.
9. **Cloud.** Local by default. A cloud turn happens only when he asks for it in that turn. Recommendation: Delegation Mode off by default (today the launcher sets ASK, which sends every work turn to a cloud reviewer).
10. **Never.** Bypass an approval, spend credits, merge with Covert Coder, run unbounded, or report a result it did not verify.

## 5. Build order (each phase ends with tests and a DECISION_LOG entry)

- **C0** — the tab and an honest empty state. No control that does nothing.
- **C1** — the CIRA service with a model slot and a read-only assistant surface (status, matters, models, evidence).
- **C2** — dispatch: CIRA opens goals, missions and subagents through the governed seams, with receipts visible.
- **C3** — routines and the wake loop, opt-in and bounded.
- **C4** — voice (wake word, ASR, TTS) pinned local.
- **C5** — the model bake-off and the default; the Discord gatekeeper bot last (D126).

## 6. Open questions for the owner (each with a recommendation)

1. **Download the 12B Heretic (8.12 GiB) as the new resident + vision model?** Recommend yes, then certify 4/4 and measure speed before retiring the E4B.
2. **Vision:** confirm the zero-download 26B + projector probe first; if it fails, 12B Heretic projector or the small LFM3-VL-2B (1.21 GiB)?
3. **Code and planning:** keep GLM, or approve the 12.24 GiB Qwen3.8-27B as a measured challenger? Recommend keeping GLM (already certified and measured here).
4. **CIRA's default model:** Bolt E4B (fast) or GLM (stronger, slower)? Recommend Bolt with escalation, then let the bake-off decide.
5. **Delegation Mode:** off by default, opt-in per turn? Recommend yes — "everything happens locally" contradicts ASK.
6. **Media stack go-ahead:** image runtime (2.74 GB) and speech (0.55 GB) now; TRELLIS.2 trial (6.92 GB) after the first two work?
7. **Voice:** kristin (public domain) or libritts_r (904 speakers, CC BY 4.0) for NPC variety? And replace the default Piper voice, whose licence is unclear.
8. **Named deletion go** for the four unservable model artifacts (about 64 GB on E:)?
9. **The two dead sidecar seats:** re-download the coder model or drop both?
10. **CIRA while he sleeps:** routines opt-in only? Recommend yes.
11. **CIRA memory:** share the platform memory plus its own matters ledger? Recommend yes.

## 7. What is not verified

No download, load or benchmark was run for any new candidate; every "fits" is arithmetic against the measured host ceiling (~15 GiB resident). Vision loads are untested for every projector. GLM's MIT licence text was not readable (404). The 12B's decode speed, Z-Image's time per image on the GTX 1060 and TRELLIS.2 on 6 GB Pascal are all unmeasured. Bolt's 410 ms is a one-token probe.

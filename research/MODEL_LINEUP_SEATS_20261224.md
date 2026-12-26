# MODEL LINEUP — SEATS FOR A SOFTWARE-ENGINEERING AGENT (2026-12-24)

**Scope:** research only. No downloads, no model loads, no installs, no daemon changes. The only file written is this report.
**Machine (measured/briefed):** ASUS ROG GL703GM — Intel i7-8750H (6C/12T), 16 GB DDR4, NVIDIA GTX 1060 6 GB VRAM, Windows 11. Engine: in-process llama.cpp (Vulkan) build `covert-engine-inprocess-b12969-allfam-r8-20261222`, one model resident at a time (concurrent turn refused `ENGINE_BUSY`). Admitted architectures: `lfm2, gemma4, lfm3, qwen2, qwen35, deepseek2, qwen4exp, inkling2_loop` (`E:\pc-manager\src\models\roster.mjs`).
**Disk free measured this session 2026-12-24:** C: 6.7 GB (critical — never used for models), E: 20.9 GB, L: 11.8 GB (`Get-PSDrive`, brief said C: 6.5 / E: 21.0 / L: 11.8 at 15:07 — same state).
**Evidence:** host facts are from `E:\pc-manager\src\models\registry.mjs`, `E:\pc-manager\src\models\roster.mjs`, `E:\CipherHome\state\model-certifications.json`, `E:\cipher-platform\evidence\*` and a live `Get-ChildItem` of the model roots. Model-card facts are from pages opened this session and carry their URL. Publisher benchmark claims are quoted as claims, never as local measurements.

---

## 1. On disk today

Sizes are measured bytes (GB = 10^9, GiB in parentheses where useful). "Context" = configured placement ctx / native ctx as recorded; NOT READ means the record does not state it.

| # | Artefact (path) | Size | Quant | Context | Licence (as recorded) | Registry state | Certification | Current seat | Seat right? |
|---|---|---:|---|---|---|---|---|---|---|
| 1 | `E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` | 5.34 GB | Q4_K_M | 8192 placed / 128K native (Gemma 4 card) | "gemma-4 community licence (heretic uncensored derivative)" | roster `cipher` (resident), R7_CERTIFIED | CERTIFIED 4/4, 2026-11-17 (pre-r8) | Resident brain, all conversation + tool calls | Partly: only certified fast uncensored brain, but E4B-class is weak for real software engineering |
| 1b | `E:\models\gemma4-e4b\gemma-4-E4B-it-mmproj-BF16.gguf` | 0.99 GB | BF16 projector | n/a | same | projector for `cipher` | none (never loaded) | none (vision) | No — vision seat unoccupied |
| 2 | `E:\gguf models\LFM2.5-2.6B-Uncensored-Q8_0.gguf` | 2.87 GB | Q8_0 | 8192 placed / 128,000 native | "UNVERIFIED - not read for this artifact" | roster `lfm25-2.6b-uncensored-q8` (admitted 2026-12-24) | NOT CERTIFIED — battery 2/4 (CODE FAIL, REFUSE FAIL) | None (admitted, cannot serve) | No — turn/swap gate refuses it; REFUSE fail makes it unfit as an agent seat |
| 3 | `E:\models\lfm3-omni-2b\LFM3-Omni-2B-Q4_K_M.gguf` | 1.10 GB | Q4_K_M | 8192 placed / 128,000 native | LFM Open License v1.0 (LiquidAI; commercial only under US$10M revenue) | roster `cipher-omni` (omni), R7_TEXT_CERTIFIED | CERTIFIED 4/4, 2026-11-20 (text, CPU placement, pre-r8) | Omni / "eyes and ears" | Seat right, capability unproven: mmproj never attached; ngl 99 / ctx 8192 unmeasured |
| 3b | `E:\models\lfm3-omni-2b\mmproj-LFM3-Omni-2B-Q4_K_M.gguf` | 0.29 GB | Q4_K_M projector | n/a | same | projector, `mmproj attachment unimplemented` | none | none | No — vision/audio seat unoccupied |
| 4 | `E:\models\nemotron-3.5-bolt-e4b\NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf` | 5.06 GB | UD-Q4_K_XL (engine reports file_type Q5_K_M) | 4096 placed / 131,072 native | openmdw-1.1 (NVIDIA) | roster `nemotron-3.5-bolt-e4b` (npc), R8_CERTIFIED | CERTIFIED 4/4, 2026-12-23 (r8) | NPC / persona | Yes for NPC. Fastest measured tier (410 ms pong ask, 65 s load) and is NOT seated as fast drafter |
| 4b | `E:\models\nemotron-3.5-bolt-e4b\mmproj-F16.gguf` | 0.99 GB | F16 projector | n/a | same | projector, unused | none | none | No — vision seat unoccupied |
| 5 | `E:\models\glm-4.7-flash-reap\GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf` | 11.46 GB | UD-Q3_K_XL | 4096 placed / 202,752 native | MIT (Z.ai GLM-4.7-Flash derivative, Cerebras REAP prune) | roster `glm-4.7-flash-reap-23b-a3b` (planner), R8_ADMITTED_MEASURED | CERTIFIED 4/4, 2026-12-23 (r8) | Deep planner + debugger | Right model, wrong placement: 261 s load, 15 s one-token, ctx 4096 is 2% of native 202K |
| 6 | `E:\models-battery\gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf` | 12.91 GB | UD-Q3_K_XL | 4096 placed / 256K native (Gemma 4 card) | Apache-2.0 tag; links Google Gemma 4 licence (derivative) | roster `gemma4-26b-a4b` (deep), R8_CERTIFIED | CERTIFIED 4/4, 2026-12-23 (r8) | Deep generalist | Yes for offline deep work; 173.5 s isolated load / ~530 s swap, 21.1 s one-token — not interactive |
| 6b | `E:\models-battery\mmproj-F16.gguf` | 1.19 GB | F16 projector | n/a | same | projector, unused | none | none | No — vision seat unoccupied |
| 7 | `E:\models\gemma4-26b-a4b-uncensored-heretic\gemma-4-26B-A4B-it-ultra-uncensored-heretic-Q3_K_M.gguf` (+ `mmproj-BF16` 1.19 GB) | 13.29 GB | Q3_K_M | 4096 tried / 256K native (Gemma 4 card) | Apache-2.0 tag; links Google Gemma 4 licence (derivative) | NOT roster; ARTIFACT_VERIFIED_NOT_ROLE_QUALIFIED | none — two r8 load attempts failed (thrash 13 min at 9.75 GB free; I/O stall at 10.23 GiB window) | Intended uncensored deep seat | No — not loadable as measured |
| 8 | `E:\models\inkling-2-mini\Inkling-2-Mini-UD-IQ3_XXS.gguf` (+ `mmproj-F16` 0.64 GB) | 11.66 GB | UD-IQ3_XXS | NOT READ (tried ctx 4096) | apache-2.0 | NOT roster; ARTIFACT_VERIFIED_NOT_ROLE_QUALIFIED | none — NOT_SERVABLE_ON_THIS_HOST: Vulkan compute buffer 5,856,163,552 B OOM at ngl 11 and 5; CPU admission refused (needs 12.23 GB, had 11.39) | Intended fast general + vision | No |
| 9 | `E:\models\qwen4-35b-a3b\Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf` + `...00002-of-00002.gguf` | 17.21 + 11.52 = 28.74 GB | UD-IQ3_XXS | 1M per roster brief; placed ctx NOT READ | NOT READ in registry | NOT roster; ARTIFACT_VERIFIED_NOT_ROLE_QUALIFIED (both shard digests match publisher) | none — NOT_SERVABLE_ON_THIS_HOST by capacity (16 GB RAM + 6 GB VRAM) | Intended lead coder/planner | No |
| 10 | `E:\models\swift-qwen4-35b-a3b\Swift-Qwen4-35B-A3B-GSQ-RCO-IQ2_S.gguf` | 13.39 GB | GSQ-RCO IQ2_S | NOT READ | NOT READ in registry | NOT roster; ARTIFACT_VERIFIED_NOT_ROLE_QUALIFIED | none — r8 STARTUP_FAILED "invalid split file name": declares split.count=2, 911/912 tensors, no second part in repo | Intended game-dev brain | No — incomplete split, not servable |
| 11 | `E:\models\z-image-turbo\z-image-turbo-Q4_K_M.gguf` | 3.85 GB | Q4_K_M (diffusion) | n/a | Apache-2.0 | NOT roster; ARTIFACT_VERIFIED_NOT_RUNTIME_ADMITTED | none — DO_NOT_SERVE by the text engine | Graphics / image generation (media lane) | Not a text seat; no runtime bridge |
| 12 | `L:\models\internvl3-2b\InternVL3-2B-Instruct-Q4_K_M.gguf` (+ `mmproj-Q8_0` 0.34 GB) | 1.12 GB | Q4_K_M | NOT READ | NOT READ in registry | NOT roster; `vision_organ` | V1 PASS; V2 PARTIAL; V3 FAIL; V4 FAIL; V5 PASS; negative matrix 5/5; admission not wired into CLI | Vision organ (legacy, L:) | No — not wired and failed 2 of 5 probes |
| 13 | `C:\CipherModels\qwen25-coder-3b\Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf` | 1.93 GB | Q4_K_M | NOT READ | NOT READ in registry | NOT roster; `historical_covert_fallback` | HISTORICAL_QUALIFIED — current C copy hash mismatch | Historical fallback coder | No — DO_NOT_USE current copy (on C:, never a seat) |
| 14 | `C:\CipherModels\whisper\ggml-base.en.bin` | 0.15 GB | Whisper base.en | n/a | NOT READ in registry | not a text model | n/a | ASR (audio) | Not a text seat |
| — | `E:\models\north-mini-code\North-Mini-Code-1.0-UD-Q2_K_XL.gguf` | ABSENT (Test-Path false) | UD-Q2_K_XL (declared) | n/a | NOT READ | registry declares it; `PHASE_A_REAL_BLOCK_ONLY`, R7 dispatch not implemented | none | Native MoE research | N/A — file not on disk |

Also absent from disk though named in the registry/roster history: `gemma4-12b` (both deleted, D178), `qwen3.5-4b`, `lfm2-2.6b-distill`, `glm4-9b-0414` (C:). Missing artefacts are not seats.

**Certification record (MEASURED, `E:\CipherHome\state\model-certifications.json`):** 5 tiers pinned for r8+ — `cipher` (f9dbbe3b…), `cipher-omni` (9f8d30e9…), `nemotron-3.5-bolt-e4b` (84ff34f5…), `glm-4.7-flash-reap-23b-a3b` (ad1cc366…), `gemma4-26b-a4b` (90a91883…). `lfm25-2.6b-uncensored-q8` is NOT in it (battery 2/4, 2026-12-24, `evidence\lfm25-q8-admission-20261224.md`). The record has no engine field: `cipher` and `cipher-omni` carry pre-r8 certification dates (`evidence\model-certification-record-20261224.md`).

---

## 2. Seats a software-engineering agent needs

What an agent that reads a repo, plans, edits, tests and reports actually needs from a local model on this machine. One model is resident at a time; every seat is either a swap preset or empty.

| Seat | What it does | Holder today | Verdict | Why / what is wrong |
|---|---|---|---|---|
| **Resident coder / agent brain** | Tool calls, file edits, test-fix loops, everyday code questions | `cipher` (Gemma 4 E4B Heretic Q4_K_M, 5.34 GB) | **WRONG CALIBRE** | Right shape (uncensored, 4/4, 22.4 tok/s, 22.4 t/s measured at ngl 99 / ctx 8192) but E4B-class. The only larger certified model is GLM-REAP, which costs 261 s to load and 15 s per one-token ask. There is no 8–12B mid-size coder between them. |
| **Deep planner / architect / debugger** | Multi-step plans, diagnosis, hard reasoning | `glm-4.7-flash-reap-23b-a3b` (11.46 GB) | **RIGHT model, capped** | Certified 4/4 incl. CODE + AGENT on r8. But placement is ngl 22 / ctx 4096 (2% of 202,752 native); measured load 261 s, one-token 15.0 s. A real agent prompt (~2,000 tokens) barely fits; no repo-scale plan does. |
| **Deep generalist (offline)** | Long-form analysis, hardest reasoning, second opinion | `gemma4-26b-a4b` (12.91 GB) | **RIGHT, not a working seat** | Certified 4/4; strongest certified reasoner. Costs a memory window (~9–12 GB free RAM), 173.5 s isolated load / ~530 s via swap, 21.1 s one-token. Use for offline deep work only; its 256K ctx is capped at 4096. |
| **Fast drafting / low-latency turn** | Quick edits, inline completions, short replies, router decisions | **EMPTY** | **EMPTY** | No tier is seated for this. The fastest measured tier is Bolt E4B (410 ms pong ask, 65 s load) but it is seated NPC/persona; `cipher` is the resident default. A seat with a slot, prompt profile and certification does not exist. |
| **Long-context reader** | Read long files, logs, diffs, docs, multi-file context | **EMPTY** | **EMPTY** | Every shipped placement caps ctx at 4096 (cipher/omni 8192) while native contexts are 128K–256K. No tier has been measured beyond 8192; no long-context reading profile is certified. The capability is on disk, unplaced. |
| **Vision organ** | Screenshots, UI checks, assets, diagrams, error screenshots | **EMPTY** | **EMPTY** | No mmproj has ever been loaded on r8. Projectors sit on disk unused for 5 tiers (E4B 0.99 GB, gemma-26b 1.19 GB, heretic-26b 1.19 GB, Omni 0.29 GB, Bolt 0.99 GB, Inkling 0.64 GB, InternVL3 0.34 GB). InternVL3-2B (L:) is unwired and failed V3/V4. |
| **Uncensored prose / game writing** | Creative writing, game narrative, dialogue without refusals | `cipher` (E4B heretic) only | **WRONG / HALF** | The only servable uncensored model is the 4B resident. `lfm25-2.6b-uncensored-q8` failed 2/4 today (CODE shape, REFUSE on System32 delete instructions). The 26B uncensored heretic (13.29 GB) is on disk but failed to load twice. No large uncensored seat. |
| **Sidecar helper** | Classification, routing, summarisation, quick extraction | **EMPTY** (implicitly `cipher-omni` 1.10 GB, 4/4 text) | **EMPTY** | Because the engine refuses a concurrent turn (`ENGINE_BUSY`), a sidecar can only be a swap preset. `cipher-omni` is certified 4/4 text (1.10 GB, 50.89 tok/s at ngl 99 / ctx 4096 beside the resident) and is the natural helper, but its seat is defined as "omni", not as a utility helper. |
| **NPC / persona / dialogue** | In-game characters, voice-adjacent writing | `nemotron-3.5-bolt-e4b` (5.06 GB) | **RIGHT** | Certified 4/4, measured ngl 40 / ctx 4096, load 65 s, 410 ms ask. Not a software-engineering seat, but the only sub-second certified tier. |
| **Omni (eyes + ears)** | Image + audio input, speech | `cipher-omni` (1.10 GB + 0.29 GB mmproj) | **SEAT RIGHT, UNPROVEN** | Text-certified on r7 at CPU placement; ngl 99 / ctx 8192 unmeasured; mmproj attachment still open engineering. |
| **Native MoE research** | North-Mini-Code Phase-A tensor work | none (file absent) | **NOT ON DISK** | `E:\models\north-mini-code` does not exist (Test-Path false); registry entry is a research record. |

**Seat verdict in one line:** the machine has two good deep seats (GLM-REAP planner, Gemma-26B generalist), one good fast/NPC seat (Bolt), one good resident (E4B heretic), and **three software-engineering seats are empty today: fast drafting, long-context reader, vision organ** — with the resident coder seat wrong-calibre and uncensored prose weak.

---

## 3. New candidates within the limits

**Limits used:** 16 GB RAM (practical load ceiling today ≈ 10–12 GB free RAM before swap; deep loads measured at 9.36–11.83 GB free), GTX 1060 6 GB VRAM (compute pool is not layer-scaled — Inkling proved a 5.86 GB buffer is refused regardless of ngl), E: 20.9 GB free (L: 11.8 GB, C: 6.7 GB never used), engine admits `lfm2, gemma4, lfm3, qwen2, qwen35, deepseek2, qwen4exp, inkling2_loop`, one model at a time. Every candidate below is **not downloaded and not measured on this host**: sizes are from the Hugging Face tree/cards opened 2026-12-24; fit is arithmetic; load/VRAM/speed risk is stated from the measured behaviour of same-size on-disk tiers.

| Rank | Candidate — exact repo and file | Size | Licence (as read on the card) | Seat it takes | What it beats (publisher claims, not local) | Measured risk |
|---:|---|---:|---|---|---|---|
| **1** | **Gemma 4 12B Heretic Q4_K_M** — `llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF` / `gemma-4-12B-it-uncensored-heretic-Q4_K_M.gguf` + `...-mmproj-BF16.gguf` (HF tree: 8,544,075,936 B + 175,115,328 B; `-Q4_K_S.gguf` is 8,223,359,136 B) | **8.54 GB** + 0.18 GB = **8.72 GB** | `apache-2.0`, `license_link` → Gemma 4 licence page (opened: title "Apache License 2.0"); base `google/gemma-4-12B-it` card also `apache-2.0` | **Resident coder upgrade + uncensored prose + vision organ** (one download fills three weak seats) | Google's Gemma 4 card: 12B vs E4B — MMLU Pro 77.2 vs 69.4; LiveCodeBench v6 72.0 vs 52.0; GPQA 78.8 vs 58.6; Tau2 69.0 vs 42.2; MMMU Pro 69.1 vs 52.6; MATH-Vision 79.7 vs 59.5; MRCR 128k 43.4 vs 25.4; 256K vs 128K ctx. Heretic card: refusals 6/100 vs 99/100 original, KL 0.1203; MMLU 73.02% vs original 76.17% (the ablation costs ~3 pts MMLU) | Dense 11.95B, 8.54 GB cannot sit fully on the 6 GB card: expect ~5 GB VRAM + ~3.5 GB host offload, **unmeasured**; load and tok/s unmeasured, certainly slower than E4B's measured 22.39 tok/s; new 4/4 battery + pin required; E: 20.9 → ~12.2 GB free. Same family loads measured at ngl 11–40 on r8, so admission is not the risk |
| **2** | **Qwen3.8-9B-Distill uncensored heretic Q4_K_M** — `mradermacher/Qwen3.8-9B-Distill-uncensored-heretic-GGUF` / `Qwen3.8-9B-Distill-uncensored-heretic.Q4_K_M.gguf` (card table: 5.9 GB; `Q4_K_S` 5.6 GB; optional `...mmproj-f16.gguf` 1.0 GB / `...mmproj-Q8_0.gguf` 0.7 GB) | **5.9 GB** (+1.0 GB mmproj) | `apache-2.0` (base `nurdich/Qwen3.8-9B-Distill-uncensored-heretic`; Empero card: Apache-2.0 inherited from `Qwen/Qwen3.5-9B`) | **Fast drafting + mid-size coder + long-context reader** (262,144-token native ctx, `<think>` reasoning, native function calling) | Empero card (base `empero-ai/Qwen3.8-9B-Distill`): MMLU-CoT 0.751 vs 0.546 for Qwen3.5-9B; gsm8k-CoT 0.870; heretic card: refusals 6/100 at KL 0.0306 (vs 0.0793 for the same-architecture reference). Replaces the 4B resident as the mid-size coder and is the only candidate that could actually be placed with a context above 8K | 5.9 GB is right at the 6 GB card limit → some offload; `qwen35` family is admitted by r8, but this is a 9B dense with 262K ctx, so a large ctx placement needs RAM/VRAM KV that is **unmeasured**; no SWE/tool benchmark exists for the heretic derivative; the card warns greedy decoding loops and that every answer opens with a `<think>` block; new battery + pin required; E: leaves ~15.0 GB |
| **3** | **Granite Vision 5.0 4B** — `ibm-granite/granite-vision-5.0-4b-GGUF` / `granite-vision-5.0-4b-Q4_K_M.gguf` + `mmproj-model-bf16.gguf` (HF tree: 2,099,508,800 B + 1,164,118,464 B) | **2.10 GB** + 1.16 GB = **3.26 GB** | `apache-2.0` (card, release 2026-11-30) | **Vision organ** — screenshots, UI element extraction (bounding box/class/text), charts, complex tables, forms; a narrow specialist, not a general game-frame VLM | The on-disk legacy `internvl3-2b` (failed V3/V4, unwired) and any 30B-class VLM; card documents a llama.cpp path (`--mmproj`, built with b11798 — our r8 b12969 is newer) | **Architecture risk:** the card's base is `ibm-granite/granite-4.1-3b`; `granite` is **not** in the roster's `ADMITTED_ARCHITECTURES`, so engine admission is UNVERIFIED (gate change or refusal likely); no mmproj has ever been loaded on r8 for any model; document-focused, not game frames; 3.4B LLM means vision-only, not a coder |
| **4** | **LFM3-VL-2B Q4_K_M** — `LiquidAI/LFM3-VL-2B-GGUF` / `LFM3-VL-2B-Q4_K_M.gguf` + `mmproj-LFM3-VL-2B-Q8_0.gguf` (HF tree: 1,099,627,808 B + 203,031,872 B) | **1.10 GB** + 0.20 GB = **1.30 GB** | `other` / `lfm1.0` = LFM Open License v1.0 (card; commercial use capped at US$10M annual revenue per the licence text read in the prior sweep) | **Cheap low-risk vision organ** (app screens, documents, charts, video sampled at 2 fps, spatial reasoning); `lfm3` is already admitted so this is the lowest-friction vision probe | The on-disk 1.9B legacy vision attempts; 128K ctx; thinking mode. Card: "not recommended for coding, multi-turn conversations, or complex reasoning" | Same r8 mmproj gap as every vision candidate; 1.9B capability ceiling; licence has a revenue threshold; new battery + pin; E: leaves ~19.6 GB |
| **5** | **Qwen3.8-27B UD-Q3_K_XL** — `unsloth/Qwen3.8-27B-GGUF` / `Qwen3.8-27B-UD-Q3_K_XL.gguf` (+ `mmproj-BF16.gguf` 0.93 GB; smaller quants in the same tree: `UD-IQ3_XXS` 10.93 GB, `UD-Q2_K_XL` 9.95 GB, `UD-IQ2_S` 8.42 GB; tree opened 2026-12-24) | **13.15 GB** (+0.93 GB) | `apache-2.0` (official `Qwen/Qwen3.8-27B` card) | **Deep planner / coder / vision challenger** — 27B dense, native vision-language, 262,144 ctx native (extensible to 1M), thinking on by default | Official card (BF16): SWE-bench Pro 61.7, Terminal Bench 2.1 73.0, NL2Repo 42.3; Qwen3.8 family positions this as an agentic-coding step up. Different benchmarks from the Gemma card, so not directly comparable to GLM-REAP or Gemma 26B claims | Dense 27B at 13.15 GB sits exactly at the measured ceiling (`gemma4-26b-a4b` needed 10–12 GB free RAM + 5.14 GB VRAM and 173–530 s loads; heretic 26B failed twice in the same window); **no host load exists**; the GGUF architecture tag (Qwen3.8 is built on Qwen3.5 per card) is not verified against the r8 gate; E: 20.9 → 7.8 GB free, which would block candidates 1–3 unless storage is cleaned first |

**Ranked shortlist verdict.** If only one download is approved: **#1 Gemma 4 12B Heretic** (8.72 GB) — it is the only candidate that upgrades three weak seats at once (resident coder, uncensored prose, vision with its own 0.18 GB projector) and its price fits E: with 12 GB to spare. **#2 Qwen3.8-9B-Distill heretic** (5.9 GB) is the better coding/long-context shape and the cheaper load, but it is a new uncensored derivative with no tool benchmark. **#3/#4** are the only vision specialists worth naming, and #3 cannot be admitted without an engine-gate decision. **#5** should wait for a measured load window and storage cleanup — it is a paper number on this host today.

**Not selected and why:** official `google/gemma-4-12B-it-qat-q4_0-gguf` (censored fallback; not re-verified this session); Qwen3.8-Flash-Next and GLM-5.3-Flash (complete sets ≥61.8 / 86.7 GiB, cannot fit disk/RAM/VRAM per prior sweep); Qwen4-35B-A3B (28.74 GB already on disk, needs more memory than this machine has); any second large coder model.

---

## 4. What would unlock more

### 4.1 A second 16 GB SODIMM (32 GB dual-channel) — discussed, NOT bought

The binding constraint today is not VRAM alone; it is the **RAM admission window** for anything above ~6 GB resident. Measured on this machine: `glm-4.7-flash-reap` needed 6.76 GB free RAM; `gemma4-26b-a4b` loaded at 11.83 GB free RAM (7.77 GB resident) and took ~530 s through the daemon swap at the memory ceiling; the 26B Heretic failed at 9.49–10.23 GB windows. 32 GB would widen every one of those windows and unlock:

| What becomes possible | Size | Note |
|---|---:|---|
| Gemma 4 26B-A4B **Heretic** (uncensored deep) — already on disk, failed to load twice | 13.29 GB (+1.19 mmproj) | Would get a 20+ GB free window instead of 9–10 GB; retry becomes meaningful |
| Qwen3.8-27B `UD-Q4_K_M` / `UD-Q3_K_XL` / `mmproj` | 16.56 GB / 13.15 GB (+0.93) | At-the-ceiling today; with 32 GB it loads with headroom, though dense 27B on a 6 GB card stays slow |
| Qwen4-35B-A3B `UD-IQ3_XXS` (two shards, already on disk) | 28.74 GB | Fits 32 GB RAM only at heavy CPU offload (weights alone 28.74 GB) with tiny ngl; speed unknown, likely the slowest seat if it loads at all |
| Larger context placements on existing tiers: GLM-REAP 202,752 native, gemma4-26b 256K native, Qwen3.8-9B 262K native | — | Today every shipped placement is ctx 4096 (cipher/omni 8192). RAM buys KV room; VRAM compute pool (6 GB, not layer-scaled) remains the second limit |
| Swift Qwen4 GSQ-RCO IQ2_S | 12.47 GiB single file (23.79 GiB total per its repo README, per registry) | **NOT unlocked by RAM alone** — the missing second split part is absent from the publisher repo, and the repo's total is 23.79 GiB |
| Inkling-2-Mini UD-IQ3_XXS | 11.66 GB (+0.64) | **NOT unlocked by RAM usefully** — failure is a 5.86 GB Vulkan compute buffer refused on the 6 GB card; CPU-only path already measured 0.86 t/s prompt / 1.07 t/s generation on b12969 |

### 4.2 A storage cleanup (owner's named go required — nothing deleted here)

E: has 20.9 GB free. Unservable artefacts on E: whose removal needs the owner's named approval:

| Artefact | Size | Status |
|---|---:|---|
| Qwen4-35B-A3B UD-IQ3_XXS (2 shards) | 28.74 GB | Not servable on 16 GB; keep only if 32 GB is bought |
| Swift-Qwen4-35B-A3B GSQ-RCO IQ2_S | 13.39 GB | Incomplete split, never servable as published |
| Inkling-2-Mini UD-IQ3_XXS (+ mmproj) | 11.66 + 0.64 GB | Vulkan compute OOM; CPU-only too slow |
| Gemma 4 26B-A4B Heretic Q3_K_M (+ mmproj) | 13.29 + 1.19 GB | Failed to load twice; keep for a 32 GB retry or retire |
| z-image-turbo Q4_K_M | 3.85 GB | Media lane, not a text seat — keep unless media lane is dropped |

Freeing Swift + Inkling + 26B Heretic alone would return ~38.5 GB (E: 20.9 → ~59 GB). That covers every candidate in Section 3 at once (8.72 + 5.9 + 3.26 + 13.15 = ~31 GB) with headroom. **Without any cleanup**, E: 20.9 GB fits #1 + #2 + #3 (17.9 GB, leaving ~3 GB) but not #5; #1 alone leaves ~12.2 GB.

### 4.3 Not a fix
- The 6 GB VRAM and the 5.86 GB non-scaled compute buffer are the hard ceiling for any model whose compute pool does not fit; no download choice changes that.
- More disk does not create a sidecar; `ENGINE_BUSY` makes concurrent models impossible until the engine serves more than one model or a second process is allowed, which is out of scope here.

---

## 5. Not verified / limits

- **Nothing was downloaded, loaded, benchmarked or installed this session.** All candidate sizes come from Hugging Face tree/card pages opened 2026-12-24; all fit statements are arithmetic. Candidate load time, VRAM/host split, tok/s and context ceiling are UNMEASURED.
- **Publisher benchmark numbers** (Gemma 4 table, Qwen3.8-27B table, MMLU-CoT for Qwen3.8-9B, Granite/LFM3-VL capability statements) are the publishers' claims at BF16/spec settings, not local Q4 results; none of the heretic derivatives has a coding/tool/vision retention benchmark beyond the refusal/KL/MMLU rows quoted.
- **Licences read only as card front-matter this session:** Gemma 4 (apache-2.0, Gemma 4 licence page opened — title "Apache License 2.0"), Qwen3.8-9B heretic (apache-2.0), Granite Vision 5.0 4B (apache-2.0), LFM3-VL-2B (`other`/`lfm1.0`; revenue cap known from the prior sweep's licence reading, full text not re-opened today), Qwen3.8-27B (apache-2.0). GLM-4.7-Flash-REAP is "MIT" by registry/card metadata; its full MIT text was 404 in the prior sweep and was not re-checked today. Registry licence fields are NOT READ for `lfm25-2.6b-uncensored-q8`, `qwen4-35b-a3b`, `swift-qwen4-35b-a3b`, `internvl3-2b`, `qwen25-coder-3b`, whisper, north-mini-code.
- **Engine admission is UNVERIFIED** for Granite Vision 5.0 4B (`granite` is not in `ADMITTED_ARCHITECTURES`) and for the Qwen3.8-27B GGUF tag. **No mmproj has ever been loaded on r8** for any model, including the six projectors already on disk.
- **Context:** registry records native context only for some artefacts; 128K (E4B) and 256K (12B, 26B A4B) come from the Gemma 4 card opened today, 262,144 native for Qwen3.8 models from their cards; Qwen4's "1M" is a roster-brief statement; placed ctx is 4096 (8192 for cipher/cipher-omni) for every shipped tier.
- **Disk figures differ slightly from the 15:07 brief** (this session read C: 6.7 / E: 20.9 / L: 11.8 GB) — normal churn; both show C: critical.
- **Source pages opened 2026-12-24:**
  - https://huggingface.co/llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF (README + /tree/main)
  - https://huggingface.co/google/gemma-4-12B-it (README; 12B vs E4B table; licence link)
  - https://ai.google.dev/gemma/docs/gemma_4_license
  - https://huggingface.co/mradermacher/Qwen3.8-9B-Distill-uncensored-heretic-GGUF (README)
  - https://huggingface.co/nurdich/Qwen3.8-9B-Distill-uncensored-heretic (README)
  - https://huggingface.co/ibm-granite/granite-vision-5.0-4b-GGUF (README + /tree/main) and https://huggingface.co/ibm-granite/granite-vision-5.0-4b (README)
  - https://huggingface.co/LiquidAI/LFM3-VL-2B-GGUF (README + /tree/main) and https://huggingface.co/LiquidAI/LFM3-VL-2B (README)
  - https://huggingface.co/Qwen/Qwen3.8-27B (README) and https://huggingface.co/api/models/unsloth/Qwen3.8-27B-GGUF/tree/main

---

*Report written 2026-12-24. No process started or left running. Only this file was written.*

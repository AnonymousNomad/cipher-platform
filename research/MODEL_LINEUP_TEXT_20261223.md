# Cipher Platform — local TEXT model lineup for this host (2026-12-23)

**Status:** RESEARCH RECOMMENDATION — owner decides. Research only: nothing downloaded, deleted, loaded or switched. This file covers the TEXT/code/assistant/CIRA lane; image/3D/audio is the parallel sweep.

**Date:** 2026-12-23 evening, owner asleep. **Prepared for:** owner review with open questions.

---

## 0. Scope, evidence labels, and method

**Deliverable.** The strongest local TEXT model per purpose for this host with the fewest models, plus the model behind CIRA (D219, D126). Purposes: (1) resident assistant, (2) code/software engineering, (3) planning/architecture/debugging, (4) NPC/persona/dialogue, (5) deep generalist, (6) vision for game development, (7) CIRA.

**Host (measured in this session and in the plan).** i7-8750H, 16 GB single-channel RAM, GTX 1060 6 GB (Vulkan), Windows. Practical resident ceiling ≈ **15 GiB** (~10.6 GiB host RAM after the memory window + ~5.2 GiB VRAM). Engine: official llama.cpp only, r8 build `covert-engine-inprocess-b12969-allfam-r8-20261222`. Free disk measured `Get-PSDrive` 2026-12-23: **C: 5.02 GB (critical; never download there), E: 23.96 GB, L: 11.63 GB**. The brief's 24.0 / 11.8 / 5.5 GB figures are the same state within normal churn.

**Evidence labels used below.**
- **VERIFIED-HOST** — a measured command/log in this workspace or run in this session; named with its file path.
- **VERIFIED-HF** — size/licence copied from the live Hugging Face API/tree or card text I opened on 2026-12-23 (`/api/models/<repo>`, `/tree/main?recursive=true`, `/raw/main/README.md`, `LICENSE`).
- **VERIFIED-PUBLISHER** — a benchmark table or claim opened in the publisher's card, quoted as the publisher's claim (not a local measurement).
- **UNVERIFIED** — could not be opened, not loaded on this host, or not measured.

**Binding constraints followed.** No downloads, no model loads, no engine/product changes, no deletions, no process kills. Never touch the Cipher programme-weights directory or its session. E: and L: are working disks. No gradient training, ever. Credentials by name only.

**What "fits" means here.** A file that fits disk is not automatically servable: this host's measured failures are Gemma-26B Heretic (thrash/stall), Inkling-2-Mini (Vulkan compute OOM), Swift Qwen4 (incomplete split). A candidate is called safe to serve only when a mount/probe or certification exists; otherwise it is arithmetic fit plus a required load test.

---

## 1. What is already on disk and what is already proven

Measured on disk (`E:\models`, `E:\models-battery`, 2026-12-23) and certified records (`E:\CipherHome\state\model-certifications.json`):

| Tier | Exact on-disk file(s) | Size (GiB) | Licence (VERIFIED-HF) | Host status (VERIFIED-HOST) |
|---|---|---:|---|---|
| `cipher` | `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` + `gemma-4-E4B-it-mmproj-BF16.gguf` | 4.97 + 0.92 | Apache-2.0 | **CERTIFIED 4/4**; resident; fast; vision projector present but never loaded |
| `cipher-omni` | `LFM3-Omni-2B-Q4_K_M.gguf` + on-disk mmproj (0.27 GiB) | 1.02 + 0.27 | LFM Open License v1.0 (commercial threshold: annual revenue < US$10M) | **CERTIFIED 4/4**; text battery only; omni/vision/audio path not measured |
| `nemotron-3.5-bolt-e4b` | `NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf` + `mmproj-F16.gguf` | 4.71 + 0.92 | OpenMDW-1.1 | **CERTIFIED 4/4**; measured ngl 40, ctx 4096, load 65 s, `pong` ask **410 ms** |
| `glm-4.7-flash-reap-23b-a3b` | `GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf` | 10.67 | MIT declared (full MIT text 404; see licence notes) | **CERTIFIED 4/4**; measured ngl 22, ctx 4096, load 261 s, `pong` ask 15.0 s |
| `gemma4-26b-a4b` | `gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf` + `mmproj-F16.gguf` | 12.02 + 1.11 | Apache-2.0 | **CERTIFIED 4/4** (text); measured ngl 11, ctx 4096, load 173.5 s isolated / ~530 s through swap; `Hello!` 21.1 s; vision projector never loaded |

**On disk but NOT servable (do not re-recommend as new):**
- `qwen4-35b-a3b` UD-IQ3_XXS — 26.76 GB / two shards, complete publisher set; too big for this host; complete published sets are 19.32–26.76 GiB, no smaller official Qwen4 (D217, plan §6.1).
- `swift-qwen4-35b-a3b` GSQ-RCO-IQ2_S — 12.47 GiB single file; weights half of a 2-file split, missing `per_layer_token_embd.weight`; owner ruling: never strip that tensor. Not servable.
- `inkling-2-mini` — 10.86 GiB + 0.6 GiB mmproj; Vulkan compute pool 5.86 GB OOM at ngl 11 and 5; CPU admission refused. Not servable.
- `gemma4-26b-a4b-uncensored-heretic` Q3_K_M — 12.37 GiB + 1.11 GiB mmproj; failed to load in two memory windows (thrash / I/O stall). Not servable as measured.
- `z-image-turbo` — 3.59 GiB diffusion; not a text-engine model; belongs to the media lane.

**Already on disk, non-tier legacy:** `L:\models\internvl3-2b` (1.04 + 0.31 GiB, old vision organ; mixed V1–V5 record, not a certified tier), `C:\CipherModels\qwen25-coder-3b` (1.80 GiB, tiny legacy coder), `LFM2.5-1.2B` etc. Not recommended as seats.

---

## 2. The per-purpose field (candidates, exact artifacts, sizes, licences, evidence)

All sizes below are from the live HF tree API unless marked on-disk. Every download cost is checked against **E: 23.96 GB free**; nothing is downloaded by this sweep.

### 2.1 Resident assistant — fast, tool-calling, uncensored

Today: `cipher` (Gemma 4 E4B Heretic Q4_K_M, 4.97 GiB + 0.92 mmproj, Apache-2.0, certified).

| Candidate | Exact repo / file | Size (GiB) | Quant cost / quality | Licence | Evidence of strength | Host fit / disk | On disk? |
|---|---|---:|---|---|---|---|---|
| **Gemma 4 E4B Heretic (today)** | `llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` / `...-Q4_K_M.gguf` + `gemma-4-E4B-it-mmproj-BF16.gguf` | 4.97 + 0.92 | Q4_K_M; base E4B benchmarks below | Apache-2.0 | **VERIFIED-HOST** certified 4/4; resident; live `pong` 8.2 s (D215); **VERIFIED-PUBLISHER** base Gemma 4 E4B: MMLU-Pro 69.4, LiveCodeBench v6 52.0, Tau2 42.2, MMMU-Pro 52.6, MRCR-128k 25.4 | Fits fully in VRAM/host with room; headroom for tools/context; no memory window | **Yes** |
| **Gemma 4 12B Heretic (step-up)** | `llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF` / `...-Q4_K_M.gguf` + `...-mmproj-BF16.gguf` | 7.96 + 0.16 | Q4_K_M; publisher reports 94% fewer refusals, 0.1203 KL divergence; heretic card MMLU **73.02%** vs original **76.17%** (7,021 questions); base 12B MMLU-Pro 77.2 | Apache-2.0 (Gemma 4 licence link) | **VERIFIED-PUBLISHER** base Gemma 4 12B: MMLU-Pro 77.2, LiveCodeBench 72.0, Tau2 69.0, MMMU-Pro 69.1, MATH-Vision 79.7, MRCR-128k 43.4; heretic is a published ARA ablation with MMLU test | Arithmetic: ~5.1 GiB VRAM + ~3 GiB host of 10.6 available; fits without memory window; cost: ~8.1 GiB download; decode speed UNVERIFIED, likely slower than E4B (dense 12B) | **No** |
| **Qwen3.8-9B-Distill Heretic (compact alternative)** | `mradermacher/Qwen3.8-9B-Distill-uncensored-heretic-GGUF` / `...Q4_K_M.gguf` + `...mmproj-f16.gguf` | 5.38 + 0.86 | Q4_K_M; full fine-tune of Qwen3.5-9B on ~70k traces from Qwen3.8 2.4T-A95B; math/code weighted; heretic derivative has no tool/retention benchmark | Apache-2.0 (base `Qwen/Qwen3.5-9B` Apache-2.0) | **VERIFIED-PUBLISHER** `empero-ai/Qwen3.8-9B-Distill`: MMLU-CoT 0.751 vs base 0.546; native function calling; 262,144 ctx; **no coding/tool retention evidence for the heretic variant** | ~5.4 GiB VRAM + ~0.5 GiB host; fits comfortably; ~5.4 GiB download; speed UNVERIFIED | **No** |
| **Bolt E4B (already NPC; also fast)** | `unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF` / `...-UD-Q4_K_XL.gguf` | 4.71 (+0.92 mmproj) | UD-Q4_K_XL; post-trained from Gemma 4 E4B | OpenMDW-1.1 | **VERIFIED-HOST** certified 4/4; measured 410 ms `pong`; **VERIFIED-PUBLISHER** Q4: Tau2 52.32 (vs Gemma E4B 38.72), ToolSandbox 74.13 (vs 68.31), InverseIFEval 45.26 (vs 39.75), RelyToolBench 69.29 (vs 67.15), Brevity 82.84 | Fits fully; 64K card context (GGUF metadata 131072; see CIRA section) | **Yes** |

**Resident decision.** At 4–5 GiB, E4B heretic is still the correct resident: it is the only uncensored tier with measured serving, 4/4 certification and fast response; Bolt is better at tool/instruction but is a specialised post-train (64K card context; effective long context unverified) and is kept for NPC/CIRA. The strongest uncensored step-up is **Gemma 4 12B Heretic Q4_K_M (7.96 + 0.16 GiB)**: every published Gemma 4 12B score is materially above E4B (MMLU-Pro +7.8, LiveCodeBench +20.0, Tau2 +26.8, MMMU-Pro +16.5), it still fits without the memory window, and the mmproj gives a multimodal resident. The cost is a ~8.1 GiB download, a new certification, and unmeasured (almost certainly slower) decode on the 1060. Keep E4B until 12B is certified; do not buy a separate >9B specialist.

### 2.2 Code / software engineering

| Candidate | Exact repo / file | Size (GiB) | Quant / cost | Licence | Evidence of strength | Host fit / disk | On disk? |
|---|---|---:|---|---|---|---|---|
| **GLM-4.7-Flash-REAP-23B-A3B (current pick)** | `unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF` / `GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf` | 10.67 | UD-Q3_K_XL; 25% expert prune from 30B-A3B → 23B total / 3B active; publisher claims near-identical code/agent/function-calling performance | MIT declared (card metadata; LICENSE 404) | **VERIFIED-HOST** certified 4/4 (TOOL/CODE/AGENT/REFUSE); measured ngl 22, ctx 4096, load 261 s, 15.0 s one-token; **VERIFIED-PUBLISHER** full GLM-4.7-Flash: SWE-bench Verified 59.2, τ²-Bench 79.5, LCB v6 64.0, GPQA 75.2, AIME 25 91.6; REAP retention = publisher claim, table image not parsed | Fits: ~6.2 GB host + 5.25 GB VRAM measured at ngl 22; 202,752 ctx; load ~261 s; E: 10.67 GiB download not needed (already on disk) | **Yes** |
| **Qwen3.8-27B (paper challenger)** | `unsloth/Qwen3.8-27B-GGUF` / `Qwen3.8-27B-UD-Q3_K_XL.gguf` (or `...-UD-IQ3_XXS.gguf`) | 12.24 (IQ3_XXS 10.18) | Q3_K_XL / IQ3_XXS; dense 27B, 3-bit quality loss not measured; card scores are BF16/hosted | Apache-2.0 (official `Qwen/Qwen3.8-27B` LICENSE read) | **VERIFIED-PUBLISHER** Qwen3.8-27B: SWE-bench Pro 61.7, Terminal Bench 2.1 73.0, NL2Repo 42.3, DeepSWE 1.1 42.2, QwenSWEBench 79.0, IFBench 79.5, GPQA 89.2, LiveCodeBench v6 90.3, MMMU/vision; 262,144 native ctx; dense 27B | Arithmetic: 12.24 GiB weights + state at the ~15 GiB ceiling; requires memory window (similar risk to 26B-A4B/heretic-26B); dense 27B on 6 GB VRAM + CPU likely far slower than the 3B-active GLM; **no load/throughput evidence**; download 12.24 GiB (E: leaves ~10.8 GB) | **No** |
| **Qwen3.8-9B-Distill Heretic** | `mradermacher/Qwen3.8-9B-Distill-uncensored-heretic-GGUF` / `...Q4_K_M.gguf` | 5.38 | Q4_K_M; math/code-weighted distill, native function calling, 262K ctx; no code benchmark for the heretic | Apache-2.0 | **VERIFIED-PUBLISHER** MMLU-CoT 0.751; no SWE/LiveCodeBench/tool evidence | Fits comfortably; faster than 12B/27B; quality for software engineering is UNVERIFIED | **No** |
| **Oversized, rejected for this host** | `unsloth/Qwen3.8-Flash-Next-GGUF`; `unsloth/GLM-5.3-Flash-GGUF`; official Qwen4 complete sets | min complete: Qwen3.8-Flash-Next 61.81 GiB; GLM-5.3-Flash 86.69 GiB; Qwen4 19.32–26.76 GiB | — | respective tags | — | **Does not fit** disk/RAM/VRAM; do not acquire | No |

**Code decision.** **GLM-4.7-Flash-REAP-23B-A3B stays the code/planning seat.** It is already on disk, certified 4/4 including CODE and AGENT, has published SWE-bench Verified 59.2 / τ² 79.5 (full model; REAP near-identical per publisher), 202,752 context and a measured fit at ngl 22. Qwen3.8-27B is the only candidate with a stronger published coding table, but at 12.24 GiB Q3_K_XL it is a 27B dense model at the host ceiling with zero local throughput evidence; choosing it now would be buying a paper number, not a working seat. Keep it as a measured side-by-side candidate only if the owner approves the download. There is no second coder — avoiding a second 10+ GiB specialist is the point of the lineup.

### 2.3 Planning / architecture / debugging

- **Pick: `glm-4.7-flash-reap-23b-a3b`** (same artifact as 2.2). It is certified on the CODE/AGENT/REFUSE path, has 202K context, 3B active, strong τ²-Bench 79.5 and SWE-bench Verified 59.2 publisher numbers, and fits measured at ngl 22 (load 261 s, one-token 15 s). It is the planner/debugger today (D183/D213) and is also the strongest published agentic model that has a measured load on this host.
- **Challenger: `gemma4-26b-a4b`** (on disk, certified) — higher MMLU-Pro 82.6, AIME 2026 88.3, GPQA 82.3, LiveCodeBench 77.1, 256K context; but load ~530 s through swap and 21.1 s one-token. Better for deep offline analysis than iterative debugging; kept as deep generalist.
- **Qwen3.8-27B UD-Q3_K_XL** — stronger published IFBench/GPQA/LCB, but same ceiling/throughput caveat as 2.2; UNVERIFIED host load.
- **Not selected:** GLM-5.3-Flash (min 86.69 GiB), Qwen3.8-Flash-Next (min 61.81 GiB) — too large.

### 2.4 NPC / persona / dialogue

- **Pick: `nemotron-3.5-bolt-e4b`** — already on disk and certified 4/4, measured 410 ms, 65 s load, fully in VRAM. Publisher: post-trained from Gemma 4 E4B for local voice/device assistants, interactive personas, multi-turn tool use, instruction following, grounding; Q4 Tau2 52.32, ToolSandbox 74.13, InverseIFEval 45.26, RelyToolBench 69.29, Brevity 82.84. Context: NVIDIA card says up to 64K input/output; the on-disk GGUF metadata in `r8b-bolt-ngl40.json` reports `gemma4.context_length=131072` — effective long-context quality is UNVERIFIED. Licence OpenMDW-1.1: broad permission to use/modify/distribute model materials, retain agreement/notices on distribution, no restrictions on outputs; patent-retaliation clause.
- **Not selected:** Bolt 74B-A9B (24GB class; far above host), Gemma 4 26B for persona (too heavy for dialogue latency), generic uncensored models with no persona evaluation.
- **Overlap note:** Bolt is also the recommended fast CIRA default (section 3); that is deliberate — one 4.7 GiB model covers two purposes with a small quality loss relative to GLM, stated in section 3.

### 2.5 Deep generalist

- **Pick: `gemma4-26b-a4b`** (Gemma 4 26B-A4B UD-Q3_K_XL 12.02 GiB, on disk, CERTIFIED 4/4; mmproj 1.11 GiB on disk). Publisher: MMLU-Pro 82.6, AIME 2026 88.3, GPQA 82.3, LiveCodeBench v6 77.1, Tau2 68.2, HLE 8.7, MMLU 86.3, MMMU-Pro 73.8, MATH-Vision 82.4, MRCR-128k 44.1, 256K context. Measured host: ngl 11, ctx 4096, load 173.5 s isolated / ~530 s via swap, 21.1 s one-token. It is the strongest certified local generalist on this host. Requires the memory window; not a fast chat seat.
- **What would replace it:** nothing on disk. Qwen3.8-27B UD-Q3_K_XL (12.24 GiB) has a comparable/stronger published table but dense compute and no host measurement; Gemma 4 12B heretic (7.96 GiB) is within ~5 points on MMLU-Pro/LCB but loses ~4–5 points on MMMU-Pro, HLE and deep reasoning. If the owner wants to trim to 3 models, the 12B resident would cover the 26B's day-to-day role at a stated ~5-point quality loss; keeping the 26B is recommended because it is already certified and the strongest deep reasoner.
- **Oversized/rejected:** Qwen3.8-Flash-Next (min 61.81 GiB), GLM-5.3-Flash (min 86.69 GiB), Qwen4 (19.32–26.76 GiB), MiniMax/DeepSeek large flagships.

### 2.6 Vision — image understanding for game development (screenshots, assets, UI checks)

**Measured reality:** no vision-mmproj path has been loaded or verified on this host in the evidence I inspected; Inkling-2-Mini is ruled out (Vulkan compute buffer 5.86 GB refused at ngl 11 and 5, CPU admission refused). The engine is b12969 allfam, so the old b11960 libmtmd blocker is gone, but a projector load + image turn is still a required measurement. **No new vision download is justified before testing the projectors already on disk.**

| Candidate | Exact repo / file | Size (GiB) | Licence | Published vision evidence | Host fit / status |
|---|---|---:|---|---|---|
| **Gemma 4 26B-A4B + existing projector (first zero-download test)** | `unsloth/gemma-4-26B-A4B-it-GGUF` / `gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf` + `mmproj-F16.gguf` | 12.02 + 1.11 | Apache-2.0 | **VERIFIED-PUBLISHER** MMMU-Pro 73.8, MATH-Vision 82.4, OmniDocBench 0.149 (lower better), image understanding incl. object detection, document/PDF parsing, **screen and UI understanding**, chart comprehension, OCR, handwriting, pointing | **On disk (models-battery)**; text already certified; with projector ~13.1 GiB total, tight against ~15 GiB practical ceiling; requires memory window and a reduced ngl or CPU projector; **vision load UNVERIFIED** |
| **Gemma 4 12B Heretic + projector (recommended if downloading resident)** | `llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF` / `...-Q4_K_M.gguf` + `...-mmproj-BF16.gguf` | 7.96 + 0.16 | Apache-2.0 | **VERIFIED-PUBLISHER** base 12B: MMMU-Pro 69.1, MATH-Vision 79.7, OmniDocBench 0.164; same Gemma 4 image/UI capability list | ~8.1 GiB total; fits comfortably without memory window; **8.1 GiB new download**; speed and heretic vision retention UNVERIFIED |
| **Gemma 4 E4B Heretic + existing projector** | `llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` / `...-Q4_K_M.gguf` + `gemma-4-E4B-it-mmproj-BF16.gguf` | 4.97 + 0.92 | Apache-2.0 | **VERIFIED-PUBLISHER** E4B: MMMU-Pro 52.6, MATH-Vision 59.5, OmniDocBench 0.181 | On disk; ~5.9 GiB total; fits comfortably; **vision load UNVERIFIED**; quality likely insufficient for fine UI/asset checks |
| **Gemma 4 12B official QAT (fallback vision-only)** | `google/gemma-4-12B-it-qat-q4_0-gguf` / `gemma-4-12b-it-qat-q4_0.gguf` + `mmproj-gemma-4-12b-it-qat-q4_0.gguf` | 6.50 + 0.16 | Apache-2.0 | same Gemma 4 12B table (MMMU-Pro 69.1) | Fits comfortably; download 6.66 GiB; censored; only if heretic vision fails or uncensored text+vision cannot be one model |
| **Granite Vision 5.0 4B (document/table specialist)** | `ibm-granite/granite-vision-5.0-4b-GGUF` / `granite-vision-5.0-4b-Q4_K_M.gguf` + `mmproj-model-bf16.gguf` | 1.96 + 1.08 | Apache-2.0 (card) | **VERIFIED-PUBLISHER** card: compact VLM for visual document understanding — charts, tables, forms, invoices, diagrams; document-focused, not game frames/UI inspection; benchmark images not extracted numerically | Fits easily (~3 GiB); 3.04 GiB download; architecture/runtime admission UNVERIFIED |
| **LFM3-VL-2B (lightweight vision)** | `LiquidAI/LFM3-VL-2B-GGUF` / `LFM3-VL-2B-Q4_K_M.gguf` + `mmproj-LFM3-VL-2B-Q8_0.gguf` | 1.02 + 0.19 | LFM Open License v1.0 (<$10M revenue cap) | **VERIFIED-PUBLISHER** card: on-device visual understanding (images/video, documents, charts, app screens, spatial); explicitly **not recommended for coding, multi-turn conversations, or complex reasoning** | Fits easily (~1.2 GiB); 1.21 GiB download; lfm3 family already admitted; runtime load UNVERIFIED |
| **LFM3-Omni-2B (already on disk)** | `LiquidAI/LFM3-Omni-2B-GGUF` / `LFM3-Omni-2B-Q4_K_M.gguf` + mmproj | 1.02 + 0.27 | LFM Open License v1.0 (<$10M) | **VERIFIED-PUBLISHER** card: single omni model understands text, images, video and audio, answers in text and speech | On disk certified 4/4 (text); lightest zero-download vision probe; vision load UNVERIFIED |

**Vision decision.** Test **Gemma 4 26B-A4B + on-disk `mmproj-F16.gguf`** first (zero download; strongest vision scores and already-certified text model). If it fails to load, is too slow, or needs an unacceptable ngl cut, use the **Gemma 4 12B Heretic + 0.16 GiB projector** (if the resident upgrade is approved) — that covers resident + vision in one 8.1 GiB artifact. Do not acquire Inkling (failed), a 27B vision model, or a separate large VLM. Keep Granite Vision / LFM3-VL as narrow fallback candidates only.

---

## 3. CIRA — the model behind the assistant/manager

**Requirement (D126, D124, D125, D219).** CIRA sits above Cipher as an operations manager/assistant; needs instruction following, tool use, long context, low latency, honest refusals; the model must be switchable at any time between local and cloud models with one identity and a receipted model identity per turn.

| Candidate | Context | Published strength | Measured local latency / load | Fit | Assessment |
|---|---:|---|---|---|---|
| **Bolt E4B (recommended local default)** | 64K card; GGUF metadata 131072; effective long ctx UNVERIFIED | Q4 Tau2 52.32, ToolSandbox 74.13, InverseIFEval 45.26, RelyToolBench 69.29; post-trained for multi-turn tool use, instruction following, grounding | **410 ms** ask; 65 s load; 4.88 GB VRAM; 0.18 GB host | 4.71 GiB; certified 4/4 incl. REFUSE | **Best latency by a wide margin**; strongest IF/tool profile in the 4B class; loss: 64K context and lower agentic reasoning than GLM (Tau2 52 vs full GLM 79.5). Best default for an always-on manager that dispatches tasks and calls platform tools. |
| **GLM-4.7-Flash-REAP (heavy switch target)** | 202,752 | Full GLM: τ² 79.5, SWE-bench Verified 59.2, LCB v6 64.0, GPQA 75.2; 3B active MoE; REAP near-identical claim | 15.0 s one-token at ngl 22 / ctx 4096; load 235–261 s | 10.67 GiB; certified 4/4 incl. REFUSE | Strongest agentic/long-context local model that has a measured load; **not low latency** on this host (measured 15 s one-token). Use when CIRA needs deep planning, long context, or code/tool loops; keep behind the switchable model slot. |
| **Gemma 4 26B-A4B** | 256K | MMLU-Pro 82.6, Tau2 68.2, MMMU-Pro 73.8, MRCR-128k 44.1; 4/4 incl. REFUSE | 21.1 s one-token; load ~530 s through swap | 12.02 GiB + 1.11 mmproj; memory window | Strongest general knowledge/vision; too slow to load and answer for interactive CIRA; use for deep analysis or vision tasks, not default. |
| **Gemma 4 12B Heretic (if acquired)** | 256K | Base 12B: MMLU-Pro 77.2, Tau2 69.0, MMMU-Pro 69.1; uncensored derivative | **UNVERIFIED** latency/load; 7.96 GiB | fits comfortably | Possible middle-ground CIRA/resident if measured speed is good; not default until measured. |
| **Qwen3.8-9B-Distill Heretic** | 262K | MMLU-CoT 0.751; native function calling; no tool benchmark | **UNVERIFIED** | 5.38 GiB; fits | Interesting fast-ish resident/CIRA alternative; unproven tool use and uncensored retention; watch, not select. |
| **Cloud slots (switch targets only)** | provider limits | Not measured here; configured slots minimax / nvidia / amd-token-plan exist | network latency; per D126 | N/A | Keep as explicit operator-selected switch targets, never silent default, consistent with D219 "everything happens locally". |

**CIRA decision.** Local default: **Bolt E4B**. It is the only candidate combining a measured sub-second response, measured 65 s load, 4/4 certification including REFUSE, and a published post-training specifically for instruction following and multi-turn tool use. The loss versus GLM is explicit: 64K vs 202K context and weaker complex planning (Tau2 52.3 vs 79.5 full GLM); for a CIRA turn that needs long context / heavy planning, the operator (or a CIRA policy) switches the model slot to **GLM-4.7-Flash-REAP** or a cloud slot, and the receipt records the model. This satisfies D126 (switchable, one identity) and keeps CIRA responsive. If the owner prioritises agentic depth over latency for CIRA, GLM-4.7-Flash-REAP is the alternative default; that is open question Q4.

---

## 4. Licence notes (read from the field/card; redistribution needs a full licence reading)

- **Gemma 4 (Google and Heretic derivatives):** HF card front matter `license: apache-2.0`; the linked Google page (opened 2026-12-23) is **Apache License 2.0** governing Gemma 4 models/software. Apache-2.0 permits commercial use, modification and redistribution, with notice/attribution and patent-grant terms; redistribution of a derivative requires a licence reading and retention of notices. The Heretic derivative is a community ARA ablation of Gemma 4 12B; its card declares apache-2.0; its benchmark claims are publisher claims.
- **GLM-4.7-Flash-REAP (MIT declared):** HF metadata says `mit`; the full `LICENSE` returned 404 on both `zai-org/GLM-4.7-Flash` and `cerebras/GLM-4.7-Flash-REAP-23B-A3B` when I tried. MIT (if the full text matches) permits use, copy, modification, merge, publication, distribution and sublicensing with copyright/permission notice. **Full text UNVERIFIED; read before redistribution.**
- **Nemotron 3.5 Bolt E4B (OpenMDW-1.1):** card declares OpenMDW-1.1; I opened the agreement. It grants a free-of-charge, broad permission to deal in the model materials (copyright, patent, database, trade-secret rights), requires retaining the agreement and notices when distributing, includes a patent-retaliation termination, and imposes no restrictions on outputs. Redistribution requires including the agreement/notices.
- **LFM3-Omni-2B / LFM3-VL-2B (LFM Open License v1.0):** I opened the LICENSE. Commercial use is allowed only while the legal entity's annual revenue is **below US$10,000,000** (the licence defines Threshold as annual revenue of $10M or more and conditions commercial rights on not exceeding it; at $10M+ treat commercial use as not licensed). Reproduction/derivative distribution requires notices; qualified non-profits have a limited exception for non-commercial/research. This is a real commercial gate for any Nomadic Labs product once revenue reaches the threshold.
- **Qwen3.8-27B / Qwen3.5-9B base (Apache-2.0):** official `Qwen/Qwen3.8-27B/LICENSE` opened — Apache License 2.0; same commercial/modification/redistribution conditions with notices/patent grant. Unsloth GGUF metadata also `apache-2.0`.
- **Granite Vision 5.0 4B:** card says Apache 2.0; same Apache conditions.

---

## 5. Storage and what can be cleaned only with the owner's named go

Current free: **E: 23.96 GB**, L: 11.63 GB, C: 5.02 GB. The proposed 8.12 GiB (8.72 GB) Gemma-4-12B-heretic + mmproj download would leave E: ~15.2 GB. Nothing is deleted by this sweep.

Unservable on-disk artifacts that could be retired from the active list (deletion requires the owner's named go; Qwen4 may be wanted if a second 16 GB SODIMM is ever bought):
- Qwen4-35B-A3B UD-IQ3_XXS — 26.76 GB (or two shards) — too big for this host.
- Swift Qwen4 GSQ-RCO-IQ2_S — 12.47 GiB — incomplete split; rule 4.1 forbids stripping the missing tensor.
- Inkling-2-Mini UD-IQ3_XXS + mmproj — 10.86 + 0.60 GiB — Vulkan compute OOM at every placement tried.
- Gemma-4-26B-A4B Heretic Q3_K_M + mmproj — 12.37 + 1.11 GiB — stalled/thrashed in two memory windows; keep only if owner wants a future retry.
- z-image-turbo — 3.59 GiB — diffusion, media lane; not a text seat.

---

## 6. Recommendation — the smallest lineup that covers every purpose

**Decision in one line.** Keep **four active local models** covering all seven purposes, with **one conditional 8.1 GiB download** (Gemma 4 12B Heretic) and no other new model:

| Rank | Purpose(s) | Exact artifact | Size | Licence (read this for redistribution) | Why this one |
|---:|---|---|---:|---|---|
| **1** | Resident assistant + vision (once certified) | `llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF`: `gemma-4-12B-it-uncensored-heretic-Q4_K_M.gguf` + `gemma-4-12B-it-uncensored-heretic-mmproj-BF16.gguf` | 7.96 + 0.16 = **8.12 GiB** | Apache-2.0 (Gemma 4 licence link); derivative is a community Heretic/ARA ablation | Strongest uncensored model that fits comfortably without the memory window. Base Gemma 4 12B: MMLU-Pro 77.2, LiveCodeBench 72.0, Tau2 69.0, MMMU-Pro 69.1, MATH-Vision 79.7; heretic card: MMLU **73.02%** vs original 76.17%, 94% fewer refusals, KL 0.1203. Replaces E4B on quality and adds image/audio input in the same artifact. **Must be downloaded, probed, and certified before it takes the resident seat; E4B stays fallback until then.** |
| **2** | Code / software engineering + planning / architecture / debugging | `unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF`: `GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf` | **10.67 GiB** | MIT declared (HF metadata; full LICENSE 404) | Already on disk, **CERTIFIED 4/4** (TOOL/CODE/AGENT/REFUSE), measured ngl 22 / ctx 4096 / load 261 s / 15.0 s one-token. Publisher full model: SWE-bench Verified 59.2, τ²-Bench 79.5, LCB v6 64.0, GPQA 75.2, AIME 25 91.6; REAP near-identical claim. 202,752 ctx, 3B active. No second coder needed. |
| **3** | Deep generalist | `unsloth/gemma-4-26B-A4B-it-GGUF`: `gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf` (+ optional `mmproj-F16.gguf` for extra vision quality) | **12.02 GiB** (+1.11) | Apache-2.0 | Already on disk, **CERTIFIED 4/4**; strongest certified local reasoner: MMLU-Pro 82.6, AIME 2026 88.3, GPQA 82.3, LCB v6 77.1, Tau2 68.2, MMMU-Pro 73.8, MRCR-128k 44.1, 256K ctx. Cost: memory window, 173.5 s isolated load / ~530 s through swap, 21.1 s one-token. |
| **4** | NPC / persona / dialogue **+ CIRA fast local default** | `unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF`: `NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf` (+ optional `mmproj-F16.gguf`) | **4.71 GiB** (+0.92) | OpenMDW-1.1 | Already on disk, **CERTIFIED 4/4**; measured ngl 40 / ctx 4096 / load 65 s / **410 ms** one-token. Publisher Q4: Tau2 52.32, ToolSandbox 74.13, InverseIFEval 45.26, RelyToolBench 69.29, Brevity 82.84; post-trained for multi-turn tool use, instruction following, grounding, interactive personas/assistants. Best latency by a wide margin. |

**Optional utility (not required by the TEXT purposes):** `cipher-omni` — `LiquidAI/LFM3-Omni-2B-GGUF`, `LFM3-Omni-2B-Q4_K_M.gguf` 1.02 GiB + on-disk mmproj 0.27 GiB; LFM Open License v1.0 (commercial use only under US$10M annual revenue); CERTIFIED 4/4 (text). Keep only if the media/voice lane uses it; otherwise drop from the active roster.

**CIRA behind the platform.** Local default **Bolt E4B** for low-latency assistant/tool turns; the CIRA model slot is **switchable at any time** (D126) to **GLM-4.7-Flash-REAP** for deep planning, long context (202K) and agentic code/tool loops, or to an explicitly selected cloud slot. One identity and a receipted model identity per turn; never a silent cloud default. Stated loss: Bolt's card context is 64K input/output (GGUF metadata says 131072; effective long context unverified) versus GLM's 202K, and Bolt's agentic depth is lower (Tau2 52.3 vs full GLM 79.5). The trade buys a measured 0.41 s response against GLM's measured 15.0 s one-token — the right default for an always-on manager that dispatches work.

### What to drop or retire

- **Retire `cipher` (Gemma 4 E4B Heretic) from the resident seat only after Gemma 4 12B Heretic passes 4/4 and a speed check.** Keep it as fallback until then. If 12B decode is too slow for the owner's "fast" requirement, keep E4B resident and use 12B only for vision; do not run both as resident seats.
- **Retire `cipher-omni`** from the text roster if media/voice owns the omni path; it is tiny, so this is tidiness rather than disk pressure.
- **Remove from the active list now; delete only on the owner's named go:**
  - Qwen4-35B-A3B UD-IQ3_XXS — 26.76 GB (two shards; hardware-infeasible; keep only if a second 16 GB SODIMM is ever bought).
  - Swift Qwen4 GSQ-RCO-IQ2_S — 12.47 GiB (incomplete split, missing required tensor; never strip it).
  - Inkling-2-Mini — 10.86 + 0.60 GiB (Vulkan compute OOM at every placement tried).
  - Gemma-4-26B-A4B Heretic Q3_K_M — 12.37 + 1.11 GiB (failed to load in two windows; retry only if the owner asks).
  - z-image-turbo — 3.59 GiB (diffusion; media lane, not a text seat).
- **Do not add:** Qwen3.8-Flash-Next (min 61.81 GiB), GLM-5.3-Flash (min 86.69 GiB), Qwen4 (19.32–26.76 GiB complete), Inkling (failed), any second 20B+ coder or separate vision specialist.
- **Watch-list, not selected:** Qwen3.8-27B UD-Q3_K_XL 12.24 GiB (strong published coding/IF/vision; dense 27B at the ceiling, no host load or speed evidence); Qwen3.8-9B-Distill Heretic Q4_K_M 5.38 GiB (native function calling, 262K ctx, MMLU-CoT 0.751, no coding/tool retention data); Granite Vision 5.0 4B (document/table specialist, not game frames); LFM3-VL-2B (lightweight on-device vision, explicitly not for coding/complex reasoning).

### Ranked next steps (proposed; nothing executed while the owner sleeps)

1. **Zero-download vision probe:** load existing `gemma4-26b-a4b` + `E:\models-battery\mmproj-F16.gguf` in the memory window and send one real screenshot/UI image turn. If it works, vision is covered by an already-certified model. If it fails/OOMs, use Gemma 4 12B Heretic + its 0.16 GiB projector.
2. **Only if approved (Q1):** acquire `llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF` Q4_K_M + mmproj to E: (8.12 GiB; leaves ~15.2 GB free), measure cold load, host RAM/VRAM split, tokens/s and first-token latency, then run the 4/4 battery and pin the digest. Retire E4B only if it passes and speed is acceptable.
3. **CIRA design (plan with owner, not build):** default local slot Bolt E4B; switchable presets GLM-4.7-Flash-REAP (heavy/long), Gemma 4 26B-A4B (deep/vision), cloud slots (explicit only); log the serving model in every CIRA receipt.
4. **Code challenger only on request (Q3):** if absolute coding quality outweighs speed, approve the 12.24 GiB Qwen3.8-27B UD-Q3_K_XL download and a measured side-by-side on identical tasks against GLM; no swap without that evidence.

### Open questions for the owner

1. **Resident:** approve the 8.12 GiB Gemma 4 12B Heretic download + certification as resident and vision model, or keep E4B and only make it the vision fallback? My recommendation: approve it; it is the only new download worth making, and it replaces E4B plus a vision specialist.
2. **Vision:** confirm the zero-download `gemma4-26b-a4b` + on-disk `mmproj-F16.gguf` test first. If it fails, choose Gemma 4 12B Heretic + 0.16 GiB projector (recommended, if Q1 approved) vs official Gemma 4 12B QAT Q4_0 + 0.16 GiB (6.66 GiB, censored) vs LFM3-VL-2B (1.21 GiB, weak).
3. **Code:** keep GLM-4.7-Flash-REAP as the code/planning seat, or approve Qwen3.8-27B UD-Q3_K_XL (12.24 GiB) as a measured challenger? My recommendation: keep GLM; Qwen3.8-27B is not selected without a host load/speed proof.
4. **CIRA default:** Bolt E4B (fast, 64K card context, lower agentic depth) or GLM-4.7-Flash-REAP (202K, stronger agentic, measured 15 s one-token)? My recommendation: Bolt default with GLM as the switchable heavy preset; confirm.
5. **Delegation default:** the launcher currently sets `CIPHER_DELEGATION_MODE=ASK` / `CIPHER_DELEGATION_SLOT=nvidia`, sending every work turn to a cloud reviewer, which contradicts "everything happens locally" (D219 / plan §9). Recommendation: delegation OFF by default, opt-in per turn; not changed overnight.
6. **Disk cleanup:** named go to delete any of Qwen4 (26.76 GB), Swift (12.47 GiB), Inkling (11.46 GiB), 26B heretic (13.48 GiB) to free E: for future downloads. Nothing is deleted now.
7. **`cipher-omni`:** does the media/voice lane want LFM3-Omni-2B in the roster, or should it leave the text lineup?

### What I could not verify

- **No model was downloaded, loaded, or benchmarked by this sweep.** Vision projector loading/quality on this host is UNVERIFIED for every candidate (Inkling is the only *measured* failed vision attempt; Gemma 4 26B/E4B/12B, LFM3-Omni and Bolt projectors are untested).
- **All new candidates** (Gemma 4 12B Heretic, Qwen3.8-27B, Qwen3.8-9B-Distill, Granite Vision, LFM3-VL) have **no host load, RAM/VRAM split, tokens/s, or certification evidence**; their fit is arithmetic only. Their published benchmarks are publisher claims, not local results, and the Qwen3.8-27B table is BF16/hosted, not Q3_K_XL.
- **GLM-4.7-Flash-REAP retention:** the REAP card gives only a publisher "near-identical" claim and an image-based benchmark table not parsed numerically; the full MIT `LICENSE` returned 404 on both the official and Cerebras repos. Swe-bench Verified 59.2 / τ² 79.5 / LCB 64.0 / GPQA 75.2 / AIME 91.6 are the full GLM-4.7-Flash card numbers, not re-measured on the REAP prune.
- **Gemma 4 12B Heretic** shown numbers are base Gemma 4 12B publisher benchmarks plus the heretic card's MMLU **73.02%** (original 76.17%) and "94% fewer refusals / 0.1203 KL" claim; no coding, tool, or vision retention benchmark exists for the Heretic derivative.
- **Bolt latency** 410 ms is one-token `pong` probe, not multi-turn benchmark latency; its card context is 64K while the on-disk GGUF metadata says 131072 — effective long-context behavior is unmeasured. Its vision projector is untested.
- **`cipher` E4B live 8.2 s `pong`** comes from D215's live product turn and includes product overhead; it is not a clean kernel benchmark against the 410 ms Bolt probe.
- **Qwen3.8-27B official GGUF repo** (`Qwen/Qwen3.8-27B-GGUF`) returned HTTP 401 on the API, so GGUF sizes are from `unsloth/Qwen3.8-27B-GGUF`; the official `Qwen/Qwen3.8-27B` card and Apache-2.0 LICENSE were opened.
- **Redistribution** of any derivative/quantized artifact requires its own licence reading (Gemma 4 link terms, GLM MIT full text, Heretic base-model notices, LFM revenue threshold, OpenMDW notice retention); this file is a research note, not legal clearance.


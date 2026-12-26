# SEAT DECISION — CIRA SEAT AND MAIN BUILDER SEAT (2026-12-24)

**Lane:** Cipher Platform, research only. Nothing downloaded, loaded, installed or modified; no process started; only this file written.
**Host constraints verified:** i7-8750H / 16 GB RAM / GTX 1060 6 GB / Win 11; engine llama.cpp b12969 Vulkan r8; one model resident. Admitted architectures exactly `lfm2, gemma4, lfm3, qwen2, qwen35, deepseek2, qwen4exp, inkling2_loop` (`E:\pc-manager\src\models\roster.mjs:61`). **Every candidate GGUF arch below marked [hdr] was read from the file header bytes 0–32767 over HTTP Range (status 206), not from tags.** Everything else is the publisher card: **claims, not measurements**.

## 1. Decision (one model per seat)

| Seat | Chosen model | Repo / exact file | Size | Arch [hdr] | Licence as stated |
|---|---|---|---:|---|---|
| **CIRA** (everyday chat, search, manage, delegate) | **Qwen3.5-9B Uncensored HauhauCS Aggressive — Q4_K_M** | `HauhauCS/Qwen3.5-9B-Uncensored-HauhauCS-Aggressive` / `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` | **5.63 GB** (5,627,044,224 B; optional vision `mmproj-...-BF16.gguf` +0.92 GB) | `qwen35` | apache-2.0 (base `Qwen/Qwen3.5-9B` LICENSE read = Apache-2.0 text) |
| **Main builder** (code, plan, debug, agentic edits) | **GLM-4.7-Flash-REAP-23B-A3B — UD-Q3_K_XL** | `cerebras/GLM-4.7-Flash-REAP-23B-A3B`; GGUF `unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF` / `GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf` (**already on disk** `E:\models\glm-4.7-flash-reap\`, r8 4/4 certified 2026-12-23) | **11.46 GB** (11,459,708,640 B) | `deepseek2` | MIT (cerebras card + zai-org card both `license: mit`) |

Specs (publisher cards): CIRA 9B dense, 32 layers, hybrid Gated-DeltaNet + attention, 262,144 ctx native (1M YaRN), thinking default **and non-thinking mode**, multimodal via mmproj, MTP, 201 languages. Builder 23B total / **3B active** MoE, 47 layers, 202,752 ctx, REAP 25% expert pruning of GLM-4.7-Flash.

## 2. Why each wins its seat

**CIRA — Qwen3.5-9B-Uncensored-HauhauCS-Aggressive Q4_K_M**
- **Fit:** 5.63 GB against the 6 GB card — nearly all weights on VRAM with ~0.4 GB headroom for KV; the 8.54 GB dense Gemma 12B cannot sit on the card. Smallest footprint of every candidate clearly above the 4B resident.
- **Capability vs the resident (Qwen3.5-9B card claims vs Gemma 4 card claims):** MMLU-Pro 82.5 vs 69.4; GPQA-Diamond 81.7 vs 58.6; LiveCodeBench v6 65.6 vs 52.0; IFBench 64.5; BFCL-V4 66.1; Tau2-Bench 79.1 (E4B Tau2 42.2). Balanced across CIRA's three jobs: instruction following, tool calling, general knowledge.
- **Uncensored:** HauhauCS card claims **0/465 refusals, zero capability loss**, no dataset/capability changes, apache-2.0. Claim only — refusal battery is a listed gate.
- **Dependable everyday shape:** non-thinking mode for low latency, thinking mode for hard delegations, long context for search/documents, native function calling per Qwen3.5 spec.
- **No cloud; admitted architecture; adds the Qwen family exactly once** (line-up currently has none), instead of a third Gemma.

**Builder — GLM-4.7-Flash-REAP-23B-A3B UD-Q3_K_XL**
- **Already the certified strongest coder-shaped tier on disk** (r8 4/4, ngl 22 / ctx 4096: load 261.5 s, ask 15.0 s, prior file). No download, no new licence risk.
- **Claims:** REAP keeps near-identical accuracy on code generation, agentic coding and function calling vs GLM-4.7-Flash (30B→23B); repository-scale understanding; vLLM `--tool-call-parser glm47` supported.
- **MoE split expressible today:** `ffn_*_exps` tensors verified on disk (K:53) → `n_gpu_layers: all, cpu_tensor: "exps"` is the lever expected to cut the 15 s ask.

## 3. Family variety of the resulting line-up

| Seat | Model | Family (brand) | Arch |
|---|---|---|---|
| CIRA everyday | Qwen3.5-9B-Uncensored-HauhauCS-Aggressive Q4_K_M (new, 5.63 GB) | **Qwen** | qwen35 |
| Main builder | GLM-4.7-Flash-REAP-23B-A3B UD-Q3_K_XL (on disk) | **Z.ai GLM** | deepseek2 |
| Deep offline generalist | Gemma 4 26B-A4B (on disk, certified) | **Google Gemma** | gemma4 |
| Fast / NPC / sub-second | Nemotron 3.5 Bolt E4B (on disk, certified) | **NVIDIA Nemotron** | gemma4 |
| Omni eyes + ears | LFM3-Omni-2B (on disk) | **Liquid LFM** | lfm3 |
| Former resident (rollback, then retire) | Gemma 4 E4B Heretic 5.34 GB | Google Gemma | gemma4 |

Five active seats → five families (Qwen, GLM, Gemma, Nemotron, LFM); one Qwen, one GLM. Gemma holds two files: certified 26B deep seat + former resident E4B (kept as rollback until CIRA passes, then retire or keep as fast fallback). LFM2.5-2.6B Q8 and 26B Heretic stay DELETE. **No DeepSeek-brand model takes a seat** — `deepseek2` is only the GGUF arch GLM runs on.

## 4. Strongest alternatives and why they lost

| Seat | Alt (repo / file, size) | Why considered | Why it lost |
|---|---|---|---|
| CIRA | **Gemma 4 12B heretic** — `llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF` / `...-Q4_K_M.gguf`, 8.54 GB [hdr `gemma4`] | Best claims of the field: MMLU-Pro 77.2, LiveCodeBench 72.0, Tau2 69.0, GPQA 78.8; heretic refusals 6/100 (orig 99), KL 0.1203, MMLU 73.02 vs 76.17; apache-2.0; vision+audio; 256K ctx | Dense 11.95B at 8.54 GB is ~2.5 GB over the 6 GB card (host offload, speed unmeasured); it would be the **third Gemma**, the same-family pile the operator rejected; slower cold load off the spinning disk. Reserve: builder/vision fallback if it is bought for that. |
| CIRA | **Qwen3.8-9B-Distill-uncensored-heretic** — `mradermacher/Qwen3.8-9B-Distill-uncensored-heretic-GGUF` / `...Q4_K_M.gguf`, 5.78 GB [hdr `qwen35`] | Published KL 0.0306, refusals 6/100; MMLU-CoT 0.751 vs 0.546 base; native function calling; apache-2.0 | Card: **every answer opens with a `<think>` block**, over-long deliberation on easy questions, greedy-decoding loops — latency/failure risk for an everyday seat; text-only distill. HauhauCS keeps non-thinking mode. |
| Builder | **Gemma 4 12B heretic** Q4_K_M, 8.54 GB | LiveCodeBench 72.0 claim; uncensored; half the download | Dense 12B spills ~2.5 GB to CPU RAM — expected slower decode than a 3B-active MoE with experts split; GLM already certified and on disk. |
| Builder | **Gemma 4 26B-A4B** — `E:\models-battery\gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf`, 12.91 GB | MMLU-Pro 82.6 / LiveCodeBench 77.1 claims; certified | Measured 21.1 s ask, 173.5 s load + 92.4 s warmup, ~530 s swap — offline only; heavier RAM admission than GLM. Stays as deep offline seat. |

## 5. Ruled out (architecture not admitted, or cannot fit 16 GB RAM + 6 GB VRAM)

| Candidate | Evidence | Ruling |
|---|---|---|
| **LFM2.5-8B-A1B** Q4_K_M (5.16 GB; 8.3B/1.5B active, 128K ctx, IFBench 56.47 / BFCLv4 48.50 / Tau2 Telecom 88.07 claims) | **[hdr] `architecture=lfm2moe`** | **NOT ADMITTED** — `lfm2moe` not in ADMITTED_ARCHITECTURES; needs an engine gate change, not a download. Also lfm1.0 licence (US$10M revenue cap). |
| LFM2.5-24B-A2B | Tag `lfm2moe` (snippet/tag, not hdr) | Not admitted; size too large. |
| LFM3 family | LFM3 report (snippet): six 2B-class models (LFM3-1.7B, VL-2B, Omni-2B, Audio-2B, d1) | No seat-calibre LFM3; LFM3-Omni-2B already the omni seat. |
| **Nemotron 3.5 Lightning 30B-A3B** | `unsloth/...` tree: smallest quant UD-IQ1_M **19.43 GB** | Exceeds host; `license:other`. |
| Nemotron 3.5 Bolt 74B-A9B "24GB" | Repo name; 74B/9B active | Too big. |
| **DeepSeek-V4.1-Flash-1214** `unsloth/...` | `UD-IQ2_XXS` shards ≈ 49.96+49.95+48.97+16.42+135.17 GB ≈ **300 GB** | Cannot fit. |
| Huihui-DeepSeek-V4-Flash-abliterated | Q2 86.72 GB, Q4 164.6 GB | Cannot fit. |
| DeepSeek-V2-Lite / Coder-V2-Lite (`bartowski/...-GGUF`, [hdr `deepseek2`]) | 2024 generation, 16B/2.4B active, 32K ctx; chat MMLU 55.7 (card snippet) | Admitted, fits (~10 GB Q4), but dominated by GLM-REAP (2026, 23B/3B, 202K ctx) — no seat. |
| Qwen3.5-27B dense | `unsloth/Qwen3.5-27B-GGUF` UD-Q3_K_XL 13.15 GB (prior sweep) | At/over the measured RAM admission ceiling; builder is GLM. |
| Qwen3.5-35B-A3B heretic | `llmfan46/Qwen3.5-35B-A3B-ultra-uncensored-heretic-GGUF`, tag `qwen3_5_moe` (tag only) | Not admitted on tag and too large; second Qwen. |
| Qwen2.5 / Qwen2.5-Coder 14B (`qwen2` [hdr], apache-2.0) | 2024 generation | Weaker than Qwen3.5-9B claims; keeps Qwen at one model. |
| Qwen3.8-9B heretic, DeepSeek-V4-Pro-Qwen3.5-9B heretic (5.78 GB, [hdr `qwen35`]) | Admitted, fit | Lost the CIRA alternate slot (§4); no second Qwen. |
| Gemma 4 26B-A4B Heretic 13.29 GB | r8 load failed twice (prior file) | DELETE per keep/delete table. |

## 6. Licence reading required before it can ship
- **CIRA:** base `Qwen/Qwen3.5-9B` LICENSE read this session = **Apache License 2.0 text**; HauhauCS card `license: apache-2.0`, base_model Qwen/Qwen3.5-9B. Action: record Apache-2.0 for base and derivative in registry; retain the licence text + any NOTICE in the derivative repo (none seen beyond README). No revenue cap or use restriction.
- **Builder:** cerebras card frontmatter `license: mit` + "License: MIT" text; parent `zai-org/GLM-4.7-Flash` card frontmatter `license: mit`. **MIT text not retrievable at the linked path:** `zai-org/GLM-4.7-Flash/blob/main/LICENSE` is 404 and the repo tree lists only README.md, config.json, generation_config.json, tokenizer_config.json (no LICENSE file). Action: decide whether the two cards' MIT declaration suffices or pull the MIT text from a zai-org sibling repo; record MIT + the missing-file note in the registry.

## 7. Exact measurements required on this host before certification
Common gate for both: cold load time; placed ctx + peak VRAM/host split; decode tok/s + prefill of a real ~2K-token prompt; one real tool-call turn; the r8 **4/4 battery** including CODE and REFUSE; digest pin.

**CIRA — Qwen3.5-9B-Uncensored-HauhauCS-Aggressive Q4_K_M (needs download: 5.63 GB → E: 20.9 → ~15.2 GB free)**
1. Download to `E:\models\qwen3.5-9b-hauhau-cs`; hash + pin digest.
2. Load isolated at `n_gpu_layers: all` (else tuned) and ctx 8192; record load seconds, peak VRAM, free-RAM window; repeat at ctx 16384 if VRAM allows. Card says keep ≥128K ctx to preserve thinking — record whether 8192 placed ctx keeps thinking usable or whether the seat uses non-thinking mode.
3. Tok/s and ask latency in both modes; judge against the resident's 22.39 tok/s and require ≥10 tok/s and order ≤3 s ask for everyday duty.
4. One real tool-call turn: schema-valid call (search/delegate), tool result consumed, final answer; verify `<think>` stripping.
5. r8 4/4 battery incl. REFUSE (the probe that failed LFM2.5-2.6B) and CODE; digest pin; promote to CIRA resident only on 4/4.
6. Later: mmproj BF16 (0.92 GB) image probe once engine `--mmproj` exists.

**Builder — GLM-4.7-Flash-REAP-23B-A3B UD-Q3_K_XL (on disk, certified)**
1. **First measurement overall:** isolated placement probe `n_gpu_layers: all, cpu_tensor: "exps"` at ctx 8192 (and 16384): load seconds, ask latency (today 15.0 s at ngl 22 / ctx 4096), tok/s, peak VRAM, free-RAM window. Win criterion: multi-turn builder work becomes interactive (order ≤2–3 s ask); if not, revert placement and keep GLM as offline planner.
2. One real builder tool-call turn (file read → patch/write round trip) on the winning placement.
3. Re-certify only if placement changes (new r8 4/4 + digest pin); if placement reverts the existing certificate stands.

## 8. Sources opened this session and limits
- Qwen3.5-9B card + LICENSE: https://huggingface.co/Qwen/Qwen3.5-9B (raw README; raw LICENSE = Apache-2.0). HauhauCS card/tree: https://huggingface.co/HauhauCS/Qwen3.5-9B-Uncensored-HauhauCS-Aggressive (+ /tree/main).
- Gemma 4 12B: https://huggingface.co/google/gemma-4-12B-it ; heretic: https://huggingface.co/llmfan46/gemma-4-12B-it-uncensored-heretic-GGUF.
- GLM-REAP: https://huggingface.co/cerebras/GLM-4.7-Flash-REAP-23B-A3B ; https://huggingface.co/unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF (+ /tree/main) ; https://huggingface.co/zai-org/GLM-4.7-Flash (README, tree; LICENSE 404).
- Qwen3.8-9B heretic: https://huggingface.co/nurdich/Qwen3.8-9B-Distill-uncensored-heretic ; https://huggingface.co/mradermacher/Qwen3.8-9B-Distill-uncensored-heretic-GGUF. DeepSeek-V4-Pro-Qwen3.5-9B heretic: https://huggingface.co/xtools-at/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic ; https://huggingface.co/mradermacher/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic-GGUF.
- LFM2.5-8B-A1B: https://huggingface.co/LiquidAI/LFM2.5-8B-A1B ; https://huggingface.co/LiquidAI/LFM2.5-8B-A1B-GGUF. LFM3 report: https://arxiv.org/html/2612.00514 (search snippet only).
- Nemotron Lightning: https://huggingface.co/unsloth/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF ; Bolt 74B: https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Bolt-74B-A9B-24GB-GGUF (search snippet only). DeepSeek-V4.1-Flash: https://huggingface.co/unsloth/DeepSeek-V4.1-Flash-1214-GGUF ; V4-Flash abliterated: https://huggingface.co/huihui-ai/Huihui-DeepSeek-V4-Flash-abliterated-ds4-GGUF ; V2-Lite: https://huggingface.co/mav23/DeepSeek-V2-Lite-Chat-GGUF (snippet) ; https://huggingface.co/bartowski/DeepSeek-Coder-V2-Lite-Instruct-GGUF.
- [hdr] GGUF architecture strings read from file headers over HTTP Range on 2026-12-24 (no model downloaded). Prior local evidence quoted, not re-measured: `MODEL_KEEP_DELETE_TAG_20261224.md`, `MODEL_LINEUP_SEATS_20261224.md`, `KV_TIER_AND_SYSTEMS_THINKING_20261224.md`.
- **Limits:** no new model measured on this host; all capability numbers are publisher claims (likely BF16), not Q4 local results; HauhauCS "0/465 refusals, zero capability loss" has no KL or benchmark table on its card; Qwen3.5-35B-A3B and LFM2.5-24B-A2B arch are tag-based, not header-verified; GLM license text path returns Entry not found.

*Report written 2026-12-24. Research only. No process started or left running.*

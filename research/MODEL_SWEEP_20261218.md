# Model sweep — 2026-12-18 (combined CPU+GPU budget)

**Operator correction (2026-12-18):** the host is **16 GiB system RAM + 6 GiB GPU VRAM** and the
Covert Engine supports **GPU+CPU offloading** (n_gpu_layers, --cpu-tensor substring pin). The budget
is the combined ~22 GiB (practical ~19–20 GiB after OS), not a 6 GiB VRAM wall. Engine admission,
renderers and placement are bridges we own; they are cost lines, not blockers.

**Status:** RESEARCHED / NO DOWNLOAD / NO ROSTER PROMOTION. Every size is the exact byte total from
the repository's own Hugging Face ?blobs=true inventory. Labelled per THE DEVELOPER'S WAY.

## What the 14 December sweeps already settled (not re-derived)
- DeepSeek-V4.1-Flash-1214 official 475.25 GiB; smallest complete GGUF found 215.841 GiB (AtomicChat IQ2_XS) → not local.
- DeepSeek-Coder-V2-Lite Q3_K_M 8,126,607,104 B (7.568 GiB) — approved, unacquired — now clearly inside the combined budget with offload.
- gpt-oss-20b MXFP4 11.278 GiB — proposed, not approved.
- HauhauCS Gemma4-12B Q4_K_M 7.38 GB on disk — approved baseline.
- Mistral 5, MiniMax-M4, etc. were NOT in that sweep; see below.

## NEW — DeepSeek-V4-Pro distilled into Qwen3.5 (fits the laptop; qwen35 family already admitted)
| artifact | bytes | GiB | note |
|---|---:|---:|---|
| mradermacher/DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic … Q4_K_M.gguf | 2,783,449,152 | 2.59 | fits fully in 6 GiB VRAM |
| … Q5_K_M | 3,161,428,032 | 2.94 | |
| … Q6_K | 3,563,030,592 | 3.32 | |
| … Q8_0 | 4,610,582,592 | 4.29 | |
| mradermacher/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic … Q3_K_M.gguf | 4,737,611,616 | 4.41 | |
| … IQ4_XS | 5,357,877,088 | 4.99 | |
| … Q4_K_M | 5,780,092,768 | 5.38 | near the E4B resident size |
| … Q8_0 | 9,786,062,688 | 9.11 | fits combined with CPU offload |

Provenance (cards opened):
- https://huggingface.co/Jackrong/DeepSeek-V4-Pro-Qwen3.5-4B — base unsloth/Qwen3.5-4B, licence apache-2.0, "distilled from DeepSeek-V4-Pro in Max Effect mode", tag qwen3_5; created 2026-07-24.
- https://huggingface.co/xtools-at/DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic — base Jackrong/DeepSeek-V4-Pro-Qwen3.5-4B, licence apache-2.0, created 2026-11-02.
- https://huggingface.co/mradermacher/DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic-GGUF — 665 likes, 948,488 downloads; Q4_K_M size above.
- 9B GGUF: 424 likes, 1,387,854 downloads; Q4_K_M 5.78 GB.
- Also exists: Jackrong/DeepSeek-V4-Pro-Qwen3.5-4B-MTP-GGUF (MTP variants + vision projector) and a non-heretic mradermacher/DeepSeek-V4-Pro-Qwen3.5-4B-GGUF.
- This is **V4-Pro distillation, not V4.1-Flash-1214**. No small distillation of 1214 was found.
- Family qwen3_5 = qwen35 — r7's admission gate already lists qwen35; needs only the standard renderer/identity measurement.

## NEW since 14 Dec — others, scored against ~22 GiB combined
| model (repo) | created | facts | vs combined budget |
|---|---|---|---|
| Qwen/Qwen4-35B-A3B (official, Apache-2.0, qwen4_moe) + unsloth/Qwen4-35B-A3B-GGUF | 2026-12-03 | BF16 105.87 GiB; UD-IQ1_S 19.81 GiB; UD-IQ2_XXS 21.79; UD-Q2_K_XL 25.78; UD-Q4_K_M 32.77 | borderline only at IQ1 (~20 GiB); needs qwen4_moe bridge |
| banyohavlusu23/Qwen4-35B-A3B-DeepSeek-V4.1-Flash-Coding-Distilled-GGUF (Apache-2.0, LoRA on Jackrong V4.1-Flash coding distill) | 2026-12-08 | backbone Q3_K_M 16.21 GiB, IQ4_XS 18.31, Q4_K_M 20.49; **requires PLE/Engram shard** (IQ4_NL ~11.5 GB or Q8 ~20.8 GB) | total ~27.7 GiB min → beyond 22; disk-stream only; defer |
| jadaspecialist/Qwen4-35B-A3B-Swift-DeepSeekV4.1-FLASH-1214-Distill-Uncensored-Q8_0-BF16PLE | 2026-12-17 | smallest listed Q4_K_M 35.5 GB | no local fit |
| ServiceNow-AI/Apriel-Agent-26B-A4B-Preview (MIT, gemma4 base google/gemma-4-26B-A4B-it, MoE A4B, agents/tool-use) | 2026-11-16 | BF16 48.1 GiB total; no GGUF yet (IteraCompute NVFP4/MXFP4 created 12-18) | expected ~14–15 GiB at 4-bit → inside combined; needs quant + gemma4 MoE check |
| nvidia NVIDIA-Nemotron-3.5-Decision-8B (GGUF by prithivMLmods/dbirks, Dec 15) | 2026-12-15 | Q4_K_M 4.84 GiB; decision/classification model | fits, but role is decision/judge — not coding |
| GeneralReasoning/Relic-Y2K-20B-Chat (Apache-2.0, arch Y2kSwaForCausalLM, historical/forecasting chat) | 2026-12-17 | GGUF so far only Q8_0 20.15 GiB (gghfez, 12-18) | Q4 later ~11 GiB but new arch bridge + niche role |
| Maincode/Matilda-Quokka-1-40B (Apache-2.0, retrofit transformer, llama.cpp patch shipped) | 2026-12-14 | Q4_K_M 22.66 GiB, Q5 26.2, Q6 30.0 | too large; custom arch patch |
| mistralai NemoChonk Nano 95B-A7B (Mistral 5 Nano, open-weight preview, Dec 17) | 2026-12-17 | smallest quants 36–49 GiB (Q2) | no local fit; cloud/API only |
| Mistral 5 Flash 422B-A24B | 2026-12-17 | — | no local fit |
| MiniMax-M4 (2.74T params, open weights) | 2026-12-03 | — | no local fit |

Sources: huggingface.co/api/models/<repo>?blobs=true (all byte totals); digestai.news/models/released/2026-12;
evalmap.ai/releases; mistral.ai/news/mistral-5; freakyjolly.com/best-local-llm-6gb-vram (18 Dec, discovery only).

## Disk at check (2026-12-18 ~15:45Z)
C: 9.60 GiB free · E: 22.00 GiB free · L: 18.50 GiB free · RAM total 15.92 GiB, free 4.67 GiB (engine resident loaded).

## Recommendation (owner decides; no acquisition)
1. **Measure the DeepSeek-V4-Pro-Qwen3.5-4B heretic Q4_K_M (2.59 GiB)** first — smallest download, entirely in VRAM, qwen35 already admitted; Q6_K/Q8_0 as the higher-quant follow-ups (single higher quant if Q4 fails retention).
2. **Then the 9B heretic** (IQ4_XS 4.99 GiB or Q4_K_M 5.38 GiB) against the 12B HauhauCS baseline with GPU+CPU offload.
3. Keep DeepSeek-Coder-V2-Lite Q3_K_M (7.57 GiB) as the approved DeepSeek coding bridge; it is inside the combined budget.
4. Watch (do not acquire now): Qwen4-35B-A3B DeepSeek-V4.1-Flash coding distill (needs PLE shard + qwen4_moe bridge, ~28 GiB total), Apriel-Agent-26B-A4B when a GGUF exists, a future small V4.1-Flash distill.
5. Reject locally now: V4.1-Flash-1214 itself, Mistral 5 Nano/Flash, MiniMax-M4, jadaspecialist 35B, Matilda 40B.

Every selection still needs: licence read of the base/distill, exact hash of the acquired file, engine gate/renderer check, role battery, measured placement/RAM/VRAM. A community distill's publisher claims are not local evidence.

# CIPHER PLATFORM — THE CREW ROSTER v2 (2026-12-21, revised after owner rejection of v1)

**SUPERSEDED 2026-12-23 (WS-8 item 1).** This plan's downloads were tried and rejected (heretic 26B, Inkling, Swift and official Qwen4, an AtomicChat Qwen4 at 21.55 GB, a DeepSeek-V4-Pro-9B that was never acquired). The current lineup and the measured Qwen4 position are in `plans/FINISH_LINE_PLAN_20261223.md` section 6 and `decisions/DECISION_LOG.md` D213-D214. Do not re-plan from this file.


Owner correction (2026-12-20 night): v1 put THREE Qwen4 models in — rejected. "I want variety." Rules now: keep BOTH Qwen4s (Swift + official, the two already on disk) and NO more Qwen models than those two; add a solid uncensored GEMMA; find the strongest models for a whole video-game development crew — NPC/mechanics, gameplay, graphics, planning — with variety of families. Sizes verified on Hugging Face tree API 2026-12-21 unless marked.

## The box: i7-8750H · 16 GB RAM single-channel · GTX 1060 6 GB · E: 31.22 GB free · engine r7 = llama.cpp b11946 (Qwen4/new archs need b12969: E:\llama-bench\b12969-vulkan, D163, cutover owner-held)

## A. KEPT ON DISK (no download; 5 seats, 4 families)
| # | seat | model | family | size | engine | why |
|---|---|---|---|---|---|---|
| 1 | Lead coder / planner | Qwen4-35B-A3B UD-IQ3_XXS (official, SHA-verified D161) | Qwen4 (MoE 35B-A3B, 1M ctx, Apache-2.0) | 26.76 GB | b12969 | the Qwen4 you asked to keep. Fidelity: 3-bit vs IQ2_S. SCORE CLAIM IS THE PUBLISHER'S (DeepSWE 61.8, Dec 3-4); independent boards read elsewhere Dec 21 (isitsota: best at <=32B = Gemma 4 31B; Noometry: Qwen4-35B-A3B 144/391 at 44.2; benchlm coding leader = DeepSeek V4.1 Flash 1214) - the R11/task-battery measurement on this box decides, not the publisher |
| 2 | Game-dev brain | Swift Qwen4-35B-A3B GSQ-RCO IQ2_S (SHA-verified) | Qwen4 | 12.47 GiB | b12969 | owner-selected; R11 load test pending |
| 3 | Everyday resident | Gemma-4 E4B Heretic Q4_K_M | Gemma-4 (dense E4B) | 5.33 GB | r7 OK | uncensored everyday assistant; certified |
| 4 | Sensory / omni | LFM3-Omni-2B + mmproj | LFM3 | 1.39 GB | r7 OK | audio/omni perception |
| 5 | Vision / quality (censored) | Gemma-4-26B-A4B-it UD-Q3_K_XL + mmproj | Gemma-4 (MoE 26B-A4B) | 12.02 + 1.11 GB | identity unverified | vision-capable generalist; SUPERSEDED BY #6 (same base, uncensored). Two Gemma-26B copies would be a duplicate: after #6 verifies, removing #5 needs the owner's named go (no deletion without it) |

## B. TO DOWNLOAD (the variety the owner asked for; every one a different family)
| # | seat | repo | quant + verified size | licence tag | why / role |
|---|---|---|---|---|---|
| 6 | **UNCENSORED GEMMA** (the missing seat) | llmfan46/gemma-4-26B-A4B-it-ultra-uncensored-heretic-GGUF | Q3_K_M 12.37 GB (+mmproj BF16 1.11 GB) · Q4_K_M 15.64 GB · IQ? smaller listed? (Q2 not listed; Q3_K_L 12.88) | apache-2.0 | same ultra-uncensored Heretic lineage as the resident E4B, scaled to 26B-A4B MoE; Heretic/ARA build; vision via mmproj; house brand of the uncensored seat; fits today. ARCH: GGUF header 2026-12-21 says general.architecture=gemma4, 30 blocks, 128 experts / 8 used, ctx 262144 — r7 LOAD TEST STILL PENDING (header proves arch string only) |
| 7 | **NPC / persona / voice-adjacent** (owner suggestion) | unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF | UD-Q4_K_XL 4.83 GB (+mmproj-F16 0.94 GB) = 5.77 GB | openmdw-1.1 (HF "other") | NVIDIA post-train of Gemma-4-E4B for NPCs, interactive personas, local voice assistants; 64K ctx; dflash drafter 0.38 GB available. ARCH: verified from the GGUF header 2026-12-21 — general.architecture=gemma4, 42 blocks, ctx 131072, emb 2560 (same shape as the resident E4B Heretic: gemma4, 42 blocks, 131072, 2560). r7 LOAD TEST STILL PENDING — the header proves the arch string, not that b11946 admits it; not load-admitted until tested |
| 8 | **New family: fast general + vision** | unsloth/Inkling-2-Mini-GGUF | UD-IQ3_XXS 10.86 GB (UD-IQ2_XXS 7.9 GB cheapest; UD-Q4_K_M 15.47) + mmproj-F16 0.60 GB | apache-2.0 | Thinking Machines Lab (20 Nov 2026); ties Qwen3.8-27B on llmrun Score (122 vs 120.6) at less memory and ~3x faster writes (est.); image-text MoE; NOT Qwen, NOT Gemma |
| 9 | **New family: agentic planning / coding alternate** | unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF | UD-Q3_K_XL 10.67 GB (UD-Q2_K_XL 8.39; IQ4_XS 11.71) | MIT | Cerebras REAP-pruned GLM-4.7-Flash 23B MoE 3B active; Z.ai GLM line = #1 coding on isitsota board (GLM 5.3) at big scale; this is the laptop-sized member; planning/debug alternate to Qwen4 |
| 10 | **Small fast uncensored fallback** | mradermacher/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic-GGUF | Q4_K_M 5.38 GB (Q3_K_M 4.41; Q8_0 ~9.x) | apache-2.0 | DeepSeek-V4-Pro distill into Qwen3.5-9B, Heretic; qwen3_5 family already admitted by r7 — quick win, fits today; NOTE: base family qwen3_5 (a 3rd Qwen-derivative) — owner said no more Qwen; keep it OPTIONAL/fallback only, not a core seat |

### Checked and NOT in the roster (with reason)
- Tencent Hy4 / Hy4-Flash: 125+ GB at IQ2 (59 GB shard 2 alone) — cannot fit this laptop.
- Mistral 5 Flash/Nano: no laptop-sized open GGUF (antirez repo = 133-226 GB NemoChonk 422B) — cloud only.
- Kimi K3.1 Pro: 1T-class; only degraded IQ2 community GGUF — cloud (NVIDIA NIM has moonshotai/kimi-k3.1-pro).
- Nemotron-3.5-Bolt-74B-A9B: smallest 17.2 GB (UD-IQ1_S), 20.5 GB IQ2_XXS — WATCH; would eat the whole disk for a 1-bit quant; the E4B is the right Bolt for this box.
- Gemma-4-31B uncensored-heretic v1 (llmfan46): dense 31B, Q3_K_M 14.24 GB — bigger and slower than the 26B-A4B MoE for the same family; keep as alternate only.
- GLM-4.7-Flash-REAP: new arch → verify r7/b12969 support before counting on it.
- Qwen3.8-27B (unsloth): strong coder but Qwen — excluded by the owner rule (two Qwen4 max).

## C. CLOUD (no disk; 3 endpoints, all credential-present + enabled)
- AMD Token Lab: **DeepSeek-V4.1-Flash** (LIVE-PROVEN 2026-12-21 03:29 UTC, 2.5 s reply; fastest per modelgrep 350 tok/s) = default cloud tester; also DeepSeek-V4-Flash, Qwen4-35B-A3B, Gemma-4-31B-IT, Qwen3.8-27B, MiniCPM-V-4.7-35B-A3B, Clef, d3, d3-flash, MiniCPM5-2B, MiniCPM-V-4.7-1B.
- NVIDIA NIM: 33 incl. qwen/qwen4-35b-a3b, moonshotai/kimi-k3.1-pro, minimaxai/minimax-m3.1-flash, nvidia/cosmos-reason2-8b.
- MiniMax: 11 incl. MiniMax-M4, M3.1-Flash, M3, DeepSeek-Flash.

## D. DISK MATH (E: 31.22 GB free today)
- Fits TODAY with no deletion: #6 Gemma-26B-A4B uncensored Q3_K_M 13.48 GB + #7 Bolt E4B 5.77 GB = 19.25 GB → leaves 11.97 GB. Then #8 Inkling UD-IQ2_XXS 7.9 + mmproj 0.6 = 8.5 GB → leaves ~3.5 GB (tight, do after space pass).
- With the named space go (`E:\aide-sovereign-workbench\models` 17.99 GB, `E:\_WORKSTATION_RECOVERY` 36.47 GB) E: goes to ~85 GB → all of #6-#10 fit with room, and the uncensored Gemma can be Q4_K_M 15.64 instead of Q3_K_M.

## D1. THE GRAPHICS / ASSET SEAT (owner asked for "1 for graphics") - deferred to next round, candidates verified
NOT a text-engine seat: image generation runs in a separate diffusion runtime, not in r7/b12969. Candidates (HF tree API 2026-12-21):
- **Z-Image Turbo** (Apache-2.0): unsloth/Z-Image-Turbo-GGUF Q4_K_M 3.59 GB / Q3_K_M 2.51 GB / Q5_K_M 4.30 GB - the primary graphics candidate (textures, sprites, concept art).
- **Ming-Image-0.2-Design** (MIT): Xylolabs/Ming-Image-0.2-Design-GGUF Q4_K_M 3.85 GB (Q3_K_M 3.17) - design-oriented alternate.
- **Dust Research v1** (3D-as-code; cc-by-nc-4.0 NON-COMMERCIAL): mradermacher/dust-research-v1-9b-GGUF Q3_K_M 4.37 GB / IQ4_XS 4.94 GB (+mmproj 0.86); dust-research-v1-4b Q3_K_M 2.40 GB. Prototype/research only unless licensed.
- Dispatch: image diffusion needs its own bridge (the text engine does not run it). Deferred because the two tonight-fit downloads (Gemma-26B uncensored + Bolt E4B) take the day-one space; Z-Image Turbo Q4_K_M (3.59 GB) is the first graphics acquisition next round.

## D2. NORTH MINI CODE — the owner named it; it is NOT in the roster because D178 deleted it
Owner said "I wanted the N mini code model". North-Mini-Code-1.0-UD-Q2_K_XL.gguf (9.76 GB) was deleted under D178 (unused). It was PHASE_A_REAL_BLOCK_ONLY: Phase B generation/serving was never built and no roster admission existed. It is NOT re-downloaded tonight and has NO seat assigned — a redownload needs the owner to name the role it should hold (the pending list records "north-mini-code redownload: role must be named"). If the role is NPC/game logic code, #7 Bolt E4B covers that need this round.

## E. GATES (same six-gate qualification for every download)
1 identity bytes+SHA-256 → 2 runtime admission (arch admitted by engine build; b12969 for Qwen4/new archs) → 3 placement + throughput → 4 task batteries (CODE/GAME/AGENT/REFUSE) → 5 owner-accepted dossier revision → 6 licence + provenance.

## F. What goes first tonight
1. #6 Gemma-4-26B-A4B ultra-uncensored Heretic Q3_K_M — the uncensored Gemma seat (13.48 GB).
2. #7 Nemotron-3.5-Bolt-E4B UD-Q4_K_XL — the NPC/persona seat (5.77 GB).
Then with space (after owner go): #8 Inkling-2-Mini (new family + vision) and #9 GLM-4.7-Flash-REAP (planning alternate); #10 DeepSeek-V4-Pro-9B heretic only as optional fast fallback.
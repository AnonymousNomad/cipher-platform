# CIPHER PLATFORM — THE LINEUP PLAN (2026-12-21, night document)

**SUPERSEDED 2026-12-23 (WS-8 item 1).** This plan's downloads were tried and rejected (heretic 26B, Inkling, Swift and official Qwen4, an AtomicChat Qwen4 at 21.55 GB, a DeepSeek-V4-Pro-9B that was never acquired). The current lineup and the measured Qwen4 position are in `plans/FINISH_LINE_PLAN_20261223.md` section 6 and `decisions/DECISION_LOG.md` D213-D214. Do not re-plan from this file.


Written for nomad before bed. Every size is VERIFIED from the Hugging Face tree API or the local disk this turn (2026-12-20 21:00-22:00 local / 2026-12-21 03:00-04:00 UTC) unless marked otherwise. Status: PLAN — nothing downloaded or deleted this pass.

## The box (measured live 2026-12-20 ~21:00 local)
- i7-8750H (6c/12t) · 16 GB RAM single-channel (4.72 GB free) · GTX 1060 6 GB (3.84 GB free VRAM, 2.19 GB in use) · C: 8.21 GB free · E: 31.22 GB free · L: 11.81 GB free.
- Engine: Covert Engine r7 = llama.cpp Vulkan b11946. Qwen4 arch needs b12969 (isolated build ready: E:\llama-bench\b12969-vulkan + b12969-ffi-smoke, D163 FFI-proven; production cutover is owner-held).
- MoE expert offloading is the enabling technique (research/HARDWARE_MOE_OFFLOAD_RESEARCH_20261219.md): -ngl 999 --n-cpu-moe N -fa on --no-mmap. Owner rule: engine handles GPU+CPU offload; do not gatekeep on RAM.

## The roster — 10 seats, 7 local artifacts (keep) + 3 cloud

### A. Local — already on disk (no download needed)
| seat | model | artifact | size | engine | role / strength |
|---|---|---|---|---|---|
| A1 Lead coder | Qwen4-35B-A3B UD-IQ3_XXS (official) | E:\models\qwen4-35b-a3b, 2 shards, SHA-256 verified D161 | 26.76 GB | needs b12969 | strongest <50B open coder per publisher (DeepSWE 61.8); 35B MoE 3B active; 1M ctx; Apache-2.0; planning + long context |
| A2 Game-dev brain | Swift Qwen4-35B-A3B GSQ-RCO IQ2_S | E:\models\swift-qwen4-35b-a3b, SHA-256 verified | 12.47 GiB | needs b12969 | owner-selected game-dev coder; next gate R11 load test on isolated b12969 |
| A3 Everyday resident | Gemma-4 E4B Heretic Q4_K_M | E:\models\gemma4-e4b, 5.33 GB, certified on r7 | 5.33 GB | r7 OK | uncensored everyday assistant; fast; resident seat (launcher pin) |
| A4 Sensory / omni | LFM3-Omni-2B Q4_K_M + mmproj | E:\models\lfm3-omni-2b, 1.10 GB + 0.29 GB | 1.39 GB | r7 OK | audio/omni perception seat; currently the live engine model |
| A5 Vision / quality | Gemma-4-26B-A4B-it UD-Q3_K_XL + mmproj-F16 | E:\models-battery, 12.02 GB + 1.11 GB | 13.13 GB | identity UNVERIFIED; A4B MoE | vision-capable generalist; biggest single artifact after Qwen4; gate: identity hash + r7 render |

### B. Local — to acquire (fit current E: 31.22 GB; some need the space pass first)
| seat | model | quant + verified size | role / strength | licence |
|---|---|---|---|---|
| B1 Uncensored main seat | AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF | AD-IQ2_XXS 2 shards = 21.55 GB (10.82 + 10.73); AD-IQ2_XS = 22.57 GB; IQ3_S = 28.95 GB; IQ4_XS 33.0 GB | most popular uncensored Qwen4 (15.9M dl, 4511 likes); same 35B-A3B base; side-by-side vs official baseline before any swap (owner method) | check repo licence tag in gate |
| B2 NPC / persona / voice-adjacent | nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B (unsloth GGUF) | UD-Q4_K_XL 4.83 GB (+ mmproj-F16 0.94 GB); UD-Q5_K_XL 5.56 GB; UD-Q8_K_XL 7.81 GB; Q2_K_XL 3.57 GB | NVIDIA post-train of Gemma-4-E4B built for NPCs, interactive personas, local voice assistants; 64K ctx; gemma4 arch admitted by r7 TODAY; drafter dflash 0.38 GB for speculative decoding | openmdw-1.1 |
| B3 Small uncensored coding fallback | DeepSeek-V4-Pro-Qwen3.5-9B heretic Q4_K_M | 5.38 GiB (research size, re-verify at gate) | qwen3_5 family already admitted by r7 — fastest new seat to measure; fits today | verify at gate |

### C. Cloud — three endpoints, no disk (all credential-present + enabled)
| provider | discovered models (evidenced 2026-12-19) | role |
|---|---|---|
| AMD Token Lab (amd-token-plan) | 11: DeepSeek-V4.1-Flash (LIVE-PROVEN 2026-12-21 03:29 UTC, reply in 2.5 s), DeepSeek-V4-Flash, Qwen4-35B-A3B, Gemma-4-31B-IT, Qwen3.8-27B, MiniCPM5-2B, MiniCPM-V-4.7-1B, MiniCPM-V-4.7-35B-A3B, Clef, d3, d3-flash | fast cloud test tasks; DeepSeek-V4.1-Flash as the default cloud tester |
| NVIDIA NIM | 33 incl. qwen/qwen4-35b-a3b, moonshotai/kimi-k3.1-pro, minimaxai/minimax-m3.1-flash, nvidia/cosmos-reason2-8b | big-model review / delegation; free trial 40 rpm |
| MiniMax | 11 incl. MiniMax-M4, MiniMax-M3.1-Flash, MiniMax-M3, DeepSeek-Flash | partner-plan delegation tier |

## What is NOT in the roster and why
- gpt-oss-20b (11.28 GiB): not approved; harmony renderer unmeasured.
- KAT-Coder-V2.5-Dev (13.85 GiB), Ornith-1.5-35B-A3B (14.29 GiB), GLM-4.7-Flash (16.89 GiB): WATCH — 16 GB single-channel placement unmeasured.
- OmniCoder-9B / Ornith-1.5-9B Q3_K_M (4.31 GiB each): licence gate first; challengers, not seats.
- Sandflow Dust Research (3D-as-code, cc-by-nc-4.0 non-commercial) and image diffusion (Z-Image Turbo Apache-2.0 3.85 GB, Ming MIT): separate generative runtimes — phase after the text seats.
- Old E:\aide-sovereign-workbench\models (17.99 GB: Phi-4-mini x2, SmolLM3, Macaw, multiple LFM2.5 2.6B variants, granite-3.3-2b, smollm2, LFM2.5-230M, LFM2.5-1.2B): superseded AIDE-era small models — not in the lineup.

## Space plan (no deletion yet — needs the named go)
- Measured: E: 31.22 GB free. B1 (21.55 GB) fits WITHOUT deletion (leaves ~9.7 GB); B2 (4.83 + 0.94 GB) fits after B1 only if B1 is done first or B2 first (leaves ~25 GB, room for B1 but not both unless space freed: 31.22 - 21.55 - 5.77 = 3.9 GB left). So freeing is advisable before acquiring both.
- Candidate space (named, awaiting owner go):
  1. E:\aide-sovereign-workbench\models — 17.99 GB (old AIDE-era small models, superseded).
  2. E:\_WORKSTATION_RECOVERY — 36.47 GB (old recovery material, Nov 2026).
  (Note: E:\aide-sovern-workbench is a JUNCTION to E:\aide-sovereign-workbench — same 49.25 GB tree counted twice in the scan; do not treat as separate.)
- The rest of the scan: 46 dirs measured; everything else small. The scan stalled on a directory loop after 46 entries (temp scripts removed, no stray processes).

## Verification gates for every new local artifact (six-gate qualification)
1 identity (bytes + SHA-256) → 2 runtime admission + renderer evidence → 3 placement + throughput at depth → 4 task batteries → 5 owner-accepted dossier revision → 6 licence/provenance recorded.

## Work order (night plan, plans/NIGHT_PLAN_20261220.md)
Cloud lane (AMD done → composer cloud select → cloud tab model picker → context engine for cloud) → lineup acquire (B2 Bolt first: 5.77 GB, fits today; B1 after space go) → tests consolidation → computer-use → context management → browser/dev tools design → UI review + Muse/Grok research.
# NIGHT PLAN — 2026-12-20 (written for nomad before bed; executed autonomously)

Authority: D181 (owner takeover grant 2026-12-20) + this message: "i'm gonna let you have at the project". Rules still binding: Developer's Way; no deletion without a named go; owner-held items stay owner-held (engine cutover A/B D163, Phase C commit slicing, beauty-pass sign-off, purchases); credentials by name only; E:/L: never frozen; no process left running; one lane at a time.

## What the owner asked for tonight (verbatim intent)
1. AMD Token Lab endpoint configured inside MiniMax Code added as another model provider -> DeepSeek-V4.1-Flash usable in Cipher cloud for testing tasks.
2. Computer-use plugin tested/built; everything tested and built.
3. Make space; monitor resources; get a solid plan together: the most powerful local models runnable with GPU+CPU offload for video-game development, local AI assistant, software engineering. Download the best (roughly 6-10 model roster), delete ones not needed to make room.
4. Consolidate what is left to build/test — what is done.
5. Built-in browser with side tabs + developer tools for game dev; a place for whatever a game developer needs.
6. UI review to come LAST ("give it a 1 over"): theme stays; find what is missing for game dev + local assistant.
7. Research Muse by Meta and Grok by xAI: what made them popular; add that to Cipher in our own design.
8. NVIDIA Nemotron Bolt (owner suggestion): built for NPCs/video games; check if runnable locally inside Cipher -> candidate download for game-dev lineup.

## Resource state measured 2026-12-20 ~20:59 local
- C: 8.21 GB free / 109.9 GB used; E: 31.22 GB free / 787.3 GB used; L: 11.81 GB free / 101.2 GB used.
- RAM 4.72 / 15.9 GB free. GPU GTX 1060 6 GB: 2189 MiB used, 3843 MiB free (a resident process is holding VRAM: covert-engine + node daemon).
- 12 node/covert-engine processes (resident daemon + engine + watches). Keep count in check as work runs.

## Model lineup — what the evidence already says (verify before download)
- Qwen4-35B-A3B UD-IQ3_XXS (E:\models\qwen4-35b-a3b, 26.76 GB, SHA-verified D161) = lead coder, Apache-2.0, 35B MoE 3B active, 1M ctx, MoE expert offload is THE technique (research/HARDWARE_MOE_OFFLOAD_RESEARCH_20261219.md: -ngl 999 --n-cpu-moe N -fa on). Engine b11946 lacks qwen4exp -> needs isolated b12969 (D163).
- Swift Qwen4-35B-A3B GSQ-RCO IQ2_S (E:\models\swift-qwen4-35b-a3b, 12.47 GiB, SHA-verified) = owner-selected game-dev brain; next R11 load test on isolated b12969.
- AtomicChat Qwen4-35B-A3B-Uncensored IQ2_XXS 21.5 GB = lead uncensored main-seat candidate (research/MAIN_SEAT_UNCENSORED_RECOMMENDATION_20261220.md); measured side-by-side first (owner answer 2).
- gemma4-e4b Heretic (5.3 GB, present, resident when engine pin restored); lfm3-omni-2b (present, currently the live engine model);
- Gemma-4-26B-A4B-it UD-Q3_K_XL 12.02 GB + mmproj 1.11 GB in E:\models-battery (on disk — candidate vision/quality seat; unverified identity).
- Nemotron 3.5 Bolt E4B (owner suggestion): Gemma-4-E4B arch (admitted by r7), ~6.18 GB + mmproj 0.99 GB; role: NPC/persona/voice-adjacent game dev. VERIFY exact repo + sizes before download.
- Candidates from research: DeepSeek-V4-Pro-Qwen3.5-9B heretic 5.38 GiB (qwen3_5 admitted by r7, fast to measure); OmniCoder-9B / Ornith-1.5-9B Q3_K_M 4.31 GiB (licence gate first); GLM-4-9B-0414; gpt-oss-20b 11.28 GiB (not approved). Image gen: Z-Image Turbo Apache-2.0 3.85 GB / Ming MIT (separate diffusion runtime, not text-engine).
- Cloud (no disk): NVIDIA NIM 33 models discovered incl. qwen/qwen4-35b-a3b, moonshotai/kimi-k3.1-pro, minimaxai/minimax-m3.1-flash; MiniMax 11 models; AMD 11 models incl. DeepSeek-V4.1-Flash, Qwen4-35B-A3B, Gemma-4-31B-IT, Qwen3.8-27B.

## What is already true about AMD (measured, not assumed)
- `amd-token-plan` IS declared in src/cloud/providers.mjs (api.tokenlab.amd.com/v1, CIPHER_CLOUD_AMD_PLAN_KEY, AMD_POINTS); operator state: enabled with 200000-token ceiling since 2026-12-18.
- Discovery receipt (2026-12-19) lists 11 models incl. DeepSeek-V4.1-Flash.
- A REAL mission on cloud:amd-token-plan / DeepSeek-V4.1-Flash exists (2026-12-18T16:53:12Z, COMPLETE, usage 1144+34 tokens, cost NOT_REPORTED RATE_NOT_VERIFIED).
- So "add AMD provider" is ALREADY DONE at the slot+gate level. Missing: (a) composer cloud list / cloud tab usability, (b) named AMD models in the composer selection, (c) cloud mission driven from the composer, (d) latency fix, (e) DPAPI vault.

## Work order for the night (one lane at a time; evidence each)
1. CLOUD LANE: latency diagnosis (~6 s /api/cloud/state -> ownedRoutes cold probe), verify cloud tab renders, AMD DeepSeek-V4.1-Flash mission re-test through the API, composer cloud rows -> selectable, cloud mission from composer, then DPAPI vault.
2. LINEUP + SPACE: verify candidates (HF API sizes, licences), produce the 6-10 model roster document with roles/strengths/sizes/fit, space survey -> deletion proposal ONLY (owner go required before delete), queue downloads that fit; Nemotron Bolt verification.
3. TESTS/VERIFICATION CONSOLIDATION: full-suite delta after family-(a) batch (expected ~13 failures of which 3 decide-at-execution + env-shaped), roster/registry truth (3 dead tiers, launcher pin vs resident), close or route each.
4. COMPUTER-USE: re-prove the cloud computer-use mission path (D160 fix) per plans/2026-12-19-cloud-computer-use.md; bugs found -> fix with tests.
5. BUILT-IN BROWSER + DEV TOOLS: research/design first (approved face language), no build without design.
6. UI REVIEW + Muse/Grok research: research notes for the design (docs only tonight).

## Owner-held — DO NOT do without his word
- Engine cutover A/B (D163); Phase C commit slicing (~114 dirty paths); any deletion; UI beauty pass; RAM purchase; deepseek-coder-v2-lite redownload; north-mini-code redownload (role must be named).

## ADDED 2026-12-21 ~03:40 UTC — owner before bed: CONTEXT MANAGEMENT
Owner: context management inside Cipher must be complete, top tier — for local AND cloud models (credits must go further, as they do in MiniMax Code; MiniMax Code is open source on GitHub and may be searched as a REFERENCE).
Scope to fold into the night plan:
- two-stage loss-aware compaction (archive tool outputs past 256 KiB behind one-line path receipts; protect latest 5 rounds, errors, control states; no model call; prefix unchanged),
- output reservation (quarter of window) and checkpoint at 95% of remainder,
- context-window default below max with rot threshold stated,
- single-turn output ceiling counting thinking + reasoning-volume receipt,
- Advisor (second model reviews before acting / when stuck / before change / before done; own effort+context; main model never switched),
- Steer vs Queue, Side Chat, manual Compact, Fork session (the /api/session/{compact,side-chat,fork,affordances} routes EXIST in server.mjs:1620-1631 — verify them, then wire the face).
- cloud credit saving: verify compaction runs for cloud missions too (same context engine, both tiers).
Reference: MiniMax Code open-source repo on GitHub (read only as reference; Cipher is separate).

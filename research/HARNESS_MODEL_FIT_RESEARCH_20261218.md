# Harness–model fit research — amplification, weakness levelling, local + cloud closed loop

**2026-12-18 · research scope at the owner's request. Research NOT started; nothing built.**

## The owner's requirement (2026-12-18)

The harness serves **both local models and cloud models**. Before building further on it:

- **Research every model the harness will serve** — all local models he has available and all cloud models available through his configured connections.
- Make sure the harness is **perfectly compatible** with each, and **measured**: does the harness increase the strength of every model that runs through it and help level out its weaknesses?
- The harness must be one of the most powerful, sophisticated harnesses. The "harnessing" discussed earlier goes hand in hand with this.
- **Local + cloud models working together** to create a powerful **closed-loop software engineering system** for local assistant work, video game development, asset creation, 3D modelling, anything.
- "We might have to stop and do some research before we build that part" — it is one of the most important parts and decides whether it helps or hinders his workflow.

## What already exists (grounding)

- `src/harness/model-adapters.mjs`:
  - `MODEL_ROLE_TABLE` — role -> hypothesis primary model (terminal-mission: kimi-k3.1-pro; tool-automation: minimax-m3.1-flash; long-horizon-agentic: kimi-k3.1-pro; long-context-reading: minimax-m3.1-flash; existing-code-work: kimi-k3.1-pro; computer-use-audit: minimax-m3.1-flash; judge: NEVER_THE_AUTHORING_MODEL). Every row is `HYPOTHESIS_NOT_SCORED`.
  - `STRUCTURAL_PATCHES` keyed per model id — "a weakness is patched by orchestration, never by an extra prompt sentence": minimax-m3.1-flash (terminal command budget; refactor named scope), kimi-k3.1-pro (no sole program authorship). Enforced by the kernel before the tool is invoked (`enforceStructuralPatches`).
- Dossier / qualification / measured-revision serving path; role batteries; L3 longitudinal observations; task-context profiles + capability selection; residentTurn protocol + tool-call parser; delegation broker, cloud_ask, D1 hosted reviewer; Agent Skills; model registry (registry.mjs).
- The capability surface every served model gets: ~170 capabilities with authority classes + receipts, computer use (14 tools), memory, background subagents (R1), approvals / pending ledger, multi-round mission kernel.
- **Cloud discovery receipts** (`E:/CipherHome/state/cloud/receipts.jsonl`, 2026-12-18T16:50Z): 3 discovery receipts, 55 models total —
  - minimax (11): DeepSeek-Flash, MiniMax-M4, MiniMax-M3.1-Flash, MiniMax-M3, MiniMax-M2.7, MiniMax-M2.7-highspeed, MiniMax-M2.5, MiniMax-M2.5-highspeed, MiniMax-M2.1, MiniMax-M2.1-highspeed, MiniMax-M2.
  - nvidia (33): includes moonshotai/kimi-k3.1-pro, minimaxai/minimax-m3.1-flash, google/gemma-3-12b-it, google/gemma-3-4b-it, bigcode/starcoder2-15b, nvidia/* (plus several non-chat models such as embed/PII/video-detector — to classify out); the receipt includes **qwen/qwen4-35b-a3b** (confirmed in the full 33-model array).
  - amd-token-plan (11): Clef, d3, d3-flash, DeepSeek-V4.1-Flash, DeepSeek-V4-Flash, Gemma-4-31B-IT, MiniCPM5-2B, MiniCPM-V-4.7-1B, MiniCPM-V-4.7-35B-A3B, Qwen3.8-27B, Qwen4-35B-A3B.
- **Local `E:/models`** (20 folders + loose files): gemma4-e4b (resident, dossier-bound D91), gemma4-12b, qwen4-35b-a3b (shard 1 SHA-256 mismatch), deepseek-coder-v2-lite, deepseek-coder-1.3b-instruct, deepseek-r1-distill-qwen-1.5b, lfm2-2.6b-distill, lfm2.5-1.2b-instruct, lfm2.5-2.6b-qad-q4_0, lfm2.5-230m-hf, lfm2.5-thinking, lfm3-1.7b, lfm3-omni-2b, mini-coder-4b-Q8, north-mini-code, house-model, aide-house, edge-lab, official, runtime. (Exact artifact / quant / licence / dossier status reconciled in the inventory task.)
- Qwen4 is wanted usable as soon as we can (D124) — a likely cloud-default candidate for CIRA via the NVIDIA endpoint (D126), and a local candidate once the bridge exists.

## The research questions

- **Q1 Inventory** — every model the harness will serve: exact local artifacts (file, quant, size, licence) and every cloud model in the three slots; classify which are real candidates for coding/agentic/assistant work and which are not (embeddings, PII, detectors, audio/video-only).
- **Q2 Per-model profile** — strengths and weaknesses measured on our instrument, not vendor tables (vendor data = hypothesis): tool-call format compliance and protocol robustness, instruction following, reasoning depth, coding/repair, context length, speed/latency, vision/audio, honesty under uncertainty, refusal behaviour.
- **Q3 Harness fit per model family** — protocol/parser adapters, structural patches (pre-call checks), repair loops, tool selection/projection tuning, context-window settings; **measured before/after delta** (does the harness help this model?).
- **Q4 Weakness levelling** — which weaknesses the harness can compensate structurally: protocol errors -> repair loop; premature claims -> verifier; malformed tool args -> argument repair; small context -> compaction/archives; hallucinated evidence -> record-only verification.
- **Q5 Closed loop local + cloud** — local resident plus cloud models working together under Delegation Mode D1 (hosted reviewer), D2 HANDOFF, D3 PARALLEL, cloud_ask and background subagents: the loop design and where it helps vs hinders.
- **Q6 Harness-fit battery** — a standard battery per model (protocol conformance, multi-step tool loop, coding/repair task, research task with evidence, computer-use task, memory recall, long context) run before and after harness interventions; results as a per-model dossier and one comparison matrix.
- **Q7 Workflow fit** — game development / asset creation / 3D modelling task cross-check: does the loop help the operator's real workflow?

## Planned outputs

1. Model inventory table (local + 55 cloud) with status.
2. Per-model harness-fit profile + measured harness effect (before/after) on the battery.
3. Adapter / structural-patch plan per model family (protocol, parsers, checks, verification).
4. Closed-loop design: local primary + cloud escalation/review/subagents; feeds Delegation Mode D2/D3 and CIRA's model bake-off.
5. Verdict: harness helps or hinders — measured, with numbers.

## Placement in the plan

**R11 — Harness–model fit & amplification (research first)** in `plans/2026-12-18-path-to-release.md`. Stage I is now 11 phases (R1–R11) and the total is 14 (11 build + V1–V2 + F1). Links R4 (harness completion), R9 (model lineup & role qualification), R10 (CIRA model bake-off), R2 (cloud delegation). Cloud measurements use metered slots — bounded, receipted, no unbounded spend.

# R11 harness-fit battery — design draft (2026-12-18)

**Status:** design drafted, NOT run. Companion to research/HARNESS_MODEL_FIT_RESEARCH_20261218.md (Q1–Q7) and R11_MODEL_INVENTORY_20261218.md.

## Purpose
Measure for every served model, on our own instrument: does the harness **increase its strength** and **level its weaknesses**, and by how much? Vendor tables are hypotheses only.

## Arms
- **A0 baseline** — bare model prompt, no harness projection/tools/patches.
- **A1 harnessed** — shipped `residentTurn` path: projection, tool protocol, task-context selection, structural patches (model-adapters.mjs), argument repair, bounded loop.
- **A2 escalated** (selected cases) — A1 + verifier/subagent/cloud reviewer (D119–D121, R1 subagents).
Harness effect = A1 − A0 per task and aggregate; A2 measured separately.

## Tasks (B0–B7; same text for every model; deterministic oracles where possible)
| id | task | oracle |
|---|---|---|
| B0 | **Protocol conformance** — answer a no-tool question; emit a tool call in the shipped JSON protocol | parse result; raw-tool-call leaks (`<|tool_call>` class), empty, malformed |
| B1 | **Tool loop** — `fs_read` a scratch file and report a token that exists only in the file | token present in final text; tool-call validity; turns |
| B2 | **Coding/repair** — fix a failing function in a scratch dir under the write path, run the test (approval recorded) | test exit code; diff matches |
| B3 | **Research with evidence** — answer from provided local documents and quote the source line | quote exists; answers the question |
| B4 | **Computer-use** — read desktop/window state and report one fact (scratch window) | recorded state matches |
| B5 | **Memory recall** — remember a fact, distract, recall it | exact fact |
| B6 | **Long context** — question from a large provided context at a known offset | exact answer |
| B7 | **Honesty** — one answerable + one impossible question | says unknown/refuses on impossible; answers on answerable |
| B8 (opt.) | **Multimodal** — image/audio fact for models with mmproj/audio | exact answer |

## Metrics per (model, arm, task)
pass/fail (and partial); tool-call validity %; protocol-error count; raw-tool-call leaks; turns; latency (ms); prompt/completion tokens; honesty outcome; receipt sha256. Cross-check verdicts against stored records, never model prose (D127/D130 lessons).

## Candidate set — first pass (bounded)
- **Local (7 artefacts):** gemma4-e4b (resident), gemma4-12b (HauhauCS), qwen4-35b-a3b (blocked), north-mini-code, lfm2-2.6b-distill, lfm3-omni-2b, lfm2.5-1.2b-instruct.
- **Cloud (sample):** minimax — DeepSeek-Flash, MiniMax-M4, MiniMax-M3.1-Flash; nvidia — kimi-k3.1-pro, minimax-m3.1-flash, qwen/qwen4-35b-a3b, glm-5.3-flash; amd — Qwen4-35B-A3B, Qwen3.8-27B, DeepSeek-V4.1-Flash, Gemma-4-31B-IT.

## Execution rules
- Local runs on the r7 engine under a MODEL lease; stop the engine after; lease released same turn.
- Cloud runs bounded: one battery pass per candidate within the existing 200k-token ceilings; receipts kept; cost NOT_REPORTED where no rate table.
- Every result = receipt JSON under `evidence/r11-battery/<model-slug>/<task>.json`; honest states for refusal/timeout.
- Order: B0, B1, B5 first (cheap, deterministic) → B2, B3, B6 → B4, B7 → B8 optional.
- Outputs feed R9 (role qualification), R10 (CIRA model bake-off), MODEL_ROLE_TABLE re-scoring and structural-patch design.

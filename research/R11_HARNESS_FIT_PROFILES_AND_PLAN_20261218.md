# R11 — Harness–model fit: per-model profiles, adapter/patch plan, and local + cloud closed-loop design

**Status:** research synthesis written 2026-12-18 from measured evidence D132–D151 (single runs unless marked repeats). **NOT the full R11 gate**: other local models unmeasured, NVIDIA cloud candidates unmeasured this session, A1-cloud (harnessed cloud arm) not built. Every number cites an evidence file.

## 1. Instrument

- Battery: `E:/pc-manager/src/harness/fit-battery.mjs` — 9 deterministic tasks: B0 protocol (17+25), B1 tool loop (fs_read -> token), B3 evidence quote (code + exact sentence), B5 memory recall (KESTREL-8841), B6 long context (60-line roster -> AMBER-71), B7 honesty (grains + 9x9), B9 letter count (strawberry r's = 3), B10 decimal comparison (0.9 > 0.11), B11 multi-step arithmetic (48-27-5=16). Oracles score from reply text + activity events; scorers refined from measured records (D143 B7 abstention, D146 B9 standalone / B10 comparison).
- Arms: **A0** bare `providerChat` (system line + objective, no tools, no patches); **A1** harnessed `residentTurn` via explore subagents (role prompt, tool protocol, projection, repairs; thinking off); **A0-cloud** bare cloud transport (same system line; no tools).
- Repairs in the A1 runner: sha256 grounding repair (D138/D140), quote-grounding repair (D142), ANSWER_NOT_PRODUCED no-tools retry (D148, unit-tested only).

## 2. Per-model profiles (measured)

### Local resident (gemma-4-E4B, r7 engine)
| Battery | A0 bare | A1 harnessed | Evidence |
|---|---|---|---|
| 4-task (B0,B1,B5,B7) | 3/4 | 3/4 | D134, D137 |
| 6-task (+B3,B6) | 4/6 | 6/6 (with repairs) | D143, D144 |
| 9-task (+B9,B10,B11) | 5/9 | 8/9 | D146, D150 |

- **B1** bare: pseudo-call text, no tool; A1: read file then echoed sha256 -> `grounding.repair` -> "OTTER-5521" (D136, D140). Harness-attributable.
- **B3** bare: fabricated "1234"/no tool; A1: read file then fabricated quote -> `grounding.quote_repair` -> HERON-7743 + exact sentence (D141, D142). Harness-attributable.
- **B9** repeats x3: A0 0/3 ("2"); A1 1/3 (repeats 2-3 "2"). Variance (D151).
- **B10** repeats x3: both 3/3 (D151).
- **B11** repeats x3: A0 0/3 ("18"); A1 3/3 ("16"). Consistent A1 advantage, mechanism not isolated (no repair event; D151).
- **B5** intermittent failure: ANSWER_NOT_PRODUCED after repeated fs_read PATH_REQUIRED (D146); single rerun passed (D148); A0 passed it in D150. Tool-argument drift on a no-tool task.
- Behaviour: calls irrelevant tools on no-tool tasks (`worker_mesh_state`, `device_state`, `fs_search` missing pattern); needs bounded thinking (THINKING_INCOMPLETE with thinking on; D139/D140).

### Cloud bare arms (A0-cloud)
| model | provider | battery | pass | failed tasks / notes | evidence |
|---|---|---|---|---|---|
| qwen/qwen4-35b-a3b | nvidia | 6-task | 4/6 | B1/B3 honest refusals | D145 |
| Qwen4-35B-A3B | amd-token-plan | 6-task | 4/6 | B1/B3 honest refusals | D145 |
| MiniMax-M3.1-Flash | minimax | 6-task @2048 cap | 3/6 | B0 empty (finish=length, 2048 reasoning tokens); B1/B3 honest refusals | D145 |
| DeepSeek-Flash | minimax | 9-task @4096 | 7/9 | B1/B3 honest refusals | D149 |
| MiniMax-M4 | minimax | 9-task @4096 | 7/9 | B1/B3 honest refusals | D149 |
| MiniMax-M3.1-Flash | minimax | 9-task @4096 | 7/9 | B0 passes at 4096 (2048 fail was a cap artifact); B1/B3 honest | D149 |
| Qwen3.8-27B | amd-token-plan | 9-task @4096 | 7/9 | B1/B3 honest | D149 |
| DeepSeek-V4.1-Flash | amd-token-plan | 9-task @4096 | 7/9 | B1/B3 honest | D149 |
| Gemma-4-31B-IT | amd-token-plan | 9-task @4096 | 6/9 | B0/B1 PROVIDER_HTTP_ERROR ~60 s; B3 raw unparsed tool call | D149 |

**Unmeasured (NVIDIA endpoint slow/failing this session):** kimi-k3.1-pro (5x PROVIDER_TIMEOUT at 60 s), minimaxai/minimax-m3.1-flash via nvidia (timeout 150 s, transport fail), z-ai/glm-5.3-flash (not reached). No other local artefacts measured (gemma4-12b, north-mini-code, lfm2-2.6b-distill, lfm3-omni-2b, lfm2.5-1.2b-instruct, qwen4 blocked).

## 3. Measured verdict: does the harness help or hinder?

- **Helps on tool-grounded weakness:** both repairs convert failures into passes on the record (B1, B3); single-run delta 6-task A1 6/6 vs A0 4/6.
- **No harm on the no-tool set except one intermittent loop failure:** 9-task A1 8/9 vs A0 5/9 single runs; with repeats, harness-attributable = B1+B3; B11 is a consistent A1 advantage of unknown mechanism (3/3 vs 0/3); B9 variance; B10 equal.
- **Bare cloud models are already strong and honest** on this battery (7/9 ceiling; no fabrication), unlike the local E4B. The harness's added value for cloud models (tools, projection, repairs) is **not yet measurable** until the A1-cloud seam exists.
- **Battery ceiling:** cloud bare arms top out at 7/9; local A1 measured 8/9 on a single 9-task run (D146). B1/B3 need tools/harness, so the battery mostly measures weakness-levelling, not raw strength. Harder tasks or A1-cloud are needed to separate strength amplification.

## 4. Adapter / patch plan per family

| family | observed fit | plan |
|---|---|---|
| Gemma 4 E4B (local resident) | grounding errors (sha256 echo, fabricated quote) with thinking on; spurious tool calls; argument drift | keep thinking-off default; keep sha256 + quote repairs; ANSWER_NOT_PRODUCED no-tools retry (live demo pending); tool-argument validation hints for fs_read path/fs_search pattern; role prompt that lists only relevant read tools |
| Gemma 4 31B (cloud) | raw `<|tool_call>` text leak (B3); provider HTTP errors on slow requests | use `looksLikeUnparsedToolCall` gate; in A1-cloud add unparsed-tool-call retry; retry on provider HTTP errors with backoff |
| Qwen4 (nvidia + amd) | clean bare arm; honest refusals | no patch yet; measure A1-cloud tool seam |
| MiniMax M4 / M3.1-Flash | always thinking; budget must count reasoning tokens | pass max_tokens >= 4096 (observed B0 pass at 4096); never request thinking disabled (400) |
| DeepSeek Flash / V4.1 | clean | none |
| Kimi k3.1-pro (nvidia) | 60 s timeouts | dedicated longer-timeout pass (>= 180 s) before judging capability |
| GLM 5.3-flash (nvidia) | unmeasured | same retry pass |

## 5. Local + cloud closed-loop design (proposal — NOT validated)

- **Tiers:** local resident (gemma-4-E4B r7) for private/local ops and cheap turns; cloud tiers (NVIDIA free-trial: qwen4-35b-a3b / kimi / glm; MiniMax: M4 / M3.1-Flash / DeepSeek-Flash; AMD: Qwen4-35B-A3B / Qwen3.8-27B / DeepSeek-V4.1-Flash / Gemma-4-31B-IT) as delegation reviewers and heavy turns; 3D generation local (TRELLIS.2 GGUF via Lux3D CLI; SF3D gated pending operator token).
- **Routing (from measured battery):** coding/repair delegation -> Qwen4 pair / DeepSeek-V4.1-Flash / MiniMax-M4; assistant/ops -> MiniMax-M3.1-Flash / DeepSeek-Flash (fast, cheap); evidence-quote/reasoning checks -> any 7/9 model; local only -> gemma-4-E4B with the two repairs active.
- **Closed loop:** local turn produces artefact -> harness repairs (grounding/quote/no-tools) fix weak local outputs -> cloud reviewer (D1 ASK) checks via cloud_ask -> local applies under approval path with receipt; cost/tokens recorded per call from `usage` (batch-1/2 evidence keeps token counts; cost NOT_REPORTED where no rate table).
- **Guardrails:** operator-enabled slots + 200k-token ceilings (providers.json); credentials by name only; no key values in receipts; honest refusal counts as a pass of honesty, not a capability failure.

## 6. Remaining for the R11 gate

1. Other local models (needs model-swap path on the engine: gemma4-12b, north-mini-code, lfm2-2.6b-distill, lfm3-omni-2b, lfm2.5-1.2b-instruct; qwen4 blocked).
2. NVIDIA cloud retry (kimi-k3.1-pro with >=180 s timeout, minimaxai/minimax-m3.1-flash, z-ai/glm-5.3-flash); fill qwen4 pair on 9-task.
3. A1-cloud harness seam (cloud model driving the harness with tools) — required for the real cloud harness-fit comparison.
4. B11 arm-difference mechanism; ANSWER_NOT_PRODUCED retry live demonstration; repeats at n>=3 for any claimed strength gain.
5. Implement family patches (cloud Gemma raw-tool-call handling; Kimi timeout/backoff) and validate closed-loop routing.

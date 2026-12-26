# Teardown lessons ledger — what we learned from the other apps, and where each lesson lands

_2026-12-25, Cipher Platform lane. The operator's reminder: do not lose the reverse-engineering knowledge from the apps (settings, harness, UX). This file maps every source to the slice or backlog item that uses it. Status words: LANDED (already in the product), SLICE n (scheduled in the current remaster queue), PARKED (in the backlog, not yet sliced)._

## Sources (all on disk, all opened this week)
| source | what it covers |
|---|---|
| `research/MINIMAX_CODE_TEARDOWN_20261224.md` | MiniMax Code public repo vs Cipher: config keys, subagents, hooks, MCP, plugins, permission modes |
| `research/OPENAI_CODEX_TEARDOWN_20261224.md` | Codex vs Cipher: turn loop, tools (PTY exec), sandbox/approval, config, MCP/hooks/skills/plugins, sessions, review/diff, headless/app-server |
| `research/DSH_MCODE_IDEAS_20261223.md` | DSH + MCode harness ideas around a fixed model (11 ranked) |
| `research/HARNESS_COMPARISON_20261224.md` | Cipher vs MiniMax Code harness, ten ranked changes weighted for 4B local models |
| `research/LOCAL_AI_APPS_TEARDOWN_20261225.md` | Liquid Apollo 1.9.1, Pocket Pal 1.25.1, ToolNeuron: engine options, context/compaction, memory-fit, settings |
| `research/COMPETITIVE_UX_20261224.md` | Ten UX gaps vs Claude Code, Codex, opencode, Grok Build, MiniMax desktop |
| `research/COMPETITOR_SURVEY_20261224.md` | Runtime gaps for this 16 GB / 6 GB box; where Cipher is ahead |
| `research/MODE_BARS_AND_ACTIVITY_ORB_20261225.md` | opencode permissions/agents, DSH terminals, heartbeat→orb design |
| `research/PLUGIN_SKILL_INVENTORY_20261224.md`, `MODEL_CATALOG_UX_20261224.md`, `REASSESSMENT_20261224.md` | plugin/skill inventory, model-catalog UX, whole-project reassessment |

## Where each lesson lands

### Terminals (slice 3 — your sessions + the model's persistent PTY)
- DSH `ctx.terminals` persistent PTY registry; model tools `terminal_open/send/read/signal/close/list` (opt-in); persistent bash/pwsh shells; `ctx.jobs` `job_list/output/kill`. → SLICE 3 (model side) and the YOURS tab (operator side, never model-readable - operator decision 2026-12-25).
- Codex `exec_command` in a PTY (`tty`, `yield_time_ms`, returns a session id) + `write_stdin` to continue; background terminals with a max timeout. → SLICE 3.
- DSH long output: tail truncated, full output saved to a file and its path reported. → LANDED in slice 2 (terminal-runs: TAIL_CHARS 4096 + `state/terminal/logs/run-<id>.log`).
- opencode `!` shell mode inside the single composer. → PARKED (idea; the operator's one-composer rule stands).

### Glass RESOURCES card (slice 4) — context window + memory fit + per-turn stats
- ToolNeuron: live `getContextUsage()` fraction; per-reply tps/ttft/tokens; compaction = summarise → replace history → reset KV. → SLICE 4 (context bar; compaction already exists in Cipher, the live fraction is the new bit).
- Pocket Pal: memory-fit estimator with calibrated ceiling (`largestSuccessfulLoad`), status `fits/tight/low`; versioned settings blobs for `n_ctx`, `n_batch`, `cache_type_k/v`, `flash_attn` (off forces F16 KV). → SLICE 4 (fit badge); versioned settings → PARKED.
- Apollo: per-message tokens · ms · t/s; per-chat context budget; per-model contextLength in DB. → SLICE 4.
- COMPETITIVE_UX gap 4 (context meter / usage) → SLICE 4.
- Indicator (heartbeat in talk/plan, orb in build) → SLICE 4; skill `skills/activity-indicator-truth`.

### Scratchpad continuity for small models (slice 5)
- MCode "four deterministic host backstops" after compaction (goal, sub-agent state, last request verbatim, archive paths) → SLICE 5 (the harness-loaded task note is the first backstop).
- DSH tool-call/result pairing validation before replacing a history range; compaction lock as durable start/summary/end events → SLICE 5 (safety checks around the note + compaction).
- DSH session query index with fork ancestry; session library (Codex) → PARKED.

### Mode bars (slice 6)
- opencode agents/permissions: ordered rules `{action, resource, effect: allow|ask|deny}`; Build/Plan differ only by policy; Tab switches. → SLICE 6.
- MiniMax Code permission modes ask/auto/full + persisted allow/deny/ask rule store; Codex `approval_policy` + `sandbox_mode` → reference for the same bar.

### Harness changes ranked for local 4B models (HARNESS_COMPARISON_20261224)
_Checked against source 2026-12-25 13:05. The first version of this table marked rows LANDED from task titles without reading the code; corrected - each row now says what was actually checked._
| # | change | status | evidence checked |
|---|---|---|---|
| 1 | model-family tool-call adapter registry | LANDED | src/harness/tool-format.mjs exists; src/resident.mjs:18 imports normalizeToolMessage, parseXmlToolCall, familyForModel |
| 2 | schema-guided argument validation + lossless repair | LANDED | src/harness/arg-repair.mjs exists; src/resident.mjs:45 imports validateToolArgs, repairInstruction |
| 3 | one schema source for prompt and validator (hints) | LANDED | ARG_HINTS in src/resident.mjs (e.g. :656); computer_* shapes per D228 |
| 4 | empty/malformed-reply recovery in the resident loop | LANDED | src/harness/tool-recovery.mjs exists; src/resident.mjs:46 imports isEmptyModelReply, emptyReplyRecoveryInstruction, terminalEmptyFailure |
| 5 | approval resumes the turn | LANDED | src/harness/pending-approval.mjs exports waitForPendingDecision, waitForPendingResult, APPROVAL_WAIT_MAX_MS; src/resident.mjs:41 imports them, :2134 and :2156 call them (landed after D228, whose text still listed it as not done) |
| 6 | advisor as same-engine fresh-context reviewer | PARTIAL | src/harness/advisor.mjs exists; src/harness/delegation-turn.mjs imports consultAdvisor, ADVISOR_TRIGGERS; src/resident.mjs:1817-1826 feeds an ADVISOR REVIEW back into the main model. NOT VERIFIED: a required recorded review on work_believed_done for mission work |
| 7 | prefix-stable prompt (system invariant, projection as one message) | UNVERIFIED in this pass | not checked against source; do not treat as landed |
| 8 | tool envelope status/summary/next_actions | LANDED | src/resident.mjs references next_actions (3 hits); D228 recovery contract (built in the resident envelope, not workstation/index.mjs) |
| 9 | complete lifecycle hooks (PermissionRequest, compact events, updatedInput) | LANDED | src/hooks exists; runner handles updatedInput / PreToolUse / PermissionRequest; commit 9741747 (PermissionRequest) and PostCompact |
| 10 | per-role model routing + small-model reliability scoreboard | OPEN | no per-role / role_model / scoreboard code found under src/harness in this pass |

### Codex / MiniMax ranked builds not yet sliced (backlog)
- Headless `cipher exec --json` (Codex #2); session library resume/fork/archive/export/search (Codex #4); approval policy rules + named profiles (Codex #3, MiniMax #4); JSON-RPC app server + SDK (Codex #5); MCP parity: streamable HTTP/OAuth/resources/per-tool approval (Codex #6); custom agents/roles TOML/md (Codex #7, MiniMax #5); code review mode (Codex #8); turn diff tracker + /diff (Codex #9); project-scoped config + AGENTS.md layering with trust gate (Codex #10, MiniMax #10); subagent operator controls (MiniMax #6); plugin manifest expansion mcpServers/hooks/skills (MiniMax #7); unified settings file + page (MiniMax #3); hub metadata before download + num_parameters/gated filters (tablet take 2).
- UX gaps (COMPETITIVE_UX): @file mentions, slash palette, attachments; sessions list/resume; diffs/checkpoint/rewind; multi-agent dashboard; provider/model depth + usage/cost; TUI status line.
- Runtime gaps (COMPETITOR_SURVEY): persistent prompt/KV cache across turns; grammar-constrained tool calls; keep-alive/TTL; request scheduler for parallel sub-agents; workspace checkpoints/rewind; embeddings + rerank; quantised KV cache + flash-attn exposure; speculative-decoding draft settings (tablet take 7a).
- Tablet take 7 leads: CpuAffinity/ThermalAdvisor placement; CERA DecisionEngine/d1 classifier → this is the programme's own domain (weight-space programming) — reference only.

## Rule
Nothing from those teardowns is dropped: each line above is either LANDED, a numbered slice, or PARKED here by name. When a slice starts, this ledger is the first read.

# Cipher Platform vs MiniMax Code — gap-by-gap comparison

**Date:** 2026-12-19 (night shift, after D156 Computer Use end-to-end proof)
**Benchmark:** MiniMax Code (MCode) — the owner's stated benchmark. Cipher honours its behaviour and runs its own local models.
**Method:** live measurement against the running daemon (capability surface, API routes) plus the product record (DECISION_LOG D01-D156, AGENT_NOTES). Every Cipher cell below is measured or read from source today; nothing is carried over from the 2026-12-18 milestone audit except where that audit is the only source and is marked.
**Supersedes:** sections 4 and 6 of audits/CIPHER_VS_MINIMAXCODE_MILESTONE_AUDIT_20261218.md (stale: it lists Computer Use and subagents as open; both are now closed).

## 0. Headline

**Cipher Platform is not a MiniMax Code clone with a local model. It is a governed, local-first agent runtime with a different centre of gravity.** MCode's centre of gravity is the *conversation surface* — how it feels to talk to a powerful hosted model. Cipher's centre of gravity is the *authority and evidence substrate* — what is allowed to happen, what was actually executed, and what is honestly unknown. Cipher wins on the second axis and is behind on the first.

**Measured surface today:** 180 capabilities (91 class-0 read, 81 class-1 action, 8 class-2 explicit), 161 HTTP API routes, one local resident model (Gemma-4-E4B on the own Vulkan engine), three gated cloud slots (NVIDIA / MiniMax / AMD Token Lab), one durable pending-approval ledger.

## 1. Conversation surface — where MCode leads

| Capability | MiniMax Code | Cipher Platform | Gap |
|---|---|---|---|
| Markdown / LaTeX rendering | Rendered, styled | Raw LaTeX in the transcript | **OPEN** — visible defect, affects every answer |
| Attachments / images in a turn | Images, PDFs | Text only | **OPEN** — blocks the Delegation Mode image path too |
| Model picker with per-turn effort + context window | Native | Lineup card exists (D155: 4/5 tiers ready, 35 considered) but effort/window are session-scoped only | **PARTIAL** |
| Token / TTFT / cache telemetry | Native | EKG pulse + LIVE METRICS, tps projected (D95) | **PARTIAL** — throughput yes, cost no (cloud cost NOT_REPORTED) |
| Model breadth | 55+ discovered cloud models, many hosted | 3 local artefacts on disk + 3 cloud slots | **GAP** — Cipher's local lineup is deliberately bounded by the laptop |

**Why it matters:** this is the axis the owner feels every single turn. It is the cheapest cluster to close and the one that will most change the daily-use verdict.

## 2. Computer use — CLOSED (proven today, D156)

| Capability | MiniMax Code | Cipher Platform | Gap |
|---|---|---|---|
| GUI automation | Built-in computer-use with its own arrow cursor | 14 computer_* capabilities, class-gated | **CLOSED** |
| Own cursor identity | Blue arrow | **Neon purple arrow (#C57AFF)** with glow, white edge, click ripple | **CLOSED — matches the theme, verified by eye** |
| Presence while acting | n/a | **Hot-pink edge glow (#FF2EA8), edge-only, 2.4 s pulse, fades to nothing after the action** | **CLOSED — owner-corrected from a full-screen wash, verified by eye** |
| Approval before a class-1 action | Permission modes | Durable ledger record + APPROVAL card carrying the exact args; desktop APPROVE executes it | **CLOSED end-to-end (D156)** |

**Proof:** natural request -> model-chosen computer_click -> AUTHORITY_REQUIRED -> approval p_dbc7955a with ledger args exactly {x:1450,y:520} -> real #cc-approve click -> decide+execute in 1,156 ms -> receipt 9b7a813f -> click executed at 1450,520 -> neon purple cursor and pink edge glow **read by eye** in 18 captured frames (186-192 violet px at the click point; 6,028 pink px present only during the action).

**Residual, stated honestly:** the cursor glide path and drag/scroll variants were not exercised; only the bottom and left overlay edges are evidenced; the click landed on the operator's live desktop, so this proves function, not click-targeting safety.

## 3. Subagents and background work — CLOSED (R1, D129-D131)

| Capability | MiniMax Code | Cipher Platform | Gap |
|---|---|---|---|
| Parallel subagents | explore/worker/verifier, concurrent | **Closed**: durable task service, FIFO queue, concurrency limit, role-derived tool sets, receipts | **CLOSED** |
| Verifier as a separate judge | Yes | **Closed**: neutral verifier PASS on a COMPLETE record, FAIL on a FAILED negative control (D130/D131) | **CLOSED** |
| Stop / cancel semantics | Yes | **Closed**: a RUNNING task in-flight tool call is refused live and the record stays CANCELLED (D131) | **CLOSED** |
| Background tasks + notifications | Yes | Task records persist and survive restart; **no desktop notification surface** | **PARTIAL** |
| Session dispatch to other conversations | Native | Not built | **OPEN** |

## 4. Governance and evidence — where Cipher leads

| Capability | MiniMax Code | Cipher Platform | Gap |
|---|---|---|---|
| Permission model | Modes + prompts | **Authority classes 0/1/2, standing grants, revocation receipts, fail-closed default** | Cipher ahead |
| Approval audit trail | Visual prompts | **Durable append-only ledger with sha256-bound receipts; the ledger holds the args that were actually executed** | Cipher ahead |
| Honesty about the unknown | Sparse | **Named refusal classes, NOT_MEASURED / NOT_REPORTED / NONE / DECLARED states, receipts that say what was not done** | Cipher ahead |
| Model identity | Provider model id | **Live digest of the artifact actually served, matched against the roster (D91)** | Cipher ahead |
| Memory | Yes | Layered JSONL + helix, recall/retract, 415 records | Parity |
| Compaction | Automatic, semantic | Two-stage loss-aware, calibrated count, manual Compact; **semantic summarisation NOT accepted (D86/D87)** | **GAP** |

## 5. Ecosystem and integration

| Capability | MiniMax Code | Cipher Platform | Gap |
|---|---|---|---|
| Skills | Hundreds, catalogued | harness/skills.mjs + project-local skills; **no catalogue UI, no bulk import** | **GAP** |
| Plugins | Marketplace, install/enable | Plugin manager, builtin presets, trust flow (operator trusted computer-use on his word, D153) | **PARTIAL** — no marketplace |
| MCP servers | Configurable | **No MCP surface at all** — grep of src finds zero MCP modules | **GAP** |
| Mini Apps / Extensions / Canvas | Native | **Absent** (zero modules) | **GAP** |
| Hooks | Native | Internal seams only | **GAP** |
| Scheduled tasks / cron | Native | **Absent** | **GAP** |
| Built-in browser | Yes | 15 browser_* capabilities + browser-dev, routes present | **PARTIAL** — needs the operator path proven like D156 |

## 6. Packaging and operations

| Capability | MiniMax Code | Cipher Platform | Gap |
|---|---|---|---|
| Desktop app | Electron, installer | CipherDesktop (WinForms + WebView2), framework-dependent, **no installer, daemon-down bootstrap untested** | **GAP** |
| Boot after reboot | Automatic | **Cipher-Watchdog scheduled task Disabled by operator choice — manual start** | operator decision, not a defect |
| Test suite | n/a | 1,567 tests, **68 known failures** (stale old-face contracts + 9 paused RED serving-slice tests) | **GAP** — not green |
| Resource discipline | n/a | Worker Mesh MODEL/HEAVY leases, take-down discipline, zero processes left running | Cipher ahead |

## 7. Honest ranking of the remaining gaps

Ordered by how much each one hurts daily use, not by effort:

1. **Chat rendering + images.** Every answer is affected; the LaTeX defect is visible immediately. Low effort, high payoff.
2. **Import path from MCode: skills, plugins, sessions.** The owner's ecosystem already exists; importing it is leverage, not reinvention.
3. **Cron / scheduled tasks and the built-in browser operator path.** Both are MCode habits; the browser needs the same treatment D156 gave Computer Use.
4. **Semantic compaction.** The harness works and is measured; only the summarisation quality is unaccepted.
5. **MCP surface.** Currently zero — the single largest architectural hole.
6. **Packaging: installer + daemon-down bootstrap.** Needed before anyone else runs it.
7. **68 known test failures and 9 paused RED contracts.** Housekeeping, not user-facing, but it blocks a clean release gate.

## 8. What is NOT a gap

- **Model breadth.** Cipher's local lineup is bounded by a 16 GB / 6 GB laptop on purpose (hardware size is the only limit); the cloud slots cover breadth. This is a design choice, not a deficit.
- **Semantic local model quality.** Measured: gemma-4-E4B scores 5/9 bare and 8/9 with the harness (A0 vs A1); cloud samples score 6-7/9 and refuse honestly where the local model fabricates. The harness — not the model — is the lever, and that is exactly the closed loop the owner asked for.
- **Governance overhead.** Slower for the operator, correct by design, and the ledger is what makes the rest provable.

## 9. Method notes and limits

- Counts are measured on the running daemon this session (180 capabilities by authority class; 161 routes from src/server.mjs). No capability is claimed because a file mentions it.
- MCode cells are from the operator's own use of this app and its documented surfaces; where MCode behaviour was not observed in this session it is marked, not asserted.
- The 2026-12-18 milestone audit remains the source for the live-state snapshot and the open-defect list; sections 4 and 6 are superseded by this document.
- Next deliverable in the owner's queue: CIRA (R10) as designed.

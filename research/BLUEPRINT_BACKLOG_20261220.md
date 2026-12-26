# BLUEPRINT BACKLOG - everything designed but not yet wired (2026-12-20)

**Purpose (owner's ask):** the audit must understand everything already planned/blueprinted before
any research or build recommendation. This inventory consolidates plans/2026-12-18-path-to-release.md,
the design studies, the decision log, and today's audit into ONE list with plan homes and current
state. Plan-state corrections are marked. Phase approval stays with the owner.

## A. The plan's own phases, current state (corrected)

| Phase | Deliverable | State 2026-12-20 |
|---|---|---|
| R1 subagents & background | task children, receipts, stop/drain, session dispatch | **GATE CLOSED live** (D129-D131; plan's NOT BUILT is stale). Session-dispatch portion: verify. |
| R2 cloud delegation completion | D2 HANDOFF, D3 PARALLEL, D1 in a live turn, cost reported | OPEN. D1 ASK + cloud_ask live (D119-121); D2/D3 not built; cost NOT_REPORTED. Design: CIPHER_DELEGATION_MODE_DESIGN_20261210.md. |
| R3 chat, sessions & model surface | markdown/LaTeX, images, picker (model/effort/window), telemetry, session management | OPEN. Streaming face exists; raw LaTeX; text-only; no sessions. |
| R4 context engine & harness completion | serving gate + second approval transport + real tool side effect + >256KiB archive evidence + semantic compaction + output-ceiling defect | **Serving gate GREEN today** (f4a420f, D167). Remainder OPEN (semantic compaction D86/D87 unresolved; output-ceiling fix committed? verify). |
| R5 ecosystem | skills catalog/authoring, plugin UI in face, hooks, MCP mounting, commands | PARTIAL. Plugin manager + 5 plugins installed; skills.mjs exists; NO MCP (0 matches), NO hooks surface, no plugin UI in face, slash grammar = owner's new ask. |
| R6 memory, identity & continuity | receipted identity writer, live identity switch, model-swap identity fix, memory layers as context sources, proactive capture/consolidation | PARTIAL. Layers + helix + records exist; unreceipted persona write OPEN; proactive capture NOT built. **Re-scope needed:** cipher-forge on disk is blocked by the owner's no-download decision (2026-12-20). |
| R7 LIVE voice | continuous mic capture -> human wake, visible LIVE control, stage timings | PARTIAL. Wake runtime + file measurement done (D72/D76); mic continuous capture NOT built; LIVE card built (D73) - "unproven" per plan, verify. |
| R8 environment, security & packaging | sandbox leak closed/disclosed, requireOperator on operator-intent routes, installer, daemon-down bootstrap | OPEN. Sandbox leak carried; requireOperator gap open (security); no installer; bootstrap NOT TESTED; Cipher-Watchdog disabled (already recorded in the plan). |
| R9 model lineup & role qualification | roster on disk, role qualification, Qwen4 bring-up | MOVED. E4B measured-served (D91); zero role qualifications; **Qwen4 shards VERIFIED (D161) + b12969 candidate FFI-proven (D163)** - placement/throughput RAM-gated; cipher-forge stays missing by owner decision; HauhauCS partial (D108). |
| R10 CIRA | own harness above Cipher: matters + ledgers, Gate/auto-review, wake loop, face surface, model bake-off, Discord bot LAST | DESIGN STUDY v2 WRITTEN; NOT BUILT. Depends on R1 (closed) + scheduler + matter/ledger + Gate + surface. CIRA_OPERATIONS_ASSISTANT_DESIGN_20261218.md. |
| R11 harness-model fit | per-model profiles, adapter/patch plan, closed-loop design, measured verdict | PARTIAL. Battery B0-B11 + A0/A1 arms built; A1 8/9 vs A0 5/9 (D146/150/151); cloud samples (D145/149); profiles + adapter plan written (D152); gate NOT met (full per-model coverage outstanding). |
| V1 verification campaign | full suite green, end-to-end acceptance, fresh gates | NOT STARTED. Family-(a) rewrite in progress (D168) serves this. |
| V2 hardening & release candidate | security review, soak/ceilings, backup/restore, RC build | NOT STARTED. |
| F1 owner acceptance & release | real work session, RECORD.md, showcase | NOT STARTED. |

## B. Designed-but-not-wired items (the wiring backlog)

1. Delegation D2 HANDOFF + D3 PARALLEL (R2) - design section 2 of the Delegation Mode study.
2. Cloud cost rate table (R2) - cost reported, not NOT_REPORTED.
3. Rewind - MOVED to Section C (candidate 2): it is not designed in any plan document, so it does
   not belong in the designed-but-not-wired backlog. Candidate for R3.
4. Slash-command face grammar (R5 "commands" + owner ask 2026-12-20) - thin bindings to existing
   routes + receipts; recommended set in CLOSED_LOOP_GAP_ANALYSIS section 5.
5. Chat rendering: markdown + LaTeX + images (R3).
6. Face model picker: model / thinking effort / context window (R3) - note finding 18: reasoning is
   session-start only (prefix cache binds Model + Reasoning).
7. Session management in the face: projects, pinned, rename, fork, archive, search (R3).
8. Per-turn telemetry in transcript: tokens / TTFT / tok-per-s / cache-hit (R3).
9. MCP tool mounting with honest health state (R5) - D157: "largest architectural hole".
10. Plugin event hooks (pre/post tool, session) (R5).
11. Plugin management UI in the face (R5).
12. Skill authoring in the open Agent Skills format + provenance/review + library import decision (R5).
13. CIRA in full (R10): own harness/service, instruction set, own memory store, matters + ledgers,
    routines + wake loop, Gate/auto-review, skill library, switchable model slot + bake-off,
    Discord bot LAST.
14. Scheduler/wake loop (CIRA dependency; cron is post-release backlog per plan section 5).
15. Receipted identity writer + live identity switch (R6).
16. Proactive memory capture/consolidation with honest states (R6).
17. Continuous microphone capture loop feeding the wake detector - human wake (R7).
18. requireOperator on operator-intent routes (/api/authority/grant, /api/pending/decide + peers) (R8 security).
19. Sandbox inherited-host-environment leak: close or disclose with owner decision (R8).
20. Installer / self-contained publish + daemon-down double-click bootstrap (R8).
21. Second approval transport + real tool side effect through the approval path (R4).
22. >256 KiB archive evidence + final-call trim evidence (R4).
23. Semantic compaction with cold-count evidence (R4; D86/D87 unresolved).
24. Headless CLI + SDKs + ACP (post-release; Covert Coder consumes the local API meanwhile).
25. Parity extras (cron, IM bridges, Remote Control, Mini Apps, marketplace) - post-release backlog,
    owner pulls in or not.
26. Covert Coder as companion client of Cipher's local API (after Cipher is finished; separate product).

## C. Genuine NEW candidates from the research (not in any existing plan) - AUTHORITATIVE LIST

This is the ONE list the owner decides from (2026-12-20 normalization: D169's (a)-(e) grouping and
the reply's "five new ideas" are superseded by it). Six decision-relevant candidates + two
additional backlog candidates:

1. **Slash-command face grammar** - the owner's explicit ask (2026-12-20); R5 carries "commands"
   but the face grammar is unscoped. Proven binding map in CLOSED_LOOP_GAP_ANALYSIS 5b/5c (20
   existing-route bindings, 6 NEW, /help client-side; /grant+/revoke gated on R8). Candidate:
   R3/R5 scoping.
2. **Rewind** - conversation AND files together, Restore/Delete/Skip per file, conflicts skipped
   (MCode finding 20, confirmed verbatim in round 14; rounds 5/6 "the missing affordance").
   Candidate: R3.
3. **PTC-style tool orchestration (run_code)** - batched read/grep/glob/web_fetch in a QuickJS WASM
   worker; filter large outputs locally; keep working commands and dead ends out of the prefix.
   MCode's token-efficiency pillar; Cipher's fit-battery evidence (B1/B3 on resident E4B) says small
   models benefit most. Candidate: R11 or R4 scope.
4. **Terminal binding** - terminal_execute is SERVICE_TERMINAL_NOT_BOUND today; for a coding
   workstation it is core (SWE-agent finding 7: a purpose-built agent-computer interface beats the
   raw shell). Candidate: R4/R8 scope.
5. **Resilience instrumentation** - repetition-loop detection, output-budget retry, stream-recovery
   receipts, multi-key rotation, lightweight conversation mode (no workspace context for quick Q&A),
   runaway guard, recoverable trash-delete guardrails. Candidate: backlog or V2.
6. **Permission-preset UX** - MCode's ask/auto/full cycle (Alt+M, /permission) as a SESSION/PROJECT
   preset layered on Cipher's deeper authority substrate (classes 0/1/2 + standing grants). Congestion
   relief without weakening governance - presets narrow what a session may auto-allow, never widen
   class 2, and never substitute for the missing R8 operator guards. Candidate: R3 face work.

ADDITIONAL (lower priority, also research-derived):
7. **Model-server auto-discovery** - OpenCode finds Ollama/LM Studio/vLLM on default ports; Cipher's
   roster is path-pinned. A discovery adapter could widen the local surface (still dossier-gated).
   Candidate: R9/R11.
8. **Per-project guidance generation** - mcode init generates AGENTS.md; Cipher has doctrine/ + SOP
   corpus (different approach). A per-project guidance generator could fold into R3/R5. Minor.

## D. What stays ours regardless (owner's sovereignty lines)

Local-first; authority classes + durable ledger + receipts with hashes; honest NOT_MEASURED /
NOT_REPORTED states; one identity across model switches; Worker Mesh resource discipline; the
approved v6 face (two tabs, CIRA above the shell, never a third tab); CIRA and Covert Coder never
merge with each other or with Cipher.

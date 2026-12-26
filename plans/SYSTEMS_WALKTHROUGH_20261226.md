# Saturday systems walkthrough — Cipher Platform (2026-12-26)

Operator direction (2026-12-26 morning, kept whole):
- Advisor mode inside Cipher must be SIMPLE like MiniMax Code: changeable right in the composer
  with a model selection — click it and it shows the main model and the advisor selection. Set up
  just like MiniMax Code.
- Closed-loop workflow through Cipher must be set up and easy to configure/change like MiniMax Code.
- NOT expanding right now: closing everything, wiring everything in, testing everything, verifying
  everything, hardening, security verification, making it easy for other models and for the
  operator to use. Adding cloud API endpoints only after the big gaps are closed.
- Do a Saturday-morning systems walkthrough: fine-tooth-comb reassessment of the whole project
  against competitors (MiniMax Code, DeepSeek Harness, Codex, similar projects if research is
  needed), check nothing was left behind, everything is wired properly — abilities, tools, etc.
- Save everything to AGENT_NOTES.

## The five passes (order)

### P1 — Wiring inventory (START HERE)
One table, generated from the tree, not from memory: every route in src/server.mjs ↔ the UI
control / TUI command / capability that calls it ↔ the capability registry entry ↔ the tests that
cover it. Flag: routes with no caller, controls with no route, capabilities absent from the legal
tool universe/hints, tests that pin old behaviour, stale docs. Refresh the closure audit against
the current tree (what actually closed since 2026-12-25). Deliverable: WIRING_REGISTER_20261226.md
+ updated gap register. Cheap, no model credits inside the scan, feeds every other pass.

### P2 — Live surface walkthrough
Drive the running daemon surface by surface like FACE_AUDIT_20261224, every control clicked:
01 LOCAL (header: heartbeat/orb, ENGINE, OPERATOR, SETTINGS; left rail: SLOTS, MISSION, CURRENT,
ACTIVITY, AUTHORITY, LIVE; centre: OBJECTIVE, plan steps, transcript, composer controls, mode
bars, model menu, compact, steer/queue/stop; right rail: STATUS / TERMINAL tabs), 02 CLOUD
(providers, honesty, mission, receipts, discovery, typed limits), SETTINGS hub (8 sections +
search), slots page, TUI client. Record pass/fail + screenshots + console errors; nothing inferred
from code.

### P3 — Composer control cluster: main model + advisor (MiniMax Code parity)
Design: extend the existing composer model menu (#cc-model-menu) with two groups —
MAIN MODEL (existing LOCAL / ON DISK / CLOUD lists and SWAP) and ADVISOR (ON/OFF toggle + advisor
model list from the discovered cloud models; presets AMD Token Lab default DeepSeek-V4.1-Flash and
Qwen4-35B-A3B). Selecting posts /api/delegation/settings {enabled, default_slot, default_model}.
A compact composer chip shows the current advisor (e.g. ADVISOR: DeepSeek-V4.1-Flash or ADVISOR
OFF). Settings hub keeps the finer controls (review_mode regular/when_asked, timeout, effort,
context). No new top tabs; colours per the restored palette.
Acceptance: operator changes main model and advisor from the composer alone, reload keeps it,
GET /api/delegation/settings matches, tests + live Edge capture.

### P4 — Closed-loop workflow: verify, document, make configurable
Map and verify each loop step end to end: mode (TALK/PLAN/BUILD) → prompt assembly (prefix-stable
+ trailing reminder) → tool calls → approvals → receipts → verification → H1 lesson write-back →
next turn uses lessons → context meter/compaction. Check what the operator can configure and
where (composer: mode, thinking, model, advisor; Settings: advisor details, subagents, MCP, hooks,
SOPS, cloud; slots page). Close the credit-efficiency pillar (plans/CLI_AGENT_ACCESS_AND_CACHE_PARITY_20261226.md
R3): prefix-stable split, cache-hit telemetry surfaced, measured cached_tokens over 3+ turns.
Write the operator-facing closed-loop section for the rule book.

### P5 — Competitor reassessment + security pass
Parity matrix vs MiniMax Code, DeepSeek Harness, Codex/Claude Code: composer controls (model +
advisor), plan/build modes, approvals UX, sessions/context management, plugin/mini-app surfaces,
prefix caching, terminal/CLI ergonomics. Research similar local-first agent runtimes only where a
gap needs evidence. Keep only parity gaps; no expansion. Fold in the security/hardening checks:
auth gates on every route, CSRF, path containment, no secret ever printed, plugin install surface,
update check, debug pass.

## Standing rules for the walkthrough
- No new capabilities while P1–P5 are open. Findings become rows in the gap register, not side
  quests.
- One lane per session; save a checkpoint to AGENT_NOTES at each pass boundary.
- Every "done" claim carries evidence (test name, live capture, or file:line).
- Commit/push only on the operator's word.

## Start
P1 wiring inventory first (cheap, finds anything left behind, feeds P2–P5), then P2 live surface
walkthrough, then P3 composer advisor picker (the named biggest gap), then P4, then P5.


## Progress
- 2026-12-26: P1 wiring inventory DONE -> plans/WIRING_REGISTER_20261226.md v2 (191 routes incl http-server; 58 operator caller, 74 script caller, 74 test-referenced; 67 with neither operator caller nor script nor test; 0 unmatched operator refs; 87/87 controls wired; 78/175 caps no test mention). Next: P2.

- 2026-12-26: P2 LIVE SURFACE WALKTHROUGH DONE -> plans/P2_SURFACE_WALKTHROUGH_20261226.md; fixed settings cloud placeholder; TUI non-model commands pass. Next: P3.

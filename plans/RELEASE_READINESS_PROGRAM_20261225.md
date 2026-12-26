# Release readiness program — Cipher vs MiniMax Code, DeepSeek Harness, ZCode

_2026-12-25 (after the theme revert f30d954). Owner directive: get Cipher release ready — debug hardened, security hardened, every button tested and verified, long autonomous workflows on any model, subagents and per-role model recommendations, competitive with MiniMax Code / ZCode / DeepSeek Harness. Method: Developer's Way. One thing at a time._

## 0. What changed today before this program

- Slice 1 theme remaster (14481fc) rejected by the operator: it replaced his slate/violet/silver palette and the purple reasoning card with green writing. **Reverted in f30d954** (pushed, pre-push gate OK, 2,309/2,309). Face and TUI are back to the pre-remaster palette; slice 2 (terminal panel) and slice 3 (terminals + jobs) are kept; their CSS and `TERMINAL_THEME` were repointed to the restored palette.
- Lesson recorded: never re-theme the app on a general instruction. Colour/palette changes need the operator's explicit sign-off and a before/after screenshot. "Organise it better / add resources" means layout and content, not a new palette.
- Remaining queued UI slices (4 glass RESOURCES card, 5 scratchpad continuity, 6 mode bars) stay, but slice 4 is now "merge the three resource cards, add resources, heartbeat→orb, context meter, fit badge" **in the restored palette** — no colour remap.

## 1. Ground truth at HEAD f30d954 (checked today)

- 198 workstation capabilities: 102 class 0 (read), 88 class 1 (action), 8 class 2 (destructive).
- 333 test files; full gate 2,309 pass. Pre-push gate runs the full suite.
- Modules present under `src/`: harness, hooks, mcp, plan, skills, plugins, models, modelscope, huggingface, sandbox, terminal, tui, ui, voice, capabilities, delegation, workshop, memory, continuity, assessment, discovery, doctrine, covert, games, integrations, engine, edition, cloud, droid, ps, assets3d, plan.
- Docs present: INSTALL.md, VERIFICATION.md, TERMINAL.md (2026-12-24), ADD-A-MODEL.md, SECURITY.md, CIPHER_PLATFORM_GAP_AND_ROADMAP_20261126.md (stale in places — e.g. it says plan/advisor/MCP absent, all three exist now).

## 2. Comparison matrix v1 — status per row is evidence-checked today unless marked (stale) or (to verify)

| Capability | MiniMax Code (this app) | DeepSeek Harness (DSH) | ZCode (prior CLI lane; confirm) | Cipher at f30d954 | Gap |
|---|---|---|---|---|---|
| Persistent terminal sessions (PTY) | yes (terminal actions, background tasks) | ctx.terminals + user_terminal_* | not documented | **LANDED slice 3**: terminal_open/send/read/signal/close/list + YOURS operator sessions (owner wall) | none functional; measure live |
| Background jobs | bash run_in_background/task_output | ctx.jobs | none | **LANDED slice 3**: job_start/status/read/stop/list, full log, missed flag, timeout | none functional; measure live |
| Subagents | Agent tool (explore/worker/verifier + custom), session dispatch | subagents | none | subagent_spawn/list/status/output/wait/send/stop, /api/subagents routes, settings (concurrency/roles), delegation broker | operator controls verified? UX surface thin |
| Per-role model routing + scoreboard | per-agent model + effort | (to verify) | none | scoreboard: src/harness/scoreboard.mjs + GET /api/harness/scoreboard (per-model aggregates); **per-role routing to verify** | likely partial — check + wire |
| Approval modes + rules | ask/auto/full + allow/deny/ask rules | approvals | Plan/Agent/YOLO + bash gate allow/deny/ask | Authority class 0/1/2, approvals ledger, pending-approval resume, STORAGE admission; mode bars = slice 6 | mode bar UI pending |
| Plan gate before work | plan mode | (to verify) | Plan mode | src/plan/{draft,goal-binding,store}.mjs + goals | verify end-to-end |
| Hooks | plugin hooks | hooks | none | src/hooks + tests (PermissionRequest, PreToolUse, PostCompact) — LANDED | lifecycle audit |
| MCP client | mcp manage (servers) | MCP | none documented | src/mcp/{client,config,runtime}.mjs + mcp-*.test | parity: streamable HTTP/OAuth/resources (stale backlog) |
| Skills | skills catalog + load | skills | none | src/skills + skill_search/skill_read + workshop | fine |
| Plugins / extensions | marketplace + Mini Apps | (to verify) | none | src/plugins + presets + trust | marketplace surface PARKED |
| Memory | memory v2 tools | (to verify) | AGENTS.md/ZCODE.md project memory | memory_add/retrieve, helix, scratchpad, continuity | scratchpad per-step = slice 5 |
| Sessions | list/read/rename/fork/archive/send | sessions | JSONL transcripts + compact + resume | conversation_fork/compact/side-chat, /fork | **session library (resume/archive/export/search) PARKED** |
| Streaming / steer / queue / stop | streaming, steer | steer/queue | cancel | SSE + /steer /queue /stop (docs/TERMINAL.md) | verify live |
| Compaction | yes | compaction | compact | conversation_compact, compaction.mjs, hooks | context meter = slice 4 |
| Context meter / fit badge | context readout | none | status line | **absent** | slice 4 |
| Headless / scripted run | mcode exec | CLI | CLI (its home form) | TUI `cipher -p "..." --json`, `--check`, `/status` | verify + document |
| Editor / IDE integration | ACP server, SDKs | (to verify) | none | **absent** | PARKED (ACP/app-server/SDK) |
| Scheduled tasks | cron tasks | (to verify) | none | **absent** (no cron in src) | NEW (small) |
| Providers / models | multi-provider + BYOK | provider routes | DeepSeek + Anthropic dialects | local roster (llama.cpp/Covert) + 3 cloud slots (NVIDIA, MiniMax, AMD), ModelScope + HF catalogues, swap | per-role recommendations light |
| TUI | desktop app | TUI | TUI (slash commands, status line) | TUI: palette, slash commands, Shift+Tab modes, steer/queue/stop, theme options | status line / @file |
| Security | permission modes, sandbox | — | workspace boundary, realpath, redaction, bash gate | token auth, CSRF, origin check, egress contract, secret scrub, AppContainer sandbox, storage admission, authority gates, receipts | **hardening audit needed** |
| Every button tested/verified | n/a | n/a | n/a | **not yet audited** | WS-A |
| Distribution | installed app + marketplace | npm/CLI | CLI package | portable ZIP + bootstrap.cmd + INSTALL.md + VERIFICATION.md | release checklist |

Cipher-only strengths (already there): governed autonomy (per-capability authority tiers), assignment gate, hash-chained receipts, storage admission on degraded volumes, engine identity proof, full function offline on 6 GB GPU.

## 3. Workstreams (ordered by the operator's message)

- **WS-A Hardening & release verification** — security review of the HTTP surface (auth, CSRF, origin, egress, secret scrubbing), debug pass (full gate + offline + live-stack + portable), **every face control clicked and verified** (a button-by-button evidence table), docs updated (VERIFICATION/INSTALL/TERMINAL), release checklist.
- **WS-B Long autonomous workflows on any model** — terminal client + harness robustness for long runs: per-role model routing + scoreboard-driven model recommendations ("which model for which role"), subagent model per role, session library, approval flow in TUI, compaction/scratchpad continuity, headless exec --json.
- **WS-C Competitive gap closure** — from the matrix: session library/resume/export/search, scheduled tasks, review/diff tracker, @file mentions, workspace checkpoints/rewind, ACP/app-server/SDK, MCP parity.
- **WS-D UI finish in the restored palette** — slice 4 glass RESOURCES card (merge ENGINE PULSE + MODEL IDENTITY + LIVE METRICS, resources, heartbeat→orb, context meter, fit badge), 5 scratchpad continuity, 6 mode bars. **No palette changes.**

## 4. Open questions for the operator
1. Which ZCode? The repo's record calls ZCode the prior CLI lane (worker glm-zcode). Confirm that, or name another app.
2. What must "release ready" mean for the next milestone: hardened + every button verified on the branch, public GitHub release, portable ZIP acceptance, or all three.
3. Which lane first: hardening sweep, competitive gaps, or model routing + subagents for long autonomous runs.
4. Comparator set: the three named only, or add Codex / Claude Code / opencode.

## 5. Operator answers (2026-12-25, ask_7b6f4c25a40e10ca25954db6)

1. **ZCode** = the Z.ai coding app (like MiniMax Code and opencode). Confirmed by search: **zai-org/ZCode** on GitHub — "Z.ai's coding agent harness. Powerful, intelligent, extensible" (v4.2.0, 2026-12-07). Desktop, browser and terminal interfaces; the 'zcode' command starts the TUI by default, 'zcode --web' starts Web mode, all other args go to the Agent CLI; source lives in apps/zcode-cli; built on pnpm/Electron/Node 24. This is the ZCode the 2026-11-24 handoff addressed (a ZCode session running MiniMax M3.1 Flash). The zmccyy/ZCode--CLI--agent hit is a different, unrelated project — not the comparator.
2. **Release ready = all of the above**: hardening + every button verified + public GitHub release with tag and notes + portable ZIP rebuilt and accepted from a clean unzip.
3. **First lane = Hardening + every-button audit.**
4. **Comparators** = MiniMax Code, DeepSeek Harness, ZCode, plus Codex, Claude Code, opencode.

## 6. Lane 1 started — every-button audit v1 (static pass, 2026-12-25)

Face controls found in src/ui/desktop/index.html: **30** (buttons, inputs, selects, textareas, details/summary).
- 29 have ids; 1 is the native <summary> of the thinking card (no id needed — the card is toggled by the details element and app.js line 274 adds a click listener on card.summary for the OPENED flag).
- Static scan flagged 4 as not wired by literal id: `mode-talk`, `mode-plan`, `mode-build`, `chat-send`. **All four are wired**: mode buttons via `$('mode-' + name)` (app.js:979,1189); `chat-send` is `type="submit"` inside `<form id="chat-form">` and fires `send()` from the form submit listener (app.js:1164-1165).
- Face fetch targets: 16 distinct /api paths. Static scan could not match 6 to server.mjs because they live elsewhere: `/api/session` in http-server.mjs (GET /api/session:161); `/api/hf/search|model|install` in src/huggingface/routes.mjs; `/api/thinking` and `/api/cloud/mission` matched via url.pathname forms in server.mjs.
- **Result of the static pass: no dead face control found.** Every control has a handler and every fetch target has a route.

Still owed in this lane (next):
- per-control evidence table: control -> handler (file:line) -> route/capability -> test file;
- live click-through in headless Edge over every SAFE control (tabs, sub-tabs, mode buttons, thinking toggle, expand/copy, settings fields, palette) with observed effect; consequential controls (SEND/STOP/STEER/QUEUE/COMPACT/APPROVE/DENY/SWAP/install) verified through their API-contract tests plus a single operator-approved live pass;
- security hardening review (auth/CSRF/origin/egress/secret scrub/sandbox/storage admission/path containment/plugin trust/MCP config) against SECURITY.md and tests;
- debug pass: full gate, offline gate, live-stack, portable build; docs updated (VERIFICATION/INSTALL/TERMINAL); release checklist for the GitHub tag + portable ZIP.

## 7. Operator follow-up (2026-12-25 16:14): white letters, MiniMax Code as primary reference, browser devtools, RE plugin + skills, computer use, CIRA/Bunny

- Palette: operator prefers the returned colours; only "the white letters" are disliked — parked as low priority, not blocking the gap lanes.
- **MiniMax Code is the strongest reference** for the comparison because of **Bunny mode** — "Bunny mode is the equivalent of our CIRA mode". CIRA = Cipher's In-House Resident Assistant (design study research/CIRA_OPERATIONS_ASSISTANT_DESIGN_20261218.md, own separate harness, Bunny-shaped; nothing built in src/ yet).
- **Built-in browser developer tools**: Cipher's src/capabilities/browser-dev.mjs is wired as browser_open/click/type/keys/eval/snapshot/evidence/screenshot/close (Playwright-core + Edge; console + network evidence; DOM text snapshot; eval; screenshots). Missing vs MiniMax Code's chrome-devtools MCP set: DOM/CSS computed inspector, network request detail + throttling, performance traces, device emulation, navigation history.
- **Computer use**: computer_* capabilities exist (desktop_state, display_list, window_list, app_list, app_state, verify_state, window_set_frame, app_launch, app_activate, click, drag, scroll, type, key, batch) + desktop_* + vision_*.
- **Reverse engineering**: NOT in Cipher (zero matches in src/). MiniMax Code has the official **rea** plugin/MCP server (~170 tools: disassembly, pseudo-code, native/PE analysis, names/segments/strings, bookmarks, cross-references…) and the skill at C:\MiniMaxData\skills\reverse-engineer-anything. Cipher's skill mount (src/skills/mount.mjs) already scans C:\MiniMaxData\skills + ~/.agents/skills + ZCode/opencode roots (read-only, operator review gate). Cipher's MCP config (E:\CipherHome\mcp.json) currently lists only nomadic-research and studio-mcp.
- **Skills**: Cipher mounts external skill roots read-only with a review gate; MiniMax Code REA skill bytes are present on this machine.

## 8. Operator answers round 2 (2026-12-25, ask_a315880339d9effb015d7e9e) + browser-dev live verification

- **Reverse engineering**: wire REA in first (register the REA MCP server in Cipher's MCP config + mount/review the reverse-engineer-anything skill); native Cipher RE tools only as fallback if the REA server cannot run outside MiniMax Code.
- **CIRA**: build after hardening (next lane). Keep as a comparison row for now.
- **Browser devtools**: extend to full DevTools parity.
- **browser-dev verified live (2026-12-25)**: browser_status → available:true, open:true, read:true, live_tab:false (reason NEEDS_CDP); browser_open on http://127.0.0.1:8741/desktop/index.html → ok; browser_evidence → console [] + 5 network events; browser_eval → title "Cipher Field Unit - 01 LOCAL". Playwright-core and Edge paths both exist on this machine. So the base works; the gap for DevTools parity = DOM/CSS computed inspector, network request detail/throttle, performance trace, device emulation, navigation history, and the CDP bridge for the live tab (NEEDS_CDP).

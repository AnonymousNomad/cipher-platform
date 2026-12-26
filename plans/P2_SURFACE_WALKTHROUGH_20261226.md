# P2 live surface walkthrough — 2026-12-26

Method: headless Edge (1680x1100) against the live daemon (READY) via scratch/p2-walkthrough.mjs, scratch/p2-probe-b.mjs and scratch/p2-shots.mjs; TUI via `node src/tui/main.mjs` non-model commands. Every screenshot listed below was read by eye. No cloud missions were run in P2 and the microphone was never opened.

## Results

### 01 LOCAL — PASS (0 console errors, 0 failed requests)
- Header: heartbeat IDLE with orb SVG present, ENGINE READY, OPERATOR is a BUTTON (click -> NOTHING WAITING + APPROVAL note "Nothing is waiting for you."), SETTINGS link.
- Left rail: SLOTS card links /desktop/slots.html; MISSION "NO ACTIVE GOAL" + "50 goal(s) on record - no active goal; 50 old record(s) hidden (not updated in 24h)."; CURRENT NOT MEASURED (no plan); ACTIVITY 47 recorded; AUTHORITY 0 decisions, "Nothing is waiting for you."; LIVE MODE OFF, CAPTURE "NO CONTINUOUS CAPTURE", note "Push-to-talk is the default. LIVE is off; the microphone is closed."
- Centre: OBJECTIVE NO ACTIVE GOAL card (PAUSE/STOP disabled); plan steps "no plan read"; transcript renders past turns with receipts; composer MODE BUILD default, TALK/PLAN clicks flip aria-pressed + hint and BUILD restores; THINKING ON toggle; model menu opens/closes (local 6 tiers: ACTIVE cipher, 5 of 6 ready, 40 considered on record; on-disk "nothing else on disk"; cloud list loads on open); COMPACT/STEER/QUEUE/STOP/SEND present.
- Right rail: STATUS | TERMINAL tabs switch; TERMINAL -> YOURS -> AGENT sub-tabs switch; STATUS returns. (First TERMINAL open awaits dynamic import of vendor/xterm/xterm.mjs; switches queued within ~0.5 s apply in order once it resolves.)
- Cold-load observation: a fresh browser navigation took ~5-9 s before ENGINE/LIVE/thinking populated (at 4.2 s panels still show NOT READ while /api/engine answers 200 in ~11-150 ms). Second probe at 9 s: ENGINE READY, LIVE OFF, THINKING ON, model label "Gemma 4 E4B Heretic", in-page fetch /api/engine 200 11 ms. Parked as UX note (loading state instead of NOT READ on cold boot).

### 02 CLOUD — PASS (no mission run)
- PROVIDERS: MiniMax ON key present ceiling 200000 catalogue 11; NVIDIA NIM ON key present ceiling 200000 catalogue 33; AMD Token Lab (plan) ON key present ceiling 200000 catalogue 14; AMD Token Lab (plan 2) off key absent NOT DISCOVERED.
- HONESTY: provider cloud:amd-token-plan, REAL_MODEL_RESULT, REAL MODEL GATE RUN, EGRESS DECLARED, CREDITS SPENT 0, COST STATE NOT_REPORTED, HOSTED API IDS UNVERIFIED (derived from recorded receipts).
- MISSION hint order verified live: empty objective -> OBJECTIVE_REQUIRED hint; objective typed with no slot -> "Choose a slot before a mission can run."; slot selected with empty objective -> objective hint again; provider select restored to "choose a slot".
- RECEIPTS (newest first): DeepSeek-V4.1-Flash COMPLETE, Qwen4-35B-A3B COMPLETE, qwen/qwen4-35b-a3b COMPLETE, DeepSeek-V4.1-Flash FAILED (the transient first attempt).
- DISCOVERY: minimax 11, nvidia 33, amd-token-plan 14.
- TYPED LIMITS: minimax USAGE_LIMIT_REACHED (not retryable, 2026-12-22); amd-token-plan RATE_LIMITED retryable retry-after 1 s (model_concurrency_rate_limit_exceeded, 2026-12-26T12:56:35Z — our transient 503).

### SLOTS page — PASS
- Tabs 01 LOCAL | 02 CLOUD only; runner note "Runner started (every 30 s) · last tick ... PLAN mode is read-only; BUILD runs still ask approval."; EVERY options 15 min/1 hour/6 hours/24 hours/7 days/custom; custom toggle opens/closes the minutes input; modes PLAN/BUILD.
- Added "p2 probe" (sch_3e1622446a, every 15 min, plan) -> status "Schedule added: p2 probe · every 15 min", row rendered with RUN NOW/PAUSE/DELETE; DELETE -> list returned to "no schedule yet - add one above". Store left empty.

### SETTINGS hub — PASS (0 console errors)
- Nav 8 sections with hash route + search: projects (30 projects · 28 repositories · 6 dirty · 1 ahead, 30 rows), models (STORE / INSTALLED tabs; INSTALLED lists 5 present tiers, LFM 2.5 2.6B hidden, note "... 1 roster record(s) not on disk hidden"), advisor (SWITCH OFF, REVIEW MODE REGULAR, TIMEOUT 300 s, DEFAULT ADVISOR "amd-token-plan · DeepSeek-V4.1-Flash", EFFORT NOT_SET, CONTEXT NOT_SET), subagents (ON, explore/worker/verifier allowed, concurrency 2, max runtime 30 min), mcp (nomadic-research stdio AVAILABLE 4 tools), sops (empty: "no procedure in the sops folder"), hooks (empty: "no hook in hooks.json"), cloud (4 slots, env var names + key present/absent).
- Search "advisor" filters nav to 1 of 8 sections (ADVISOR); note "SECTION 2 OF 8 · MODELS · 1 OF 8 SECTIONS MATCH".
- Fixed in P2: CLOUD ENDPOINTS list kept a "reading the projection..." placeholder row next to the real rows (settings.js loadCloud did not clear the list after the read). Fixed (list.textContent = '' after readJson) and live-verified: list shows exactly the 4 slots.

### TUI — PASS (non-model commands, all exit 0)
- `cipher --check` -> "daemon READY · Gemma 4 E4B Heretic · gemma4 · ctx 8192".
- `cipher /status` -> status board (name 0.1.0, build f30d95431a80+dirty, uptime, home E:\CipherHome, actor minimax · production, memory counts, engine READY, dossier).
- `cipher /asset3d` -> LOCAL 3D GENERATOR ready false; repo/weights/python present; gpu NOT AVAILABLE (PROBE_TIMEOUT); triposr image-to-3d mesh.obj listed. (C4.5 evidence: GPU probe times out; generator not ready.)
- `cipher /advisor status` -> switch OFF, review mode regular, timeout 300 s, default advisor "amd-token-plan · DeepSeek-V4.1-Flash", effort/context NOT_SET.
- `cipher /model` -> usage + swappable tiers (cipher, cipher-omni, nemotron-3.5-bolt-e4b, glm-4.7-flash-reap-23b-a3b, gemma4-26b-a4b) + "now using: local tier: cipher".
- Note: the five commands together took ~60 s wall (each TUI invocation is slow to start); the bash wrapper hit its 60 s cap after the last command had already printed EXIT 0.

## Defect fixed in P2
1. SETTINGS -> CLOUD ENDPOINTS placeholder row persisted ("reading the projection...") next to real rows. src/ui/desktop/settings.js loadCloud: clear the list after readJson. Verified live (DOM + p2-settings-cloud.png).

## Observations (parked, not defects)
- Cold-boot face takes ~5-9 s in a fresh browser to fill ENGINE/LIVE/thinking; consider showing a loading state rather than NOT READ on first paint.
- First TERMINAL tab open awaits dynamic xterm import; tab clicks queue behind it (works, not instant).
- Composer MODEL menu (lineup view) lists the absent LFM 2.5 2.6B tier as "NOT READY - MODEL_FILE_MISSING"; C0 #2 hid absent tiers in Settings INSTALLED only. Honest and inert — left as designed.
- C4.5: /asset3d reports gpu NOT AVAILABLE (PROBE_TIMEOUT) with repo/weights/python present.

## Evidence
- Screenshots (viewed): evidence/p2-20261226/p2-local-loaded.png, p2-cloud.png, p2-slots.png, p2-settings-advisor.png, p2-settings-installed.png, p2-settings-cloud.png. (p2-local.png is an early pre-load capture and is not a result.)
- Scripts: scratch/p2-walkthrough.mjs, scratch/p2-probe-b.mjs, scratch/p2-shots.mjs.

## Next
P3 — composer advisor picker (MiniMax Code parity): MAIN MODEL + ADVISOR groups in #cc-model-menu, ON/OFF, cloud advisor list from discovered models, composer chip, POST /api/delegation/settings.

## Gate
- 2026-12-26: full gate after the loadCloud fix — 2,371/2,371 pass, 0 fail, 0 skipped (270.6 s).

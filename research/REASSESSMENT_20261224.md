# Cipher Platform — top-to-bottom reassessment (2026-12-24)

Read-only reassessment from the project's own records and the product tree at `E:\pc-manager`.
Nothing under `E:\pc-manager` was modified, staged, committed or run; no process was started or stopped; no test was run.
Product tree facts below are file reads/metadata only: git refs read from `.git\refs\heads\*` at 21:40 local show
`feature/plum-circuit-r5-hands` = `main` = `137fa259b98e…` (mtime 21:16 / 21:21); `src\resident.mjs` mtime 21:28 and
`tests\resident-approval-resume.test.mjs` mtime 21:29 — a build is in flight, so anything touching those files is UNVERIFIED.
Line numbers are given where a read/grep produced them; for long files read whole, the section name is given instead.

## 1. What this project is, in the records' own words

- **The product**: "A local-first, evidence-governed AI agent runtime for one machine and its owner" — a persistent
  collaborator that runs local models through its own engine, keeps durable memory and a journal, executes work through an
  authority ledger and writes receipts (E:\pc-manager\README.md:3-8). Zero runtime dependencies, pure Node ESM (README.md:29).
  Architecture: daemon on 127.0.0.1:8741 → harness, models, engine, cloud, capabilities (README.md:57-75).
- **What it replaces**: nomad's own equivalent of ChatGPT / MiniMax Code / OpenCode for running his own models — software
  development, video game development, coding and local AI assistance (E:\cipher-platform\README.md:10-12).
- **Shape**: an always-on server hosts the models; a desktop client with tabs 01 LOCAL and 02 CLOUD sits on top; "One harness,
  one memory, one identity, so that many different models feel like one model" (E:\cipher-platform\README.md:14-17).
- **The goal it is measured against** (CIPHER_MASTER_GOAL_20261208.md §"THE GOAL", DONE WHEN): same evidence schema for local
  and cloud turns; served from measured evidence, never silently unmeasured; approval at most once per durable record across
  processes; no key value read/logged/hashed/stored; face drift measured per region; LIVE spoken answer with no network call and
  stage timings; clean install keyed to artifact hash; a record never stronger than its evidence.
- **Standing laws**: Cipher Platform and Covert Coder are separate products, never merged (E:\cipher-platform\README.md:49-52);
  no gradient training ever (CIPHER_MASTER_GOAL §RULES); credentials by name only; no deletion without a named go.
- **Current self-description (2026-12-24)**: 2,094 tests green at D225, five certified roster tiers, portable ZIP accepted from a
  clean unzip, Delegation Mode in the MiniMax "Advisor" shape, 24-hour crunch to ~15:00 on 2026-12-25 with a harness overhaul and
  OpenAI Codex research (DECISION_LOG.md:3125-3144, 3146-3169, 3185-3199; plans/CRUNCH_PLAN_20261224.md:1-5).
- **Direction set tonight**: a disciplined, governed harness with context-driven SOPs, computer use, permission modes, hooks,
  MCP, custom agents, unified settings, headless exec; every globally installed skill findable inside Cipher; local models
  kept/deleted/certified/tagged; local asset generation (3D, textures, images) is "a must"; CIRA is the seat used most and needs
  a dependable LOCAL model stronger than the 4B resident (E:\cipher-platform\PARKING_LOT.md:36-60; CRUNCH_PLAN:1-5).
## 2. Planned or blueprinted but not built (state by source)

**Still-open master-goal items**
- **Face drift measurement — NOT MET.** No reference capture, region map, metric or report; still an owner decision
  (GOAL_RESUME_20261224.md:15,22-35; plans/FINISH_LINE_PLAN_20261223.md:70,183,326; RELEASE_READINESS.md B8).
- **LIVE spoken turn from a real microphone — PARTIAL.** Listener, ffmpeg capture and timings exist and are tested; one live
  microphone run is not on record; the earlier D72 note is corrected (GOAL_RESUME:16,38-50; RELEASE_READINESS.md B7).
- **Served from measured evidence — PARTIAL.** `cipher` and `cipher-omni` certifications predate the r8 cutover; an r8 4/4
  battery is owed, and `recordCertification` stores no engine id (GOAL_RESUME:52-59; RELEASE_READINESS.md B6; DECISION_LOG.md
  WS-8 annotation ~3090-3098; README.md:12-16).
- **Cloud provider onboarding** — a stranger cannot add a provider or supply a key; only env names are read
  (RELEASE_READINESS.md B1-B2). **Community-install certification route — NOT BUILT**: ModelScope installs UNCERTIFIED and
  `certify` appears in no route (RELEASE_READINESS.md B3; plans/MODELSCOPE_INTEGRATION_20261223.md:52-55).

**Blueprinted designs with no build**
- **CIRA (R10 / C0–C5) — NOT BUILT.** Third tab, service, matters, routines, bake-off all planned, "Nothing in this document
  is built" (CIRA_AND_LINEUP_PLAN_20261223.md:4,70-78; BLUEPRINT_BACKLOG_20261220.md:21). The uncommitted `src/cira/matters.mjs`
  and `gate.mjs` named in the 2026-12-19 checkpoints no longer exist (glob: none; `src/cira` absent). No CIRA mention in the
  desktop UI (grep 0). Owner tail stresses CIRA is the most-used seat (PARKING_LOT.md:36-60).
- **Lineup seating / certification** — SEAT_DECISION picks CIRA = Qwen3.5-9B HauhauCS (SEAT_DECISION_20261224.md:10) and builder
  = GLM with `--cpu-tensor exps` probe (:60-79); UNIQUE_MODEL_SEARCH instead recommends Gemma 4 12B QAT HauhauCS for CIRA (:37).
  Neither downloaded, neither measured; keep list is 9 files, delete 5 (MODEL_KEEP_DELETE_TAG_20261224.md:26-35; AGENT_NOTES.md:1960).
- **Media / graphics stack — NOT BUILT.** No diffusion runtime; image/texture/sprite models on disk = zero after z-image-turbo
  was deleted; no 3D generator runtime in the product; mmproj attachment unimplemented so kept vision projectors are unused
  (MODEL_KEEP_DELETE_TAG.md:41-47; plans/CRUNCH_PLAN_20261224.md:37; FINISH_LINE_PLAN:203-204; UNIQUE_MODEL_SEARCH:82).
- **Harness parity (two teardowns + audit, 2026-12-24)**:
  - *Built in tree since the audit*: SOP auto-load (resident.mjs:20,1173-1179), recovery envelope (D228), computer_* argument
    hints (resident.mjs:560-563), MCP stdio client + routes + Settings panel (src/mcp/*; server.mjs:1194-1211), lifecycle
    hooks runner/config with 5 events wired (SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop — resident.mjs:1613,
    1626,1937,4619,4712; settings.html:165; tests hooks-*.test.mjs), subagent settings (server.mjs:1178-1182).
  - *Not built*: **approval resumes the turn** — in flight at read time, unverified (resident.mjs:2051-2088; test mtime 21:29;
    HARNESS_AUDIT_20261224.md:71; D228 next, DECISION_LOG.md:3183). **Scoped/expiring grants + explicit-only high-risk actions**
    (HARNESS_AUDIT:76; CRUNCH_PLAN:25). **Schema-guided argument validation** (HARNESS_AUDIT:73; AGENT_NOTES:1960 next).
    **Permission modes + allow/deny rule store** (MINIMAX_CODE_TEARDOWN_20261224.md:95; OPENAI_CODEX_TEARDOWN_20261224.md:140;
    COMPETITIVE_UX_20261224.md:10). **Unified settings file/API** — Settings page exists (settings.html mtime 15:58) but no
    `/api/settings` (grep server.mjs: 0; MINIMAX row 3). **Custom agents / per-agent model / model rules** (MINIMAX rows 5,6,9;
    OPENAI row 7). **Headless exec --json, JSON-RPC app-server, SDKs, ACP** — only TUI `-p --json` exists (MINIMAX row 8;
    OPENAI rows 2,5). **Session library** new/list/resume/fork/archive/delete/rename/export/search (COMPETITIVE_UX:8; OPENAI row 4).
    **Turn diff, checkpoints, rewind** (COMPETITIVE_UX:9; OPENAI row 9). **Review mode**, **project-scoped config + AGENTS.md
    layering**, **plugin marketplaces/lifecycle**, **approval auto-review**, **MCP HTTP/SSE/OAuth/resources** (OPENAI rows 6,8,10,
    11,12; MINIMAX row 7). **Skills mounted / routed** (PLUGIN_SKILL_INVENTORY gap 1; HARNESS_AUDIT:80).
    **@file, !shell, F2 recents** (TERMINAL_CLIENT_UPGRADE_20261223.md:17,47; FINISH_LINE_PLAN §6 item 9).
- **Cloud delegation D2 HANDOFF / D3 PARALLEL and cost rate table** — not built (BLUEPRINT_BACKLOG.md:13,29-30).
- **R11 harness-model fit gate** — battery + profiles written, gate OPEN (BLUEPRINT_BACKLOG.md:22).
- **Sandbox inherited-host-env leak / sandboxed build** — carried open (RECORD.md §3; BLUEPRINT_BACKLOG.md:19).
- **`/api/authority/grant` operator guard** and **compaction archive retry cap** — still open, small (PARKING_LOT.md:9,32).
- **Parked ideas with design not started**: detachable native windows (:35), second-opinion plugin (:28), Instagram plugin (:30),
  why-is-this-running tool/app (COMPETITOR_SURVEY:7, §3), local 3D/graphics models (PARKING_LOT:36-60), EKG orb/colour and HF
  browser (OWNER_IDEAS_BACKLOG_20261221.md:14-25; PARKING_LOT.md:36-60).
- **Decision-log D224 known gap** — advisor verdict recorded but not fed back to the main model (DECISION_LOG.md:3122).

## 3. What is wired in the product today (files read at ~21:35 local)

- **Surface**: 242 `.mjs` under `src` (harness 49, root 38, workstation/v0 20, capabilities 15 …; includes `hooks\` 2, `mcp\` 3,
  `modelscope\` 4, `huggingface\` 1); 322 test files under `tests`; ~196 `/api/` literals in `server.mjs` plus route modules
  imported at server.mjs:43-47 (cloud, harness/local, assets3d, modelscope, huggingface).
- **Capability bus**: 160 registry entries in `workstation/index.mjs` (grep), incl. 15 `computer_*`, `web_search`, `browser_*`,
  `fs_*`, `terminal_execute`, `git_*`, `why_is_this_running`, `subagent_*`, `plugin_*`, voice/audio/camera/adb/godot.
- **Routes confirmed present**: `/api/chat` (+mode) and `/api/chat/cancel` (server.mjs:1724,1745); `/api/delegation/settings`
  GET/POST (:382,385); `/api/subagents/settings` (:1178,1182); `/api/mcp` + reload/server/remove (:1194-1211); `/api/sops`
  (:1222); `/api/hooks` GET (:1228); `/api/voice/live` (:1464); `/api/pending/decide` / `/execute` (:632,653);
  `/api/authority/grant` (:1638); `/api/session/{affordances,side-chat,compact,fork}` (:1854-1865); `/api/chat/history` (:1654);
  ModelScope routes (modelscope/routes.mjs:18-32; server.mjs:1116); Hugging Face routes (server.mjs:1130).
- **Resident wiring confirmed by grep**: SOPs (resident.mjs:20,1173-1179), hooks (:45-46, :1613, :1626, :1937, :4619, :4712),
  `web_search` hint/nudge/capability (:228, :563, :932, :3048-3060), approval wait (:2051, :2076, :2088).
- **Tests exist for**: hooks (`hooks-runner`, `hooks-resident`, `hooks-config`), mcp (`mcp-client`, `mcp-config`, `mcp-runtime`),
  sops, web-search, delegation-settings, subagent-settings, resident-approval-resume, voice-live-off-on, model lineup tests.

**Advertised/blueprinted but NOT reachable**
1. **MCP servers**: client, routes and Settings panel exist, but `E:\CipherHome\mcp.json` is MISSING (metadata check) → zero
   `mcp__*` capabilities (PLUGIN_SKILL_INVENTORY_20261224.md §Gaps item 2).
2. **Skills**: `harness/skills.mjs` is exported only (`harness/index.mjs:24`), no caller outside its own module (grep), no
   `/api/skills` route (grep server.mjs: 0), no skill root in `E:\CipherHome` → ~1,400 skill dirs across the four apps unreachable
   (PLUGIN_SKILL_INVENTORY §Gaps item 1; grep output).
3. **Community-installed models**: ModelScope/HF can download and register UNCERTIFIED, but no certification route exists, so an
   installed model can never be served (RELEASE_READINESS.md B3; grep: no certify route).
4. **Crash recovery**: `scripts/register-tasks.ps1` exists (mtime 2026-12-23) but was never run; watchdog disabled (README.md:99-104;
   RELEASE_READINESS.md B5).
5. **CIRA tab / CLOUD as endpoint config**: README claims two tabs + Settings (README.md:33-36); the owner direction is 03 CIRA
   and CLOUD as endpoint config only (DECISION_LOG.md:2985-2993); neither is in the UI (grep CIRA in ui/desktop = 0).

**Reachable but UNVERIFIED today**
- `src/hooks/*`, `src/harness/sops.mjs`, `src/mcp/*` (mtimes 15:20-18:17) and the in-flight approval-resume edit (resident.mjs
  mtime 21:28) have no gate result in the records; the latest checkpoint says the gate REFUSED on two roster tests at 96c5004
  (AGENT_NOTES.md:1960), while refs now read `feature = main = 137fa25` (21:16/21:21) — current suite status is unknown.
- Deleted artifacts remain in registry/roster code: `qwen4-35b-a3b`, `swift-qwen4`, `inkling-2-mini`, `z-image-turbo`, `lfm25-*`
  (grep src/models: registry.mjs:282-415, roster.mjs:312) although the files are reported deleted (MODEL_KEEP_DELETE_TAG.md:28-35;
  AGENT_NOTES.md:1956-1960).
- Live daemon, delegation state and engine readiness were not checked (prohibited: no process work).

## 4. Broken, unverified and contradictory records

**Contradictions (record vs record, or record vs tree)**
- `E:\cipher-platform\README.md:3` still reads "PLANNING ONLY. Nothing is built." while the product tree (`E:\pc-manager`) has 242 `src` modules and 322 tests.
- Git/state claims disagree: CRUNCH_PLAN:6 "Pushed feature=main=origin=6089f75"; AGENT_NOTES.md:1954 "feature = main = origin at 13b8853 (gate 2,189/2,189)";
  AGENT_NOTES.md:1962 "feature at 96c5004 NOT pushed: gate refused on two roster tests after lfm25 deleted"; actual refs read at ~21:16/21:21:
  `feature/plum-circuit-r5-hands` = `main` = `137fa259...`. Product README.md:14 "full suite is green" has no gate result behind it in the records.
- CIRA seat: three answers on file — SEAT_DECISION:10 (Qwen3.5-9B), UNIQUE_MODEL_SEARCH:37 (Gemma 4 12B QAT HauhauCS),
  CIRA_AND_LINEUP_PLAN §2.1 (12B Heretic resident, Bolt CIRA default); parked at PARKING_LOT.md:52.
- Research reports describe a product state that no longer exists: COMPETITIVE_UX:13 / MINIMAX_CODE_TEARDOWN:92 "no MCP / no hooks" vs
  OPENAI_CODEX_TEARDOWN:134-136,151 and the current tree (hooks, MCP routes at server.mjs:1194-1211); HARNESS_AUDIT:72 "SOP not wired"
  superseded by resident.mjs:1173-1179; FINISH_LINE_PLAN:321 "delegation ON via launcher" superseded by D224 (DECISION_LOG.md:3102);
  FINISH_LINE_PLAN:205 "MCP absent" superseded.
- DECISION_LOG.md:3095 WS-8 annotation corrects D213 ("five tiers each 4/4") for `cipher` and `cipher-omni`; the D213 text still reads five tiers.
- DECISION_LOG ordering: D228 heading (DECISION_LOG.md:3171) precedes D227 (DECISION_LOG.md:3185).
- Two notes systems: `E:\pc-manager\AGENT_NOTES.md` (old, last written Dec 4) vs the live `E:\cipher-platform\AGENT_NOTES.md`.
- Evidence index not in the product record: `inventory-20261206\EVIDENCE_INDEX.md` is absent under `E:\cipher-platform` (D225); the file lives only in the
  OneDrive notes workspace.

**Broken or missing in the tree**
- CIRA code named in the 2026-12-19 checkpoints — `src\cira\matters.mjs`, `src\cira\gate.mjs` — is MISSING; no CIRA surface in `ui/desktop` (grep 0).
- Deleted artifacts remain referenced: `src\models\registry.mjs:282-415`, `roster.mjs:312` (qwen4-35b-a3b, swift-qwen4-35b-a3b, inkling-2-mini,
  z-image-turbo, lfm25 variants) while the files are reported deleted (MODEL_KEEP_DELETE_TAG.md:28-35; AGENT_NOTES.md:1962).
- `/api/authority/grant` reads the body without `requireOperator` (PARKING_LOT.md:9,22); `/api/pending/decide` was the fixed sibling.
- `tests/constellation-pending-approval-contract.test.mjs` fails ENOENT on `src/ui/constellation/cipher-pending.js`, removed in 556ca38 (PARKING_LOT.md:24).
- D224 known gap: the advisor verdict is recorded on the turn but not fed back into the main model context (DECISION_LOG.md:3121).
- `E:\CipherHome\mcp.json` missing -> 0 MCP servers; no `/api/skills`; no certify route; no `/api/settings` route (Section 3).

**Unverified today (no gate/run result in the records)**
- `src\hooks\*`, `src\harness\sops.mjs`, `src\mcp\*` (mtimes 15:20-18:17), resident SOP/hook wiring, and the in-flight approval-resume edit
  (resident.mjs 21:28, tests/resident-approval-resume.test.mjs 21:29). Latest checkpoint is 21:04 (AGENT_NOTES.md), gate refused at 96c5004.
- Live daemon, engine readiness and delegation state: not checked (no process work permitted).

## 5. Forgotten work — operator asks that no active plan item carries

Plans read: all 14 files in `plans\` plus CRUNCH_PLAN work packages 1-6. The items below exist only in PARKING_LOT.md / OWNER_IDEAS_BACKLOG and sit inside no
work package or plan item.

- Skills findable inside Cipher (PARKING_LOT.md:47): inventory was delivered (PLUGIN_SKILL_INVENTORY_20261224.md), but the loader is unmounted and no
  CRUNCH_PLAN WP mentions the skill root or `/api/skills`.
- Local asset generation — 3D assets, textures, images "a must" (PARKING_LOT.md:49): z-image-turbo deleted / DO_NOT_SERVE (PARKING_LOT.md:33);
  CRUNCH_PLAN:37 carries only a "not built" note: no owner, no WP.
- CIRA everyday-assistant seat stronger than 4B (PARKING_LOT.md:44,52): two conflicting recommendations on file, no plan item, no seat decision.
- Work tied to Qwen4/cloud model and keeping the NVIDIA endpoint current (PARKING_LOT.md:46): no plan item.
- Detachable multi-window secondary surfaces (PARKING_LOT.md:35): design not started.
- In-app Hugging Face catalog + browser like ToolNeuron/PocketPal (PARKING_LOT.md:43): no plan item (release surfaced the API only).
- Game-development crew of local models (PARKING_LOT.md:42): no plan item.
- Sub-agent pool: one loaded model behind a local API pool, aliases, concurrency cap, per-sub-agent context isolation, write-ownership
  (PARKING_LOT.md:36,50): only partial wiring (subagent routes, delegation settings).
- `why_is_this_running` as a tool with its own window/app (PARKING_LOT.md:37): capability is in the registry, no window/app.
- Hands-free CIRA tablet companion (PARKING_LOT.md:45): no plan item.
- EKG colour-by-state + orb (PARKING_LOT.md:39; OWNER_IDEAS_BACKLOG §EKG): D226 (DECISION_LOG.md:3146) fixed only beat event/translucency.
- Second-opinion plugin over logged-in Gemini+DeepSeek (PARKING_LOT.md:28): parked idea, no plan item.
- Instagram plugin (PARKING_LOT.md:30): parked idea.
- Global competitor survey (PARKING_LOT.md:38): COMPETITOR_SURVEY exists in research, no plan item consumes it.
- UI declutter / "properly organized" (PARKING_LOT.md:39-40): no plan item.
- Crash recovery: `scripts/register-tasks.ps1` exists (mtime Dec 23) but was never run (README.md:99-104; RELEASE_READINESS B5).
- Advisor verdict not fed back to main context (DECISION_LOG.md:3121): named gap, no plan item.

## 6. Proposed 24-hour plan (aligned to CRUNCH_PLAN work packages and D227)

Order: make the record true, then close the two user-visible gaps (reachable skills/MCP, certified lineup), then harness hardening. Each block ends with the
same gate: full-suite run plus checkpoint.

**0-2h — WP0 land the current tree**
1. Finish/verify the approval-resume edit (`src\resident.mjs`, `tests\resident-approval-resume.test.mjs`); repair the two failing roster tests.
2. Derive the verification set by grepping tests for the changed modules (DPP_M4 lesson); run the whole suite through the pre-push gate; push.
3. Update AGENT_NOTES.md:1960-1972 and product README.md:14 with the real sha/counts; correct planning README.md:3 wording.
Acceptance: one green gate sha with recorded counts; feature=main=origin agree.

**2-6h — WP1 storage and lineup**
4. Reconcile `src\models\registry.mjs:282-415` and `roster.mjs:312` with deleted artifacts; remove dead entries and their tests.
5. Re-certify kept models on r8 (`cipher`, `cipher-omni`; one CIRA candidate) under the WS-8 4/4 rule; record digests.
6. Settle the CIRA seat choice with one decision line in DECISION_LOG (closes SEAT_DECISION:10 vs UNIQUE_MODEL_SEARCH:37 vs CIRA_AND_LINEUP_PLAN §2.1).
Acceptance: no registry entry points at a missing artifact; every served tier shows its r8 certification.

**6-14h — WP2/WP3 harness, hooks and reachability**
7. Schema-guided tool-argument validation (HARNESS_AUDIT:71-80 #2; AGENT_NOTES.md:1962 next item).
8. Mount `harness/skills.mjs` (route + caller + `E:\CipherHome\skills` root) so installed skills are reachable inside Cipher.
9. Seed `E:\CipherHome\mcp.json` (or a first-run writer) and prove one server mounts; otherwise hide the MCP Settings panel until it does.
10. Authority hardening: `requireOperator` on `/api/authority/grant`, scoped/expiring grants, explicit-only high-risk, permission modes + rule store.
11. Verify the hooks suite green and document the wired events (SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop).
Acceptance: harness tests for 7-11 green; one operator turn lists and runs one installed skill and one MCP tool.

**14-20h — WP4/WP5 record, docs, release readiness**
12. Copy EVIDENCE_INDEX into the product record and re-check RELEASE_READINESS B1-B12: close B3 (certify route for community installs), B5 (run
    `register-tasks.ps1`), B6 (CHANGELOG).
13. Feed OpenAI Codex / competitor teardown findings into the harness fix list; mark superseded lines in FINISH_LINE_PLAN:205,321 and HARNESS_AUDIT:72.
14. Fix DECISION_LOG ordering (D228 at :3171 before D227 at :3185); add a WS-8 correction note to the D213 text.
Acceptance: release-readiness blockers either closed or explicitly listed with an owner.

**20-24h — WP6 final verification**
15. Full gate on the final sha; live smoke of face + one turn + skills + MCP + lineup as applicable.
16. Checkpoint in AGENT_NOTES.md (what is certified, what is not, evidence paths); park unfinished items in PARKING_LOT.md.
Acceptance: one gate receipt + one checkpoint; no claim without an evidence file.



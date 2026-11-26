# CIPHER MASTER HANDOFF - 2026-11-26
**The one document. If you read nothing else, read this.**

**Owner:** `minimax` (Worker Mesh, `pc-manager` ACTIVE since operator transfer 2026-11-24)
**Repo:** `E:\pc-manager` . branch `feature/plum-circuit-r5-hands` . HEAD `47a49a3`
**Goal:** `tg_ouc0mezw4bmwvelv3t` - build the Cipher platform until the foyer is operational.

> **Why this document exists.** The project spans ~15 directories across three drives, four
> workers, and three separate model hosts. Three sessions have each rediscovered parts of
> it and lost the rest. This file is the consolidated index: every component, every
> path, every law, every open item, in one place, so a new session starts informed
> instead of blind.
>
> **Every path below was VERIFIED to exist on 2026-11-26.** Every claim is tagged
> VERIFIED / INFERRED / NOT_TESTED / BLOCKED.

---

## 1. WHAT THIS IS (the operator's words, 2026-11-20 to 2026-11-26)

> "A continuous synthetic cognitive engine - local synthetic intelligent assistant,
> workstation and platform for everyday workflows, coding, development."

Not a chatbot. Not a dashboard. The operating surface for a solo video-game developer
and software engineer whose AI are **collaborators, not tools**.

Three surfaces, three different jobs:

| Surface | Path | Job |
|---|---|---|
| **CHAT** | `/desktop/index.html` | The quiet room. Conversational, with small tasks inside it. |
| **WORK** | `/desktop/work.html` | The command center. Whole-project work, the capability chip, the execution timeline. |
| **DSH** | `/desktop/dsh.html` | The advisor seat. The cloud brain (DeepSeek) as a peer, not a tab with a chat box. |

---

## 2. THE COMPONENT MAP - every path, verified 2026-11-26

### 2.1 The platform (this repo, `E:\pc-manager`)
```
src/
  engine/        turn-state.mjs  <- THE TRUTH LAYER (new 11-26)
                 supervisor.mjs, covert-client.mjs, certified-gate.mjs,
                 certified-identity.mjs, admission.mjs, provider.mjs
  ui/desktop/    index.html app.js chip.js dsh.html dsh.js work.html work.js
                 design-chat-ui.css design-work-ui.css design-dsh-ui.css
                 CHANGES.md  <- the face's delivery report
  delegation/    broker.mjs dsh-adapter.mjs dsh-session.mjs (new 11-26)
                 claw-adapter.mjs opencode-adapter.mjs specialist-adapter.mjs
                 local-helper.mjs mission-dispatch.mjs memory-lessons.mjs
  covert/        veritas-bridge.mjs  <- read-only adapter to Covert's Veritas
  router.mjs resident.mjs goals.mjs server.mjs events.mjs authority.mjs
  workstation/   the tool bus (31 files)
  workshop/      recipes, registry, resolver, telemetry  <- the skill system
  plugins/       manager + presets + 3 builtins
  memory/ continuity/ discovery/ assessment/ models/ voice/ droid/ integrations/
docs/           ~85 markdown specs (see S7)
records/        operator decisions + acceptance records
scripts/        capture-truth-layer-ui.mjs  <- the capture harness
                verify-live-turn.mjs         <- live end-to-end proof
                corruption-gate.mjs          <- canonical gate wrapper
artifacts/      capture evidence (untracked by design)
```

### 2.2 The engine (the brain) - **OWNED BY glm-zcode, NOT MUTABLE BY US**
```
E:\covert-engine-r7\covert-engine.exe          CERTIFIED r7, 747,008 B
E:\covert-engine-r7\llama.dll
E:\covert-engine-r7\CERTIFICATION.json         build b11946-gemma4-r7-20261117
E:\models\gemma4-e4b\gemma-4-E4B-it-...Q4_K_M.gguf   5,335,289,696 B
```
Build id `covert-engine-inprocess-b11946-gemma4-r7-20261117`, model SHA-256
`f9dbbe3b...b97dc`, ctx 8192, HYBRID_CPU_GPU (embedding on host, 42 layers in VRAM),
steady state 15.39 tok/s. **The engine's launcher:** `scripts\cipher-service.cmd`.

### 2.3 Covert Coder IDE - **THE THIRD SURFACE YOU ASKED ABOUT**
Canonical: `E:\aide-sovereign-workbench` (bare store, head `b79d2480` on `resident/marathon-h1`).
Worktree: `E:\covert-nightshift-integration` (branch `nightshift/production-convergence-20260926`,
HEAD `7f79be9f09afa43283d3548b3b2fd0c98a6dbca7`, audited @ `5bef8f8`).
Upstream: `github.com/AnonymousNomad/covert-coder`, 892 commits.

Its subsystems (classification from the 2026-11-20 audit):
AgentLoop (1,664 lines, bounded 25/3/8) . Veritas (thresholds 0.90/0.98, real npm-test/git-diff/secret-scan
checks) . Execution Authority (ECDSA P-256, challenge-response, TTLs) . Resource admission (probes, 1024 MB
reserve) . Attempt journals (660 lines, fail-closed, sealed JSON) . Monaco editor (0.56.0 + LSP bridge) .
Terminal (node-pty ConPTY, 393 lines) . Git service (porcelain=v2) . LSP (typescript-language-server only) .
DAP (debugpy + node --inspect-brk) . Model router (798 lines, egress pinning, digest-only credentials) .
Plugins (3 bundled) . Provenance ledger (append-only) . Desktop Tauri 2 shell (main.rs 2,631 + owner_device
1,409) . 261 test files, ~52.6k lines.
**MCP: MISSING (confirmed, zero code). Replay: STUB (~20 lines, metadata only).**
**Its own honest audit: 12/38 capabilities FULLY_WIRED.** Installed-app == source: UNVERIFIED.

**The already-working bridge (VERIFIED 2026-11-20):** `src/covert/veritas-bridge.mjs`
imports ONLY the pure evaluator `E:\covert-nightshift-integration\harness\veritas.mjs`
(`THRESHOLDS`, `evaluateVeritas`, `evaluateExecution`), is wired at
`src/workstation/index.mjs:41` and invoked at `:677` via `attachCovertVeritas()`,
and `tests/claim-verification.test.mjs` passes **15/15 live**.

**The operator's decision (verbatim, `records/ARCHITECTURE_DECISION_CIPHER_COVERT-20261120.md`):**
1. Cipher remains the primary Synthetic Intelligence platform.
2. DeepSeek Harness remains an expanding agent/model/plugin/collaboration ecosystem connected to Cipher.
3. **Covert Coder remains an independent developer-workstation system.**
4. Covert capabilities will eventually be exposed to Cipher through **controlled interfaces and explicit contracts**.
5. Cipher's intelligence, orchestration, memory and product authority remain **intact**.

Approved post-release sequence: **Phase 1** desktop work-surface cohabitation -> **Phase 2** selective
LSP/DAP + Monaco -> **Phase 3** separate operator decision on governance unification.

### 2.4 DeepSeek Harness (the cloud brain) - **its own product; we consume it**
```
E:\DEEPSEEK HARNESS\            the app (asar - NEVER patch again)
C:\Users\Grey_\.dsh\            THE DURABLE LAYER (survives app updates)
   storages\session_projcache\sessions\session-<id>.json
   plugins\ profiles\ llm-deepseek\ nomadic-collaboration\
```
`session-<id>.json` shape (VERIFIED 2026-11-26): `record.rows` is a **MAP** of
cell-name -> `{ver, seq, val}` - **NOT an array**. Cells include `agentPreset`,
`approvalState`, `sandboxMode`, `turnBoundary`, `plan`, `goal`, `todos`,
`agentTeam`, `title`, `workingDirectory`.
Live read: the machine lane session is `session-d4b49ff4-fd85-4273-b397-0ed17ef3c561`
(`agentPreset=null` -> **machine-adoptable**; recorded cwd `C:\NomadicLabs\crew-mesh`).
The operator's desktop session `session-edd0da2c-...` has `agentPreset="cordis"` ->
DSH **refuses** machine adoption of a preset-bearing session.
Live gates read: `approvalState.policy = "ASK"`, `sandboxMode = "workspace-write"`.

DSH route in Cipher: `src/delegation/dsh-adapter.mjs` - specialist `ds-41`,
model `DeepSeek-V4.1-Flash`, provider `amd-token-plan2`, gateway
`https://api.tokenlab.amd.com/v1`. **Egress: the model request LEAVES this machine.**
Read-only projection: `src/delegation/dsh-session.mjs` -> `GET /api/dsh/state`.

### 2.5 The Mesh (the multi-agent fabric)
```
C:\NomadicLabs\WorkerHarness\mesh\team-state.json   the ledger (272 files in dir)
C:\NomadicLabs\WorkerHarness\BLOCKER-CLOSURE-HARD-RULE.md
C:\NomadicLabs\crew-mesh\src\context-packet.mjs
C:\NomadicLabs\crew-dispatcher\   context-packet.mjs + test
C:\NomadicLabs\droid-crew\         15 deliveries + 12 directives + lane-deepseek-ide-v2
```
`crew_dispatch` / `crew_ask` / `crew_status` / `crew_find` - **grep-verified ABSENT from
`E:\pc-manager\src`**, i.e. Cipher is not yet wired as the mesh's resident coordinator.

### 2.6 The design source of truth (owner-approved)
```
C:\CipherProtect\ui-design-deepseek\        00-DESIGN-SPEC.md  PROPOSALS.md
                                            chat-ui.html work-ui.html companion-tablet.html
                                            v04-covert-ide\  v05\  DIRECTIVE-v05-FINISH-THE-UI.md
                                            v05\chip.js v05\chip.css   <- the capability chip, WORKING CODE
                                            v05\_evidence\   acceptance.json + 10 PNGs
```
Three accepted renders (owner-approved, 2026-11-24): Surface A Chat, Surface B Work,
Surface C Companion tablet. `src/ui/nextgen/OWNER-ACCEPTANCE-20261119.md` records
**"I accept everything"** including the violet-pulse decision (literal red rejected).

### 2.7 Other verified locations
```
E:\pc-manager-thinking-review-20261106\docs\   ~120 files (GLM handoff, north star,
                                                marathon mode, competitive matrix,
                                                gap analysis, migration/, cipher-workshop/)
E:\covert-engine-north-mini-code\records\      91 records (CACHE_HIT_RATE_STUDY.md,
                                                P2_PREFIX_CACHE.md, qualification receipts)
C:\NomadicLabs\CipherCompanionPrototype\       the tablet companion
C:\NomadicLabs\Cipher-UI-*-Lab-2026 1 2/3\    UI lab builds
```

---

## 3. THE TRUTH LAYER (built 2026-11-26) - the spine of the whole platform

`src/engine/turn-state.mjs`. Implements the owner's contract (PROPOSALS.md addendum H, v05):
a `turn` event on the existing bus with `open|closed`, `phase prefill|decode|null`,
`at`, `tokens`, `tps`, `activity conversation|task`.

| Rule | Why it exists |
|---|---|
| A phase is set only from a **real engine event** | No timer. A heartbeat on a clock is decoration, not truth. |
| The turn opens/closes at **ONE choke point** (`handleMessage`) | Covers HTTP chat, background goals AND voice. A throw can never leave a turn open. |
| The phase is set at the **resident's engine call site**, against the router's turn id | A background probe can't light up the operator's face. |
| `tokens` come from the engine's own `usage` | A stream chunk is not a token. |
| `tps` comes from the engine's own `timings` | A wall-clock window around the HTTP call measures CHUNK ARRIVAL. MEASURED: it produced **150 tok/s** from a 6-token reply the engine reported as **27.68 tok/s**. |
| The rate carries its **source** (`engine` / `engine-decode` / `derived-wall`) | The operator always knows what he's reading. |
| `activity: 'task'` fires **before** the tool runs | Marked at the one attribution point inside the resident. |
| State is **in memory only** | A restart starts honest (`live:false`). A persisted turn would be a turn that never happened. |
| Concurrent turns are **counted, not merged** | Closing one never closes another. |

**Surfaces:** `GET /api/turn` (full snapshot) . `/api/engine` -> `turns:{live,phase}` .
the SSE `hello` frame carries the snapshot.

**LIVE PROOF (2026-11-26, certified engine on an isolated port):**
```
CONVERSATION TURN
 +   67ms  open      phase=null     activity=undefined
 + 2352ms  open      phase=prefill  activity=null
+ 12541ms  open      phase=decode   activity=conversation
+ 12571ms  closed    tokens=6  tps=14 (engine)  ttft=9798  outcome=ok
  -> reply: CIPHER_LIVE_OK

TASK TURN (real tool execution)
+ 26378ms  open      phase=decode   activity=conversation
+ 26710ms  open      phase=null     activity=task          <- BEFORE the tool
+ 26710ms  TRACE     tool.execution.started  fs_read
+ 26710ms  TRACE     tool.execution.completed fs_read
+ 26710ms  open      phase=prefill  activity=task
+ 53716ms  closed    tokens=34  tps=13.1 (engine-decode)  outcome=ok
  -> reply: The file `probe.txt` says: CIPHER_PROBE_7734
```
Note the cross-validation: the daemon's decode phase began 10.2 s after prefill and the
engine independently reported `ttft_ms=9798`. They agree.

---

## 4. GIT STATE (all committed; tree clean except untracked evidence)

```
47a49a3  presence: heartbeat for conversation, orb for task, nothing for idle
4ce9860  ui v2: a face that cannot lie, a fluid vocabulary, and the DSH surface
f879e2e  docs: reverified gap analysis + build order
33aeaec  tests: replace two false REDs with the real contract, report NOT_TESTED honestly
b88b074  truth layer: one honest record of whether the model is actually working
7eca69b  platform: land prior-lane work at takeover
1001379  retire ui: drop nextgen-desktop staging copy
6b86396  delegation: dsh specialist route (DS-41)   <- prior HEAD
```
**Rules:** stage by explicit path, never `git add -A`/`git add .` . 17 worktrees - preserve
all . no remotes . no reset/clean/stash . the retirement stays a separate bisectable commit.

---

## 5. THE MESH OWNERSHIP MAP (from the live ledger, 2026-11-26)

**minimax (us):** pc-manager . cipher-programmed-intelligence . nomadic-labs-cloudflare-preview .
workstation-storage-cleanup . PARKED: project-overwatch, nomadic-creed-founding-unity, NomadicCreedGodotRPG
**glm-zcode:** covert-engine . covert-engine-r7-source . covert-engine-lfm3-convergence .
covert-engine-north-mini-code . covert-nightshift-integration . cipher-discord-bridge .
dragon-rider-alagaesia . alaska-retreat-web . aerowyn-journey
**luna:** nomadic-tv . toolneuron-revival . cyber-sop-harness . ghostcode .
control-plane-resource-admission-telemetry . COMPLETED: covert-engine-r1-vision
**cipher:** black-vector . **saul-codex:** nomadic-game-studio, krownest-approach-visual-review .
**chatgpt:** sightline-sitka-creek-qa . **dsh:** NomadicCreedUnityFanRPG, nomadic-creed-assets .
**deepseek:** aide-sovereign-workbench (PARKED)

**-> Every `covert-engine*` lane and `covert-nightshift-integration` belongs to glm-zcode.
We consume them; we do not mutate them.** The Covert Coder IDE is therefore NOT ours to
edit - the bridge (`src/covert/veritas-bridge.mjs`) is the contract surface, and it is
read-only by design.

---

## 6. THE LAWS (binding - read before changing anything)

1. **Brand:** "Cipher / Cipher Field Unit" only. **"LOREIN-PRIME" must never appear.**
   The emblem is the supplied purple metal mark, never redrawn.
2. **Truth:** every visible element reflects a real internal state. Idle readings are `-`,
   never 0. `UNAVAILABLE` is never 0. A refused probe is written on the instrument.
3. **Colour:** cyan = structure . violet = the living edge (only when genuinely alive) .
   copper = "awaiting you" . green = good . red = **fault only** . grey = unknown.
4. **Provenance:** every panel names its source route. The v05 directive mandated this and
   the delivered face dropped it - **restore it.**
5. **Sovereignty:** no paid services, no cloud substrate, no agent cards, no Desktop
   Commander. Open-source and locally built only.
6. **ABSOLUTE EXCLUSION:** `C:\Users\Grey_\OneDrive\Documents\MiniMax\Cipher program weights`
   - **never read, edit or run it.**
7. **R10 blocker machine:** DETECT -> REPRODUCE -> ROOT_CASE -> ASSIGN -> FIX -> VERIFY ->
   RELEASE -> CLOSE. If unfixable: `BLOCKED - NOT CLOSED`.
8. **Admission gates:** never chain an admission check and a protected run in one command.
   Exit code is not the verdict - inspect the JSON `granted` field.
9. **CIPHER_HOME contamination:** a harness MUST set `process.env.CIPHER_HOME` to scratch
   **at the very top of the entry file, before any `src` import** - or run the daemon as a
   child with `CIPHER_HOME` in its env. A harness contaminated the operator's real
   `E:\CipherHome` on 2026-11-10.
10. **E: drive:** NTFS Warning / Full Repair Needed, uncorrected read errors, multi-second
    stalls. `git rev-parse` can park >60 s. Use `git --no-optional-locks` and bounded
    commands. **Do NOT run CHKDSK, repair, or storage cleanup** - not authorized.
11. **North lane:** storage gate is **RED**. Never read, map, hash, copy or load the North GGUF.
12. **Corruption gate:** `node scripts/corruption-gate.mjs --out <report.json> <files...>`.
    The canonical gate lives at `C:\CipherProtect\gate\gate.mjs`. **ASCII-only source.**
13. **Video games:** notify the operator BEFORE any video-game testing. The game lane
    belongs to ChatGPT/Studio.
14. **Authority:** the operator is final. A worker message is never authorization.

---

## 7. THE KEY DOCUMENTS (where the depth is)

| Document | What it holds |
|---|---|
| `docs/CIPHER_PLATFORM_GAP_AND_ROADMAP_20261126.md` | **The reverified gap analysis** - Cipher vs MiniMax Code vs ZCode, Grok/Muse parity, build order |
| `src/ui/desktop/CHANGES.md` | The face's delivery report (v03 + v04) |
| `AGENT_NOTES.md` | The append-only running log |
| `records/ARCHITECTURE_DECISION_CIPHER_COVERT-20261120.md` | The operator's 5-point Cipher<->Covert decision + subsystem audit |
| `docs/DSH-CIPHER-INTEGRATION-DESIGN-20260722.md` | "Two apps, one system" - the DSH integration design |
| `docs/CREW-DISPATCHER-SPEC-20260721.md` | The mesh-as-fabric spec |
| `docs/CONTEXT-PACKET-SPEC-20260722.md` | The Context Packet - "one workforce, not a pile of chatbots" |
| `docs/EXTENSION-ACTIVATION-RUNBOOK.md` | The Edge extension activation runbook |
| `docs/WITR-INTEGRATION-RESEARCH-20261122.md` | WITR system-observability integration |
| `docs/PUBLISH-BRIDGE-SPEC-20261122.md` | Cipher -> nomadic-labs.dev publishing bridge |
| `docs/ZERO-PAIRING-DAEMON-DESIGN-20260721.md` | The zero-pairing law |
| `docs/CIPHER_COLLABORATOR_SEED_CONTRACT.md` | The collaborator seed contract |
| `docs/research/*`, `docs/cipher-workshop/*` | Vision/audio research, multimodal decision, tool inventory |
| `E:\pc-manager-thinking-review-20261106\docs\CIPHER_HARNESS_NORTH_STAR_20261109.md` | The fused architecture + the 7-item build order |
| `...\docs\CIPHER_MARATHON_MODE_20261109.md` | Endurance, the blocker machine, Game Veritas |
| `...\docs\PLATFORM_COMPETITIVE_MATRIX_20261107.md` | ChatGPT / Grok / MiniMax / OpenClaw feature parity |
| `...\docs\OPENCLAW_GROK_MUSE_RESEARCH_20261106.md` | Grok/Muse/OpenClaw capability research + refusals |
| `...\docs\PLATFORM_GAP_ANALYSIS_20261107.md` | The A01-A22 gap register (A01 repo map, A02 typed calls, A03 finish gate, A13 MCP) |
| `E:\covert-engine-north-mini-code\records\CACHE_HIT_RATE_STUDY.md` + `P2_PREFIX_CACHE.md` | The cache story |
| `C:\CipherProtect\ui-design-deepseek\00-DESIGN-SPEC.md` + `PROPOSALS.md` | **The design law** |

---

## 8. WHAT IS BUILT AND PROVEN

| Thing | State | Evidence |
|---|---|---|
| Truth layer | **VERIFIED** 15/15 + live | `b88b074`, `artifacts/live-turn-verification.json` |
| Presence morph (heart / orb / silence) | **VERIFIED as pixels** | `artifacts/presence-modes-20261126-v3/` |
| Capability chip + live spokes | **VERIFIED** (renders; ring data from live routes) | `47a49a3`, `src/ui/desktop/chip.js` |
| DSH surface (route + harness gates + consult) | **VERIFIED** | `artifacts/chip-command-center-20261126/dsh-surface.png` |
| Same-device silent session | **VERIFIED** | `tests/http-same-device-bootstrap.test.mjs` 11/11 |
| Certified engine load (isolated) | **VERIFIED** | READY, model_loaded=true, build r7 |
| Suite | 433 tests / 424 pass / 3 fail / 6 skipped | the 3 need the engine on 8788 |
| Corruption gate | 12/15 clean; 3 dirty = exact pre-existing baseline | `artifacts/corruption-gate-truth-layer-20261126.json` |

---

## 9. THE TRUTH ABOUT THE CACHE (root-caused 2026-11-26)

The recorded note says **96.9% hit / 9.5x** and "enablement was the only blocker".
**That is wrong**, and it would have cost a day.

| | prefix-reuse tokens | `model_digest_cache` |
|---|---|---|
| `covert-engine-thinking-20261103\...\covert-engine.exe` (source of the 96.9%) | ok all present | - |
| **`E:\covert-engine-r7\covert-engine.exe` (what production runs)** | no **none** | ok present x2 |

Three independent lines agree: the binary has no reuse vocabulary; the live chat response
has no cache fields; the flight recorder reports *"not enabled in the LFM3 in-process runtime"*.
**Production has no prompt cache at all - not a disabled one.** `--state-store` would be a no-op.
Also VERIFIED: the system prompt is **byte-stable** (persisted profile + static seed), so it is
not what kills the LCP - the growing chat suffix is.
**-> The port belongs to the `covert-engine` lane (glm-zcode), not this repo.**

---

## 10. THE BUILD ORDER (from the reverified gap analysis)

1. **PLAN MODE** - `src/plan/`: a plan object (objective, steps, the tools each step will call with its Authority class, risks, rollback), persisted in `CIPHER_HOME`, rendered as an **approve / modify / reject card**. "approved, go" runs step-wise with the trace citing plan-step ids.
   **This one feature delivers:** the operator's "get the plan approved, then work autonomously" . Muse's Sentinel . "audit of what it *plans* to do" . the WORK cockpit's `WAITING FOR YOU` card . clean receipts for every later gate.
2. **WORK cockpit anatomy** - the shell is fixed but it is still a section table, not Surface B (mission rail, objective, timeline, engine pulse, approval gate, memory substrate).
3. **DSH consult contract + leviathan** - write the contract (request/response, budget, transcript location) before the tab. The tab should be a real DSH workbench, **not a clone and not a mockup**.
4. **Coding levers for a <=4B brain** - A01 repo-symbol graph, A02 typed tool calls, A03 finish gate, A09 LSP/DAP. These raise what a small model can reliably do on your hardware.
5. **Edge companion** - the Ask Cipher extension as a **paired node** (page context, selection, screenshot under the same authority tiers).
6. **Fault-turn lesson queue** - failure turns feed `memory-lessons.mjs` (failure-only, admission-gated, never a per-turn model call).

---

## 11. OPEN ITEMS THAT NEED **YOU** (the operator)

| # | Item | Why only you |
|---|---|---|
| 1 | **Edge extension id** - load `C:\NomadicLabs\droid-crew\deliveries\20261121\build-1-browser-extension\` unpacked in Edge, read its id from `edge://extensions`, then set `CIPHER_SILENT_ORIGINS` | The id is non-guessable and the extension is **not loaded** |
| 2 | **Production 8741 cutover** - the daemon on 8741 is the OLD build with the OLD home `E:\CipherHome` | Cutover is operator-only |
| 3 | **Prefix-cache port** - open it as a `covert-engine` project? (different lane, different gates, re-certification) | It's glm-zcode's lane, not ours |
| 4 | **DSH consult** - a live consult makes a **paid provider call** | Paid calls are unauthorized by default |
| 5 | **Plan mode vs DSH advisor first** | Your call on order |

---

## 12. HOW TO BOOT AND VERIFY (the recipe)

```powershell
# Isolated daemon + the certified engine, scratch home, production untouched.
$env:CIPHER_HOME='E:\CipherScratch\live-8799'
$env:CIPHER_PORT='8799'
$env:COVERT_HOST='127.0.0.1'; $env:COVERT_PORT='8798'
$env:COVERT_TOKEN_FILE='E:\CipherScratch\live-8799\engine-token'
$env:COVERT_ENGINE_EXE='E:\covert-engine-r7\covert-engine.exe'
$env:COVERT_ENGINE_MODEL='E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf'
$env:COVERT_ENGINE_LLAMA_DLL='E:\covert-engine-r7\llama.dll'
$env:CIPHER_ACTOR_WORKER='minimax'; $env:CIPHER_PRODUCTION='0'
node src/main.mjs          # in E:\pc-manager
```
Then:
```powershell
node scripts/verify-live-turn.mjs http://127.0.0.1:8799   # live end-to-end proof
node scripts/capture-truth-layer-ui.mjs http://127.0.0.1:8799 E:\pc-manager\artifacts\<name>
node --test "tests/**/*.test.mjs"
node scripts/corruption-gate.mjs --out artifacts\gate.json <files...>
```
**The three suite failures need the engine on 8788** (the standard port the tests hardcode).
Run the engine there when you want a fully green suite.

**Authority check before any mutation:**
`assignment_check(project='pc-manager', mode='mutate')` -> must be `ALLOWED`.

---

## 13. THE STARTING BRIEF FOR THE NEXT SESSION

> Continue `E:\pc-manager` (Cipher platform; Worker Mesh owner `minimax`; branch
> `feature/plum-circuit-r5-hands`; HEAD `47a49a3`).
> **Read `docs/CIPHER_MASTER_HANDOFF_20261126.md` FIRST** - it indexes every component,
> every law, every open item.
> Next build: **PLAN MODE** (`src/plan/`) - plan-of-record + approve/modify/reject card
> + step-wise execution citing plan-step ids, plus the WORK cockpit approval card.
> Operator authorised loading the live engine on an isolated port with a scratch
> `CIPHER_HOME`; production 8741 and `E:\CipherHome` stay untouched.
> Covert Coder IDE is **glm-zcode's lane** - consume through contracts, never mutate.

---

*Consolidated 2026-11-26 by minimax. Every path verified. Every claim tagged.*

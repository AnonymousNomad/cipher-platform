# Cipher Platform vs MiniMax Code — milestone audit (2026-12-18)

Goal is paused; this is an audit pass only — nothing was built or changed in this pass.
Method: read AGENT_NOTES (1204 lines, last 30 headings), DECISION_LOG headers D01-D122, repo layout, package.json, README, live endpoints, Worker Mesh status, MiniMax Code config (C:/MiniMaxData/config.yaml, read earlier).

## 1. Where everything lives
- Product repository: E:/pc-manager — 203 .mjs files under src/, 221 test files under tests/, package.json (name cipher 0.1.0, type module, test = node --test tests/**/*.test.mjs). Branch feature/plum-circuit-r5-hands, HEAD 9e421978 + uncommitted WIP.
- src/ main groups: main.mjs + server.mjs (daemon HTTP on 8741, operator bearer/cookie + CSRF), router.mjs, resident.mjs, session.mjs, authority.mjs, pending.mjs, task-context.mjs, execution-trace.mjs, home.mjs, store.mjs, config.mjs; harness/ (kernel, service, advisor, delegation-turn, cloud-delegation-reviewer, evidence, idempotency, model-identity, compaction, conversation-affordances, skills, memory-layers, ...); cloud/ (providers, state, routes, transport, meter, provider, identity, projection, contract); delegation/ (broker, cloud-adapter, claw-loop, specialist-adapter, local-helper, mission-dispatch, dsh/opencode/fixture adapters); workstation/ (capability REGISTRY + caps/ + v0/); ui/desktop/ (index.html, design-instrument.css, command-centre.js, app.js, work.js, pulse.js, cloud.html, cloud.js, design-cloud-ui.css, cloud-task.mjs, live-control.js, icon.svg); capabilities/ (vision, voice, audio, camera, desktop, discord, adb, browser, browser-dev); voice/ (live, turn, wake); models/ (registry, roster, qualification, dossier, swap, escalation); engine/ (provider, supervisor, certified-gate); sandbox, plugins, memory, plan, goals (goals.mjs), continuity, assessment, edition, discovery, doctrine, games, covert, droid, workshop, ps, integrations.
- Desktop app (new today): E:/pc-manager/desktop-app — CipherDesktop (.NET 10 WinForms + Microsoft.Web.WebView2 1.0.4402.50); build output desktop-app/bin/Release/net10.0-windows/CipherDesktop.exe; shortcuts 'Cipher Desktop.lnk' on Desktop and Start Menu (D122).
- Runtime home: E:/CipherHome (identity, memory, journal, state, state/evidence, state/cloud, state/pending.jsonl, state/chat-session.jsonl, state/http-auth/operator.token).
- Launcher: E:/pc-manager/scripts/cipher-service.cmd — sets CIPHER_PRODUCTION=1, CIPHER_DELEGATION_MODE=ASK, CIPHER_DELEGATION_SLOT=nvidia, COVERT_ENGINE_* (exe E:/covert-engine-r7/covert-engine.exe, resident gemma-4 E4B gguf, ctx 8192, 99 GPU layers, batch 256/128), CIPHER_DOSSIER_BIN/STORE. Scheduled task Cipher-Watchdog is Disabled.
- Cloud keys: USER-scope CIPHER_CLOUD_MINIMAX_KEY / CIPHER_CLOUD_NVIDIA_KEY / CIPHER_CLOUD_AMD_PLAN_KEY, migrated from MiniMax Code config (D118). Provider state E:/CipherHome/state/cloud/providers.json (minimax, nvidia, amd-token-plan enabled, ceiling 200000 tokens; amd-token-plan2 off).
- Planning/evidence: E:/cipher-platform (AGENT_NOTES.md, decisions/DECISION_LOG.md D01-D122, evidence/, research/, contracts/, scripts/, PARKING_LOT.md, phases/, plans/).
- Models on disk: E:/models (qwen4-35b-a3b being downloaded now; gemma4-e4b resident; north-mini-code etc.).

## 2. How a turn runs in Cipher today
1. Client: CipherDesktop window (WebView2) or Edge --app → http://127.0.0.1:8741/desktop/index.html → POST /api/chat.
2. Server → router.handleMessage → residentWithDelegation (runWithDelegation: mode from CIPHER_DELEGATION_MODE; live = ASK) → resident.mjs builds prompt from projection + task-context selection (task profiles + core capabilities) → engine (Covert Engine, in-process llama.cpp Vulkan b11946) → reply; execution trace and evidence receipts recorded.
3. Tools: model emits tool calls → workstation.invoke(name,args) → assignment gate → authority.decide (class 0 ALLOW, class 1 needs standing grant or per-call approval, class 2 explicit) → capability fn → envelope. ~170 capabilities in REGISTRY (device_state, fs_read/write, terminal/build/test, git_*, browser_*, godot_*, adb_*, discord_guild_status, voice_*, vision/camera/desktop, worker_mesh_*, delegate_*, local_helper_create, conversation_affordances, plugin_*, cloud_ask, ...).
4. Pending approvals: pending.jsonl ledger; /api/pending, /api/pending/decide, /api/pending/execute; face APPROVAL card (decision strings fixed 2026-12-18) and CLOUD DELEGATION REQUEST modal for cloud_model_choice questions.
5. Delegation Mode: D1 hosted reviewer (cloud-delegation-reviewer.mjs, harness seam, whole conversation, generic receipt objective) at the four advisor triggers; cloud_ask capability (class 1, standing grant) opens a pending question listing all 55 discovered models across ready slots (minimax 11, nvidia 33, amd-token-plan 11), recommended minimax|DeepSeek-Flash (displayed DeepSeek-Flash-1214); operator answer '<slot>|<model>' → askCloudDelegation → answer returned as tool result with receipt (REAL_MODEL_RESULT, usage, egress DECLARED).
6. Cloud routes: /api/cloud/state, /api/cloud/mission, /api/cloud/provider, /api/cloud/discover; transport with redaction at one exit, meter with token ceiling, provider identity (key_sha256 = hash of identity record, not the credential).
7. Memory: memory layers (JSONL) + helix adapter + memory_retrieve; 415 records. Goals: 50 on record. Journal/scratchpad/documents/tasks ledgers in CipherHome.
8. Voice: LIVE mode (phase 9), push-to-talk default, wake-word runtime, TTS; capabilities voice_*.
9. Face: 01 LOCAL (MISSION, ENGINE PULSE with EKG heartbeat, THINKING/EXECUTION, LIVE METRICS, APPROVAL, MEMORY SUBSTRATE) and 02 CLOUD.

## 3. Live state measured this pass (2026-12-18 ~13:25 CST)
- Daemon health 200 (pid 19292); engine phase READY (pid 20416); VRAM 3753 MiB of 6144 MiB used; RAM free 4.64 GB.
- Worker Mesh: MODEL lease 62d8958b-469c-4f8c-88c2-8d549fbfa85e, project pc-manager, ACTIVE, expires 21:01Z (15:01 CST) — held for the operator to use the app.
- Qwen4 download: shard 1 COMPLETE 17,214,963,808 bytes (matches expected); shard 2 at 10,099,994,624 of 11,520,258,240 (~88%); curl pid 18044 still running. Expected sha256 recorded in evidence/qwen4-download-expected-20261218.json (shard1 baf836c6..., shard2 419b9385...).
- Cloud slots: minimax, nvidia, amd-token-plan enabled (credential present, egress DECLARED), amd-token-plan2 off (no key).
- Tests: last recorded full suite (D89) 1,547 tests / 1,473 pass / 68 fail / 6 skipped; not re-run in this audit. Known failure classes: 28 old-face UI contract tests (12 panel-source-honesty, 12 desktop-offline-honesty, 4 missing removed modules), 9 RED serving-slice tests paused uncommitted.

## 4. Feature comparison — MiniMax Code vs Cipher Platform
(MCode = MiniMax Code desktop; facts from its config, tool surface and this session; Cipher from source/records. Where a Cipher item is uncertain it is marked 'needs verify'.)

| Area | MiniMax Code | Cipher Platform | Verdict |
|---|---|---|---|
| App shell | Electron desktop app (MiniMax Code.exe), sidebar projects/chats, pinned, panels | Node daemon + local face; NEW CipherDesktop WinForms+WebView2 app today (own window/icon, single instance) | Cipher has real app now; no installer/self-contained publish yet — gap |
| Models | Hosted providers (MiniMax M4/M3.1-Flash, DeepSeek-Flash-1214, Kimi k3.1-pro...), model picker, thinking effort levels, context window options 512k/1M | Local resident Gemma-4 E4B on own Vulkan engine; cloud slots minimax/nvidia/amd via delegation; roster/qualification/dossier | Cipher edge: local sovereign engine; MCode edge: model breadth, effort/window options UI |
| Chat rendering | Rich markdown, thinking blocks, tool cards, token stats (TTFT, tok/s, cache hit) | Streaming face, thinking toggle, EKG pulse, live metrics; transcript renders raw LaTeX (gap, from UI pass note) | MCode ahead |
| Attachments/images | images/PDF in messages | text only (images not accepted) | gap — Delegation Mode 'images' pending |
| Tools | bash, run_code (PTC), read/write/edit/grep/glob, web search/fetch, browser, computer-use GUI, canvas, skills tools, etc. | ~170 capabilities (device, fs, terminal/build/test, git, browser, godot, adb, discord, voice/vision/camera/desktop, worker mesh, delegate_*, plugin_*, cloud_ask...) with authority classes + ledger | Cipher edge: authority/approval ledger; MCode edge: PTC, GUI computer-use, web search |
| Subagents | task subagents (explore/worker/verifier + custom), concurrency limit, background tasks + notifications | delegation broker (claw-loop, dsh/opencode adapters, local helper), seats, cloud_ask/D1 | gap: parallel subagents (D3) and background tasks; Cipher edge: per-ask cloud model picker |
| Context/compaction | automatic compaction with summary model | two-stage loss-aware compaction, cold-prompt count/calibration, manual compact, affordances; semantic compaction NOT accepted (D86/D87) | gap: semantic compaction; parity on accounting |
| Memory | memory v2 (summary + notes, recall, proactive capture/consolidation with MiniMax models), AGENTS.md | JSONL memory layers + helix + memory_retrieve (415 records) | gap: proactive capture/consolidation; Cipher edge: local, inspectable |
| Skills/plugins | huge skill catalog, plugin marketplace, Mini Apps, MCP servers, extensions, hooks | src/harness/skills.mjs, plugins manager capabilities (plugin_list/presets/install/scaffold/execute/trust) | MCode far ahead on ecosystem |
| Scheduling/IM | cron tasks, IM bots (Feishu/Telegram/WeChat), Remote Control, sendIMMsg | tasks/calendar ledger; no cron/IM bridge seen (needs verify) | gap |
| Voice | voice input (Listening...), TTS | LIVE voice stack (wake word, TTS, push-to-talk) phase 9 | parity partial |
| Sessions | projects, pinned, rename/fork, session dispatch/wait, sidebar manage | chat-session.jsonl continuity, affordances (steer/queue/side chat/compact/fork) D67 PARTIAL | gap: session management UI/APIs |
| Approvals/permissions | permission modes, ask_user panels, wrap-up cards, hooks | authority classes/grants, pending ledger, /api/pending decide/execute, delegation question modal | Cipher edge: durable ledger/classes; gap: permission-mode UI, hooks |
| Evidence/honesty | tokens/cost display | evidence sha, model identity, longitudinal observations, honest NOT_MEASURED states | Cipher edge |
| Cloud | hosted chat, subscriptions | 4 gated slots (enabled/credential/ceiling/discovery), transport meter redaction, provider identity, cloud_ask | Cipher more governed; MCode broader use |

## 5. What Cipher does better (my read)
- Local-first sovereignty: own Covert Engine (llama.cpp Vulkan) running the resident model; chat works with no cloud; deterministic core (machine mgmt, memory, docs, tasks) works without any model (README principles).
- Governance and honesty: authority classes 0/1/2, standing grants, durable pending ledger, evidence receipts capped by sha256, measured model identity, honest NOT_MEASURED/NOT_REPORTED states, refusals named.
- Delegation Mode: cloud advisor reviews whole conversation; cloud_ask lets the local model ask a cloud model the operator picks from all 55 discovered models (DeepSeek-Flash-1214 recommended).
- Model qualification discipline: roster/dossier/role gates/qualification scopes; unmeasured models never served silently.
- Crew coordination: Worker Mesh assignments, resource leases (MODEL/HEAVY) and take-down discipline.
- Zero-dependency core (pure Node ESM built-ins) and its own Windows desktop app.

## 6. Where MiniMax Code is ahead (gaps to close)
1. Chat UX: markdown/LaTeX rendering, attachments/images, model picker with thinking effort + context window options, token/TTFT/cache telemetry.
2. Context compaction maturity: semantic summarising compaction not accepted in Cipher.
3. Subagents & background work: parallel subagents, background tasks with notifications, session dispatch to other conversations.
4. Ecosystem: skills catalog (hundreds), plugins marketplace, MCP servers, Mini Apps, canvas, extensions, hooks.
5. Scheduling & bridges: cron/scheduled tasks, IM bots, Remote Control.
6. Computer-use GUI automation (computer_* tools) — Cipher has desktop/vision capabilities, parity needs verify.
7. Packaging: CipherDesktop needs installer or self-contained publish; daemon-down bootstrap path untested; old Edge shortcuts remain.

## 7. Open defects / risks (from the record)
- Full suite has 68 known failures (old-face contracts, etc.) — not green; last full run D89-era.
- 9 RED serving-slice tests paused (4 uncommitted test files; production unchanged).
- Image input unsupported; D2 HANDOFF / D3 PARALLEL not built.
- CipherDesktop: daemon-down bootstrap untested; framework-dependent (.NET 10 runtime needed); no installer.
- C:/Users/Grey_/.nuget/packages is a dangling junction (NuGet restore fails; build used NUGET_PACKAGES workaround) — PARKING_LOT.
- Operator-intent routes missing requireOperator (authority grant, pending decide) — PARKING_LOT.
- Cipher-Watchdog scheduled task Disabled (daemon needs manual start after reboot).
- Cloud cost NOT_REPORTED (no rate table). Qwen4 needs llama.cpp >= b12969 (qwen4exp) — engine bridge not started.

## 8. Questions for nomad
Q1. Priority order for closing gaps after the audit: (a) chat rendering + images, (b) semantic compaction, (c) subagents/parallel + background tasks, (d) skills/plugins/MCP ecosystem, (e) scheduling/IM?
Q2. Repoint the old Edge Cipher.lnk shortcuts (Desktop + Start Menu) to the new Cipher Desktop app, or keep both?
Q3. Should Cipher load MiniMax Code's skill library (C:/MiniMaxData/skills) or keep its own?

## 9. Suggested next step
Finish the Qwen4 download verification (sizes + sha256 -> receipt) and start the qwen4exp engine bridge; in parallel pick one UX gap from Q1 as the next build lane.

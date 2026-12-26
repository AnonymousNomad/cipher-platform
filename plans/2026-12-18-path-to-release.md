# Cipher Platform — the path to release-ready, verify and harden, and final finish

**Written 2026-12-18 for the owner; corrected the same day after the cutover / lineup / content-grep checks and his two answers. Planning record only — phase start stays with the owner.**

Question it answers: *how many phases are left before Cipher Platform can be called release-ready and production-ready, what is each one, and what must be true to leave it?*

**Owner decisions recorded 2026-12-18:** r7 stays the serving engine at release; the own-runtime cutover continues afterwards (D01). Qwen4-35B-A3B is wanted usable as soon as we can — not a release gate, brought up early (re-verify / re-fetch shard 1, start the qwen4exp bridge, measure placement). New scope addition: **CIRA** (Cipher's In-House Resident Assistant), an operations-manager assistant above Cipher — Phase R10, design study in research/CIRA_OPERATIONS_ASSISTANT_DESIGN_20261218.md. No timeline; a MiniMax contest entry by the 23rd would be nice, not a gate — nothing is compressed for it.

---

## 0. The state this map starts from (evidence, not memory)

**Built and live-verified**
- CipherDesktop Windows app (WinForms + WebView2, own window/icon, single instance, health-check, starts daemon if down) built and launched (D122). Shortcuts repointed. Daemon-down bootstrap NOT TESTED. No installer.
- Computer Use (D123): 14 computer_* capability keys (5 read, 9 action); plugin computer-use installed in E:/CipherHome/plugins, operator-TRUSTED + enabled, sandboxed execute ok (14 caps); neon hot-pink four-edge pulse overlay + "Cipher is using your computer" banner visually accepted. Live daemon path NOT TESTED (engine down).
- Cloud (D118–D121): minimax / nvidia / amd-token-plan enabled with migrated USER-scope keys and 200,000-token ceilings; discovery 11 / 33 / 11 models; 3/3 live missions REAL_MODEL_RESULT; Delegation Mode D1 hosted reviewer live-verified; cloud_ask live-verified with the 55-model picker (recommended minimax|DeepSeek-Flash); D1 ASK on in the launcher. Cost NOT_REPORTED.
- Face: approved v6 two-tab face (01 LOCAL / 02 CLOUD — exactly two tabs, settled), owner-accepted D61; composer / scroll / root URL / PLACEMENT fixes 2026-12-18; APPROVAL card decision strings fixed; CLOUD DELEGATION REQUEST modal live.
- L3 longitudinal evidence closed on a real E4B/r7 mission (D116); real r7 coding battery staged MEASURED/PENDING, not qualified (D117).
- Engine: certified r7 (llama.cpp Vulkan b11946) serves resident gemma-4-E4B, dossier-bound D91 revision. Owner decision: r7 is the release engine; the own Rust runtime cutover (D01, seven-condition benchmark D07 — still PROPOSED and unmet; own-runtime entry gates NOT met: CUDA pin re-verification, P4_TOKEN_IDENTITY_BLOCKED) continues after release.
- Tests: last FULL suite 2026-12-15 = 1,567 tests / 1,493 pass / 68 known failures / 6 skipped, zero delta against the D103 baseline. D118–D123 ran targeted suites only; the full suite has not been re-run since.

**Known unfinished / open defects**
- Serving slice paused: 4 uncommitted files (tests/dossier-qualification.test.mjs, tests/cloud-dossier-roles.test.mjs, tests/serving-model-evidence.test.mjs, tests/fixtures/qualification.mjs), 9 RED tests by design, production code unchanged (D117 next step).
- 68 known failures (old-face contracts + classified baseline); 9 RED serving-slice tests separate.
- Subagents, background tasks, session dispatch: NOT BUILT (owner's stated #1 gap). Delegation broker / local helper / adapters exist.
- Delegation Mode D2 HANDOFF and D3 PARALLEL: NOT BUILT. D1 reviews not yet observed in a live resident turn. Cloud cost NOT_REPORTED.
- Chat: markdown/LaTeX raw in transcript; images not accepted; no model/effort/context-window picker; no session management (projects/pinned/rename/fork/archive/search in the face).
- Context: semantic summarising compaction NOT accepted (D86/D87 unresolved); output-ceiling defect; carried harness-core items (second approval transport, real tool side effect, >256 KiB archive, final-call trim evidence).
- Model lineup (D100/D107/D108): three certified roster tiers on record (cipher E4B, cipher-forge Qwen3.5-4B, cipher-omni LFM3-Omni-2B, each with a 4/4 battery); only E4B has measured serving (D91), zero role qualifications exist; cipher-forge absent from disk; HauhauCS GPU placement failed 0xC0000409 (D108) then a hybrid-10 baseline measured without promotion; revised lineup (HauhauCS no-download baseline, DeepSeek-Coder-V2-Lite bridge, licence-cleared challengers) accepted as a recommendation only; r7 role battery PENDING (D117); Qwen4-35B-A3B both shards on disk but shard 1 SHA-256 MISMATCH, qwen4exp bridge (llama.cpp >= b12969) not started — owner wants it usable as soon as possible.
- Ecosystem: plugin manager + 5 installed plugins (computer-use, covert-bridge, env-inspector, git-review, markdown-preview); skills harness exists (harness/skills.mjs); MCP: 0 matches for "mcp" in src (content grep) — NO MCP mounting; hooks: matches are internal seams only (async_hooks, onApprovalRequired seam, test-only CIPHER_GOAL_ATTEMPT_HOOK) — NO plugin/extension event-hook surface; no plugin UI in the face.
- Memory/identity: unreceipted persona write; model-swap-identity fails 3/5 (cipher-forge not on disk); proactive capture/consolidation not built.
- LIVE voice: audio-file turn measured; wake runtime installed + measured on files; microphone not listening (no continuous capture loop); visible LIVE control unproven.
- Environment/security: sandbox inherited host-environment leak open; sandboxed build end-to-end not proven; operator-intent routes (/api/authority/grant, /api/pending/decide and peers) lack requireOperator; no installer/self-contained publish; scheduled task Cipher-Watchdog disabled.

---

## 1. What "release-ready" and "production-ready" mean here

**Release-ready (the build is complete)**
1. Every phase below is built, wired into the live daemon path, and demonstrated end to end with receipts — not unit-tested only.
2. Every original phase exit gate is MET with fresh evidence, or a named gap is accepted by the owner in writing. (Engine cutover D07 is settled: r7 at release, cutover after — not a release gate.)
3. One installable artifact: CipherDesktop + daemon + engine + first-run home bootstrap; clean install keyed to the artifact hash; daemon-down double-click works.
4. Full suite at zero unexplained failures — every known failure fixed or retired with a recorded reason.
5. No operator-intent route reachable without operator auth; no key value in any output; sandbox boundary proven or the leak closed and recorded.
6. The honest record is current (RECORD.md, decision log, known-failure ledger, licence/provenance).

**Production-ready (hardened)**
- Stability and recovery: restart / crash recovery, long-run soak, resource ceilings measured on the 6 GB card (VRAM, RAM), context-window policy.
- Independent review passed on security (auth, containment, egress, plugin sandbox, key handling) and on the release candidate build.
- Backup / restore / export of CipherHome; upgrade and rollback path; clean-install rehearsal on the release candidate; known-failure ledger signed; release notes.
- Owner acceptance recorded separately from the test results.

---

## 2. Stage I — Build to release-ready: 11 phases (R1–R11)

| # | phase | delivers | exit gate | state now |
|---|---|---|---|---|
| R1 | **Subagents & background agents** (owner priority #1) | task children with roles (explore read-only / worker bounded / verifier read-only verdict), own context, scoped tools; background task ids, status/output, completion notification; concurrency limit; parallel children on disjoint scopes; session dispatch (send/wait/stop another conversation); per-child receipts; face cards + stop | a live mission starts >= 2 background subagents concurrently on disjoint scopes, they report back with receipts, a verifier returns a verdict on a produced artefact, parent continues unblocked; stop leaves no orphan | NOT BUILT (delegation broker/adapters exist) |
| R2 | **Cloud delegation completion** | D2 HANDOFF (cloud delegate returns bounded artefact/patch; local apply under the write path with checkpoint, approval, journal step); D3 PARALLEL (both sides work the same project from a named checkpoint; cross-delegate path claim refuses a second writer naming the owner; merge point; checkpoint refusal on failure); D1 review observed in a live resident turn; cost rate table so cost is reported, not NOT_REPORTED | D2 unit completes and is applied under approval with receipt; D3 second-writer refused + merge authored on a test project; a real call reports cost; D1 observed in a live turn | D1 ASK + cloud_ask live; D2/D3 not built; cost NOT_REPORTED |
| R3 | **Chat, sessions & model surface** | markdown + LaTeX rendering in transcript; image attachments in chat (model vision where available, honest refusal otherwise); face model picker: model, thinking effort, context window options; token / TTFT / tok-per-s / cache-hit telemetry in the transcript; session management: projects, pinned, rename, fork, archive, search | rendered transcript owner-accepted by eye; image turn produces a real answer or a named refusal; picker reaches the daemon route; telemetry equals measured fields | streaming face exists; raw LaTeX; text-only; no sessions |
| R4 | **Context engine & harness completion** | serving gate: the 9 RED contracts green (measured-revision selection with exact artifact + placement-aware environment identity; refuses hypothesis / unmeasured / PENDING; permission keyed on (artifact_profile_id, env_key, battery_digest); read path serves measured values; cloud identity binding); harness core carries: second approval transport, a real tool side effect through the approval path, >256 KiB archive + final-call trim evidence; semantic compaction with cold-count evidence; output-ceiling defect | 9 contracts green; interrupted mission resumes with zero lost receipts incl. new transport; tampered dossier refused; only ACCEPTED measured revision selected; compaction measured before/after | L3 closed; serving slice paused RED; semantic compaction not accepted |
| R5 | **Ecosystem: skills, plugins, extensions, MCP, hooks** | skills catalog, read path, authoring in the open Agent Skills format + provenance/review + decision on importing the owner's skill library; plugin management UI in the face (list/presets/install/trust/execute) incl. computer-use + live computer-use demonstration through the daemon; plugin-contributed panels/cards + event hooks (pre/post tool, session); MCP tool mounting with honest health state; commands | operator installs, trusts and executes a plugin from the face; model invokes an MCP tool through the registry with health; an authored skill loads and is used; a hook fires with receipt; computer-use live run through daemon | plugin manager + 5 plugins; skills.mjs; NO MCP (content grep 0), NO hook/extension surface (internal seams only); computer-use live path untested |
| R6 | **Memory, identity & continuity** | receipted identity writer (replace unreceipted persona write); live identity switch; model-swap identity fix (cipher-forge on disk); memory layers declared as context sources with scope/grant/expiry/observability; proactive capture/consolidation with honest states | identity change is a versioned receipted event; two different models hold one continuous identity across a switch in a transcript; recall carries provenance | layers + helix + 415 records; carried items open |
| R7 | **LIVE voice** | continuous microphone capture loop feeding the measured wake detector (human wake); visible LIVE control on the accepted face; push-to-talk; adaptive utterance + all-protocol egress proof; stage timings recorded; TTS; honest refusal when a stage cannot run | human wake starts a full spoken turn end-to-end through the live face, zero external connections except declared, stage timings in receipt, face control owner-accepted | audio file measured; wake on files; mic not listening; control unproven |
| R8 | **Environment, security & packaging** | sandbox: close inherited host-environment leak or disclose with owner decision; sandbox-on-by-default policy; sandboxed build end-to-end; containment evidence; egress re-proof; security: requireOperator on operator-intent routes (/api/authority/grant, /api/pending/decide + peers), guest least privilege, secrets-redaction audit; packaging: CipherDesktop installer or self-contained publish, daemon + engine + first-run home bootstrap from the artifact, daemon-down startup proven, startup/scheduled-task policy, clean install keyed to artifact hash | clean machine install from artifact boots daemon, engine READY, face renders; daemon-down double-click works; no operator-intent route accepts a non-operator; sandboxed action provably has no outside effect; clean-install evidence keyed to hash | hash-keyed tree clean-install measured (no model turn); no installer; leak carried |
| R9 | **Model lineup & role qualification** | complete the owner's revised lineup (D100/D107/D108): roster tiers on disk (cipher-forge Qwen3.5-4B, cipher-omni LFM3-Omni-2B); HauhauCS baseline; DeepSeek-Coder-V2-Lite bridge; licence-cleared challengers as approved; executable role qualification on the real r7 battery (D117 PENDING -> qualified or honestly NOT_QUALIFIED); licence clearance per candidate; Qwen4 bring-up moved early (re-verify/re-fetch shard 1, qwen4exp bridge, placement measure); model-swap identity | every roster model the release claims is on disk, measured, status stated; role qualification achieved or honestly recorded; lineup decision recorded; no unmeasured model served silently | only E4B measured-served (D91); zero role qualifications; cipher-forge absent; HauhauCS baseline partial (D108); D117 PENDING; Qwen4 shard 1 mismatch |
| R10 | **CIRA — operations assistant** (owner addition; design first) | the assistant that sits above Cipher platform on its **own separate harness** (owner directive 2026-12-18: own loop/service, own memory, own routines/wake loop, own auto-review Gate, own skill library, own model slot - not the main harness, not a third tab): Bunny-style collaboration steward / operations manager on its own surface above the CipherDesktop shell; ideas folded in from Meta Muse (Sentinel separate permission agent, credential-by-reference, persistent shared computer + human takeover, controllable memory) and xAI Grok Bot (primary + specialist bots, per-bot memory/work log, skills + routines, Auto Review, proactive check-ins) - research/CIRA_INSPIRATION_MUSE_GROKBOT_20261218.md; matter records + brief + ledger; dispatches background task sessions, follows up, verifies, reports with receipts; asks the operator through the pending panel; operator-switchable model slot (any local model or any cloud model on the configured endpoints - model bake-off test decides the best CIRA model; Qwen4 via the NVIDIA cloud endpoint likely default unless a local model proves the full workflow); LAST item: CIRA own bot in the operator Discord server (in-house gatekeeper people can message and test); identity versioned and receipted; wake/event loop (task completion, pending raised, engine/lease state) | CIRA takes a goal, creates a matter, dispatches >= 2 background tasks in a registered project, follows and verifies them with an independent verifier, reports deliverables with receipts, asks the operator when consent is needed, survives a daemon restart, never exceeds authority; identity receipted | design study written (research/CIRA_OPERATIONS_ASSISTANT_DESIGN_20261218.md); NOT BUILT; depends on R1 |
| R11 | **Harness–model fit & amplification** (owner requirement 2026-12-18; RESEARCH FIRST) | research every model the harness serves — all local models on disk and all 55 cloud models on the configured endpoints (minimax 11, nvidia 33, amd-token-plan 11); per-model strengths/weaknesses measured on our own battery (not vendor tables); harness fit per model (protocol adapters, structural patches, repair, projection tuning) with measured before/after; weakness levelling; local + cloud closed-loop design for coding, assistant work, game dev, asset creation, 3D modelling; feeds R9, R10 model bake-off, R2 delegation. Scope: research/HARNESS_MODEL_FIT_RESEARCH_20261218.md | inventory complete; per-model harness-fit profiles + before/after battery evidence; adapter/patch plan per model family; closed-loop design; a measured verdict on whether the harness helps or hinders | scope written; research NOT STARTED |

---

## 3. Stage II — Verify and harden: 2 phases (V1–V2)

| # | phase | work | exit gate |
|---|---|---|---|
| V1 | **Verification campaign** | full suite green: every one of the 68 known failures fixed or retired with a recorded reason; the 9 serving-slice contracts become production tests; new suites included; end-to-end acceptance from the installed artifact (client -> harness -> model server or cloud -> streaming -> evidence -> longitudinal observation -> client); every original exit gate re-run with fresh evidence; visual acceptance of changed surfaces; independent read-only verifier review per phase change | green report + acceptance evidence files, nothing accepted on a green gate alone |
| V2 | **Hardening & release candidate** | security review (auth, containment, egress, plugin sandbox, key handling); resource ceilings + soak + restart/crash recovery on the 6 GB card; backup/restore/export of CipherHome; upgrade and rollback path; release candidate build keyed by hash; clean-install rehearsal on the candidate; known-failure ledger; release notes; licence/provenance gate (model licences, code licence, what may be redistributed) | every hardening item evidenced; ledger signed; the candidate is the artifact F1 installs |

---

## 4. Stage III — Final finish: 1 phase (F1)

| # | phase | work | exit gate |
|---|---|---|---|
| F1 | **Owner acceptance & release** | operator runs a real work session on the release candidate (including a game-related task), recorded separately from tests; final RECORD.md (DONE-WHEN, what is and is not proven); showcase video + submission package; archive the plan; mark Cipher Platform finished | owner sign-off recorded separately; release tagged; nothing left running |

---

## 5. The count

**14 phases left for Cipher Platform: 11 build (R1–R11) -> 2 verify/harden (V1–V2) -> 1 final finish (F1).**

**Near-term priority outside the gates (owner):** bring Qwen4-35B-A3B to usable — diagnose/re-fetch shard 1 (SHA-256 mismatch), start the qwen4exp bridge (llama.cpp >= b12969), measure placement; it feeds R9 and CIRA's preferred model.

**Settled scope (owner 2026-12-18):** r7 is the release engine; own-runtime cutover (D07) runs after release — not a phase in this count.

What could move the count
- If the owner accepts a named gap instead of building it (for example the sandbox environment leak disclosed rather than closed), a phase shrinks but does not disappear.
- If the owner pulls parity extras into v1 (cron/scheduled tasks, IM bridges, Remote Control, Mini Apps, marketplace publishing), that adds a phase; the map leaves them as post-release backlog unless he says otherwise.
- If the owner later requires the own-runtime cutover before release, that adds one engine phase (D07's seven conditions; entry gates unmet today).

---

## 6. After Cipher is finished: Covert Coder (separate product, NOT a Cipher phase)

Covert Coder (E:/aide-sovereign-workbench, remote covert-coder.git) stays a separate product and is never merged with Cipher Platform — separate repository, separate plan, separate record. As a **companion app** it is a client of Cipher Platform: it uses Cipher's local server, engines, harness, memory, skills and computer-use as its AI backend over Cipher's local API, exactly the way CipherDesktop is a client of the daemon. Its redesign gets its own research -> skills -> phases when Cipher is finished, against its own repo state. One contract (Cipher's local API), two products, two releases.

---

*This document is a proposal for the owner's read and is updated as decisions land. Phase approval, one at a time, stays with him.*

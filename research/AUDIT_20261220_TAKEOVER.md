# CIPHER PLATFORM - FULL AUDIT (takeover, 2026-12-20)

**Author:** MCode (operations). **Method:** Developer's Way SOP, read-first, verify-before-claim.
**Sources read this session:** AGENT_NOTES.md (all 1,687 lines), DECISION_LOG.md index D04-D166,
CIPHER_MASTER_GOAL_20261208.md (all 349 lines), MODEL_QUALIFICATION_TRACKER.md, E:\pc-manager repo
(layout, package.json, git history, wiring), evidence index location, scheduled tasks, live state.
Every claim below carries its evidence label. Nothing was changed in the product during this audit
except one owner-approved commit (3e94012, recorded in D166).

---

## 1. What this project is

Cipher Platform is Nomad's own equivalent of MiniMax Code: a sovereign, local-first AI operations
platform running his own models. It ships INSIDE Nomad OS (a complete OS inspired by Parrot OS and
Hack The Box); E:\pc-manager is the engine room. It is a SEPARATE product from Covert Coder and the
two are never merged. Design influence from MiniMax Code (open source, GitHub) is acknowledged and
used as the comparison reference (D157 gap comparison exists; research/PLATFORM_RESEARCH_ROUND14
studied its affordances). Owner: Nomad. Everything is his except the open-source models inside it.

**The face (settled):** the approved v6 instrument design - two tabs only (01 LOCAL / 02 CLOUD),
talk/plan/build as composer modes, Parrot terminal skin over the conversation only, verdicts never
confidence, approval cards compose cumulative consequence with a receipt. Law: EDIT THE SOURCE,
never rebuild from a picture (the 17-51 drift failures vs v6's 2.46-4.17 prove the rule).

## 2. The record system (how this project remembers)

- **AGENT_NOTES.md** (E:\cipher-platform, 1,687 lines) - read first every turn. Directives, research
  index, findings that must not be re-derived, hard operating rules R1-R9, evidence labels.
- **decisions/DECISION_LOG.md** (~2,270 lines, D04 through D166) - every decision with who made it
  and the evidence that forced it. Contiguous, verified D149-D160 present, D161-D166 added tonight.
- **MODEL_QUALIFICATION_TRACKER.md** - living doc; the six-gate qualification regime; current roster.
- **inventory-20261206\EVIDENCE_INDEX.md** - in the NOTES workspace (verified present; NOT under
  E:\cipher-platform - the project-instructions path resolves there).
- **Evidence labels:** RESEARCHED / WRITTEN / IMPLEMENTED / TESTED / VERIFIED / OWNER-ACCEPTED /
  BLOCKED + NOT VERIFIED / NOT_TESTED / PRELIMINARY / MEASURED. A green gate is never visual
  acceptance; no claim stronger than its evidence.
- **research/** - 15+ platform research rounds, q01-q15 answered questions, lineup records. The
  must-not-re-derive findings (39 numbered) are indexed in AGENT_NOTES.

## 3. Architecture map (how it is wired)

**Product repo:** E:\pc-manager. Zero-dependency ESM package (node >= 20). 243 src files across 24
directories; 241 test files; scripts: start / status / test. Git: HEAD 3e94012 on
feature/plum-circuit-r5-hands; history 5032c64 -> c79b5f1 -> 9e42197 (D103) -> 3e94012; the
556ca38 "remove the UI face and rebuild" baseline sits under all of it (root cause of the largest
test-failure family, see section 5). 90 uncommitted paths (Phase C slicing pending owner).

**Daemon:** src/main.mjs boots model selection (boot-selection -> swap.applyPersistedSelection),
home/identity/memory/journal/evidence, then server.mjs (port 8741, token auth session-v1) and the
engine provider supervisor. Route families observed in server.mjs: status/thinking/operating-profile,
commission (start/refresh/briefing), projects/initiative/seats, delegation (local/cloud/cancel/
continuity), assessment, chat, engine, pending approvals, harness seam, cloud, desktop faces.
src/resident.mjs is the large live brain file (~2,300+ lines; thinking override at :1654, output
ceiling :2300, failure mapping :2494, MAX_RESULT_CHARS 4000 at :606).

**Engine:** E:\covert-engine-r7\covert-engine.exe - the OWNER'S OWN engine (in-process llama.cpp
b11946 backend, port 8788). Backend is NOT a research subject (owner directive; Unsloth out).
CERTIFICATION.json pins build covert-engine-inprocess-b11946-gemma4-r7-20261117. Resident model:
Gemma-4 E4B Ultra Uncensored Heretic Q4_K_M (R5 pin). A b12969-vulkan candidate DLL set is on disk
at E:\llama-bench (FFI smoke-proven, D163) - cutover is an owner decision.

**Models:** E:\models. Roster (tracker): cipher = E4B (RESIDENT, D91 serving accepted, role
qualification count 0); cipher-forge = Qwen3.5-4B (ARTIFACT MISSING - owner decided 2026-12-20 NOT
to re-download; tier stays MODEL_FILE_MISSING by decision); cipher-omni = LFM3-Omni-2B (CERTIFIED
4/4). Qwen4-35B-A3B UD-IQ3_XXS: both shards SHA-256 MATCH publisher (D161), OWNER-ELEVATED, needs
engine >= b12969 (qwen4exp arch, verified from GGUF header); live load needs 26.76 GB - impossible
on 16 GB single-channel RAM.

**Harness:** src/harness/ - six registries with validators, kernel with approvals bound to
pending_id + tool_id + args_sha256, context contract (grants/revocation/UNKNOWN), raw evidence
(requested + actual model), replay with zero model calls, egress guard, scoped write path, mission
journal, identity chain, subagents + subagent-runner (activity trail, grounding + quote repairs,
verdict parsing), fit-battery (B0-B11 tasks, A0/A1 arms), delegation mode (D1/ASK cloud reviewer),
dossier read path (src/harness/dossier.mjs: NOT_MEASURED / REFUSED / MEASURED, roleAssignments,
describeServingModel, 5 s serving cache).

**Dossier substrate:** Rust covert-dossier (E:/covert-engine/target/debug/covert-dossier.exe) owns
verification - revision ids recomputed from canonical payload, parent chain, acceptance receipts.
The JS read path asks the substrate and treats any failure as refusal. Test fixture
tests/fixtures/qualification.mjs builds REAL stores through the substrate CLI (build -> battery init
-> stamp -> ingest -> accept).

**Cloud:** src/cloud/ - providers.mjs declares slots (NVIDIA, AMD Token Lab, MiniMax partner + one
more), each OFF by default, credential presence never a value (CIPHER_CLOUD_* names only). Three
endpoints configured and reachability-verified (D11; NVIDIA answers without a key). MiniMax stays on
the OpenAI-compatible surface (reasoning_content). Delegation mode routes reviews to the cloud tier
so the local cache is never evicted (D68/D119-D121, LIVE-VERIFIED).

**Voice/sensors:** src/capabilities/audio.mjs (push-to-talk, whisper.cpp, OFF by default),
voice.mjs (Piper primary TTS, SAPI fallback), src/voice/loop.mjs (always-ready state machine,
operator-action-only enable), wake-listener.mjs (HEY_CIPHER keyword spotter, measured live). The
sensor bus (src/workstation/) is the AUTHORITY system for microphone, camera, screen, desktop
mutation, ADB, browser (D28).

**UI/shells:** src/ui/desktop/ (index.html + cloud.html, the v6 face, command-centre.js, app.js);
desktop-app/ = WinForms + WebView2 native shell (D122, built and launched, daemon-down bootstrap
NOT TESTED); android/companion exists.

**Operations:** scripts/cipher-service.cmd - idempotent detached launcher (duplicate protection,
own PID file, CIPHER_PRODUCTION=1 fail-closed actor identity, DELEGATION_MODE=ASK -> nvidia slot,
RESIDENT_PROVIDER=covert, mission root C:/CipherMissions with 1 GB min-free admission). Scheduled
tasks measured 2026-12-20: Cipher (Ready), Cipher-Discord-Gateway-Watchdog (Ready), Cipher-MountVHD
(Ready), **Cipher-Watchdog (DISABLED)** - the launcher comments describe the 5-minute watchdog as
the crash-recovery route; it is currently off. FINDING for the owner, not changed.

**Home:** E:\CipherHome (state, http-auth operator token, pending.jsonl approval ledger, dossier
store, cloud receipts). Never touched beyond product runtime writes.

## 4. What is implemented and proven (phase status vs the master goal)

| Phase | State (evidence) |
|---|---|
| 1 Baseline | DONE - planning corpus committed; evidence ledger open (5032c64 et al.) |
| 2 Model server | DONE-ish - r7 serving, killed-client receipts proven, warm-slot loss reported; reuse measured in-platform, never from r7's count |
| 3 Harness Sync | PARTIAL - THE BLOCKER. Dossier substrate + read path exist; serving gate has 9 red contracts (section 5); role batteries staged MEASURED/PENDING (D117); L3 longitudinal closed (D114-116) |
| 4 Harness core | EXTENDED - compaction (calibrated, D77/78), thinking-inclusive output ceiling, cold exact-count gate (D89), manual Compact (D86), Steer/Queue/SideChat/Fork (D85), DELEGATION MODE (D118-121 cloud reviewer LIVE-VERIFIED) |
| 5 Memory/identity/skills | EXISTS - memory/identity/journal/helix adapter; "one identity across a model switch in a transcript" not separately closed as its own gate |
| 6 Cloud | EXISTS + measured - 3 endpoints, name-only keys (D69/71), same-schema evidence work measured in R11 cloud samples (D145/149); slot enablement is owner's |
| 7 Client | DONE - v6 face built from source, owner-accepted (D61), per-region drift measured, composer chat path fixed 2026-12-11, LIVE card left rail (D73) |
| 8 Environment | PARTIAL - AppContainer sandbox (D39-48), egress: TCP/UDP NO-CALL VERIFIED via Security 5156 audited run (D94); other protocols NOT VERIFIED; adaptive route NOT VERIFIED (owner declined renewal, D92) |
| 9 LIVE voice | PARTIAL - wake runtime measured (D72), listener live + spoken turn measured (D76, 2026-12-12), PTT default, mic OFF until LIVE; human-voice wake NOT measured |
| 10 Integration | DONE-ish - clean install 6/6 hash-keyed (D53), installed-artifact model turn VERIFIED (D93, 20/20); self-contained evidence bundle NOT PROVEN (5 source refs / 0 archive refs) |
| R1 subagents | CLOSED with corrections (D127-131): neutral verifier + FAILED negative control, RUNNING-stop drain proven (106 s), guard live |
| R11 harness-model fit | GATE NOT MET - measured: A1 8/9 vs A0 5/9 on the 9-task battery (D146/150/151); grounding + quote repairs demonstrated live (D140/142); per-model profiles written (D152); B5 ANSWER_NOT_PRODUCED retry implemented, retry path NOT live-demonstrated (D148) |
| Computer Use | LIVE-VERIFIED end-to-end (D153-156: natural request -> approval -> real click -> purple cursor + pink edges, by eye); cloud CU under same Authority gate (D158); owner chose OWN implementation, cua-driver REJECTED (D159) |
| Qwen4 bring-up | ARTIFACT VERIFIED (D161, both shards SHA match); b12969 engine candidate FFI-smoke-proven (D163); live load BLOCKED by RAM (26.76 GB needed) |

**Full-suite baseline (D164, measured 2026-12-20):** 240 files, 1,705 tests - 1,625 pass, 79 fail,
1 skipped. This supersedes the D89-era "68 failures" figure everywhere.

## 5. What is broken (itemized, all 79 failures)

- **~59 tests - family (a):** old-UI-face contracts read sources removed by commit 556ca38
  (src/ui/app.js, deck.js, circuit/app.js, http-client.js, daily-operations.js, slash-commands.js,
  desktop/covert-panel.mjs, desktop/work.html, nextgen/pair.*, local-helper-routing.js). Verified
  ENOENT / ERR_MODULE_NOT_FOUND at module load. Direction is now DERIVABLE: the master goal doc pins
  the approved face as ui-proposal-v6 with TWO tabs, so the contracts encode a superseded shape -
  rewrite them against the approved face (or retire them). One owner direction call covers the
  family + the 2 constellation ENOENTs (same baseline commit).
- **9 tests - serving-gate product gap (THE phase-04 blocker, D117-ordered):**
  dossier-qualification 4 (stale-env and non-accepted-staging must fall back to 'static-hypothesis';
  accepted role must replace only its exact hypothesis with status/verification normalized),
  serving-model-evidence 3 (env-boundary reasons absent from describeServingModel:
  DOSSIER_DESCRIBES_A_DIFFERENT_ENVIRONMENT, SERVING_MODEL_ENVIRONMENT_NOT_OBSERVED, cache cannot
  cross environments), cloud-dossier-roles 2 (projectCloudStateWithDossier acceptance state).
  Contracts are RED by design; the read path in src/harness/dossier.mjs and src/cloud/projection.mjs
  is where the fix lands. This was the lane in progress when the goal paused.
- **10 tests - environment-shaped:** cloud-delegation-gate 1 (CIPHER_CLOUD_AMD_PLAN_KEY present in
  the suite shell; presence-only check confirmed); model-swap-identity 3 + r3n-model-binding 2
  (ONE missing artifact: E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf, Test-Path False;
  artifact-identity.mjs:140-146 fires MODEL_FILE_MISSING before cachedOnly/hashFile, masking the
  other paths) - owner decided 2026-12-20: NO download, stays red by decision;
  supervisor-ownership 4 (test-fixture spawn EFTYPE; fixture's own comments admit the install-shape
  probe "missed every real install shape" - fixture fix is a test item).
- **1 test - cloud-surface-contract:** rebuilt index.html lacks the third-tab "<i>03</i>CLOUD"
  markup the contract expects; the approved face has TWO tabs (D37: three client assertions
  superseded) - belongs to the family-(a) direction call.

**Other open items found during the audit:**
- Pending approval p_4978d812 (workspace_write E:/x.txt "hello", created 02:37 local, run_id null):
  NOT the owner's (he confirmed); provenance unproven - most likely a suite test driving the real
  pending endpoint with the daemon live. Record left untouched; decide-or-destroy is the owner's.
- Cipher-Watchdog scheduled task DISABLED (section 3) - documented recovery route inactive.
- Carried NOT VERIFIED claims: adaptive-route egress, human-voice wake accuracy, semantic Compact
  answer quality, self-contained evidence bundle, KV exposure, non-TCP/UDP egress, daemon-down
  bootstrap of the WinForms shell.

## 6. Owner-gated decisions (nothing below was decided by the agent)

1. Family-(a) direction: rewrite ~59 stale contracts against the approved two-tab face (derivable,
   needs his word because it is that many tests).
2. Serving-gate implementation resume (the goal is paused; the lane was mid-flight).
3. Engine cutover: Option A (in-place DLL upgrade + re-certification) vs Option B (isolated
   candidate instance - recommended); b12969 candidate ready on disk.
4. RAM purchase (gates HauhauCS re-measure and the 26.76 GB qwen4exp live load).
5. Phase C commit slicing of the remaining ~90 uncommitted paths.
6. _WORKSTATION_RECOVERY keep-vs-delete (36.47 GB).
7. Overlay persistence tuning; input-delivery focus primitive (D162 bridge item); scorer "REFUSED"
   naming.
8. qwen3.5-4b artifact: decided NO on 2026-12-20 (one Qwen only - the new Qwen4).
9. Cipher-Watchdog task: confirm whether disabled-by-intent.
10. M4 licence / commercial terms question (master goal "what I could not close"); wake-word
    licence commercial redistribution NOT CLEARED (D84).

## 7. MiniMax Code comparison (his stated reference)

Cipher's design borrowings are documented: conversation affordances (Steer/Queue/SideChat/Fork/
Compact - research round 14), the Advisor concept (became DELEGATION MODE), compaction design, the
terminal-as-exemplar reading order. D157 (2026-12-19) is the existing gap-by-gap comparison
re-derived from the live product. The github plugin is READY in this session for pulling the
open-source repo when a concrete comparison is needed. Computer Use precedent: MiniMax Code's CU is
a Rust native driver over MCP; the owner rejected adopting cua-driver and chose Cipher's own
implementation (D159) - that decision stands.

## 8. Proposed order of work (for the owner's word - audit only, nothing started)

1. **Serving-gate read path** (D117-ordered phase-04 blocker): 9 red contracts, spec fully pinned
   in D165, test-first, the read path already located (src/harness/dossier.mjs roleAssignments +
   describeServingModel; src/cloud/projection.mjs). Smallest lane that unblocks the master goal.
2. **Family-(a) contract rewrite** against the approved face (~59 + 2 constellation): one direction
   call, then mechanical.
3. **Test-fixture repairs:** supervisor spawn probe, cloud-delegation-gate clean-env case, and a
   decision on the stray pending approval.
4. **Watchdog task:** confirm intent; if it should run, that is a one-line owner action.
5. Then resume the master-goal phase order (R11 gate close, CIRA, Qwen4 bridge per his calls).

## 9. Live state at audit time (2026-12-20 ~09:10 local)

Daemon HEALTHY (8741, session-v1, build 9e42198+dirty), engine 1 process (pid 14404), E: 16.9 GB
free, C: 8.0 GB free, RAM 4.4 GB free. No commits beyond 3e94012. No product changes made during
this audit beyond the owner-approved commit recorded in D166.

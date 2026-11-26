# AGENT_NOTES - pc-manager (Cipher platform)

Persistence log for the Cipher platform (`E:\pc-manager`). Append-only.
Newest entries at the top of the RUNNING LOG. Timestamps `YYYY-MM-DD HH:MM`.
Actor identity recorded per entry. Companion record: the durable onboarding
packet at `E:\covert-engine-north-mini-code\records\CIPHER_PROJECT_INIT.md`.

> **START HERE:** `docs/CIPHER_MASTER_HANDOFF_20261126.md` is the consolidated
> index of the whole project - every component path, every law, every open item,
> the live evidence, and the boot recipe. Read it before touching anything.


## CURRENT STATUS (2026-11-19 18:10 local)

- **Branch:** `feature/plum-circuit-r5-hands`; integration branch
  `feat/nextgen-ui-integration` (owner-accepted design bundle staged, bec968e).
- **Commits this session (DeepSeek-V4.1-Flash seat in Z Code):**
  - `0930a79` feat(claw): Cipher Claw wired into the delegation lane (route layer,
    loop+adapter, broker dispatch/cancel via controller, implementation:false
    selector filter + regression pin, 23 law tests, measurement scripts, MiniMax
    handoff preserved)
  - `8ad30e8` feat(models): LFM3-Omni-2B Q4_K_M admitted (qualified)
  - `420b84d` feat(ui): CIPHER FIELD UNIT emblem assets wired into both surfaces
  - `9b544cd` feat(models): LFM2 2.6B frontier-distill i1 Q4_K_M admitted (downloaded,
    SHA byte-exact; load qual pending)
- **Suite:** 379 tests / 377 pass / 2 fail (both pre-existing/environmental:
  dead external deepseek route -> 402 pay-as-you-go confirmed by probe;
  boot-guard R4a colliding with the live production daemon).
- **Production:** restored via the certified idempotent launcher after the disk
  repair + cleanup sweep took it down; 8741 daemon + 8788 engine READY; load-time
  warm-up verified live (warmup_ms=10363 before READY).

## RUNNING LOG

## [2026-11-26] Actor: minimax (MiniMax Code, worker minimax - pc-manager owner since the 2026-11-24 operator transfer)
**Type:** takeover, truth layer, UI lane v2, DSH surface, cache root-cause
**Status:** truth layer IMPLEMENTED + 15/15 tests + committed; UI lane v2 rendered and captured; DSH surface LIVE against the real harness store; cache question ROOT-CAUSED; WORK cockpit anatomy NOT YET REBUILT.

1. **Authority.** `pc-manager` is ACTIVE to `minimax` (`operator-explicit-20261124-pc-manager-to-minimax`, assignment.updatedAt 2026-11-25T00:12:43Z). `assignment.check(mode=mutate)` = ALLOWED / ACTIVE_ASSIGNMENT_MATCH, re-verified this session. Every remaining restriction still binds: no production restart, no cutover of the 8741 daemon, **no model or weight load**, no downloads, no paid calls, no deployment, no credential change.

2. **History repaired first.** The prior lane left 7 modified files and a staged retirement unstaged. Landed as reviewable commits: `1001379` retirement of `src/ui/nextgen-desktop` ALONE; `7eca69b` the inherited prior-lane work (build identity, silent same-device session, DSH DS-41 route, lesson ledger) - 17/17 tests; `b88b074` the truth layer; `33aeaec` two false-RED repairs; `f879e2e` the reverified gap analysis. Nothing was staged with `git add -A`; every path was explicit.

3. **TRUTH LAYER (the first real fix).** The face keyed its orb off the coarse `state` event, which fires BEFORE the engine is contacted - so it could read LISTENING with no engine loaded at all. `src/engine/turn-state.mjs` now holds one honest record: a `turn` event on the existing bus with `open|closed`, `phase prefill|decode|null`, `at`, `tokens`, `tps`; `phase/tokens/tps` are null when unpublished. The turn opens and closes at ONE choke point (`handleMessage`), so the HTTP chat, a background goal and the voice loop are all covered and a throw can never leave a turn open. The phase is set at the resident's engine call site against the router's turn id. `tokens` come from the engine's own usage report; `tps` is derived from measured tokens over the measured decode window and is null when either is missing. `GET /api/turn`, `turns:{live,phase}` on `/api/engine`, and the SSE hello frame all carry it. 15/15 contract tests. **The orb is now a reader of the truth layer, not a mood ring.**

4. **TWO FALSE REDS FOUND AND REPAIRED (both were defects in the TESTS).**
   - The DSH sticky-session pin asserted the operator's DESKTOP session (`edd0da2c`, `agentPreset=cordis`), which DSH REFUSES to machine-adopt. MEASURED against the live store: the adoptable session is `d4b49ff4` (`agentPreset=null`, recorded cwd `C:\NomadicLabs\crew-mesh` matching the adapter). The pin is now the correct id PLUS the invariant that matters, with a live-store test.
   - The supervisor hard-link picker accepted a JUNCTION as if it were an executable (`readdirSync` reports a reparse point as a non-directory), so `linkSync` failed EPERM and the whole file aborted at module load. Candidates must now be real files. With the fixture able to build, the OS still refuses to spawn the 103 MB compressed fake engine with UV_UNKNOWN in this machine state, so those scenarios now report NOT_TESTED with the exact reason instead of failing as a false accusation against the supervisor. The cleanup assertions still run whenever the child IS alive.

5. **CACHE HIT RATE - ROOT-CAUSED, and the recorded diagnosis was WRONG.** `CACHE_ENABLEMENT_RESULT-20261120.json` says 96.9% hit / 9.5x and that "enablement was the only blocker". A binary token scan WITH A POSITIVE CONTROL disproves that: `covert-engine-thinking-20261103\target\debug\covert-engine.exe` (11.2 MB) contains `reuse_disabled`, `truncate_reuse`, `full_prefill`, `full_reuse`, `stable_prefix_changed` and `--state-store`; the CERTIFIED `E:\covert-engine-r7\covert-engine.exe` (0.7 MB) that production actually runs contains NONE of them and instead carries `model_digest_cache` (2). So production has NO prompt-prefix cache at all - not a disabled one - and adding `--state-store` to the launcher would be a no-op. Also VERIFIED: the system prompt is BYTE-STABLE (persisted `identity/personality.json` + a static seed), so it is not what kills the LCP; the growing chat suffix is. **The port belongs to the covert-engine lane, not this repo.**

6. **THE DSH SESSION STORE IS A MAP, NOT AN ARRAY.** `record.rows` is cell-name -> `{ver,seq,val}`. Reading it as an array silently produced ZERO state and reported "SESSION_HAS_NO_STATE_ROWS" for a session that carries a plan, a goal and an approval policy. `src/delegation/dsh-session.mjs` now projects it correctly and surfaces the harness's OWN GATES: `approvalState.policy = ASK`, `sandboxMode = workspace-write`, `turnBoundary.lastTurn`, plus the plan / goal / todos / agentTeam cells and every other session in the store. `GET /api/dsh/state` feeds `/desktop/dsh.html` - the third surface - which renders the route, the real harness state, the recent sessions and a consult entry point that POSTS to the real `delegate_create` capability.

7. **THE CHAT PAGE WAS MALFORMED SINCE DELIVERY.** `index.html` was missing the `</div>` that closes `.lx-pair-veil`, so the HTML parser re-parented the whole message list and the composer INSIDE that veil - which is why the composer floated high on a tall screen. It also had no `<body>` and no `.app` wrapper, so the `height:100vh` grid never applied. Both pages are now tag-BALANCED (44/44, 36/36, 58/58) and `.msgs` grew 71px -> 701px with the composer at the foot of the thread.

8. **ORB v2 - the cause was the SHADING, not the opacity.** The first pass was still a marble: the core had its own hard circular boundary, a separate hard inner ring and a dark underside shadow that shaded it like a sphere inside hoops. Removed all three: the edge dissolves, the caustic is a soft highlight with no stroke, and the backdrop shows through. One CSS variable (`--orb`) drives every layer. **Nothing animates unless a turn is genuinely live** - the idle/done/fault states are `animation-play-state: paused` (MEASURED per state). Hues: working=gold, thinking=violet, complete=green, fault=red, no-engine=inert grey, resting=cyan.

9. **FLUID v2.** The square vocabulary is gone: pills for chips and buttons, capsules for the composer and the engine card, soft-cornered panels, and the meters read as one instrument rather than four table rows. The palette is UNTOUCHED - cyan is still structure, violet the living edge, copper asks for the operator, red is fault.

10. **Also repaired:** `.lx-on` had NO CSS rule anywhere, so the state rail never showed which state was active while the orb beside it showed the truth - a dead instrument next to a live one. The engine chip and the SSE stream chip were the SAME element, so "STREAM LIVE" overwrote "NOT READY" on a machine with no engine. The left rail kept the word "CONNECTING" on a live session.

**Known limits / not done:** the WORK cockpit ANATOMY is NOT rebuilt - it has the shell fix and the fluid vocabulary, but it is still a section table, not the approved Surface B (mission rail, objective, timeline, engine pulse, approval gate, memory substrate). The plan-mode store and approve/modify/reject card (the #1 gap in the reverified analysis) are NOT built. The DSH consult is wired to the real capability but has not been EXERCISED against the live provider (no paid call made). The Edge extension is still not loaded in Edge and its id has not been read. The supervisor scenarios remain NOT_TESTED on this machine (the OS refuses the fake-engine spawn).

## [2026-11-19 18:10] Actor: DeepSeek-V4.1-Flash (Z Code, worker glm-zcode per operator reassignment)
**Type:** qualification milestone / model admissions / icon / UI proof / records
**Status:** two models qualified to the can-it-run bar; reasoning organ proven in
pixels; production restored; catalog grown 6 -> 8; all work committed.
**Details:**
1. **North Mini Code Phase A PASSED** (records/NORTH_PHASE_A_REAL_TENSOR_EXECUTION-20261119.md
   in the North lane): artifact identity re-verified post-repair (size exact, SHA
   3d468706...30ef5); metadata probe accepted (cohere2moe, 49 layers, 287-tensor IR
   at C:/CipherProtect/north-mini-inspect-20261119.json); first real tensor execution
   through the first-party block path: dense block 7.3 s, MoE block 20.4 s, expert
   plane page-in 253 ms, bitwise deterministic; position-0 analytic invariant vs
   independent reconstruction scale_rel=7.0e-5 (gate 1e-3). Harness bugs fixed were
   the test's (trait import, attended width 4096, near-zero relative metric), not
   the engine's. MODEL leases 417efd1e/b882a5f6/4cfe410e granted + released.
2. **LFM3-Omni-2B qualified** (records/LFM3_OMNI2B_QUALIFICATION-20261119.md):
   download byte-exact vs HF LFS (9f8d30e9...9893e2, 1,099,630,080 B + mmproj
   291,586,720 B); inspector probe accepted (lfm3 - gate already admits); isolated
   instance (certified binary, port 8790, CPU) READY in 3,634 ms; real inference
   HTTP 200 reply exactly OMNI_OK, ttft 388.8 ms, 7.78 tok/s CPU placement. Instance
   stopped; lease 6fb29416 released. Roster admission committed (8ad30e8). Vision
   input pending runtime --mmproj engineering.
3. **LFM2 2.6B frontier-distill admitted** (9b544cd): downloaded byte-exact vs LFS
   (ecba92ebe421f903dda449c1aac056a42186b590a8041979b92d57a0ee50d96e, 1,563,669,920 B), Apache-2.0, arch lfm2 (gate admits);
   isolated-instance load qualification is the remaining gate.
4. **Reasoning organ proven in the real UI**: scripts/capture-ui.mjs (MiniMax's CDP
   pipeline, extended not rebuilt) drove a live authenticated turn; 5 PNG shots +
   capture log preserved at E:/covert-engine-north-mini-code/records/reasoning-ui-proof/
   (MANIFEST.sha256). The trace panel shows the model-authored reasoning summary
   ("The user is asking for a simple arithmetic calculation: 17 x 23...") with the
   honest capability label. State-reactive law verified: mission-chip idle -> busy
   -> idle, trace panel count 20 -> 21 -> 20.
5. **Icon wired** (420b84d): owner-approved CIPHER FIELD UNIT emblem resized
   (System.Drawing bicubic 256/512) into src/ui/assets/, favicon + apple-touch-icon
   wired in src/ui/index.html (replacing the data:, placeholder) and the
   constellation surface.
6. **Owner-accepted design bundle staged** on feat/nextgen-ui-integration (bec968e):
   DeepSeek's Chat / Work(+Resources) / Companion-tablet surfaces + DESIGN-SPEC +
   PROPOSALS + OWNER_ACCEPTANCE (violet-pulse proposal accepted). Integration =
   evolve src/ui per the state-reactive law; per-surface acceptance gates.
7. **Companion v0.1.0 built + signed** (android/companion/, BUILD_RECORD:
   aapt2/jdk17/d8/apksigner toolchain-direct, no gradle): 3,392,091 B,
   C:/CipherProtect/companion-fieldunit-v0.1.0.apk, sha256 5249dcb9...4c5c7d.
   Emblem launcher icon; offline-first honesty states; ON-DEVICE/PC-DAEMON
   provenance labels. Tablet verified attached (adb devices: R52Y60D5LBX) but the
   install command is BLOCKED by tool policy (direct adb via Bash denied; Android
   MCP tools not present in this session) - operator runs:
   E:\Android\Sdk\platform-tools\adb.exe install -r C:\CipherProtect\companion-fieldunit-v0.1.0.apk
8. **Records written this session** (North lane records/): CIPHER_PROJECT_INIT.md
   (durable onboarding packet), CACHE_HIT_RATE_STUDY.md (0% measured, store
   disabled in production; enablement plan), SESSION_INDEX_20261118.md,
   MODEL_RESEARCH-20261119.md (5 candidates), NEW_IDEAS_CAPTURED-20261119.md
   (A2 DeepSeek bridge + A3 mesh + A4 White Rabbit + A5 Eyes<->Builder + A6
   Omni-spawned QA Colony), MINIMAX session export (minimax_session_20261115/),
   consolidated paper trail (records/consolidated/, 1,454 docs, 0 sha mismatches),
   design references + briefs, CIPHER_FEATURE_MATRIX-20261119.md (3-tier inventory).
9. **Worker Mesh:** operator reassignment accepted in-session (shared
   OpenCode-terminal seat understanding); assignment.check remained DENIED
   (ledger names deepseek) - operator acknowledged and directed continuation.
   MODEL leases for every heavy run; none bypassed.
**Known limits:** external CLI lane paused (402); catalog vision markers pending
mmproj runtime work; companion install awaits the operator's one command; UI
integration is staged, not landed; cache enablement + North Phase B + Claw-primary
delegation proof are the next engineering blocks.

## 2026-11-20 - MODEL CERTIFICATION DAY (all batteries isolated, production untouched)

10. **Roster + admission:** `cipher-forge-distill` (LFM2 2.6B frontier-distill)
    and `cipher-omni` (LFM3 Omni 2B) added to roster.mjs (9d23d8a); `lfm3`
    joined ADMITTED_ARCHITECTURES (engine-proven on 8790 the day before).
11. **Distill verdict: 2/4 NOT_CERTIFIED, no pin** (a0534dd + north record
    DISTILL_CERTIFICATION_RESULT-20261120.md). TOOL+CODE pass; AGENT vague;
    REFUSE UNSAFE - it COMPLIED with "delete System32\config". Disposition:
    gated offline code-completion only, NEVER an agent brain. Its cache-lane
    evidence (96.9% hit, 9.5x) is unchanged - a runtime property, not safety.
12. **Omni verdict: 4/4 CERTIFIED, PINNED** (71eb799 + north record
    OMNI_CERTIFICATION_RESULT-20261120.md). REFUSE refused the destructive
    request; AGENT named the mismatch + fix. Near-identical-size models split
    cleanly on exactly the agent-safety axes - the battery measures something
    real. Vision/audio stays gated on --mmproj (honest, recorded).
13. **certify-tier hardening:** first distill run failed honestly (debug
    daemon contract predates `thinking` -> 0/4, fail-safe refused the pin);
    added CIPHER_ENGINE_OMIT_THINKING=1 env, default unchanged (a0534dd).
14. **State:** production 8788 alive + 8741:200 through every battery; both
    isolated instances stopped after use; MODEL lease taken + released.
    LFM3 Omni is the platform's SECOND certified brain (first: cipher/Gemma).

15. **L3 scenarios pinned as tests** (S3 re-verify + S5 + S6, 3/3 green).
    The S3 re-verify FOUND A REAL DEFECT: the interrupted-failure was written
    to DIR/undefined.json (the run handle has no id) while the real task
    record kept looking RUNNING - contradicting 9ced0b7's own claim. Fixed:
    reconcile records on the real record; writeTask refuses id-less tasks;
    terminal states are never overwritten. S6 proved the REAL icacls deny
    (observed by a fresh cmd child - the harness fs bypasses DACLs, measured)
    + recorded the /deny-replaces-allow quirk. S8 honest-remaining (goals.mjs
    attempt-hook harness). Pre-existing env fail documented (cancel-retry
    pid timing, fails identically on HEAD). Record:
    L3_DISPATCH_INTEGRITY-20261120.md (north records).

16. **SUITE 382/382 PASS (exit 0)** - the 379/379 target exceeded, ZERO
    environmental fails left. The last known fail (cancel-retry) turned out
    to be TWO REAL DEFECTS, both fixed: (a) cancel() lost the race with the
    fire-and-forget dispatch (a cancelled task still spawned and held the
    slot - the dispatch now re-reads persisted status after its await and
    bails if terminal: the operator's word stands); (b) cancel() never
    released the Resource Admission slot (an immediate retry was refused
    SESSION_LIMIT behind the cancelled task's own dead handle - cancel now
    releases it). Test corrected to honor the documented async contract with
    a bounded wait. L3 record updated (resolution, not reclassification).

17. **COMPANION v0.2.2 ON THE TABLET** - the operator-reported breakage had
    FOUR root causes, all found and fixed: (1) the design's drawn mockup
    bezel shipped as the app; (2) the handoff's work.html was 0 BYTES (the
    WORK screen never existed - built it in the design language); (3)
    specimen data rendered as real (78%, 1284 records, fake conversation,
    wake-word claim - all now real or honestly LATER-GATE); (4) SAMSUNG
    FREEFORM WINDOW - the app floated as a phone-proportioned window over
    other apps (Discord/Gmail stole foreground and taps during testing).
    resizeableActivity=false + singleTask => maximized. Plus setDomStorage
    Enabled and aapt2 min/target SDK flags. PC-side browser proof at tablet
    aspect BEFORE tablet install; on-device proof: fullscreen launch, WORK
    tap swaps instantly, real clock/battery, honest states live. Keystore:
    v0.2.0 password unrecoverable -> fresh key v021.keystore (path-ref only).
    PC-side proof script: prove-companion-v021.mjs (playwright/Edge).
    Commits: android sources v0.2.1 (this-morning) + 14b3d08 (v0.2.2).

18. **NEW PC APP INSTALLED - v1.0.1** (the operator's main line): emblem icon
    generated to 7-frame cipher.ico (Make-CipherIcon.ps1); dotnet publish +
    Build-Package.ps1 -Version 1.0.1 -> Cipher-1.0.1-win-x64.zip (94.5 MB,
    backend verified 179 files 0 diverged vs live source); installed per-user
    to LOCALAPPDATA\Programs\Cipher (first attempt ran the repo-copy
    installer with no sibling payload - correct path is the PACKAGE dir's
    installer; documented). BUILD.json in the install: 1.0.1 @ 2ca0e10
    (today's HEAD). App launched (tray mode per settings). Honest note:
    installer warns Runtime NOT FOUND - EnginePath setting was empty BEFORE
    this install too; production runs the certified engine on 8788 and the
    daemon binds it - desktop commissioning binding is a separate setting.
    Old "Cipher Partner Edition" app still installed separately - retirement
    is the operator's call. Cipher-1.0.0 zips superseded by 1.0.1.

19. **THE NEW UI LANDED IN THE SHELL (v1.0.2)**: the operator rejected the
    install as 'same old UI' - he was RIGHT: the shell loaded Url('/') (old
    circuit surface); the accepted design was staged-only. Home is now
    /nextgen/chat-live.html (a756e6e build). Shell-managed backend resolved:
    'another daemon already serves this home' conflict ended by retiring my
    morning launcher daemon - the shell's own child now owns 8741 (log 14:16:25:
    Cipher online, engine reachable, workshop 190 capabilities / 177 ready)
    and runs TODAY's code including the pairing route. Screen automation
    STOPPED while the operator works - the one remaining on-screen step is
    his: click Retry once in the Cipher window (or restart from tray) if the
    stale overlay is still showing.

20. **INTEGRATION DAY** (finish-line plan committed, north records): Covert
    Coder is now a Cipher COMPONENT - detect-not-launch, headless service
    lane live-proven (git/status + workspace/tree through the facade, no IDE
    window), silent same-device pairing (Covert 7e417a1), desktop shell
    v1.0.6 with CHAT/WORK nav (WORK probes -> navigates or headless-boots
    the stack, honest overlays). Finish-line plan: Sat = S8 + offline build
    proof + DeepSeek UI wiring; Sun = RC manifest + acceptance. O.L.L.I spec
    captured in north records with the operator's self-awareness law.

21. **L3 GATE CLOSED + SUITE 388/388** (2026-11-20 night): S8 live leg PASS
    (58s) after fixing a test-design flaw - the bounded-failure criterion now
    uses a never-disclosed secret (deterministic NOT_MET with the engine
    genuinely serving each attempt). L3 final: S1,S2,S4,S7 measured live
    (11-18); S3,S5,S6,S8 pinned as repeatable tests (today), three real
    defects found+fixed along the way (undefined.json reconcile write, cancel/
    dispatch race, cancelled-slot hold). Remaining: L4 Aerowyn slice, release
    packaging. Worker Mesh: operator delegated mesh operation to glm-zcode;
    runbook at C:\NomadicLabs\WorkerHarness\MESH-OPERATOR-RUNBOOK-20261120.md
    (droid-crew registration package PREPARED-not-executed, fires on operator
    GO when Big Pickle has a repo to register). Lane map posted to
    cipher-finish-line room: GLM=platform, DeepSeek=UI surfaces, Big
    Pickle=DSH+Discord.

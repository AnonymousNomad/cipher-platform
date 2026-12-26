# TEST FAILURE FAMILIES - DIAGNOSIS NOTE (read-only, 2026-12-20 night shift)

**Scope:** deepen D164's first-pass categorization into named root causes where the evidence allows. NO product or test changes were made. Prioritization stays with the owner.

## Family (a) - CONFIRMED root cause: the 556ca38 UI baseline left old contracts behind

Commit 556ca38 (HEAD-side history): "Baseline: remove the UI face and desktop shell, rebuild from scratch". The rebuilt face now lives ONLY at src/ui/desktop/ (index.html, cloud.html = the 2 HTML pages; app.js, cloud-task.mjs, cloud.js, command-centre.js, lineup.js, live-control.js, pulse.js, work.js, design css, icon.svg). The contracts of the old face still read the REMOVED files at module load and fail whole-file with ENOENT:

- src/ui/app.js: app-pane-honesty-contract (line 27, verified ENOENT), deck-boot-session, deck-pane, silent-failure (x2), surface-route, model-identity-deadline
- src/ui/deck.js: deck-home, deck-section
- src/ui/circuit/app.js: circuit-route, stream-loss, secret-handling
- src/ui/http-client.js: surface-route
- src/ui/daily-operations.js: daily-operations
- src/ui/slash-commands.js: slash-commands
- src/ui/desktop/covert-panel.mjs: covert-work-ui, browser-egress-contract (comment references it)
- src/ui/desktop/work.html: covert-work-ui, plan-work-contract, surface-b-composition
- src/ui/desktop/plan-ui.mjs: plan-work-contract
- src/ui/nextgen/pair.html + pair.js: ui-pairing-state-visible
- ui-icon-declared + ui-inline-script-csp: assert >= 5 HTML pages under src/ui, find 2 (the rebuilt desktop pages)

That is ~17-19 of the ~20 family failures. **desktop-work-honesty-contract was MOVED INTO this family on second pass (03:15 local): its real error is ENOENT on src/ui/desktop/work.html** - the baseline removed even files the rebuilt desktop face's own contracts expect (work.js exists, work.html does not). browser-egress's second failure beyond the import-time comment hit remains unpinned. Family (a) now plausibly covers 20-21 of the 79 failures across ~21 files.

**Addendum pins (03:15 local, read-only):**
- cloud-delegation-gate (1): ENVIRONMENT-SHAPED, CONFIRMED - the failing case 'a slot with no credential is refused' expects the amd-token-plan discover to refuse; CIPHER_CLOUD_AMD_PLAN_KEY is PRESENT in the shell the suite ran in (presence-only check, value never read), so the precondition does not hold. Not a product defect; a daemon-down / clean-env re-run would likely pass it.
- desktop-offline-honesty-contract (12): source-shape contract asserting the literal token 'MAP' in UI source pieces (test line 59) - family-(a)-adjacent (UI sources changed under it).
- cloud-surface-contract (1): 'the third tab must be labelled CLOUD' - phase-3A surface contract over the client HTML; family-(a)-adjacent (client face changed).
- supervisor-ownership (4): spawn EFTYPE ROOT-CAUSED STATICALLY (04:00 local, no re-run needed) - the fixture's node-install probe assumes shapes like `<root>\<entry>\runtime\node.exe` and, in the test's own words (supervisor-ownership.test.mjs lines 70-82), 'missed every real install shape'; its cross-volume hard-link/copy fallback from process.execPath (E: -> C:) 'ALWAYS threw, and copyFileSync ALWAYS ran', so the fake-engine binary it spawns is not a valid executable image -> EFTYPE. Fix = teach the fixture probe the real install shape; a test-fixture item for the owner's list, NOT product code.
- local-helper-seat-control (12): **FAMILY (a) after all (pinned 03:30 local)** - ERR_MODULE_NOT_FOUND on src/ui/local-helper-routing.js at import time; the module the baseline removed; all 12 cases fail at load, before any behavior assert runs.
- panel-source-honesty-contract (12): **mechanism CONFIRMED (03:30 local)** - the contract evaluates the shipped source via new Function (test line 61), which parses as SCRIPT, not module; the rebuilt desktop face is ESM-shaped (import/export), so the contract's own evaluation harness broke on the new source shape. A test-harness-vs-new-face fix shape (proper module sandbox, e.g. temp .mjs + import), still the baseline's blast radius. NOT a product defect on its face.

## Final tally (03:35 local)

- **Direct family (a): 34 of 79 failures across 21 files** - module-not-found / ENOENT on files the 556ca38 baseline removed (incl. src/ui/local-helper-routing.js and src/ui/desktop/work.html).
- **Family (a)-adjacent: +12 panel-source (new-Function vs ESM source) + 12 desktop-offline (source-shape 'MAP') + 1 cloud-surface (client HTML tabs) = 25.**
- **The 556ca38 UI-baseline decision's total blast radius: ~59 of 79 failures (~75%).** ONE direction call (retire/rewrite old-face contracts against the rebuilt desktop face vs port the surfaces back, under the approved-face discipline) covers the overwhelming majority.
- Truly separate: ~15 dossier/serving assertion entries (incl. 1 environment-shaped cloud-delegation-gate, CONFIRMED), 4 supervisor-ownership fixture-spawn entries (fixture cannot start its engine on this machine), 2 constellation ENOENT (same baseline commit, same cleanup decision).

**Owner decision this feeds (phase-08, client / approved face):** either retire/rewrite the old-face contracts to assert the rebuilt desktop face, or port the removed surfaces into the rebuilt face - under the approved-reference-UI discipline. This is a direction call, not a mechanical fix; nothing was retired or rewritten tonight.

## Other families (candidates only, unchanged from D164 unless noted)

- (b) panel-source-honesty-contract 12x "Cannot use import statement outside a module" - a file the test loads is parsed as CJS; module-type mismatch candidate.
- (c) desktop-offline-honesty-contract 12x "the contract must run the real MAP".
- (d) local-helper-seat-control 12x "the default choice sends neither a seat nor a job".
- (e) dossier/serving assertions ~16 (dossier-qualification 4, serving-model-evidence 3, model-swap-identity 3, r3n-model-binding 2, cloud-dossier-roles 2 = known D117 paused slice, cloud-delegation-gate 1, cloud-surface-contract 1).
- (f) supervisor-ownership 4x "spawn EFTYPE" - environment-shaped; suite ran with daemon + resident engine live.
- (g) constellation ENOENT x2 - known PARKING_LOT (src/ui/constellation removed in 556ca38 - SAME baseline commit as family (a); one cleanup decision can cover both).

## Remaining families pinned (04:55 local, static, log diffs + sources read)

- (e1) MEASURED-REVISION SERVING GATE GAP - product-side, 9 tests (dossier-qualification 4, serving-model-evidence 3, cloud-dossier-roles 2 = known D117 paused slice). Log diffs: acceptance status ACT undefined vs EXP 'ACCEPTED' (2); serving source ACT 'dossier' where stale-environment / non-accepted-staging fallbacks EXP 'static-hypothesis' (4, dossier-qualification); env-boundary reasons DOSSIER_DESCRIBES_A_DIFFERENT_ENVIRONMENT / SERVING_MODEL_ENVIRONMENT_NOT_OBSERVED / cache-boundary second call expected false (3, serving-model-evidence tests at :69/:79/:86) absent from current describeServingModel behavior. This IS the phase-03/04 measured-revision serving gate blocker the goal names - NOT env-shaped, NOT family (a).
- (e2) ENVIRONMENT-SHAPED CONFIRMED - model-swap-identity 3 + r3n-model-binding 2 (5 tests, one missing artifact). cipher-forge roster file (roster.mjs:154) = E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf = NOT on disk (Test-Path False; no qwen3.5-4b dir under E:/models). artifact-identity.mjs:140-146 stat check returns MODEL_FILE_MISSING before the cachedOnly branch (:167) and before hashFile is consulted - so MODEL_HASH_MISMATCH and IDENTITY_VERIFICATION_REQUIRED paths are unreachable on this machine. r3n route('qwen35-4b-primary') reports MISSING_MODEL; test 2 falls into the admitted_families else-branch and expects ASSETS_PRESENT. Fix = obtain the artifact (owner ask), no product change implied.
- (e3) family-(a)-ADJACENT - cloud-surface-contract 1: rebuilt src/ui/desktop/index.html lacks the `<i>03</i>CLOUD` third-tab nav markup (test :39-43); same one direction call as family (a).

Tally correction: of the ~79, environment-shaped total rises to 1 (cloud-delegation-gate) + 5 (e2) + 4 (supervisor fixture spawn, owner item) = 10; product-gap serving-gate = 9; family (a) + adjacent = ~59; constellation 2. NOTHING in the remaining 15 needs code changes tonight.

## Evidence

- evidence/full-suite-20261220.log (full), evidence/full-suite-20261220-summary.json (itemized 79).
- This note's file-existence claims verified live against E:/pc-manager/src/ui and the failing test sources (listed above, 2026-12-20 ~03:05 local).

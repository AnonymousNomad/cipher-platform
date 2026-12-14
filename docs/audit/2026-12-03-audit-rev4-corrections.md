# Audit rev 4 - corrections and new evidence

Date: 2026-12-03, local offset -06:00. Actor: minimax (MiniMax Code).
Status: corrections to rev 3. Rev 3 is preserved unchanged; this file supersedes its affected claims.
Labels used: VERIFIED = measured or read this session; NOT VERIFIED = asserted without evidence.

## 1. RETRACTION of an unsupported claim

Rev 3 stated that the five canonical-suite failures are the four retained ones plus Phase 4 case 5,
and that nothing regressed. That claim is WITHDRAWN. The rev-3 run was read through a filter that did
not capture individual failure lines, so failure identities were never established. Identities are now
VERIFIED in section 2. Whether they equal the previous session's four is NOT VERIFIED: no baseline
failure list was ever captured.

## 2. VERIFIED canonical suite

Selection: the package.json command node --test "tests/**/*.test.mjs". The reporter was set to TAP so
that each failure carries a file, a line and an error; the reporter changes output format only, not
which tests run.

Result: tests 643 / pass 632 / fail 5 / cancelled 0 / skipped 6 / todo 0. Duration 332650.98 ms. Exit 1.

The five failures, with diagnosis:

1. tests/covert-phase1-browser.test.mjs:53 - captureWork awaits a real UNAVAILABLE response instead of
   accepting an async predicate false settlement. TypeError: page.screenshot is not a function, thrown
   at scripts/covert-phase1-browser.mjs:123:14.
   DIAGNOSIS: a TEST-FIXTURE defect, not a product defect. The hand-written page double at
   tests/covert-phase1-browser.test.mjs:25-44 implements goto, waitForFunction, evaluate and locator
   (whose returned object does implement screenshot), but never implements page.screenshot.
   captureWork calls page.screenshot at lines 123 and 124. A real Playwright Page has that method,
   so the production script is correct and the fixture is incomplete.

2. tests/l3-goal-recovery.test.mjs:139 - L3 S8: under the live resident a deterministically failing goal
   exhausts at the step budget. AssertionError: honest reason, got: the engine stayed unavailable after
   13 waits. Duration 298051.74 ms - this single case is 89.6 percent of the whole suite's wall time.
   Live-stack dependent: nothing is running.

3. tests/phase4-own-computer-contract.test.mjs:100 (case 5) - TypeError: Cannot read properties of null
   (reading capability) at line 110:41.
   DIAGNOSIS: src/harness/context.mjs:54-78 project() initialises payload = null and assigns it only from
   the fetcher; a fetcher that throws is swallowed into an error string and payload stays null. The
   workspace fetcher throws in this fixture. Two separate defects: the projection hides a thrown fetcher
   behind a null payload, and the test dereferences payload without asserting on error first.

4. tests/runtime-identity.test.mjs:68 - CIPHER-03: Cipher reports exactly what the live engine reports.
   live engine unreachable after 5 attempts: engine transport failed: ECONNREFUSED. Live-stack dependent.

5. tests/runtime-identity.test.mjs:87 - CIPHER-03: the live engine is the in-process Covert Engine, not a
   retired server. Same ECONNREFUSED. Live-stack dependent.

Classification: 3 of 5 are live-stack dependent, 1 is a test-fixture defect, 1 is a defect in untracked
Phase 4 work.

## 3. VERIFIED skips - and a new blocker

1. SUPERVISOR SAFETY: the certified engine and live Cipher are alive before the suite. Skipped because
   the live stack is not running (Cipher 8741 down, certified engine 8788 down).
2-6. Five SUPERVISOR OWNERSHIP cases. All skipped with the reason that the isolated fixture engine could
   not be started on this machine: Error: spawn UNKNOWN.

NEW FINDING: five of the six NOT_TESTED cases are blocked by a machine-level spawn failure, not by the
stack being down. spawn UNKNOWN on Windows means the child process could not be created at all. These
five stay NOT_TESTED even after the live stack is started, until the spawn failure is diagnosed.

## 4. CORRECTION - E: volume health

Rev 3 recorded E: as an unhealthy volume. Get-Volume reports HealthStatus Healthy for E:, C:, L: and both
system partitions. Measured now: E: 21.2 GB free of 818.5 GB (2.6 percent free); C: 11.8 GB of 118.1 GB;
L: 16.3 GB of 121.3 GB. The risk is capacity, not media health. No SMART evidence was collected either
way - HealthStatus is a filesystem-level reading, so this corrects the word unhealthy and does not
establish that the media is sound.

## 5. NEW - the untracked exposure is much wider than rev 3 recorded

git ls-files returns 858 tracked files. Rev 3 recorded the working tree at 3,011 files / 1.67 GB; that
figure is rev 3's measurement and was not re-measured this session. Porcelain shows 224 untracked
entries. Entire untracked source trees: src/cloud, src/covert, src/delegation, src/harness, src/models,
src/plan, and 8 files under src/ui/desktop. Untracked documentation trees: docs/audit, docs/design,
docs/research, docs/superpowers, plus 3 files at docs/ root. Untracked tooling: scripts/lib and about 20
scripts. Untracked tests: about 40 test files. Rev 3 named only src/harness, src/cloud, src/plan and
docs/design.

artifacts/ holds 1156 files and 124490452 bytes, and 234 artifacts files are already tracked. Because
artifacts are partially tracked, .gitignore was deliberately NOT modified; artifacts/ is excluded from
the Stage 0 commit by explicit path instead.

## 6. NEW - the DSH surface deletion is uncommitted and conflicts with operator direction

Tracked deletions in the working tree: src/ui/desktop/design-dsh-ui.css, src/ui/desktop/dsh.html,
src/ui/desktop/dsh.js. Untracked replacements under src/ui/desktop: cloud.html, cloud.js,
cloud-task.mjs, design-cloud-ui.css, command-centre.js, design-command-centre.css, covert-panel.mjs,
plan-ui.mjs. Rev 3 recorded the DSH to CIPHER/CLOUD rename as made without a recorded operator decision.
On 2026-12-03 the operator stated that the cloud tier is to use MiniMax endpoints with his API key inside
the DSH harness. The three deletions were therefore NOT committed.

## 7. NEW - .patched-b15/ excluded

.patched-b15/ (untracked, 15 entries, about 191 KB) is a vendored copy of the Worker Mesh server:
mesh-server.mjs, dispatcher.mjs, permission-engine.mjs, token.mjs, consent-catalog.mjs, TEST_RECEIPT.md.
It is excluded from the Cipher commit. Worker Mesh is a separate tool and committing it here would be
product conflation.

## 8. Credential scan before staging

No .env files exist under src, tests, scripts or docs. No key literals were found. Every match in src and
tests is a redaction pattern, an environment-variable NAME, a Bearer header built from a variable, or an
obviously fake fixture value (tests/delegation-local-helper.test.mjs:77 uses sk-example-secret-value to
prove redaction works). src/delegation/dsh-adapter.mjs:161 reads AMD_TOKEN_PLAN_API_KEY and
AMD_TOKEN_PLAN2_API_KEY by name only.

## 9. Worker Mesh assignment - binding restrictions and two unresolved conflicts

assignment.check for E:/pc-manager, mode mutate, returned ALLOWED / ACTIVE_ASSIGNMENT_MATCH, assignment
updatedAt 2026-11-25. It binds: do not reset, stash, clean or blanket-stage; preserve commits, protected
branches, dirty and untracked files; no paid or subscription services anywhere; no production service
restart and no production cutover of the 8741 daemon (OLD build, OLD home E:/CipherHome - do not kill it);
no model or weight load, no production model swap, no inference cutover; no downloads, no paid provider
calls, no deployment or publication, no credential change, no destructive operations or filesystem
repair; notify the operator BEFORE any video-game testing because the game lane belongs to
ChatGPT/Studio; the Cipher Program Weights path is an absolute exclusion.

Two conflicts with the operator's 2026-12-03 direction are recorded and unresolved:
(a) the operator authorised local model runs, but the assignment forbids model or weight load;
(b) the operator's MiniMax-endpoint plan with his API key conflicts with no paid or subscription services
    anywhere and no paid provider calls.
The ledger does not yet record either authorisation.

## 10. Still NOT VERIFIED / outstanding

- Whether the five failures equal the previous session's four. No baseline exists.
- Covert's test chain and Tauri build: not run.
- The full 764 KB Covert AGENT_NOTES.md and the 47 KB design brief: not read in full.
- Worker Mesh receipts against the artefacts they cite: receipt_read is available, not yet run.
- Live engine and Covert facade behaviour: nothing is running.
- The CLOUD delegation-card clipping: needs a live render, not measured.

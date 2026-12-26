# Audit: Tests, Quality Gates, CI

Area: tests, quality gates, CI in E:\pc-manager (main = feature/plum-circuit-r5-hands = 7ad176c).
Read-only audit, 2026-12-23. Evidence: tests/ tree, package.json, README, evidence/full-suite-20261223-modes.log, git log.

## What kind of suite this is

Suite identity: zero-dependency `node:test` + `node:assert/strict` (package.json has no dependencies or devDependencies; package.json:26-31 has only start/status/tui/test). `npm test` = `node --test "tests/**/*.test.mjs"` — the SAME glob the lead ran; it includes tests/acceptance/task-completion.contract.test.mjs.

Measured run (E:\cipher-platform\evidence\full-suite-20261223-modes.log):
- log:1778 tests 1766 · log:1780 pass 1766 · log:1781 fail 0 · log:1783 cancelled 0 · log:1784 skipped 0 · log:1785 todo 0 · log:1785 duration_ms 249508.7237 (~4.16 min).
- 250 files match `tests/**/*.test.mjs` today (glob count), NOT the 246 files / 1,744 tests README:247-258 claims (README is stale by 4 files and 22 tests).

Composition (approximate, by file):
- (a) Pure unit (module-in-process, no server/child): majority of the 250 files (router/resident with injected chat+exec, roster/registry, identity, memory, goals, plan, overlay-state, etc.). Examples: claim-verification, chat-mode, model-swap-identity, memory-*, plan-*, turn-state (module half), route-classification, certified-gate-classification (fake socket, real TCP listener on 127.0.0.1:0).
- (b) In-process integration over real HTTP on a random port: 35 files call `createServer` / `createServer(` (grep: createServer files list) — e.g. harness-pending-execute-route-contract, pending-projection-contract, pair-grant, http-refusal, turn-state routes, boot-guard, approval fixture. Real `src/server.mjs` + real ledger in a mkdtemp CIPHER_HOME; no daemon on 8741 needed.
- 37 files spawn child processes (`spawn`/`spawnSync`/`execFile`) — e.g. approval-endpoint, idempotency-cross-process, conversation-affordance persistence/wiring, l3-goal-recovery, l3-dispatch-integrity, terminal-client, boot-guard, backup-*, appcontainer-sandbox.
- (c) Live-daemon / live-engine dependent (fail with stack down; lead observed 4 failures):
  - runtime-identity.test.mjs:68 and :87 — fetch http://127.0.0.1:8788/v1/system with the real engine token and assert certified build (2 tests, CIPHER-03).
  - l3-goal-recovery.test.mjs:143 — "under the live resident a deterministically failing goal exhausts..." spawns a child against the live resident/engine (L3 S8).
  - delegation-turn.test.mjs:231 — "a plain conversation turn routed through the router..." reported by the lead's daemon-down run as plain -> 'unrouted' (it exercises the live engine-gate path; no skip guard).
  - Conditional live-stack dependence (skip when stack absent, not counted as failures): supervisor-ownership.test.mjs:434,458,583,598,610,632,645.
- (d) Source-text assertion files (read product source .mjs/.html/.js/.css and assert on strings; ~44 files):
  direct `readFileSync` on src/product files: desktop-approval-execute-contract.test.mjs:13, desktop-swap-cloud-display.test.mjs:7, desktop-ecg-pulse.test.mjs:141-147, desktop-markdown.test.mjs:53,71,75, desktop-model-lineup.test.mjs:45-73, desktop-live-control.test.mjs:102, turn-context-window.test.mjs:169-185, model-identity-deadline-contract.test.mjs:37-47, shutdown-budget-contract.test.mjs:6, workshop-manuals.test.mjs:98, runtime-identity.test.mjs:101-109, cloud-surface-contract.test.mjs:112-125, application-diagnostics.test.mjs:112, harness-pending-execute-route-contract.test.mjs:252-258, model-swap (absolute import), constellation-pending-approval-contract.test.mjs:19-24.
  helper/read() + honesty contracts: surface-route-honesty, silent-failure-honesty, deck-{boot,home,pane,section}-honesty, desktop-{work,offline}-honesty, panel-source-honesty, app-pane-honesty, circuit-route-honesty, stream-loss-honesty, surface-b-composition, prompt-estimate, pairing-port-contract, pairing-grant-contract, run-engine-state-law, resources-engine-state-law, cloud-task, cloud-surface-providers, harness-write-binding, harness-own-computer-production-wiring, harness-local-machine-context, repo-preserve, backup-integrity, backup-cli, covert-work-ui, ui-pairing-state-visible, ui-icon-declared, ui-inline-script-csp, plan-work-contract, r3n-model-binding, acceptance/task-completion.contract (partly), terminal-sandbox (partly).
- (e) Skipped/todo: 0 actually skipped or todo in today's log, but conditional `t.skip` sites exist:
  - dsh-adapter.test.mjs:86 (skips if the DSH session store is absent on the machine).
  - l3-dispatch-integrity.test.mjs:264 (skips if the execution context bypasses NTFS DACLs).
  - supervisor-ownership.test.mjs:434,458,583,598,610,632,645 (skips when the live stack was not running / capability unavailable).

## Coverage of the known defects

1. /api/pending/execute can re-execute an approved action — BLOCKER · tests/pending-projection-contract.test.mjs:143-163 · the ONLY test calling the workstation route executes once and asserts 200 + result.ok; no second call, no 409, no side-effect count · fixed looks like: call POST /api/pending/execute twice on one approved record and assert second is 409 (named already-executed error) and the side effect happened once. Note the harness route DOES have exactly-once tests: harness-pending-execute-contract.test.mjs (L8), harness-pending-execute-route-contract.test.mjs:188-195, approval-endpoint.test.mjs (cross-process), approval-idempotency.test.mjs — the gap is the workstation route/wiring specifically.
2. Named-capability turn bypasses the certified engine gate — HIGH · tests/delegation-turn.test.mjs:207-222 · drives `router.handleMessage('fs_read: ...')` through the real named-capability path but asserts only intent/delegation and never asserts `out.engine_gate` or that an uncertified gate refuses before any prompt · fixed looks like: inject `gate: async () => ({certified:false, reason:'BUILD_ID_MISMATCH'})` on the named-capability router path and assert refusal, certified:false, 0 chat calls (the unrouted path already has this at certified-gate-classification.test.mjs:217-236; the named path does not).
3. Context fit loop trims protected tool results — HIGH · tests/turn-context-window.test.mjs:169-185 · asserts source regexes only (`THE TOOL SURFACE IS NEVER DROPPED`, the CAPABILITIES `continue`) and never drives residentTurn with an over-budget conversation containing a tool result · fixed looks like: a behavioral residentTurn test with a measured 8192 window whose messages exceed usableTokens and include a protected tool result, asserting the tool result survives (or the trim receipt marks it protected and skipped).
4. Compaction archives overwrite — HIGH · src/harness/compaction.mjs:81 writes `path.join(archiveDir, String(item.id || 'tool-output') + '.txt')`; tests/compaction.test.mjs:43-57 and tests/compaction-adapter.test.mjs:49-77 each use a fresh mkdtemp archiveDir and compact once, so name collision is never exercised · fixed looks like: compact twice into ONE archiveDir with the same item id and assert two distinct archive files (or a unique suffix) and both sets of bytes preserved.
5. Stale steer leaks into the next turn — HIGH · tests/conversation-affordances-wiring.test.mjs:80-87 · asserts `affordances.pendingSteers().length === 1` AFTER endTurn, locking the leak in; src/harness/session-affordances.mjs:66-77 closeTurn never clears session.steers, and resident.mjs:2080 takes any token owned steer on the next turn · fixed looks like: test endTurn drops/records unseen steers and takePendingSteers(nextTurnToken) returns [] ; closeTurn clears steers.
6. Uncertified tier can be swapped — HIGH · tests/model-swap-identity.test.mjs:17-48 · covers UNKNOWN_TIER and wrong-digest MODEL_HASH_MISMATCH only; no test swaps to a registered-but-uncertified tier or asserts a certification ref engine gate / certification flag refusal · fixed looks like: swapToTier on an uncertified roster tier returns ok:false with a named error and writes no model-roster.json.
7. Chat contract validated twice — MEDIUM · src/http-server.mjs:158 and :195 both throw INVALID_MESSAGE (duplicate validation logic); tests/desktop-chat-contract.test.mjs:60-92 mocks fetch and only asserts the client body keys, so it cannot observe the server's real validation or a mismatch · fixed looks like: a real-server test POSTing an extra body key (and missing/oversize message) to /api/chat asserting a single 400 INVALID_MESSAGE path; remove the duplicate check.
8. Desktop TALK/PLAN/BUILD cosmetic before today — MEDIUM · tests/chat-mode.test.mjs only unit-tests src/chat-mode.mjs exports; tests/desktop-chat-contract.test.mjs:90 asserts the client sends mode:'talk' against a mocked fetch; no test proves the daemon/router enforces mode (legalTools narrowed, write refused in talk/plan) · fixed looks like: route/router test POST /api/chat with mode:'plan' and a write request, asserting the tool is not legal/refused, plus a talk turn sending no tools.

## Tests that cannot fail / are flaky

- MEDIUM · tests/constellation-pending-approval-contract.test.mjs:17-24 · retired placeholder (asserts deleted file is absent, /cc-approval/ string exists in index.html) — passes forever and contributes a "test" without covering the constellation contract it names.
- MEDIUM · tests/turn-context-window.test.mjs:169-185 · asserts exact source strings (`FIT_TARGET = windowPolicy.usableTokens`, literal regex `if (/CAPABILITIES/.test(String(messages[i].content))) continue;`); breaks on any rename/format and passes if the code is dead.
- MEDIUM · tests/desktop-work-honesty-contract.test.mjs:36-37 · asserts the comment phrase "NAMED, never shown as empty and never as a zero" exists in command-centre.js — a comment assertion, not behavior.
- MEDIUM · tests/turn-context-window.test.mjs:186-191 · compares two hard-coded measured pairs ([3095,2043],[3275,2162]) — tautological; cannot fail unless the literals are edited.
- MEDIUM · tests/conversation-affordances-wiring.test.mjs:80-87 · asserts the defect state (pendingSteers() === 1 after endTurn); passes unchanged while the leak exists.
- MEDIUM · tests/desktop-chat-contract.test.mjs:80,117,151 (and similar) · uses `await new Promise(r => setTimeout(r, 50))` wall-clock waits after importing the UI module — flaky under load/order.
- MEDIUM · tests/computer-use.test.mjs:51-54 · wall-clock freshness check (`Date.now() - mtimeMs < 5000`) on the live overlay signal file.
- LOW · tests/model-swap-identity.test.mjs:10-13 · imports via absolute `pathToFileURL('E:/pc-manager/src/...')` and tests/model-lineup-closure.test.mjs:95-108 walks real `E:/models`, `E:/models-battery`, `E:/gguf models`, `L:/models` and needs >= 9 GGUFs — environment-dependent, fail on any other machine.
- LOW · tests/certified-gate-classification.test.mjs:64-99 · the single-file fake TCP server + real netstat/powershell process table must match a live port; ordering is okay (fake socket) but relies on Windows netstat.exe output format.
- LOW · tests/delegation-turn.test.mjs, conversation-affordance-persistence.test.mjs, terminal-client.test.mjs · spawn child Node processes with 30s timeouts; slow machines will flake.

## Stale or risky tests

- BLOCKER · tests/computer-use.test.mjs:42-55 · writes the operator's LIVE state `E:/CipherHome/state/computer-use-overlay.signal` (hard-coded, not CIPHER_HOME-scoped) and `desktop_state` captures a real screen PNG; also tests/computer-use.test.mjs:36-46 require an interactive desktop session. Fixed: compute path from CIPHER_HOME, use temp home, stub the desktop capture.
- HIGH · tests/cloud-delegation-parity.test.mjs:25 · sets `CIPHER_HOME = path.join('L:/CipherScratch', ...)` — writes outside temp onto the L: working disk; fixed should use os.tmpdir().
- HIGH · tests without any `CIPHER_HOME` assignment (most of the 250; 113 assignments found) can fall through to src/config.mjs:34 default `E:\CipherHome` if the imported module writes at import/run time; route-classification.test.mjs:12-13 relies on a comment that router import is side-effect free. Fixed: every test file sets CIPHER_HOME to a temp dir before importing src; add a suite-level guard.
- MEDIUM · tests/constellation-pending-approval-contract.test.mjs:1-24 · retired stub still counted in the 250 files and README's "contract" claims; re-author against the shipped cc-approval/delegate seams or delete.
- MEDIUM · README.md:247-258 · claims 1,744 tests / 246 files / "0 skipped" while the verified log is 1,766 / 250 (stale docs); README.md:260-263 caveat admits 60 files hardcode operator-machine paths in executable code.
- LOW · tests/model-swap-identity.test.mjs:10-13 and tests/model-lineup-closure.test.mjs:95-108 · hard-coded operator machine paths/drive roots in executable code (the README caveat confirms the class).
- LOW · tests/approval-idempotency.test.mjs:53-55 · dead local duplicate `pendingLedger()` call then discarded (`pending.records = undefined`) — harmless but confusing; not a double-import.
- LOW · tests/turn-state.test.mjs:22-25 · explicitly documents that a query-suffixed import creates a second module instance; tests/pending-projection-contract.test.mjs:30-32 and tests/desktop-chat-contract.test.mjs:111,141 deliberately use one — safe per-file (node --test isolates files) but the pattern is fragile if files are ever merged.

## Quality gates claimed vs present

- BLOCKER · repository root (no .github/, no azure-pipelines*, no workflow file; glob found 0) · NO CI EXISTS at all; origin is github.com:AnonymousNomad/cipher-platform.git. Fixed: at minimum a workflow running `npm test` on push/PR.
- HIGH · package.json:26-31 · scripts are only start/status/tui/test — no lint, no typecheck, no formatter, no coverage script; no eslint/prettier/biome/tsconfig/vitest/jest config files exist (glob 0). Fixed: add a documented static gate (even zero-dep `node --check` over src + tests, or a chosen linter).
- HIGH · .git/hooks (no non-sample hooks) and `git config core.hooksPath` unset · no pre-commit or pre-push hook. Fixed: install a hook or CI that runs the suite/static gate.
- MEDIUM · README.md:251-263 · claims tests and verification with stale counts (1,744/246 vs 1,766/250 in evidence/full-suite-20261223-modes.log:1778-1785). Fixed: generate counts from the log or update on each run.
- INFO · npm test glob `tests/**/*.test.mjs` matches the lead's run and includes tests/acceptance/task-completion.contract.test.mjs; fixtures (`fixtures/`, `_fixtures/`) are correctly excluded from the run.
- INFO · suite duration 249.5 s (log:1785); 0 skipped, 0 todo, 0 cancelled; no suite-level timing breakdown is printed beyond per-test timings in the log (e.g. git-write/fs tests 6-34 ms; long poles are the child-spawning l3-goal-recovery.test.mjs:126 with 120s timeout and 5s/8s backoff, and supervisor-ownership).

## Traps for the executor

- 4 live-engine tests must run with the stack up (or be explicitly tagged/expected-fail): runtime-identity.test.mjs:68,87 (engine 127.0.0.1:8788 + real token), l3-goal-recovery.test.mjs:143 (live resident), delegation-turn.test.mjs:231 (plain turn -> unrouted).
- 35 files bind a random 127.0.0.1 port via createServer/createServer and 37 files spawn child Node processes — avoid running the suite concurrently with anything holding 8741/8788 or under tight resource limits; several children use 30-120s timeouts.
- tests/computer-use.test.mjs writes LIVE E:/CipherHome/state/computer-use-overlay.signal and captures the real desktop; do not run in a non-interactive/session-0 context and treat it as a live-state writer until fixed.
- tests/cloud-delegation-parity.test.mjs writes to L:/CipherScratch (non-temp).
- tests/model-lineup-closure.test.mjs requires the real model roots E:/models, E:/models-battery, E:/gguf models, L:/models with >= 9 GGUFs; tests/model-swap-identity.test.mjs requires the repo at literal E:/pc-manager.
- Tests rely on CIPHER_HOME being set before src imports; src/config.mjs:34 defaults to E:\CipherHome, so any test forgetting the env var risks touching live operator state (cipher-home-guard.test.mjs:10-18 exists precisely for this class).
- Do not run `node --test tests/` (would include fixtures/_fixtures); always use the package glob.
- Node >= 20 required (package.json engines, node --test glob support); run from repo root because many tests resolve relative `../src` and cwd-relative `src/workshop/registry.mjs` (workshop-manuals.test.mjs:98).

## What a "done" test bar should be for this project

1. Every fixed defect ships with a test that fails before the change and passes after, driven through the real route/process or the real module seam — a source-string regex (turn-context-window.test.mjs:169) is never accepted as proof.
2. Any approval/execute/mutation route asserts exactly-once across two calls and two processes (the workstation `/api/pending/execute` must meet the bar harness-pending-execute-route-contract.test.mjs already sets).
3. No test may write outside os.tmpdir() or the operator's live state: CIPHER_HOME is set to a mkdtemp before any src import, and no hard-coded E:/CipherHome, L:/CipherScratch, or E:/pc-manager paths in executable code.
4. The suite runs green with the daemon and engine DOWN; live-stack tests are explicitly tagged (skip-by-tag) rather than silently failing or depending on the operator's machine.
5. A retired feature's test is deleted or re-authored against the shipped file — no placeholder tests that assert a deleted file is absent.
6. CI exists and runs `npm test` plus a zero-dep static gate (`node --check` on src/tests, or an agreed linter), and README test counts are generated/checked against the latest evidence log.

WS-6 isolation slice - 2026-12-23

1. Changes and isolation mechanism
- tests/isolation.mjs: preloaded into every test-file process via --import; unconditionally replaces inherited CIPHER_HOME with a fresh mkdtemp home under os.tmpdir(); main mode launches offline runs with CIPHER_TEST_OFFLINE=1; exports liveSkipReason().
- tests/isolation-probe.test.mjs:1: prints CIPHER_HOME from inside a file run by the runner.
- tests/isolation-guard.test.mjs:26,44: scans top-level tests/*.test.mjs for the four live-path patterns; asserts package.json test script carries the mechanism.
- tests/computer-use.test.mjs:21,52-57,98: mkdtemp home; module.registerHooks stubs only desktop_state capture (fake 1200-byte PNG in temp home); signal path computed from CIPHER_HOME.
- tests/cloud-delegation-parity.test.mjs:3,26: CIPHER_HOME moved to os.tmpdir().
- Live tags: runtime-identity.test.mjs:69,88; l3-goal-recovery.test.mjs:144; delegation-turn.test.mjs:223.
- package.json:30-31.
Mechanism proved: Node v26.4.0 rejects --test-setup ("bad option"); --import ./tests/isolation.mjs runs in every test child process. Probe output: ISOLATION_PROBE CIPHER_HOME=C:\Users\Grey_\AppData\Local\Temp\cipher-test-home-Dvmer8 (fresh temp home each run).

2. Commands and counts (E:\nodejs\node-v26.4.0-win-x64\node.exe, cwd E:\pc-manager)
- Online: node --test --import ./tests/isolation.mjs tests/computer-use.test.mjs tests/cloud-delegation-parity.test.mjs tests/runtime-identity.test.mjs tests/delegation-turn.test.mjs tests/isolation-probe.test.mjs -> tests 28, pass 28, fail 0, skipped 0, exit 0.
- Offline same set: node tests/isolation.mjs --offline <same files> -> tests 28, pass 25, fail 0, skipped 3, exit 0.
- L3 online: node --test --import ./tests/isolation.mjs tests/l3-goal-recovery.test.mjs -> 3 pass, 0 fail, exit 0.
- L3 offline: node tests/isolation.mjs --offline tests/l3-goal-recovery.test.mjs -> 2 pass, 1 skipped, 0 fail, exit 0.
- Probe via npm: npm run test:offline -- tests/isolation-probe.test.mjs -> 1 pass, exit 0.
- Guard: node --test --import ./tests/isolation.mjs tests/isolation-guard.test.mjs -> 1 pass, 1 fail (exit 1), failing by name on 5 unowned files below.

3. Scripts and skip reporting
"test": "node --test --import ./tests/isolation.mjs \"tests/**/*.test.mjs\""
"test:offline": "node tests/isolation.mjs --offline"
Offline sets CIPHER_TEST_OFFLINE=1; each live test uses { skip: liveSkipReason() }, reported as "﹣ <name> # live-stack test skipped in offline mode (CIPHER_TEST_OFFLINE=1)" and summary "ℹ skipped N"; never counted in pass (observed 3 skipped/25 pass and 1 skipped/2 pass). Expected offline skipped total: 4 (2 runtime-identity, 1 l3, 1 delegation-turn); supervisor-ownership unchanged, still skips conditionally.

4. Findings not fixed (outside ownership; guard names them)
- goals-verifier.test.mjs:27-28 hard-codes E:\CipherHome\state and mkdirSync/writes there (live-state write).
- covert-phase1-acceptance-lib.test.mjs:31,59,76,135 mkdtempSync under L:/CipherScratch.
- dsh-spawn-route.test.mjs:5,10,12,30 hard-codes L:/CipherScratch env/workspace strings.
- boot-guard.test.mjs:48-129 and plan-live-preflight.test.mjs:7 use E:\CipherHome only as fixture/assertion literals.
- tests/acceptance/task-completion.contract.test.mjs:115,757 references E:\CipherHome (nested, outside tests/*.test.mjs scan).

5. Could not verify
- Full suite not run (instructed); full-run isolation, the offline full skipped count (including supervisor-ownership if stack down) and the live-state before/after snapshot are left to the parent.
- Guard live-path test fails until the five unowned files above are fixed; I did not weaken it or edit files outside ownership.
- Isolation temp homes are intentionally not deleted (no-deletion constraint).

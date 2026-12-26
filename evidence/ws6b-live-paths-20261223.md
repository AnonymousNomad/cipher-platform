WS6B - live-path isolation fixes (2026-12-23)

1. Changes
- tests/goals-verifier.test.mjs:27-31,36 - workspace moved from live E:\CipherHome\state to the sanctioned scratch root E:\CipherScratch under a mkdtemp subdirectory (cipher-goals-verifier-...), removed in an after hook; test assertions unchanged.
- tests/covert-phase1-acceptance-lib.test.mjs:4,32,60,77,136 - added os import; four mkdtempSync calls moved from L:/CipherScratch to path.join(os.tmpdir(), ...).
- tests/dsh-spawn-route.test.mjs:4-7,12-15,33 - added os/path imports; CIPHER_DSH_HOME, workspace fixture and route workspace use os.tmpdir() paths; assertions unchanged (workspace passed through unchanged; launchCwdFor still returns C:/NomadicLabs/crew-mesh).
- tests/boot-guard.test.mjs:48,50,53,54,59,60,98,101,111,120,127,129 - pure fixture/assertion value E:\CipherHome replaced with D:\fixture\home (and lowercase d:\fixture\home); E:\Other kept as the other-home fixture. No real read or write of the live home existed in this file.
- tests/isolation-guard.test.mjs:15-20,33-43 - added ALLOW_LIST containing exactly: plan-live-preflight.test.mjs / "an assertion value for a refusal, no write". Allow-listed files skip the scan and are printed via t.diagnostic so the exception stays visible; scan patterns unchanged.

2. Validation
- Snapshot before: node E:\cipher-platform\scratch\snapshot-live-state.mjs E:\cipher-platform\evidence\ws6b-live-before-20261223.json E:\CipherHome L:\CipherScratch -> exit 0, 5147 files.
- Test command (cwd E:\pc-manager): node --test --import ./tests/isolation.mjs tests/isolation-guard.test.mjs tests/goals-verifier.test.mjs tests/covert-phase1-acceptance-lib.test.mjs tests/dsh-spawn-route.test.mjs tests/boot-guard.test.mjs tests/plan-live-preflight.test.mjs -> tests 33, pass 33, fail 0, exit 0. Isolation guard passed and printed: "isolation guard allow-list: plan-live-preflight.test.mjs - an assertion value for a refusal, no write".
- Snapshot after: node E:\cipher-platform\scratch\snapshot-live-state.mjs E:\cipher-platform\evidence\ws6b-live-after-20261223.json E:\CipherHome L:\CipherScratch -> exit 0, 5147 files. Diff: node E:\cipher-platform\scratch\diff-live-state.mjs <before> <after> -> exit 0, added 0, removed 0, changed 0.

3. Not fixed / findings
- tests/acceptance/task-completion.contract.test.mjs:115,757 confirmed read-only (fs.existsSync on the live home to prove isolation); outside the guard's scan, left untouched as instructed.
- tests/history-assembly.test.mjs:3 and tests/route-classification.test.mjs:13 have comment-only mentions of E:\CipherHome; no access, skipped by the guard, left untouched.

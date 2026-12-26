1. What changed, with file:line.
- src/resident.mjs:49,2272-2320 — the fit loop now calls protectedMessageIndexes (the same predicate as compaction) and excludes protected indexes from tool-result trimming, injected-block dropping and fallback dropping. Only unprotected outputs are trimmed.
- src/harness/compaction.mjs:33,38,76,90-105 — exported isProtectedItem and sanitizeArchiveId; compactStage1 uses the shared predicate; default writer now creates exclusively (wx) and retries with a numeric suffix on EEXIST, so a later turn never overwrites an earlier archive.
- src/harness/compaction-adapter.mjs:21,73-79 — exported protectedMessageIndexes, mapping toItems through isProtectedItem and protectedRounds.
- tests/context-engine-guarantees.test.mjs — new boundary tests (4).

2. Test commands with counts.
- `Set-Location E:\pc-manager; & E:\nodejs\node-v26.4.0-win-x64\node.exe --test tests/context-engine-guarantees.test.mjs` -> after fix: 4 pass, 0 fail.
- Existing coverage of changed files: `--test tests/compaction.test.mjs tests/compaction-adapter.test.mjs tests/manual-compact-resident-context.test.mjs tests/turn-context-window.test.mjs` -> 42 pass, 0 fail.
- Existing resident-importing tests (18 files: claim-verification, delegation-turn, computer-use-approval, cold-prompt-count, acceptance/task-completion.contract, thinking-output-ceiling, steer-direct-proof, identity-turn-record, harness-local-provider, harness-local-mission-route, failure-handling, plan-windows-tool-intent, orchestration-recovery, execution-trace, projection-r1, developer-way-runtime, runtime-identity, history-assembly) -> 169 pass, 0 fail. Total existing: 211 pass, 0 fail.

3. Fail-before evidence.
Before any source edit, the same new test command returned 0 pass, 4 fail:
- error result was trimmed after compaction and fitting;
- a latest-five tool round was trimmed when it was the largest output;
- the second turn reused tool-result-1.txt and overwrote the first archive;
- a path-like id (`../nested/tool-output`) escaped the archive directory (first run before the test adjustment: write failed ENOENT escaping; adjusted test then covers sanitisation).

4. Findings not fixed (out of slice).
- src/harness/compaction.mjs protectedRounds(items, 0) uses slice(-count), which returns every round when count is 0. Noted while writing tests; left unchanged.

5. Could not verify / scope limits.
- Full suite not run per instruction; only the new tests plus existing tests covering changed files were run.
- No daemon or model actions; no git operations. Tests used temporary CIPHER_HOME (fs.mkdtemp), restored environment, and wrote nothing under E:\CipherHome.

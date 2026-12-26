# Stage 1 approvals slice — 2026-12-23

1. What changed
- src/server.mjs:46-47,77-81 — imports the shared guard + idempotency ledger; module-level guard bound to CIPHER_HOME/state/idempotency.
- src/server.mjs:594-612 — POST /api/pending/execute routes through createApprovalExecutionGuard (rejects harness-seam records), returns 409 on existing result/claim, keeps response projection.
- src/harness/pending-approval.mjs:100,134 — openForAsk carries mission_context_sha256 on the record context.
- src/harness/pending-approval.mjs:144,152-163,169-244 — one exported guard (status, result_at, in-flight, args_sha256 witness, durable claim) and approvalFor shared by both surfaces; seam bridge delegates to it.
- src/harness/service.mjs:55,298-411,720,728,923 — minimal execution context {objective, acceptance, model{id,tier,execution}} persisted per mission_id under <missionJournalDir>/contexts/<lane>; askHook records its hash; approvalInvoke resolves live or persisted context and refuses mismatch.
- tests/approval-single-execution-boundary.test.mjs — new, 4 boundary tests.

2. Tests (run from E:\pc-manager)
- node --test tests/approval-single-execution-boundary.test.mjs -> 4 pass, 0 fail.
- node --test on 14 approval/pending/harness files -> 109 pass, 0 fail.
- node --test on 12 remaining service-importing files -> 96 pass, 0 fail.

3. Fail-before evidence
Before edits, same boundary file -> 4 tests, 0 pass, 4 fail (exit 1): generic second request 200 not 409; fresh child process 200 not 409; persisted context file absent; tamper test found no context file.

4. Findings not fixed (out of slice)
- Other WS-2 items (certified-gate bypass, fit-loop compaction, archive collisions, steer leakage, evidence shape, etc.) untouched.
- service.invokeForReplay remains in-memory-only (not part of approvalInvoke).
- Persisted context rebuilds read fetchers from current service options after restart.

5. Not verified
- No real daemon restart was performed (daemon left READY, --check exit 0); cross-process was simulated by fresh child Node processes (generic route) and fresh createHarnessService instances over the same durable dirs (seam context). Full suite not run per lane scope.

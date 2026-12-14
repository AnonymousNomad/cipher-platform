# CIPHER — RESIDENT AUTONOMY CONVERGENCE

Date: 2026-10-29
Worker: ZCode / DeepSeek (Cipher implementation)
Repository: `E:\pc-manager`, branch `main`, checkpoint HEAD before this slice `8eb79ee5b3951e8c2c3a6d26432c7daeb7bdd0dd`
Covert Engine: `E:\covert-engine-lfm3-convergence`, HEAD `d6f60d3` (no Engine edits in this slice)

## Verdict

**PARTIAL — the corrected delegation and Resident-operated verification paths are real and demonstrated. The required “three consecutive complete Resident-directed missions” gate is NOT achieved.**

Eight Resident-directed mission runs completed end to end. The same code path also produced several honest failures, all preserved in the delegation records. The latest code (with bounded delegation timeout) has not yet produced a completed run because the approved free specialist route began timing out: two children hung, one never acknowledged a session. No public distribution, full acceptance, model switch, or release is claimed.

## 1. Root cause of the 300-second tool-loop failure

The Resident projection performed a live `git status` probe of every registered project (30 entries, sequential) before the model was called. Measured projection time was **159 s**, with individual outliers of 24 s / 12 s / 25 s. The turn budget was consumed before useful work.

Fix: the projection now reads the cached project registry (`state/projects.json`) and marks the data `freshness: CACHED`. Measured mission projection after the fix: **27–45 ms** (later 14–29 ms). Stage timings are returned in `data.timings` (`projection_ms`, per-model-call ms/tokens, per-tool ms, `total_ms`).

A second measured bottleneck appeared later: the full projection plus tool results plus a 1,200-token output reservation exceeded the 8,192-token Engine window. Fixes:

- mission-only projection reduced to ~1.3k tokens (runtime identity, workspace, legal tools, authority; no 30-project registry, mesh, or memory prose);
- transcript compaction for older tool results, while preserving the delegation result;
- adaptive output budget derived from the previous call's prompt/completion usage and the Engine context size;
- a text-only receipt correction path that works even after the tool budget is exhausted.

Observed prompt sizes in successful runs: **1,925–6,578 tokens**. Observed context failures before these fixes: 6,959 and 8,009 prompt tokens.

## 2. Corrected Resident-controlled delegation

Path: Resident tool intent → `delegate_create` → Authority (class 1 standing grant) → delegation broker → resource admission → new `opencode.exe` process → new session → isolated workspace → acknowledgement → completion → result → Resident inspection/verification.

Implemented/verified:

- **New process, new session.** Adapter command: `opencode run --pure --dir <workspace> --model <route> --title <child-id> --format json --auto`. No `--continue`, no `--session`, no injection into an existing worker session.
- **Fresh child identity.** Child IDs are `child-<uuid>`; session IDs are `ses_...`; both are recorded in the delegation record and returned to the Resident. The specialist object now states `fresh_session: true`, `session_reuse: FORBIDDEN`, `execution: NEW_OPENCODE_PROCESS_NEW_SESSION`.
- **Isolated workspace + policy.** CipherHome-isolated workspaces get `auto_approve_tools: true`; registered projects outside CipherHome do not. Filesystem is workspace-only, network none, no paid provider.
- **Bounded wait and cleanup.** The wrapper waits up to 180 s. A non-terminal child is cancelled (`DELEGATION_TIMEOUT`) so it cannot become an orphan. The timeout path was exercised by run 28 and returned the recorded error; the child was cancelled.
- **Specialist normalization.** Mission mode has one authorized route (`glm-zcode`). A model guess such as `node-js` is corrected to `glm-zcode` and recorded as `SPECIALIST_CORRECTED`; it is not silently accepted.
- **No re-use of active worker sessions.** The broker refuses to attach to an existing session; the child is always a new process. MiniMax Overwatch and Luna are not touched.

Verified child records:

| Run | Child task | Session | Exit | Model |
|---|---|---|---|---|
| 15 | `child-8dd28b83-9cfa-4938-9727-e83f78818074` | `ses_e7754b12dffen5Bcp9LyQhr7Bk` | 0 | `opencode/glm-5.3-flash-free` |
| 17 | `child-d3be7cd1-a767-4116-a5bc-37f8f5c59f54` | `ses_e774dfdb8ffedLgQho6IBIzFKn` | 0 | same |
| 21 | `child-3ba93025-4195-44d1-83f8-978a6f575a76` | `ses_e7739022dffehD788fPjAxpjFL` | 0 | same |
| 24 | `child-5d0ca8fc-cbb4-4ba2-8dc6-3c2f04885acb` | `ses_e772bdec0ffeHu9yxVYh6XZ6IS` | 0 | same |
| 26 | `child-29b251d2-e800-43df-98b2-aca522864e7b` | `ses_e7726cb75ffeJ6cI1M8kwYfcS5` | 0 | same |

All five workspaces contain `MISSION.md`, `package.json`, `sum.js`, `sum.test.mjs`.

## 3. Resident-operated verification

The Resident itself (not an external harness) performed:

- `fs_read` of `MISSION.md` **before** dispatch (run 17, 21, 24, 26);
- `fs_read` of the child's artifacts in the mission workspace;
- `test_execute` where it was tried; on the degraded `E:` volume it returns `STORAGE_RESTRICTED` (storage admission, not an Authority denial);
- the storage-aware fallback `terminal_execute` with `{"env":"windows","argv":["node","--test"],"cwd":"<workspace>"}`, returning `exit_code: 0`;
- a final receipt containing child/session identity, files, exact test invocation, exit code, attribution, and (when applicable) the `test_execute` refusal.

Run 17 receipt excerpt: `child-d3be7cd1…`, `ses_e774dfdb…`, three artifacts, `test_execute` refused with `STORAGE_RESTRICTED`, `terminal_execute` `node --test` exit 0, specialist-authored.

Run 24 receipt: `child-5d0ca8fc…`, `ses_e772bdec…`, three artifacts, `node --test` with the test file, exit 0, specialist-authored.

Run 26 receipt: `child-29b251d2…`, `ses_e7726cb7…`, three artifacts, `node --test` exit 0, specialist-authored.

## 4. Mission-run results (all preserved)

Successes (8): runs 4, 5, 8, 15, 17, 21, 24, 26. Each dispatched a fresh child and produced a real test exit 0. Runs 4–8 predate the final receipt guards.

Failures / partials (all retained):

| Run | Observed failure | Classification |
|---|---|---|
| 6 | Engine returned `UNREACHABLE` after the child completed | infrastructure (Engine readiness/restart race) |
| 7 | tool limit before receipt | model (duplicate reads) |
| 9 | read workspace directory, prose + trailing tool call treated as answer | model / parser |
| 10 | `UNREACHABLE` on first model call | infrastructure |
| 11 | hallucinated `covert-engine-b5-impl` path, repeated failed reads | model |
| 12 | `CONTEXT_EXCEEDED` at final receipt | infrastructure/context budget |
| 13 | receipt omitted required disclosure at tool limit | guard defect, fixed |
| 14 | guessed specialists `node-js`/`node`, exhausted tool budget | model |
| 16 | long prose + truncated XML tool call | model |
| 18 | probed artifacts before delegation, repeated ENOENT | model / missing guard |
| 19 | probed `child-<id>` output directory repeatedly | model |
| 20 | kept calling terminal after evidence complete | model |
| 22 | receipt text gate rejected the answer | guard too strict, fixed |
| 23 | repeated `child-<id>` directory probes | model |
| 25 | unknown tool intent after reading MISSION | model |
| 27 | child still `RUNNING` after 180 s, no files; cancelled | specialist route hang |
| 28 | child never acknowledged a session, cancelled at timeout | specialist route hang |

Completion rate across the 25 recorded mission attempts: **8/25 (32%)**. Maximum consecutive successes with an identical code revision: **one**. The required **three consecutive** gate is not met.

## 5. Latency, context, resources

| Metric | Observed |
|---|---|
| Projection (cached) | 14–45 ms (was 159 s) |
| Mission projection size | ~4,730 chars ≈ 1.3k tokens |
| Total Resident turn | 36–288 s; successful runs 72–215 s |
| Model calls per mission | 3–12 |
| Prompt tokens | 1,925–8,009 |
| Completion tokens | 34–1,024 |
| Engine generation | 17.3–71.9 tok/s (varies with load) |
| Child completion (successful) | 38–95 s |
| Child wait timeout | 180 s, then cancel |
| Storage verdict | `E:` DEGRADED → `VERIFY_HEAVY` `RESTRICTED`; `C:` HEALTHY |
| Runtime | one Covert Engine process, LFM3-1.7B-Q4_K_M, ctx 8192, GPU Vulkan |

Final live state: Cipher listener `127.0.0.1:8741` (PID 24488), Covert Engine `127.0.0.1:8788` (PID 7328), provider `covert-engine`, build `covert-engine-lfm3-inprocess-b11946-20261028`, no `llama-server` process/listener, no live `opencode` child.

## 6. LFM3 limits vs infrastructure failures

Model (LFM3-1.7B) failures: guessed specialist names, hallucinated child-output directories, repeated failed reads, prose/truncated tool formatting, failure to include receipt fields, and tool-call loops after evidence was complete. These are real model limitations; they were mitigated with deterministic guards, not by claiming the model planned correctly.

Infrastructure failures: Engine readiness/restart race (`UNREACHABLE`), context-budget exhaustion, the storage gate on the degraded `E:` volume, the graceful `/api/shutdown` path hanging in supervisor teardown, and the approved free specialist route hanging on runs 27–28. The last is external to Cipher but blocks further acceptance.

## 7. Release / acceptance blockers

1. **Three consecutive complete Resident-directed missions: NOT ACHIEVED.** Maximum observed consecutive successes is one.
2. **Specialist route stability:** two consecutive hangs (run 27 acknowledged session then stalled; run 28 never acknowledged). Needs route health probing/retry policy before acceptance.
3. **Graceful shutdown:** `/api/shutdown` returned success but the daemon remained alive in this slice; supervisor teardown needs a bounded exit. Direct process stop was used to restart the test daemon.
4. **Storage policy vs verification:** `test_execute` is correctly `STORAGE_RESTRICTED` on the degraded `E:` volume; the accepted fallback is `terminal_execute` `node --test`. This must be documented as the supported path or a healthy-volume mission root must be provided.
5. **Resident reliability:** the 1.7B model cannot reliably follow the mission protocol without the deterministic gates; completion rate is 32% across attempts.
6. No public release, no Barry delivery, no model switch, no new inference backend, no desktop packaging in this slice.

## 8. Security and state hygiene

- Temporary standing grants `delegate_create`, `delegate_cancel`, `test_execute`, `terminal_execute` were revoked after the slice. `/api/authority` reports `grants: []`.
- Hung children were cancelled; their records remain `CANCELLED` with `RUN27_CHILD_HUNG_NO_ARTIFACTS` and `DELEGATE_WAIT_TIMEOUT` reasons.
- No Worker Mesh ownership changes; no mutation of MiniMax Overwatch or Luna sessions; no Covert Engine source changes.
- No `llama-server` process or listener; no duplicate Engine process.

## 9. Evidence locations

- Delegation records: `E:\CipherHome\state\delegation\*.json` via `/api/delegation/list` and `/api/delegation/<id>`.
- Mission workspaces: `E:\CipherHome\workspace\resident-autonomy-20261029-run4` … `run28`.
- Source changes: `src/resident.mjs`, `src/delegation/broker.mjs`, `src/workstation/index.mjs`, `src/workstation/v0/fs.mjs`, `src/workstation/v0/awareness.mjs`, `src/engine/covert-client.mjs`.
- Tests: `scripts/resident-loop-tests.mjs` — 76 passed, 0 failed after every code change.
- Runtime: `/api/engine`, `/api/authority`, process/port inventory above.

## 10. Exact next action

Restore the approved specialist route or diagnose the two hung children; then run three fresh missions back-to-back without code changes. Do not declare full acceptance until that gate passes and the graceful-shutdown blocker is closed. The deterministic delegation, artifact inspection, storage-aware verification, receipt, and child-cleanup paths are implemented and have each been exercised successfully.

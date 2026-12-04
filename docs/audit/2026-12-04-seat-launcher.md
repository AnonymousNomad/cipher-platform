# The product starts and stops a seat itself - and a seat that cannot name its bytes is no longer served

Date: 2026-12-04. Actor: minimax (MiniMax Code). Project: `pc-manager`.
Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
**No commit was made. Git index empty.** Build -> show -> approval -> commit is the standing pattern.
Authority: `assignment.check(mode=mutate)` ALLOWED / ACTIVE_ASSIGNMENT_MATCH.

## 1. What this answers

The seat delegation record ended with a stated gap: *nothing in the product starts a seat engine*.
A seat could serve a turn only because a proof script spawned its engine by hand. This increment
makes the product itself able to start and stop one seat, on demand, with ownership proof - and the
work exposed two further things: an honesty defect in the seat gate, and load-sensitive tests in
the canonical suite that fail only when the whole suite runs in parallel.

## 2. What was built

`src/engine/seat-launcher.mjs` (653 lines). It is deliberately **not** a second supervisor: the
supervisor keeps one certified engine alive and restarts it; a seat is an on-demand engine that
exists only while somebody asked for it. So this module has **no timer, no auto-start, no retry
loop and no restart backoff** - the supervisor's own comments record that a respawn turns one
failed load into a loop that re-reads gigabytes off a disk that is already degraded on this host.

The laws it enforces, each one tested:

| Law | Refusal |
|------|---------|
| only a sidecar seat may be started or stopped | `SEAT_IS_NOT_SIDECAR` (the resident is refused, never touched) |
| only the certified artifact and its runtime library | `CERTIFIED_ARTIFACT_MISSING`, `CERTIFIED_RUNTIME_LIBRARY_MISSING` |
| never the production engine port, never the Cipher daemon port, never the production token | `SEAT_PORT_IS_PRODUCTION`, `SEAT_PORT_IS_CIPHER_DAEMON`, `SEAT_TOKEN_IS_PRODUCTION` |
| a port that is already listening is a refusal, never a kill | `SEAT_PORT_ALREADY_HELD` |
| the pinned model must be on disk and pinned in the registry | `SEAT_MODEL_FILE_MISSING`, `SEAT_REGISTRY_PIN_MISSING` |
| the engine's working directory is the seat's own state directory | the certified artifact directory is never written |
| ownership is a record plus a re-verified identity | `SEAT_OWNERSHIP_UNPROVEN`, `SEAT_OWNER_RECORD_UNVERIFIABLE` |
| a start that fails cleans up the child it spawned | `cleanup: { stopped, via: 'LIVE_CHILD_HANDLE' }` |
| a seat is not addressable until it proves which bytes answer | `SEAT_MODEL_IDENTITY_UNPROVEN` |

The argv is the **measured placement, reproduced exactly** as `scripts/probe-model-placements.mjs`
ran it - nothing is tuned. `verifyOwnership` is now exported from `src/engine/supervisor.mjs`
(an additive `export` keyword; no behaviour change) so the launcher reuses the supervisor's own
image-name and creation-time PID-reuse guard instead of duplicating it.

Best-effort VRAM/RAM is **recorded, never a gate**: no measured per-seat requirement exists in the
seat table, this host's telemetry records that NVML can refuse under WDDM, and the engine's own
Resource Admission verdict is the real gate. `src/workshop/telemetry.mjs` is deliberately not used
- its `readSignals` starts a long-lived typeperf counter process, and a launcher must not acquire
that side effect.

## 3. What was tested

`tests/seat-launcher.test.mjs` - **23 tests, 23 pass**, hermetic. `CIPHER_HOME` is a temp directory
set before the product modules are imported, and every process-touching primitive (`spawn`,
`spawnSync`, `portAccepts`, `listeningPids`, `seatHealth`, `verifyOwnership`, `ensureEngineToken`,
`readResources`, the clock and the sleep) is an injected double, so no test can reach 8741, 8788,
a weight, or the certified artifact directory.

Covered: the resident refused on both start and stop; an unknown seat; both production ports; a
missing port; a missing model file; an absent registry pin; a held port; a live verified owner
record; a stale record for a dead pid; an unverifiable record; a token that cannot be provisioned;
the exact measured argv and the working directory; a successful start (record, addressability,
no credential path and no digest in the receipt, no temp file left beside the record); an unproven
digest; a wrong digest; an engine that exits during the wait; a port taken by another process
while waiting; an engine that never binds; an engine that binds but never reaches READY; stop
without a record; stop with unprovable ownership (never kills); stop of the verified record pid;
and `seatStatus` before and after.

## 4. The live proof

`scripts/prove-seat-launcher.mjs` -> **`PASS_SEAT_LAUNCHER`**, 16/16 checks, zero failed.

| Measurement | Value |
|-------------|-------|
| seat | `distill-cpu` (CPU sidecar, the lightest seat on this card) |
| port | 8793, in a scratch home on L: |
| ready | 15,455 ms (the table's measured figure was 28,600 ms beside a different load) |
| a real turn through the product's own delegation path | 22,997 ms, 316 characters |
| stop | 1,450 ms |
| after stop | port released, owner record cleared, seat no longer addressable, a second stop refused with `NO_SEAT_OWNER_RECORD` |
| production | pids unchanged (8741 -> 11208, 8788 -> 2336); no request ever named either port |
| the resident | refused by the launcher itself (`SEAT_IS_NOT_SIDECAR`) |

Artifact: `artifacts/seat-launcher-2026-12-04T13-14-48-268Z/report.json` - verified to contain no
64-hex value. After the run: 8793 closed, one `covert-engine` process on the machine (the resident).

## 5. The defect the launcher exposed: a seat that could not name its bytes was still served

`src/engine/seat-client.mjs` refuses only `h.identity.matches === false`, and
`src/delegation/local-helper.mjs` had the same condition. An engine that reports **no** digest
yields `matches: null` - and was served, contradicting the file's own comment that *null means
UNKNOWN, never MATCH*. The launcher refuses such a seat, so the product would have started a seat
strictly and then answered through a client that was not.

Fixed in both places, **for sidecar seats only**: `SEAT_MODEL_IDENTITY_UNPROVEN`. The production
seat deliberately keeps its own path - nothing here changes what production does.

`tests/seat-identity-gate.test.mjs` - **6 tests, 6 pass**, hermetic: the engine endpoint is pointed
at a fake port and a fixture token file before the product modules are imported, and every request
is stubbed, so the fixture reads no production token and contacts no production port.

**A correction worth recording:** the first version of the two positive tests passed vacuously.
`chatB5` returns `INVALID_MESSAGES` *before any request* when no message is supplied, so "a chat
request was made" was asserted against a call that never left the process. The fixture now sends a
real message and asserts the actual `POST /v1/chat` on the expected port.

## 6. The canonical suite - what was measured, and the finding

| Run | tests | pass | fail | skipped | note |
|-----|-------|------|------|---------|------|
| full suite, launcher + identity test files present (three runs) | 808 | 802 | **1** | 5 | the failing test was L3 S8 |
| full suite, final state of this increment | 814 | 808 | **1** | 5 | the failing test was **boot-guard R4a** |
| full suite, `seat-launcher.test.mjs` excluded | 785 | 780 | 0 | 5 | exit 0 |
| `l3-goal-recovery.test.mjs` alone | 3 | 3 | 0 | 0 | 72.7 s |
| `l3-goal-recovery.test.mjs` + the four seat test files | 65 | 65 | 0 | 0 | 55.8 s |
| `boot-guard.test.mjs` alone | 7 | 7 | 0 | 0 | 21.6 s |

**All 29 new tests pass in every run.** The failures are in pre-existing tests, and the failing test
is not the same one every time:

- `tests/l3-goal-recovery.test.mjs` - *L3 S8: under the live resident a deterministically failing
  goal exhausts at the step budget, hook fired at every boundary* - a test that drives the **live
  production resident**. Expected attempt numbers `[1, 2]`; observed `[1, 1, 1, 1, 1, 2]` after
  110.8 s (`deepStrictEqual` at `l3-goal-recovery.test.mjs:201`).
- `tests/boot-guard.test.mjs` - *R4a: a second daemon for the same home attaches instead of
  colliding* - a test that **spawns a daemon**. On the final run it failed with `the first daemon
  must provision its protected HTTP token` (expected `true`, actual `undefined`) after 8.8 s.

What the evidence supports: both tests pass alone, the suite is green at 785 tests, and **which**
test fails varies between runs. So the canonical gate contains more than one test that is not
robust to full-suite parallel load, and adding test files to the suite raises the load until one of
them flips. The seat work is hermetic and, in the narrow case, harmless: L3 S8 passes beside every
seat file.

What the evidence does **not** support: a cause for either failure. Duplicate attempt numbers in
`done.attempts` under load may be an accounting defect in the goal loop or a consequence of
concurrent requests to the single shared production engine; the boot-guard failure may be a
provisioning race under load. **No test was weakened, no threshold was relaxed and no assertion was
removed.** The recommended correction - to be brought, not made blind - is to isolate or serialise
the live-resident and daemon-spawning tests in the canonical gate, and to look at whether the goal
loop can append more than one attempt record for one attempt number.

## 7. What is NOT proven

- **No HTTP route, no workstation capability and no UI control** for start/stop. Exposing process
  spawning to a model is an authority decision; it is brought as a design, not built blind. An
  operator-session route could not be exercised here in any case.
- No auto-start, no re-adoption on daemon start: a seat that outlives the daemon is still
  stoppable, because the stop path reads the ownership record and re-verifies it.
- The stop path was proven live **once** (one seat, one stop).
- Only `distill-cpu` was started. No GPU seat was started while the operator sleeps.
- The cause of either canonical-suite failure is not established.
- No commit. Git index empty; HEAD unchanged.

## 8. Files

- new `src/engine/seat-launcher.mjs`
- new `tests/seat-launcher.test.mjs` (23 tests)
- new `tests/seat-identity-gate.test.mjs` (6 tests)
- new `scripts/prove-seat-launcher.mjs`
- new `artifacts/seat-launcher-2026-12-04T13-14-48-268Z/report.json`
- modified `src/engine/supervisor.mjs` - additive `export` on `verifyOwnership`
- modified `src/engine/seat-client.mjs` - sidecar identity gate
- modified `src/delegation/local-helper.mjs` - the same gate in the delegation lane

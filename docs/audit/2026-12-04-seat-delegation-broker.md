# A seat reaches the model through the broker - and the three defects that wiring was hiding

Date: 2026-12-04. Actor: minimax (MiniMax Code). Project: `pc-manager`.
Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
**No commit was made. Git index empty.** Build -> show -> approval -> commit is the standing pattern.
Authority: `assignment.check(mode=mutate)` ALLOWED / ACTIVE_ASSIGNMENT_MATCH.

## 1. What this answers

The seat-delegation record (`2026-12-04-seat-delegation.md`) ended with a stated gap: the
broker's own task-creation path that carries `seat`/`job` had **no test**. The live proof
drove `runLocalHelper` directly, so the broker's threading was argued from reading, not
proven by running. This record closes that gap - and the tests found three defects in the
increment that was shipped that same night.

## 2. What was tested

`tests/seat-delegation-broker.test.mjs` - 7 tests, hermetic. `CIPHER_HOME` is a temp
directory set before the product modules are imported, and the model call is an injected
`runHelper`, so no test can reach port 8741, port 8788, a seat or a weight.

| Test | What it binds |
|------|---------------|
| named seat reaches the model | the seat named at creation is the seat handed to the model call; history, verification note and task view all name it |
| refusals | `SEAT_REQUIRES_LOCAL_HELPER` on an external specialist (seat and job); `LOCAL_HELPER_SEAT_MUST_BE_TEXT`; `LOCAL_HELPER_JOB_MUST_BE_TEXT` |
| named job reaches the model | the job is recorded on the task, reaches the model call and is published by the view |
| resident path unchanged | with no seat named: `seat: null`, `job: null`, same-model attribution, same-model note |
| cancel stops a seat turn | the controller handed to the model call is aborted; the run never reports COMPLETE |
| shutdown cancel stops a seat turn | `cancelAll('cipher_shutdown')` aborts a running seat turn |
| continuity sees a live seat owner | a running seat turn is classified ACTIVE; an aborted handle still fails closed |

## 3. The three defects - each proven by a failing test BEFORE the fix

First run, against the unfixed code: **7 tests, 3 pass, 4 fail**. The four failures are
three defects (the cancel defect appears on two paths: operator cancel and shutdown).

### 3.1 A cancelled seat turn kept generating

`src/delegation/broker.mjs` - `cancel()` aborted the controller only when
`running?.kind === 'local-resident'`. A seat run carries `kind: 'local-seat'`, so a cancel
reported `ok: true`, wrote CANCELLED, **deleted the admission handle** - and left the seat
generating tokens. The turn then finished on its own and its answer was discarded.

Two consequences, not one: the model was not stopped, and because the handle was gone the
`active.size > 0` admission gate could admit a SECOND local turn while the cancelled one was
still in flight. The same hole applied to `cancelAll('cipher_shutdown')`.

Failing assertion: `A CANCELLED SEAT TURN MUST STOP GENERATING` - `false !== true`.

The abort chain below the broker was checked by reading and is sound: `local-helper.mjs`
passes `signal` into `seatChat`, `seatChat` spreads it into `chatB5`, and `chatB5` links an
external signal to its own controller and returns `reason: 'CANCELLED'`. The broker simply
never aborted. **Read, not measured live** - see section 6.

### 3.2 A live seat owner was reported as an unproven process

`src/continuity/delegation-snapshot.mjs` treated only `local-resident` as an in-process
local operation, so a `local-seat` handle fell through to the child-process projection:
`ownerKind: 'CHILD_PROCESS'`, `ownerPid: null`, `processAlive: false`. The classifier then
required a persisted pid and reported `LIVE_PROCESS_OWNER_NOT_PROVEN` for a turn that was
running. That direction is fail-closed, which is the safe one, but it is a false statement
about a live operation - and the continuity snapshot is what an operator reads to see what
is running.

Failing assertion: `a seat handle is a local in-process operation, never a child process` -
`'CHILD_PROCESS' !== 'LOCAL_SEAT'`.

### 3.3 The task record contradicted itself about who answered

A local-helper task is created with `attribution: { shared_model: true, independent_model:
false }`. When a seat served, the outcome's attribution went into `verification.attribution`
and the note said an independent model had answered - while the task's OWN `attribution`
kept claiming the resident model had. `status()` and `list()` return that field, so a reader
of the record would be told the wrong model produced the answer.

Failing assertion: `the task record must not claim the resident answered` - `false !== true`.

## 4. The fixes

1. `broker.mjs` - `LOCAL_CONTROLLER_KINDS = new Set(['local-resident', 'local-seat'])`, and
   `cancel()` aborts for any kind in that set. Both local kinds have no pid and are stopped
   through their own controller.
2. `broker.mjs` - on a successful local dispatch, `latest.attribution = { ...latest.attribution,
   ...(outcome.attribution || {}) }`. The outcome is the truth about who answered; for a
   resident turn the merge changes nothing.
3. `delegation-snapshot.mjs` - a `local-seat` owner is projected as a local in-process
   operation with `ownerKind: 'LOCAL_SEAT'`.
4. `mission-inspector.mjs` - `localSeatOwnerMatched` mirrors the resident match, the ACTIVE
   reason is `CURRENT_TASK_BOUND_LOCAL_SEAT_HANDLE_MATCHED`, and the fail-closed codes are
   `LIVE_LOCAL_SEAT_OWNER_NOT_PROVEN` / `FRESH_LOCAL_SEAT_OWNER_OBSERVATION_UNAVAILABLE`.
   Every resident code string is byte-identical to what it was.

## 5. Evidence

| Run | Result |
|-----|--------|
| new file, unfixed code | 7 tests, 3 pass, 4 fail, exit 1 |
| new file, fixed code | 7 tests, 7 pass, 0 fail, exit 0 |
| affected files after the fix | continuity-delegation-snapshot 12/12, delegation-local-helper 13/13, delegation-local-project-evidence 2/2, seat-delegation 11/11, l3-dispatch-integrity 3/3 |
| **full suite from the repo root** | **785 tests, 780 pass, 0 fail, 5 skipped, exit 0, 225,852 ms** |

The previous full suite was 778 tests / 773 pass / 0 fail / 5 skipped. The seven new tests are
the whole delta; nothing regressed.

One apparent failure was my own harness mistake, recorded so it is not mistaken for a
regression: `delegation-broker-reconcile.test.mjs` spawns a child that imports `./src/...`
from the process working directory, so running it from the session workspace fails with
`ERR_MODULE_NOT_FOUND`. Run from the repo root it passes, and it is inside the green full
suite above.

## 6. What is NOT proven

- **No seat ran live tonight.** The live seat proof in `2026-12-04-seat-delegation.md`
  stands unchanged; these fixes are covered by hermetic tests only. A real cancel of a real
  seat turn has not been observed.
- **The HTTP route `POST /api/delegation/local` is still unexercised** - it needs an operator
  session, and the 401s from 8741 and 8788 are not worked around.
- **Nothing in the product starts a seat engine.** A seat must already be running and
  configured; the product can address one, not launch one.
- **No commit.** Git index empty.

## 7. Files

New: `tests/seat-delegation-broker.test.mjs`, this record.
Modified: `src/delegation/broker.mjs`, `src/continuity/delegation-snapshot.mjs`,
`src/continuity/mission-inspector.mjs`.

## 8. Git state at the end of this record

Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
Git index empty. No commit, no stage, no stash, no reset.

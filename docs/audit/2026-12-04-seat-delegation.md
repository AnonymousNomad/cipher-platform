# A seat may serve a delegation turn - the wiring, the tests and a live proof

Date: 2026-12-04. Actor: minimax (MiniMax Code). Project: `pc-manager`.
Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
**No commit was made. Git index empty.** Build -> show -> approval -> commit is the standing pattern.
Authority: `assignment.check(mode=mutate)` ALLOWED / ACTIVE_ASSIGNMENT_MATCH.

## 1. What this answers

The seat team (`src/models/seats.mjs`, `seat-router.mjs`, `src/engine/seat-client.mjs`,
21 tests, two engines proven answering at once) was built and proven on 2026-12-04,
but nothing in the product could ADDRESS a seat: the route was untouched and no
control existed. The operator asked for a team of local models that works for him.
This record is the wiring that makes a seat usable, and the proof that it works.

## 2. The decision: delegation, not the chat face

Four facts decided the shape, and each one is recorded, not assumed.

1. **01 CHAT carries a surface law.** `design-instrument-chat.css` states: "The model
   selector is not on this surface. Switching the served model is a production model
   swap, which this assignment does not authorise, so no control is drawn for it - not
   even a disabled one." A seat control on that face would look and behave like the
   selector the surface refuses.
2. **In production no seat endpoint is configured**, so a control there would be a
   control that cannot act - the placeholder law.
3. **The resident loop always offers tools.** `residentTurn` clamps `maxTools` to at
   least 1 and always pushes the tool protocol. No sidecar seat has a TOOL/AGENT/REFUSE
   battery, so handing a seat to `residentTurn` as a chat function would give an
   un-batteried model the tool surface.
4. **A delegation lane already existed with exactly the right shape**: bounded,
   tool-free, fresh context, no memory write, lineage and receipts
   (`src/delegation/local-helper.mjs`).

So a seat serves a **local-helper delegation turn**. The operator asks Cipher; Cipher
delegates; a named seat may serve it. The chat route was NOT changed and the resident
turn path is byte-identical - with no seat named, every code path is the one it was.

## 3. What was built

| file | change |
|------|--------|
| `src/delegation/local-helper.mjs` | `runLocalHelper` resolves a named seat or a job, admits the seat by its OWN identity gate, sends through the seat client, and reports honest attribution |
| `src/delegation/broker.mjs` | `create` / `createLocalHelper` accept `seat` / `job`, record them on the task, refuse them for a non-local-helper, and the dispatch and the verification note follow the seat |
| `src/workstation/index.mjs` | `local_helper_create` passes `seat` / `job` through |
| `src/server.mjs` | the local-helper route allows `seat` and `job`; new read-only `GET /api/seats` |
| `src/models/seats.mjs` | `seatProjection()` - the team, readable, with no digest and no token path |
| `tests/seat-delegation.test.mjs` | 11 hermetic contract tests (new) |
| `scripts/prove-seat-delegation.mjs` | the live proof (new) |

## 4. Every refusal, and why it exists

| refusal | why |
|---------|-----|
| `LOCAL_HELPER_SEAT_UNKNOWN` | a name that is not in the table is not guessed at |
| `LOCAL_HELPER_SEAT_AND_JOB_BOTH_NAMED` | one request, one selector |
| `LOCAL_HELPER_SEAT_NOT_A_SIDECAR` | the resident is the default and needs no name |
| `LOCAL_HELPER_SEAT_NOT_CONFIGURED` | an unconfigured seat is refused, NEVER replaced by the resident - a silent fallback would misreport who answered |
| `LOCAL_HELPER_SEAT_UNREACHABLE` | an absent seat is not a resident turn |
| `LOCAL_HELPER_SEAT_IDENTITY_MISMATCH` | the bytes answering must be the pinned bytes |
| `LOCAL_HELPER_NO_SEAT_FOR_JOB` | names every seat it considered and why each was set aside |
| `SEAT_REQUIRES_LOCAL_HELPER` | a seat is a local engine endpoint; an external specialist has its own route and egress statement |

The existing tool boundary still applies to a seat turn: a turn whose result carries a
tool call fails as `LOCAL_HELPER_TOOL_BOUNDARY_VIOLATION`.

## 5. What the records say when a seat answers

- The projection handed to the model says the turn is served by a **separate local
  engine endpoint**, not the resident. The resident wording is used only when the
  resident answers.
- Attribution is `shared_model: false, independent_model: true` plus the seat id, its
  label and the model file.
- The engine block names the seat.
- The task record, the task view and the dispatch status all carry the requested seat.
- The verification note changes: independent-model output is not the resident, and a
  different model agreeing is not proof.
- `GET /api/seats` publishes no digest and no token path - it answers "who could answer
  and what may it be asked".

## 6. Tests

`tests/seat-delegation.test.mjs`: **11 tests, 11 pass, 0 fail.** Every fetch is stubbed
and counted, both token files are temp files the test writes, and every test asserts the
full origin of every request - no test can reach 8741 or 8788.

- with no seat named the resident path is unchanged
- an unknown seat is refused and the resident is never asked
- an unconfigured seat is refused, with no fallback to the resident
- naming the resident as a seat is refused
- naming both a seat and a job is refused
- a configured seat serves the turn and nothing is sent to production
- a seat whose engine reports different bytes is refused before any chat request
- a seat that cannot be reached is refused, not replaced by the resident
- a job picks the measured preference, and refuses when nothing is configured
- a tool boundary violation still fails a seat turn
- the seat projection carries no digest and no token path

Full suite on the final source: **778 tests, 773 pass, 0 fail, 5 skipped, exit 0,
220,995 ms.** The previous run on this branch was 767/762/0/5, so the 11 new tests are
added and nothing regressed.

## 7. The live proof

`scripts/prove-seat-delegation.mjs`, seat `distill-cpu` on 127.0.0.1:8793, run on the
**certified** engine `E:\covert-engine-r7\covert-engine.exe` (executed, never written;
its working directory was the scratch home).
Artifact: `artifacts/seat-delegation-2026-12-04T12-25-10-941Z/report.json`.

| | measured |
|---|---|
| seat ready after | 25,696 ms |
| identity vs registry pin | matches |
| named-seat turn | answered, 316 chars, 24,496 ms wall |
| attribution | `independent_model: true`, seat `distill-cpu`, `shared_model: false` |
| tool calls | 0 |
| job-routed turn (`job: sidecar`) | routed to `distill-cpu`, answered, 25,677 ms |
| unknown seat | refused `LOCAL_HELPER_SEAT_UNKNOWN`, 0 ms |
| `GET /api/seats` | 200, `cipher-seat-table/1`, 6 seats, no digest, cloud reported not built and not authorised |
| every request origin | `127.0.0.1:8793` only |
| ports before and after | 8741 = 11208, 8788 = 2336, unchanged; 8793 closed |

Verdict `PASS_SEAT_DELEGATION`, no failed checks.

The answer itself was correct and one sentence long, with a repetition artifact from
that 2.6B sidecar model. That is recorded rather than smoothed: the seat answered, and
the quality of a small sidecar is its own matter.

## 8. What this does NOT prove

- **The HTTP route was not exercised end to end.** `POST /api/delegation/local` needs an
  operator session; the live proof drove `runLocalHelper` directly, which is the product's
  own delegation path but not the HTTP envelope. The route change is one allow-list line.
- Only the CPU sidecar seat was run tonight. The GPU seats were measured earlier and
  were not re-run.
- Nothing in the product starts, stops or reconfigures an engine. A seat must be started
  by the operator or by a proof script, and its endpoint configured.
- No seat is an agent brain. The router still refuses an autonomous request to every
  sidecar seat, and the coding seat still cannot lead anything because of its empty reply.
- Production CHAT on 8741 was not contacted and has still never been observed answering.
- The cloud half of the loop is named in the projection as not built and not authorised.

## 9. The CHAT control - my decision, and the alternative

No seat control was drawn on 01 CHAT, for the two reasons in section 2.

If the operator wants a control, my recommendation is that it belongs where delegation
already lives - a job/seat selector on the WORK surface or a command-centre element -
and not on the chat face, which stays the resident's.

## 10. Not authorised, not done

No commit. No download. No network egress. No production restart, model swap or provider
change. The certified artifacts `E:\covert-engine-r7` and `E:\covert-engine-r6-swa` were
executed only, never written. The North storage gate stayed RED. Ports 8741 and 8788 were
never touched.

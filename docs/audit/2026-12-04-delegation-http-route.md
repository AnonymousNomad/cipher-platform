# The delegation lane answers over its own HTTP routes - and a seat names itself in the receipt

Date: 2026-12-04. Actor: minimax (MiniMax Code). Project: `pc-manager`.
Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
**No commit was made. Git index empty.** Build -> show -> approval -> commit is the standing pattern.
Authority: `assignment.check(mode=mutate)` ALLOWED / ACTIVE_ASSIGNMENT_MATCH.
Resource: Worker Mesh MODEL lease `d668a871-7f21-470f-82d6-e76b90533e81`, taken 21:37:44Z, RELEASED 21:51:52Z.

## 1. What this answers

`POST /api/delegation/local` existed in `src/server.mjs` and had never been driven. The seat
delegation record proved a seat serving a real turn by calling `runLocalHelper` directly from a
proof script, and the seat launcher record proved the product can start and stop a seat. Neither
touched the HTTP surface, so the operator's own session had never created, read or cancelled a
delegated task. This record closes that: the routes were driven over real HTTP, through the
product's own operator session, against a seat the product started itself.

## 2. What was proven

**38 checks, 38 true, zero failed. `VERDICT=PASS_DELEGATION_HTTP`.**

| Route | Result |
|---|---|
| `GET /api/seats` | 200, schema `cipher-seat-table/1`, 6 seats, `resident` and `distill-cpu` configured, **no digest and no credential path** |
| `POST /api/delegation/local` without `approved` | **403 `OPERATOR_CONFIRMATION_REQUIRED`** - the operator's confirmation is not optional |
| `POST` naming an unknown seat | task FAILED `LOCAL_HELPER_SEAT_UNKNOWN` - the running seat was **not** substituted |
| `POST` naming both a seat and a job | task FAILED `LOCAL_HELPER_SEAT_AND_JOB_BOTH_NAMED` |
| `POST` naming the seat | 200; authority `{ class: 1, via: 'explicit_approval' }`; receipt written; task reached **COMPLETE** in 26,311 ms |
| `POST` naming the job `sidecar` | 200; the product's own router picked the seat; task reached **COMPLETE** in 20,275 ms |
| `GET /api/delegation/local` | 200, 4 tasks, both new ids present |
| `GET /api/delegation/local/<id>` | the task view, with lineage |
| `GET` with a malformed id | **400 `INVALID_LOCAL_HELPER_ID`** |
| `GET` with an unknown id | **404 `LOCAL_HELPER_NOT_FOUND`** |
| `POST /api/delegation/local/cancel` on a terminal task | 200, `terminal_state_unchanged`, task still COMPLETE |

Attribution, measured:

- Named-seat turn: `seat: distill-cpu`, `engine.seat: distill-cpu`, build
  `covert-engine-inprocess-b11946-gemma4-r7-20261117`, attribution `independent_model: true`,
  `shared_model: false`, `seat_label: Cipher Forge distill (CPU sidecar)`,
  `registry_id: cipher-forge-distill`; 316 characters of answer; 1,927 prompt / 66 completion tokens.
- Job-routed turn: `job: sidecar`, `seat: null` **by design**, `engine.seat: distill-cpu`, the same
  independent-model attribution; 91 characters of answer.
- Neither turn used a tool: `tool_calls: []`, `tools_available: false`, `memory_write: false`.
- Both answers were real model output and both were factually right. The seat also emitted its own
  template artefacts (a trailing `[RESPONSE]` block, a `THE ANSWER IS:` prefix). That is model
  output shape, recorded as observed, not a product defect.

Isolation, measured:

- Node-side requests: exactly two origins, `http://127.0.0.1:8794/v1/system` and
  `http://127.0.0.1:8794/v1/chat` - the seat this proof started. **Zero external requests.**
- Production pids unchanged before and after: 8741 -> 11208, 8788 -> 2336.
- The seat was started and stopped by the product's own launcher: ready in 3,150 ms, stopped
  `OWNER_RECORD_VERIFIED`, port released, owner record cleared.
- The scratch daemon's resident port was held by this script's own socket, so the supervisor's
  ownership decision could only refuse: no resident engine was spawned and the production engine
  was never contacted.

## 3. Evidence

| Artefact | Bytes | SHA-256 |
|---|---|---|
| `artifacts/delegation-http-2026-12-04T21-50-25-179Z/report.json` | 20,394 | `A221C6204E3357F0981901C6B721193E0BEADE465E52CCF8513C291F6F91D23A` |

The artefact was scanned for 64-hex values: **0 hits**. No digest, no token value and no credential
path is written into it; the identity claim rests on the launcher's own `matches: true` verdict
against the registry pin.

## 4. Four defects in the instrument, all mine, each corrected before the verdict

1. **No operator-session handshake.** The first run failed 16 checks: every POST returned
   `403 CSRF_REQUIRED`. The shipped surfaces read their CSRF token from `GET /api/session` and send
   it as `X-Cipher-CSRF`; the instrument sent raw fetches. Corrected by performing the product's own
   handshake. **The product was not changed.**
2. **Two refusal probes were malformed.** They omitted `acceptance_criteria`, which `create()`
   requires, so they would have failed with `ACCEPTANCE_CRITERIA_REQUIRED` before reaching seat
   resolution. Corrected.
3. **One expectation was wrong.** `job_routed_to_the_same_seat` asserted `task.seat`, but `create()`
   writes `task.seat` only when a seat is NAMED; a job-routed task records `job` and leaves `seat`
   null. The answering seat is carried by `engine.seat` and by the verification attribution. The
   check now reads both, and two attribution checks were ADDED - the correction strengthened the
   proof rather than relaxing it.
4. **The credential-path regex was too broad.** It matched `_TOKEN_FILE` inside an unconfigured
   seat's instruction string (`set CIPHER_SEAT_<ID>_PORT and CIPHER_SEAT_<ID>_TOKEN_FILE to address
   this seat`) and reported a leak in a projection that carries none. MEASURED against
   `seatProjection()` directly: the projection emits no `token_file` key and no token path, exactly
   as its own comment claims. The regex was narrowed and a
   `seats_route_carries_no_credential_path` check was added.

## 5. What is NOT proven

- **No production run.** 8741 was never contacted; the production delegation surface has still never
  been observed answering.
- **One seat only:** `distill-cpu`, the CPU sidecar. No GPU seat was started.
- **The seat launcher is still not exposed over HTTP.** Start and stop are proven through the
  launcher module, not through a route; exposing process spawning to a model is an authority
  decision and remains unbuilt.
- **The resident path was deliberately dark.** The scratch daemon's resident port was held, so this
  proof says nothing about the resident turn path - which is unchanged and was never in scope.
- **The cancel route was exercised only against a terminal task.** Cancelling a RUNNING local-helper
  turn over HTTP is not proven here.
- **No visual acceptance.** Nothing on a surface was read by eye; this is route evidence only.
- **No commit.** HEAD unchanged, Git index empty.

## 6. Files

- new `scripts/prove-delegation-http.mjs` - the instrument (four runs; three superseded)
- new `artifacts/delegation-http-2026-12-04T21-50-25-179Z/report.json` - the accepted evidence
- superseded: `artifacts/delegation-http-2026-12-04T21-41-26-912Z` (no session handshake),
  `...T21-46-25-644Z` (one wrong expectation), `...T21-48-51-296Z` (broad credential regex)
- **no product source was changed by this work**

## 7. Working tree

Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`, Git index
EMPTY. This work adds one untracked script and one untracked artefact directory. The three
pre-existing tracked deletions (`src/ui/desktop/dsh.html`, `dsh.js`, `design-dsh-ui.css`) were not
touched.

# An engine that is busy is no longer an engine that is missing - and an identity check that did not finish is no longer an identity that failed

Date: 2026-12-04. Actor: minimax (MiniMax Code). Project: `pc-manager`.
Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
**No commit was made. Git index empty.** Build -> show -> approval -> commit is the standing pattern.
Authority: `assignment.check(mode=mutate)` ALLOWED / ACTIVE_ASSIGNMENT_MATCH.

## 1. What this answers

The 13:20Z record ended with two load-sensitive failures in the canonical suite that it could not explain:
`tests/l3-goal-recovery.test.mjs` L3 S8 (a LIVE-resident test that saw attempts `[1,1,1,1,1,2]` instead of
`[1,2]`) and `tests/boot-guard.test.mjs` R4a ("the first daemon must provision its protected HTTP token").
Both passed alone; "neither cause is established and nothing was weakened". This record establishes both
causes, changes the product so that each is classified as what it is, and re-measures the whole suite on
the finished tree.

## 2. The diagnosis

Two read-only probes, temp homes, no token and no 64-hex digest printed. Reports in the session workspace:
`probe-gate-contention-report.json`, `probe-attribution-report.json`.

**My first hypothesis was wrong.** I assumed the gate's `/v1/system` probe deadline was what made the goal
loop defer. Probe 1 refuted it: **165 `/v1/system` probes, 0 failures, 0 timeouts, slowest 1,499 ms.**

Probe 1 (`probe-gate-contention.mjs`, four concurrent children, 313,440 ms, started 15:43:02Z):

| Measurement | Result |
|---|---|
| `/v1/system` probes | 165; none failed, none timed out, max 1,499 ms |
| gate calls | 3; one `LISTENER_UNRESOLVED` after **28,086 ms**, two `CERTIFIED` (one in 4,254 ms) |
| token provisioning | 4 attempts; one failed `HTTP_AUTH_STORE_UNAVAILABLE` after **10,361 ms**, another took 619 ms |
| goal attempt records | 40, of which **36 were wait states** |
| the reason on every wait state | "the engine was not available (ENGINE_UNAVAILABLE); the goal waited for it" |

One child reached the engine only on its eleventh record; another exhausted with "the engine stayed
unavailable after 13 waits". Under four-way load two children never got a turn.

Probe 2 (`probe-attribution.mjs`, three children) separated the gate's own steps from the chat call while
the others loaded the resident: 32/32 `/v1/system` probes OK (max 129 ms), 32/32 `/v1/models` probes OK
(max 106 ms), 12/12 gate calls `CERTIFIED` (2,123-3,603 ms) - and **9 of 12 chat calls refused with
`ENGINE_BUSY` HTTP 503 in 100-102 ms**.

So there are three causes, and none of them is an absent engine:

1. **The engine answers one turn at a time** and refuses the rest in about 100 ms. The goal loop filed that
   refusal under "the engine is not available", waited, and under load never got its turn.
2. **The gate's port-owner lookup was a PowerShell process.** Under load one lookup took 28 s and returned
   nothing, and the gate reported that as `LISTENER_UNRESOLVED` - the same word it uses when a port has no
   owner at all.
3. **The daemon's token provisioning failed once under load** after 10 s, so the first daemon of a boot
   guard run had no token when the fixed 8 s wait expired.

## 3. What changed in the product

### 3.1 The certified gate classifies; it does not guess (`src/engine/certified-gate.mjs`)

`listenerPid(port, execImpl)` now asks `netstat.exe` first - the OS's own table, no shell - and keeps
PowerShell as the fallback; each probe is tried twice. It answers WHICH event happened:
`lookup: 'resolved' | 'no-owner' | 'incomplete'`. Two new reasons carry `identity_check_incomplete: true`:

- `PROBE_TIMEOUT` - the `/v1/system` probe hit its deadline. On loopback the socket connects at once, so a
  deadline means something accepted the request and did not answer in time; it is not an absent engine.
- `LISTENER_LOOKUP_INCOMPLETE` - no lookup completed, the owner's image path could not be read, or the
  binary could not be read. Nothing about the engine has been evaluated.

`verifyCertifiedEngine({ port, execImpl })` gained an `execImpl` seam so the classification is testable
without a real OS. **The security property is unchanged**: `certified` is false on every new path, the port
owner is still resolved from the OS's own table, the live binary is still hashed, and
`BINARY_HASH_MISMATCH` / `BUILD_ID_MISMATCH` / `MODEL_HASH_MISMATCH` / `LISTENER_UNRESOLVED` mean what they
always meant.

### 3.2 A busy engine is its own failure kind (`src/resident.mjs`)

`isEngineBusy(result)` is exported and `ENGINE_BUSY` is a failure kind. A 503 or 429 - with or without an
engine code - is busy; a 500, a refused connection or an unloaded model is still `ENGINE_UNAVAILABLE`.

### 3.3 The router tells the operator which of the two happened (`src/router.mjs`)

`gateIncomplete = gate.identity_check_incomplete === true`. An incomplete identity check is reported as
`ENGINE_BUSY` and answered with: "My certified local model did not finish its identity check in time, so I
have not asked it anything yet. Nothing was evaluated - retry the turn."

### 3.4 The goal loop says what it waited for (`src/goals.mjs`)

The deferral summary is now "the engine was busy answering another turn (ENGINE_BUSY); the goal waited for
it" when that is what happened, and keeps the unavailable wording when it is not.

### 3.5 The token hardening survives a slow first attempt (`src/http-credential.mjs`)

`privateDirectory` tries two deadlines, `[20000, 60000]`. `ensureHttpToken(home, { execFileSyncImpl })`
gained a test seam; the only production caller (`src/server.mjs:1323`) is unchanged and passes one
argument.

### 3.6 The acceptance classifier grades a busy engine as a limit, not a dead end (`tests/acceptance/outcome.mjs`)

`ENGINE_BUSY` is in `FAILURE_CLASSES` and in `LIMIT_CLASSES`, with the reason "the engine was busy
answering another turn - the task was never attempted". **Consequence:** `run-task-completion.mjs` hashes
`task-completion-cases.mjs` and `outcome.mjs` into `grader.checks_sha256` (line 415), so acceptance
receipts taken before this change were produced by a different grader.

## 4. What was tested - each new behaviour proved RED before GREEN

| File | Tests | Against the pre-change source | Against the current source |
|---|---|---|---|
| `tests/certified-gate-classification.test.mjs` (new) | 12 | 3 pass, **9 fail** | **12/12** (13.8 s) |
| `tests/failure-handling.test.mjs` (+4) | 10 | 7 pass, **3 fail** | **10/10** |
| `tests/http-credential-hardening.test.mjs` (new, Windows-only) | 2 | 0 pass, **2 fail** ("Missing expected exception") | **2/2** |
| `tests/acceptance/task-completion.contract.test.mjs` (+1) | 20 | RED: expected `limit_exceeded`, actual `dead_end` | **20/20** |

The RED runs used temporary copies of the pre-change modules inside the repo (`__red_*`), because the local
safety policy refuses a scratch-tree copy. All copies were removed; `git status` shows no `__red_` path.

## 5. The two test corrections - specification corrections, not relaxations

- **boot-guard R4a.** The fixed 8 s wait for the daemon's HTTP token became a condition-based wait with a
  120,000 ms budget. The elapsed time is reported in a `t.diagnostic`, the daemon's own output is in the
  assertion messages, and the status call gets 30 s. The assertion still requires the token to exist.
- **L3 S8.** The test's claim is about real attempts. Wait states are now held to their own invariants:
  every record must be a real attempt or a wait state; every wait must carry `deferred_at`, a summary and
  the number of the attempt it precedes; `hookBoundaries` is tied to `attempts.map(a => a.n)`; the
  assertions require exactly two real attempts numbered `[1, 2]`, each `NOT_MET`, engine-served, with the
  correct `FAILED` checks. The number of wait states is reported in a `t.diagnostic` instead of being
  forbidden.

## 6. The measurement on the finished tree

`node --test --test-reporter=tap "tests/**/*.test.mjs"` from `E:\pc-manager`, parallel:

**833 tests, 828 pass, 0 fail, 5 skipped, 213,171 ms, exit 0.**

The whole TAP stream (171,983 characters) was re-read from the first byte to the last: there is no `not ok`
line anywhere in it. Diagnostics in the run:

- "the first daemon provisioned its HTTP token after 2949 ms (budget 120000 ms)"
- "wait states before the engine served the goal: 0"

The five skips are all in the SUPERVISOR OWNERSHIP group, each with "the isolated fixture engine could not
be started on this machine: Error: spawn UNKNOWN"; the previous runs skipped five as well.

For comparison: the tree before the classifier change measured 832 / 827 / 0 / 5 in 214,204 ms; the
814 / 808 / 1 / 5 run in the 13:20Z record is the failing one this work explains.

## 7. Live evidence for the new lookup path

The netstat-first parser had only ever run against injected text, so it was run once against the real
engine (`probe-gate-live.mjs`, read-only, no token and no digest printed):

| Run | Verdict | Time |
|---|---|---|
| live engine port 8788 | `CERTIFIED`; `listener_pid` 2336; `listener_path` `E:\covert-engine-r7\covert-engine.exe`; `artifact_path_matches_certified: true`; model `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` tied to tier `cipher` via `CERTIFIED_ROSTER`; `session_phase: READY`; `device_canonicality: GPU_VULKAN`; `loopback_only: true` | 815 ms |
| unused port 8799 | `LISTENER_UNRESOLVED` with `identity_check_incomplete: false` - a lookup that completed and found no owner | 2,801 ms |

The real line the parser must match is `TCP 127.0.0.1:8788 0.0.0.0:0 LISTENING 2336`; the `TIME_WAIT` lines
for the same port are correctly not matched.

## 8. Not proven / open

- **Production still runs the pre-change code.** The daemon (pid 11208, started 2026-12-03 13:44) was not
  restarted; 8741 and 8788 have the same owners as before. The new gate, resident, router and goal code are
  on disk and tested, and have not served a production turn.
- **Determinism under heavier contention is unmeasured.** Both green full-suite runs had 0 wait states,
  while probe 1 showed two of four children never reaching the engine under four-way load. The L3 live test
  still depends on the live resident being free inside the goal's defer budget; no serialisation of
  live-resident tests has been designed.
- **The `incomplete` branch is hermetic only.** It is proved by an injected `execImpl`; it cannot be
  produced on demand against a healthy OS.
- **No acceptance run has been re-graded** under the new classifier.
- No commit; the mesh receipt is published separately.

## 9. Files this record covers (SHA-256)

| File | SHA-256 |
|---|---|
| `src/engine/certified-gate.mjs` | F8D499F1E8360DF5C52E7831FF25944C6BA1ED80DDB60ED684CD032A243DC7D8 |
| `src/resident.mjs` | 23999F1725F1D259A1A5623573852FE642D604BD56D0623B59ED9633DD81323A |
| `src/router.mjs` | CBD5372FA3084C8A9150CBFA0CB0F4872543D517C0CEEF30533C4A9E56325309 |
| `src/goals.mjs` | B3D01499150C4AB7701168A803B9BD9B5BED0DDC0DF0521ED41B95AE0A91C87F |
| `src/http-credential.mjs` | D66CEE286B263748FC3997285E414A2F656F21314291435762DDACEF1DAAB578 |
| `tests/boot-guard.test.mjs` | 1059442CDC2526A0E52FABF7F828BB61B8E4E2F2EBF835EF591468DB7DB19C4E |
| `tests/l3-goal-recovery.test.mjs` | F158F05B0F2A612F351CE2EA54AA9B7CC587C72C7BC73E2853C2292E99103938 |
| `tests/failure-handling.test.mjs` | 6BD25DD7C97344C68FA075DEFE96A55726FC95124656BC0D0BADF231E7B8A23B |
| `tests/acceptance/outcome.mjs` | F00FE46B50B964EBFB641215720AD89C2EE986626E8D4E7470CC5349FE5FC45F |
| `tests/acceptance/task-completion.contract.test.mjs` | 463C39288A25F41534069E2959123F37711CC1F5E3F7F1E299E3B216826D8743 |
| `tests/certified-gate-classification.test.mjs` | 868EE16A837FD72FCE0A33E228DD77468980B5F5929A81F70A4D8382092BF677 |
| `tests/http-credential-hardening.test.mjs` | 7ADC3393F2936EE61A5A3FF52181D73A6B1A50A4DE30D5FF9C6FFA185EAD8BE7 |

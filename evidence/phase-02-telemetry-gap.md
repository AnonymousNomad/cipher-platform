# Phase 2 — model server telemetry: gap analysis

**Date:** 2026-12-08 · **Status:** WRITTEN — analysis only. No fix is implemented in this step.

**Gate:** ledger row 2 — "a client killed and restarted mid-session loses no receipt, and the warm slot
is either restored or its loss reported."

---

## The requirement

From the master goal, phase 2: "Telemetry on every turn: TTFT measured from the start of the request,
tokens/s, token counts, exit codes, receipt id, and the reused-token count."
`phases/phase-03-model-server.md` work item 3 carries the same list, as gap **G13**.

## What was read, this session

| file | what was read |
|---|---|
| `src/engine/turn-state.mjs` | the truth layer: `open`, `setPhase`, `markActivity`, `addTokens`, `addTiming`, `addDecodeMs`, `close`, `snapshot` |
| `src/resident.mjs:2139-2141` | the only caller of `addTiming` |
| `src/execution-trace.mjs` | the usage allowlist that preserves `reused_tokens` |
| `src/engine/covert-client.mjs` | searched for any TTFT computation |
| `src/evidence.mjs`, `src/store.mjs` | the ledger append path |

## What already exists, and it is good

The turn record at close carries: `id`, `seq`, `source`, `opened_at`, `closed_at`, `phase`, `activity`,
`tokens`, `engine_tps`, `ttft_ms`, `decode_ms`, `wall_ms`, `calls`, `model_calls`, `outcome`, `reason`,
`tps`, `tps_source`.

The module's own rules are stated in the file and are worth keeping verbatim in the record: a phase is
only ever set from a real engine event and **there is no timer in the file** — "a heartbeat that runs on
a clock is decoration, not truth"; a turn that never closes is a **fault, not a green light**, and the
close sits in a `finally` block at the one choke point every turn passes through; tokens and tps are
**null until the engine reports them, never zero and never a guess**; the state is memory-only so a
daemon restart starts honest; concurrent turns are counted, not merged. `tps` is derived from the engine's
own numbers, with a labelled wall-clock fallback used only when the engine reports nothing — and the file
records the failure that produced the rule: an early build derived 150 tok/s from a 6-token reply the
engine itself reported as 27.68 tok/s.

## Gap 1 — TTFT is the engine's number, not the platform's (VERIFIED)

`src/resident.mjs:2141` passes `eng.ttft_ms` straight into `addTiming`. A search of
`src/engine/covert-client.mjs` for `ttft`, `time_to_first` and `first_token` returns **nothing**, so the
client does not compute TTFT itself.

The requirement is TTFT **measured from the start of the request, including prefill**. D07's benchmark
point 2 says the same and adds that a false TTFT is worse than no TTFT, and the interim contract records
that r7's own defect list shows this.

**Consequence:** the platform cannot currently distinguish a slow prefill from a slow first token, and a
turn's TTFT is only as honest as the engine's own report.

## Gap 2 — no exit code and no receipt id on the turn (VERIFIED)

`close()` accepts `outcome` and `reason` only. There is no exit-code field and no receipt id. Receipts do
exist elsewhere — `src/workstation/v0/receipt.mjs`, and the harness kernel records `receipt_id` per tool
call — but not per engine turn.

## Gap 3 — reuse is captured, not measured (VERIFIED)

`src/execution-trace.mjs` preserves `reused_tokens` as a numeric measurement, with the comment "Usage
counts are measurements, not credentials." So the value survives when the engine reports it.

The interim contract measured that r7 reports `reused_tokens: 0` and `COLD_PATH` on every reply while
demonstrably reusing context: the same 16-token prompt prefills in 13–17 ms, a different 16-token prompt
takes 207 ms. `phases/phase-03-model-server.md` says the platform "must therefore measure reuse in the
platform and never take r7's count as truth."

**Nothing in the product measures reuse today.** A search of `src` for reuse handling returns only
session-reuse guards, PID-reuse guards and the trace allowlist.

## Gap 4 — the evidence ledger appends without an fsync (VERIFIED)

`src/store.mjs:28` is `fs.appendFileSync(file, ...)` — synchronous, so a killed **client** loses nothing,
because the daemon still writes. A machine crash could lose the tail.

## What is blocked, and why

**Gaps 1 and 3 cannot be closed without the engine running.** Both need a live calibration: what the
engine reports for a cold prefix against a warm one, and what the platform's own request-start clock
measures beside it. The engine is not running, and `AGENT_NOTES.md` reserves starting an engine process
to the owner's explicit word in that turn.

Gaps 2 and 4 are engine-free, but they touch the live product.

## What was changed in the product during this phase

One change, **uncommitted**: `src/engine/supervisor.mjs`, 4 insertions and 3 deletions. A dead
`READY_TIMEOUT_MS` constant was replaced with a comment stating that no readiness timeout exists, and
the header comment's "~20 s" model-load claim was corrected to the measured 139–244 s. The supervisor's
own tests after the change: **15 tests, 9 pass, 0 fail, 6 skipped** — the skips need a real engine.

## What fixing the blocked gaps will take

**Gap 1 — the platform already has the clock it needs.** `resident.mjs` holds `callStarted` and uses it for
`wallMs: Date.now() - callStarted`. The stream callback `onDelta` fires on every delta, so its first call
is the first chunk arrival. A platform-side TTFT is therefore `firstDeltaAt - callStarted` — one timestamp
and one field, not a new subsystem.

The module's own rule has to be honoured. `close()` already labels where a rate came from: `tps_source` is
`engine`, `engine-decode` or `derived-wall`. The new figure must be labelled the same way, and the engine's
own `ttft_ms` must stay beside it, because the two answer different questions. The engine's number is
measured inside the inference loop; the platform's includes prefill and the stream's arrival path.

**Gap 3 — reuse cannot be read from the engine's count, so it must be measured against a baseline.** The
only measurable signal in the interim contract is the prefill difference: the same 16-token prefix in
13–17 ms, a different one in 207 ms. So the measurement compares the platform's own prefill-inclusive TTFT
for a repeated prefix against a novel prefix of the same length. That needs at least two live turns and a
recorded baseline, which is why it cannot be designed or verified with the engine stopped.

**Gap 2 — the receipt belongs where the turn opens.** A search of `resident.mjs` finds no `turnState.open(`
call, so the turn is opened by another module and `turnId` arrives as a parameter. A receipt id therefore
belongs at that opening point, not in the timing path.

**Gap 4 — durability is narrower than it first looked.** `appendFileSync` writes to the OS page cache
synchronously, so a killed **client** loses nothing and a killed **daemon** loses nothing either. Only a
machine crash or power loss can lose the tail. The gate is about a killed client, so gap 4 is **not** a gate
blocker; it is a durability improvement, and it should be opt-in per call rather than applied to every
append in the product.

## Correction — the measurement failed on this agent's instrumentation, not on the product

**Recorded 2026-12-08, after the fact. This supersedes the attribution in commit `4d748b6`.**

The measurement run of 2026-12-08 took no data, and the cause was in the driver, not in the engine or
the supervisor.

`src/engine/supervisor.mjs` exports two accessors. `engineState()` returns a **literal object** —
`running: false`, `ready: false`, `pid: null`, `restarts: 0`, `ownership: 'none'` — and the module then
does `let state = engineState();`. **It is the state initialiser, not a live accessor**, so it can never
report readiness. `supervisorState()` returns `{ ...state, stop_evidence: lastStop }` and is the live one.

The driver polled `engineState()` for the full 420 seconds. **The supervisor's readiness logic is sound:**
`tick()` calls `probeEngine()` and, when the engine reports ready, sets `running: true`, `ready: true`,
`phase`, `pid` and `ownership` on the live state.

**Two consequences for the record.** First, the `last_state` and `state_after` fields in
`evidence/phase-02-measurement.json` are the initialiser's constant and prove nothing about the run; the
machine evidence — a covert-engine process, port 8788 listening, 3867 MiB of the card in use — is what
shows the engine was serving. Second, the earlier reading that "the supervisor's state disagreed with the
machine" was **wrong in its attribution**: there was no disagreement, because the accessor that was read
does not observe anything.

The driver is corrected: it polls `supervisorState()`, and if the supervisor never reports ready it asks
the engine directly through `R7Client.system()` and checks `engine.model_loaded` and
`engine.session_phase`, recording which source decided readiness. A second engine session is required to
run it, and that needs the owner's word.

## Verified 2026-12-08 — where a turn opens, and what covers the record

The analysis above says the receipt "belongs where the turn opens, which is not `resident.mjs`". That was
an inference from a grep of `resident.mjs` alone. **It is now verified.**

- `src/engine/turn-state.mjs:323` exports the singleton:
  `export const turnState = createTurnState({ publish: (event) => bus.publish(event) })`.
- Three modules import it: `server.mjs:55`, `router.mjs:7`, `resident.mjs:32`.
- **Exactly one place opens a turn:** `src/router.mjs:1188` —
  `const turnId = turnState.open({ source: ctx.source || 'chat' })`.

`resident.mjs` therefore receives `turnId` as a parameter, which is why its timing path has nowhere to
create a receipt. **Gap 2's receipt id belongs at `router.mjs:1188`**, and the exit code belongs where the
turn closes.

**The record has a regression net.** `tests/turn-state.test.mjs` passes **15 of 15** against a correctly
set scratch home — 738 ms, exit 0 — so a change to the turn record can be made without guessing at its
current behaviour.

**Why no product change was made at this step.** Gap 2's fix is now precisely located, but phase 2 cannot
be verified end to end without the engine, and the product tree already carries one uncommitted change
from this phase. Changing `router.mjs` on an active branch with no way to verify the result would hand the
owner work he has to review blind.

## Measured 2026-12-08 — the corrected run

Engine started through `startSupervisor`, **ready after 68,157 ms**, stopped through `stopSupervisor`.
Stop verified: 0 covert-engine processes, port 8788 free, GPU 670 MiB of 6144. It terminated only the
process it owned — `owned_pid_at_stop: 40996`, `port_owner_at_stop: 40996`, `stopped: [40996]`,
`refused: []`.

Readiness came from the supervisor, not the fallback: the evidence carries no `ready_source`, and the live
state read `ready: true`, `phase: READY`, `ownership: owned`, `pid: 40996`.

### The platform-side TTFT now exists beside the engine's

Streamed turn: **`platform_first_chunk_ms` 273** against **`engine_ttft_ms` 220.80** — a 52 ms difference on
a 16-token prompt. The platform figure runs from before the request to the first byte of the stream, so it
carries connect and arrival; the engine's is measured inside the inference loop. Both are now recordable,
which is what gap 1 needed.

### The prefix-reuse evidence in the interim contract does NOT reproduce

| turn | prompt_ms | ttft_ms | decode_ms | reused_tokens | lookup |
|---|---|---|---|---|---|
| p1_first | 20.78 | 276.37 | 293.60 | 0 | COLD_PATH |
| p1_repeat | 11.22 | 224.23 | 248.94 | 0 | COLD_PATH |
| p2_novel | 12.93 | 222.65 | 244.07 | 0 | COLD_PATH |
| p1_again | 12.36 | 211.76 | 233.72 | 0 | COLD_PATH |

The interim contract states the same 16-token prompt prefills in 13–17 ms and a different one takes
**207 ms**, and concludes from that difference that the engine reuses context while reporting 0.
**That 207 ms figure does not appear in this run:** the novel prompt took 12.93 ms, no slower than the
repeats. The claim is **NOT REPRODUCED**. Whether the engine reuses at all at this prompt size, or whether
the contract measured a different configuration, is **NOT ESTABLISHED**.

### The supervisor's exit verdict disagrees with its own live state

The live state reported `ready: true`, `phase: READY`, `ownership: owned`, `pid: 40996`, and six requests
returned HTTP 200 with `model_loaded: true`. The exit verdict for that same process recorded
`reached_ready: false` and `never_ready: true`, with `last_output: "state_write_data: - writing memory
module"`.

That verdict feeds the restart guard — `if (reachedReady && uptimeMs >= 60_000) consecutiveFailures = 0;
else consecutiveFailures += 1;` — so a false "never ready" increments the failure counter and can drive
backoff or a placement refusal.

**Established:** the three facts are mutually inconsistent. **NOT ESTABLISHED:** the mechanism. Whether
`readyPid` was never set, or whether the pid compared at exit differed, was not determined.

### Ready time does not reproduce either

68,157 ms to ready, against the interim contract's 139,398 ms and 243,973 ms. Not reproduced; the cause is
not established.

### Throughput is deliberately not reported

`engine_tokens_per_sec` reads 3.41–4.28, but every turn generated exactly **one** completion token, so the
figure is dominated by fixed cost and is **not** a throughput measurement.

## Established 2026-12-08 — why the verdict said never-ready

`readyPid` is written in exactly two places: `startEngine()` sets it to `null` (line 701), and `tick()` sets
it to the owned pid (line 886) **only when `weOwnIt` is true**. The measurement's live state read
`ownership: 'owned'`, so `readyPid` was set to 40996. **Readiness detection was correct.**

The false verdict comes from the shutdown path. `terminateOwnedEngine` runs `taskkill` and then
immediately sets `child = null` and `owned = null`. The exit handler reads
`const exitedPid = child?.pid ?? null` — so when the termination came through the supervisor's own stop
path, **`child` is already null when the exit event arrives**, `exitedPid` is null, and `reachedReady` is
false.

**Consequence.** The handler then does
`if (reachedReady && uptimeMs >= 60_000) consecutiveFailures = 0; else consecutiveFailures += 1;`.
So a deliberate shutdown of a healthy, ready engine **increments the failure counter instead of resetting
it**, and that counter feeds the restart backoff (`RESTART_BACKOFF_MS` 15 s, `MAX_RESTART_BACKOFF_MS`
10 minutes). The guard exists to stop lag storms from failed starts; as written it also penalises clean
stops.

**NOT established:** the exact backoff schedule, because `schedule()` was not read. The direction of the
error is established; its magnitude is not.

**Fix shape.** Capture the pid before the handle is dropped — for example a module-level `terminatingPid`
set in `terminateOwnedEngine` before `child = null`, and `const exitedPid = child?.pid ?? terminatingPid`
in the exit handler. The ownership check is untouched: `verifyOwnership(record)` still runs before any
kill, so nothing about which processes may be terminated changes.

**Why it is not changed here.** The terminate path decides which processes may be killed. Nine of the
fifteen supervisor tests run without an engine; the six that exercise a live engine were skipped in this
session. A change to that path that cannot be verified against a live engine is not one to ship blind, so
the finding is recorded with its fix shape and the verification it needs.

## Which module the measurement drove — verified 2026-12-08

The daemon's engine path is `src/engine/provider.mjs`: `providerHealth`, `startProviderSupervisor`
(line 155), `stopProviderSupervisor` (line 159). That module imports from `./supervisor.mjs` at
lines 5–9, so **the supervisor is the implementation behind the provider's wrappers**.

The measurement drove `supervisor.mjs` directly rather than through the provider. Because the provider
wraps the supervisor instead of replacing it, the measured TTFT comparison and the exit-verdict defect
both describe the path the daemon uses. **The defect is not confined to a code path the product does not
run.**

**Resolved 2026-12-08:** the platform server's client-facing routes. A grep for route registrations in
`src/router.mjs` returned nothing at the time, so the surface a thin client connects to was unknown;
it has since been read and is recorded below. The daemon's entry point is known:
`src/main.mjs` boots with a single-instance lock, `--stop` shuts down gracefully through
`POST /api/shutdown` with a bearer token, and the server exposes receipts from the evidence ledger as
`mission_receipt` and `action_receipt` with a `receipt_id`.

## The platform's client-facing surface — read 2026-12-08

`src/router.mjs` registers **no** `/api/` paths: it is intent routing, not HTTP routing. The HTTP surface is
in `src/server.mjs`, roughly 120 routes.

**The turn endpoint a thin client calls is `/api/chat` (POST).** It is served by **two** modules —
`src/server.mjs:1396` and `src/http-server.mjs:188` — and `http-server.mjs:155` guards it with
`GUEST_ROUTE_DENIED` for anything that is not a POST, using an access principal. `/api/chat/history` (GET) is
in both, and `/api/turn` (GET) returns the turn snapshot.

**Engine control:** `/api/engine`, `/api/engine/restart`, `/api/engine/hold`, `/api/engine/release`.
**Receipts:** the receipts endpoint reads `mission_receipt` and `action_receipt` from the evidence ledger
and returns summary fields with a `receipt_id`.

**A scope observation, not a change.** The surface includes `/api/godot/export` and `/api/godot/presets`,
plus `/api/games/catalog` and `/api/games/adapter/<id>`. Godot is game-development tooling, which D03 assigns
to Covert Coder. This is the same question the `MOD_AUTHOR` mode raised, now visible at the HTTP surface.
Nothing was changed.

## The killed-client gate — run 2026-12-08, twice

**Attempt 1 failed on the instrument.** The driver treated a 200 from `/api/status` as readiness. The
daemon answered in 1,737 ms while the engine was still `STARTING`; the turn returned `outcome: fault`,
`reason: ENGINE_UNAVAILABLE`, 0 model calls, and no receipt. The client was killed at 1,500 ms, long after
the turn had already closed at ~478 ms. Fixed: readiness now waits for `/api/engine` to report `ready`.

**Attempt 2, with the engine ready after 37,024 ms:**

| observation | value |
|---|---|
| client killed at | 1,500 ms, abort confirmed |
| turn outcome | `ok` |
| model calls | 1 |
| turn duration | 11.96 s — opened 13:51:26.133, closed 13:51:38.097 |
| ttft_ms | 9,927.63 |
| tps and source | 3.4, `engine` |
| evidence ledger before → after | **3 → 3, no growth** |

**Established.** The server keeps the turn running after its client dies: the operator path has no abort
handling and the turn completed `ok` with one model call. That confirms the code reading — the guest path
cancels on client abort, the operator path does not.

**Established.** **No ledger entry of any kind was written for that turn** — not a mission receipt, not an
action receipt, nothing.

**NOT established, and it changes the gate.** Whether a chat turn is *supposed* to write a receipt. The
server's receipts endpoint filters for `mission_receipt` and `action_receipt`; a plain chat turn may
legitimately write neither. So the gate's phrase "loses no receipt" cannot be evaluated as written until it
is settled which receipt it means. As measured, a successful turn after a killed client leaves **no ledger
trace at all**.

**The warm slot.** The engine stayed `lifecycle: READY`, `session_phase: READY`, `model_loaded: true` after
the turn, and the supervisor reported `ready: true`, `phase: READY`, `ownership: owned`. The slot was not
lost — but whether it would be *restored* after a client restart was not exercised.

**Stop verified.** 0 covert-engine processes, ports 8742 and 8788 free, GPU 658 MiB of 6144.

## Resolved 2026-12-08 — what the gate's receipt means

**This supersedes the "NOT established" note above.**

`resident.mjs` — which owns the turn path — calls `record()` **zero times**. What writes to the evidence
ledger is exactly:

| kind | written by |
|---|---|
| `boot` | `main.mjs:198, 200, 203, 208` — roster tier, fallback, selection error, engine reachability |
| `shutdown` | `main.mjs:241`, `server.mjs:85` |
| `run_scope_teardown` | `continuity/run-scope.mjs:280` |
| `letter_read` | `edition/letter.mjs:149` |
| `action_receipt` | `workstation/v0/receipt.mjs:17` |
| `mission_receipt` | `workstation/v0/receipt.mjs:47` |

**A plain chat turn writes no receipt by design.** The gate run's result — ledger 3 → 3 after a successful
turn whose client was killed — is therefore the designed behaviour, **not a defect**.

**So the gate means mission and action receipts.** `workstation/index.mjs:592` exposes `mission_receipt` as
a class-1 workstation capability, described as "Write a Mission Receipt to the evidence ledger". A turn
that performs an action or a mission is what produces a receipt.

**Consequence for the test.** The run above was the wrong shape — not because the instrument was wrong that
time, but because a chat turn is the wrong kind of turn. The correct test kills the client during a turn
that writes an action or mission receipt, and checks that receipt survived. That test has not been run.

## Run 2026-12-08 — the correct test has now been run

**This section supersedes the sentence above.** The governed test was run on 2026-12-08 against a
class-1 `scratchpad_write` through `POST /api/scratchpad/write`, with the client as a separate process that
dies without reading a response byte. Result: **the gate is MET** — a receipt written 5 ms after the client
process had already ended, no phantom receipts for actions that never happened, the note and both receipts
read back through a second daemon process, and the engine's warm slot held across four client deaths.

Full record, including the engine-death timeline and the two instrument defects found in that run:
`evidence/phase-02-gate.md`. Machine evidence: `evidence/phase-02-killed-client-governed.json` and
`evidence/phase-02-readback.json`.

**What this does not close:** gaps 1, 2 and 3 above are unchanged — the platform-side TTFT, the exit code
and receipt id on the turn record, and the reuse measurement are still not implemented.

## Resolved 2026-12-08 — gaps 1 and 2 are implemented and verified

**This supersedes the paragraph above.** Gaps 1 and 2 are closed:

- **Gap 1.** `firstDeltaAt` already existed in `resident.mjs` — it was captured and then dropped. It is
  now passed into `addTiming` as `platformTtftMs` and recorded as `platform_ttft_ms` beside the engine's
  own `ttft_ms`. Measured live: **12,218 ms against 11,840.25 ms** on a streamed turn, null when no model
  call ran.
- **Gap 2.** The turn record now carries `exit_code` (0 answered, 1 faulted) and `receipt_ids`, collected
  from the execution trace and attached at the close. Verified live: `[]` without a governed action, and
  the ledger's own receipt id when one ran.

The published bus event shape did not move — the existing test pins it, so the new fields live in the
record and in `/api/turn`. Turn-state tests: **20 of 20**, was 15 of 15.

**Gap 3 is still open**: the platform does not measure reuse itself, and the engine's `reused_tokens: 0`
is still not trustworthy. See `evidence/phase-02-turn-telemetry.md`.










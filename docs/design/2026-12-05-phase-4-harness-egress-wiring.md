# Phase 4 - the harness egress guard, wired into the mission runner

Date: 2026-12-05. Status: IMPLEMENTED, TESTED. Author: minimax (MiniMax Code).

## What was measured before this slice

`withEgressGuard` existed in `src/harness/egress-guard.mjs` and was called
nowhere in `src/`. Its only references were its own definition, two isolated
cases in `tests/phase4-own-computer-contract.test.mjs` and a design document.
`createKernel().runMission()` called `provider.next(...)` unguarded, so the
sovereignty claim - a mission on this machine needs no external connection -
had never been measured for a real mission. The claim was an assertion.

Two obstacles were removed first, in `tests/harness-egress-loopback-contract.test.mjs`:

1. The guard refused loopback, so wrapping a mission would have broken the
   certified engine on 127.0.0.1. `allowLoopback` now permits 127.0.0.0/8,
   `localhost` and `::1` and still RECORDS the call. The default is unchanged.
2. The guard was not re-entrant. Two overlapping guards restored each other's
   wrappers: `globalThis.fetch` stayed patched forever and the first mission
   ran unprotected while the second ran.

## The wiring

`runMission` now decides only WHERE the mission body runs. The body itself
moved verbatim into a sibling `executeMission`, so no mission logic changed.

- `execution === 'local'` - the body runs inside `withEgressGuard(...,
  { allowLoopback: true })` and the guard's report is attached as `run.egress`.
- any other execution (the cloud lane is `'remote'`) - the body runs unguarded.
  A cloud mission exists to reach the cloud; it is governed by provider-off,
  the ceiling and the cost meter instead. Its run still carries an egress
  record, with `scope: 'NOT_OBSERVED'` and NULL counts - see below.

## One evidence schema: the defect the full suite caught

The first wiring attached `run.egress` to LOCAL runs only. The canonical full
suite failed exactly one law, `tests/cloud-delegation-parity.test.mjs:69`:

    assert.deepEqual(Object.keys(cloud.run).sort(), Object.keys(local.run).sort());

That law is the product's own - "a cloud turn and a local turn must emit the
SAME evidence schema with the same keys." A tier that adds a key the other
lacks breaks it, and the law is right: a reader must never have to know which
tier produced a run in order to know what was observed.

THE FIX IS THE RECORD, NOT THE LAW. Every run now carries an egress record with
the same seven keys. A remote run carries `scope: 'NOT_OBSERVED'`,
`attempts: null`, `attempts_count: null` and `blocked_count: null`.

NULL, NOT ZERO. A zero on a remote run would be a measured claim about a run
nobody watched - and the cloud transport takes its `fetch` as a parameter, so
the guard could not see a real call even if it were installed there. `null`
says "not measured"; `0` would say "measured nothing".

Two laws were added to the wiring contract and watched FAIL before the fix: the
remote record's honest shape, and the key parity of both the run and the egress
record across tiers.
- an unknown mission returns `UNKNOWN_MISSION` before anything is installed.

## Why loopback is permitted - measured, not assumed

The certified client reaches the engine with `fetch(endpointBase + path)`
(`src/engine/covert-client.mjs`), against `ENGINE_HOST` (default `127.0.0.1`,
`src/config.mjs:99`). `src/harness/local-provider.mjs` refuses a non-loopback
host itself (`LOCAL_ENGINE_NOT_LOOPBACK`). No named pipe is involved, so a
loopback-permitting guard cannot break the real local run. Had the transport
been a pipe, the guard would have refused it - that was checked before wiring.

## The evidence schema does not move

`cipher-harness-evidence/1` is asserted by `tests/cloud-delegation-parity.test.mjs`
(lines 67, 167, 228), so the egress record is attached the way `ok`, `steps`
and `text` already are. The guard's own `result` field is stripped before
attaching: `src/harness/service.mjs` hashes the run with `sha256Json(run)`,
so a nested copy of the run inside itself would be a circular structure.

## What a receipt now says

`run.egress` carries `schema`, `attempts`, `attempts_count`, `blocked_count`,
`scope`, `allow_loopback` and `nested_depth`. A local mission that reached
nothing reports `attempts_count: 0` - a MEASURED zero, not an absent reading.
A mission that reached its own engine reports the loopback attempt as
permitted, so the receipt never implies zero when the machine was used.

`attempts_count` counts outbound API TOUCHES, not requests: one permitted
`fetch()` records two attempts (the outer `fetch`, then undici's own
`net.connect`). A blocked call records one, because it never proceeds.

## The measured limit

THE GUARD OBSERVES THE PROCESS, SO A LOCAL MISSION LOCKS THE PROCESS.
While a local mission runs, any other outbound call in the same process -
including one made by code that is not the mission - is refused and is
recorded in that mission's receipt. This is measured, not argued: the LIMIT
law in the contract starts a foreign caller during a local mission and proves
both the refusal and its appearance in the mission's own receipt.

THE CONSEQUENCE FOR THE CLOUD LANE. `src/delegation/cloud-adapter.mjs` runs a
cloud mission fire-and-forget (`spawnTask` starts an async IIFE and returns).
So a cloud mission CAN overlap a local mission in one process, and while the
local mission runs the cloud mission's real call would be refused with
`EGRESS_BLOCKED`. Nothing breaks today: the cloud tier is OFF, the cloud
routes are fixtures, and no fixture makes a network call. The neighbour run
confirms it. The decision is required BEFORE the cloud tier is enabled - see
the open decision below.

THE RECEIPT IS HONEST ABOUT ITS SCOPE. A receipt can show an attempt the
mission did not make, because the guard observed the process. `scope:
'HARNESS_PROCESS'` is the field that makes that reading correct.

## What is still not covered

- A child process is not observed. `terminal_execute` can reach the network
  from a process the guard cannot see; that stays a capability-class question.
- A mission that THROWS loses its egress record, because no run is built. The
  guard is still uninstalled by its `finally`.
- Two overlapping local missions record each other's attempts. That is the
  fail-closed design, and it is why the scope field exists.

## Evidence

- `tests/harness-egress-wiring-contract.test.mjs`, 13 laws.
- RED: 12 tests, 4 pass, 8 fail, exit 1. Every failure was the missing
  feature - no guard installed, the probe reached the network layer,
  `run.egress` undefined. Two laws first failed as a TypeError; the contract
  was corrected to fail with an assertion before any product code was written.
- The 4 laws that passed at RED are regression guards, not fixes: the control
  (this contract cannot egress), the remote lane unguarded, nothing left
  patched, and an unknown mission installing nothing.
- GREEN: 13/13, exit 0. Every mission-driving file after the fix:
  `tests/harness-*.test.mjs` 82 of 82, `tests/cloud-delegation-parity.test.mjs`
  11 of 11, `tests/cloud-real-mission.test.mjs` 9 of 9.
- THE PARITY FIX WAS TDD TOO: two laws were added and watched fail (13 tests,
  11 pass, 2 fail) before the product changed.
- CANONICAL FULL SUITE AFTER THE FIX: 1314 tests, 1309 pass, 0 fail, 5 skipped,
  exit 0, 220064 ms. The baseline before this slice was 1301 / 1296 / 0 / 5, so
  the wiring added exactly its 13 laws and broke nothing.
- THE FULL SUITE BEFORE THE FIX: 1 law failing (cloud-delegation-parity), exit 1.
- THIS FILE CANNOT EGRESS in either phase: the network layer is stubbed
  before any mission runs, so the probe host never opens a socket or a DNS
  query. The laws assert the guard refused BEFORE the network layer.

## The decision this leaves open

Before the cloud tier is enabled, choose one:

1. Keep process scope (current). A local mission and a cloud mission must not
   overlap in the daemon process, or the cloud call is refused.
2. Scope the guard to the mission's own async tree (AsyncLocalStorage). The
   receipt then reports only that mission's attempts, and the claim becomes
   'this mission made no external connection' rather than 'this process'.
3. Mutual exclusion: refuse to start a local mission while a cloud mission is
   active, and the reverse.

Option 1 is what is built, because the guard's green contract defines process
scope and the cloud tier is not authorised. It is recorded here so the choice
is made deliberately rather than discovered as a failure.

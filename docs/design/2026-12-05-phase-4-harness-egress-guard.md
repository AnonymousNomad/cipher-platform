# Phase 4 - the harness egress guard: two obstacles removed, still not wired

Date: 2026-12-05. Branch feature/plum-circuit-r5-hands. No commit made.

## What was wrong, measured

`src/harness/egress-guard.mjs` exports `withEgressGuard`, and its own header says
it is what makes the sovereignty claim measurable: "a mission that completes
with zero recorded attempts has proved zero external connections."

MEASURED: nothing in `src/` calls it. Its only references are its own
definition, `tests/phase4-own-computer-contract.test.mjs` (which tests the
function in isolation) and a design document. `createKernel().runMission()`
calls `provider.next(...)` with no guard around it.

So for a real mission the claim was UNMEASURED - and it could not simply be
wired, because of two obstacles.

## Obstacle 1 - it refused loopback

The guard blocked every `net.connect`, `net.createConnection`, `tls.connect`,
`http.request`, `https.request`, `dns.lookup`, `dns.promises.lookup` and
`fetch` - including loopback. The local provider must reach the certified
Covert Engine on 127.0.0.1, so wrapping `runMission` as written would have
broken every local mission.

RESOLVED: `withEgressGuard(fn, { allowLoopback: true })` permits 127.0.0.0/8,
localhost and ::1, and still RECORDS the call, so a receipt says what the
mission reached instead of implying zero. Everything else stays refused. The
DEFAULT IS UNCHANGED: without the option loopback is refused exactly as before,
so the existing contract's cases 13 and 14 still pass untouched.

## Obstacle 2 - it was not re-entrant, and that is a security defect

The first version patched the globals and restored them in a `finally`. Two
OVERLAPPING guards restored each other's wrappers: the outer restored the real
`fetch` while the inner was still running, and the inner then wrote the outer's
blocking wrapper back as if it were the original.

Two measured consequences, both now laws:

- `globalThis.fetch` was left patched FOREVER after two overlapping guards.
- the first mission was UNPROTECTED while the second ran - it reached an
  external host and the guard never saw it.

A mission runner that wraps each step is exactly that shape, so this had to be
fixed before the guard could be wired at all.

RESOLVED: one install is shared by a depth counter, every active guard has its
own sink, an attempt is recorded into every active sink, and the patches come
off once when the last guard leaves. The decision is FAIL CLOSED: a call is
permitted only if EVERY active guard allows loopback, so an outer strict guard
is never loosened by an inner permissive one.

## A property a reader of a receipt must know

MEASURED: one permitted `fetch()` records MORE THAN ONE attempt - the outer
`fetch`, then undici's own `net.connect`. A blocked call records one, because it
never proceeds. The guard records one attempt per outbound API TOUCH, not per
logical request, so `attempts_count` is not a request count.

## Evidence

- tests/harness-egress-loopback-contract.test.mjs: 8 laws.
- Watched RED first: 8 tests, 2 pass, 6 fail, runner exit 1. The two that
  mattered were the measured consequences above: the global left patched, and
  the first mission unprotected.
- First GREEN attempt: 67 tests, 65 pass, 2 fail - and BOTH failures were my own
  contract guessing an attempt count of 1 and 2. The product was right: it
  records per API touch. The laws were corrected to assert CONTENT (every
  record permitted, the blocked record names the refused host) rather than a
  guessed count. This was the third time this session that a contract, not the
  product, was wrong.
- GREEN: 8 of 8, and 67 of 67 with the existing guard contract and the harness
  neighbours, runner exit 0.

## Still open: the guard is NOT wired

The two obstacles are gone. The wiring is the next slice and it is NOT done.

THE DECISION I HAVE MADE for it, for correction: the guard applies only when
`execution === 'local'`. A cloud mission exists in order to reach the cloud, so
guarding it would break the cloud tier by design; a cloud call is governed by
the provider being OFF until the operator enables it, by the ceiling, and by the
cost meter. The sovereignty claim is about a LOCAL mission needing no external
connection, and that is what the guard should measure.

- wrap `provider.next(...)` and the in-process tool `invoke(...)` inside
  `runMission`, with `allowLoopback: true`
- carry `attempts`, `attempts_count` and `blocked_count` into the run evidence,
  so a receipt states what the mission reached rather than implying zero
- child processes stay outside the guard's reach, which the module already says
  plainly; a mission that spawns a command is audited by capability class

## Not covered, stated plainly

- The guard is NOT wired into `runMission`. The claim is still unmeasured for a
  real mission.
- No mission was run under the guard. The laws drive the guard directly with a
  real loopback server; no model, no engine, no credential.
- The evidence schema was NOT changed. Adding the egress record is part of the
  wiring slice, and bumping `cipher-harness-evidence/1` is a decision that needs
  its readers checked first.

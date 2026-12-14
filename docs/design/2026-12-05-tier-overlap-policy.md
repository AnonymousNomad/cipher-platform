# The local/cloud tier overlap policy - decided 2026-12-05

Date: 2026-12-05. Actor: minimax.
Status: DECIDED. IMPLEMENTED: NO. Owner acceptance: NOT_GRANTED.
Gate: the finish-line plan requires this policy to be chosen BEFORE the cloud tier is enabled.

## 1. The hazard, stated exactly

The egress guard is PROCESS-scoped (decision D4 of the own-computer tranche): it patches
`globalThis.fetch`, `net.connect`, `tls.connect`, `http.request`, `https.request`, `dns.lookup`
and `dns.promises.lookup` for the duration of a LOCAL mission. While it is armed, nothing else in
that process can leave the machine.

`src/delegation/cloud-adapter.mjs` starts its cloud mission FIRE-AND-FORGET - `(async () => {...})()`
with no await - so a cloud mission CAN be in flight while a local mission is. Two things then go
wrong, and the second is the serious one:

1. the cloud mission's own outbound calls are caught by the local guard, so a legitimate cloud
   call can be refused;
2. the local run's `run.egress` record would then contain attempts that came from the CLOUD
   mission. That is evidence misattribution - a measured claim about a run that did not make them.

The product already refuses to invent that number in the other direction: a remote run carries
`scope: NOT_OBSERVED` with NULL counts, because "a zero would have been a measured claim about a
run nobody watched". Misattribution is the same dishonesty with the sign flipped.

## 2. The three options, and what the evidence says

### Mutual exclusion across tiers - CHOSEN

Measured, and it does not break what the goal requires. The seam runs its delegation loop AFTER
`await kernel.runMission(...)` returns, so a delegated counterpart starts when the parent's kernel
run - and therefore the parent's guard - has already ended. Bidirectional delegation is sequential
by construction, so refusing CONCURRENT cross-tier missions does not forbid it. The parity contract
runs its cloud and local missions sequentially too (`const cloud = await ...` then
`const local = await ...`), so it is unaffected.

Same-tier overlap stays allowed and stays proven:
`tests/harness-egress-wiring-contract.test.mjs` already proves two overlapping local missions both
stay protected and both restore (13 laws).

### Process scope, accepted as it stands - REJECTED

It is what is built, and it is honest about itself in the receipt. But it leaves both failure
modes above in place the moment the cloud tier is enabled, and the second corrupts evidence rather
than merely limiting it.

### Async-tree scope - REJECTED for now, and the reason is structural

`AsyncLocalStorage` would let the guard attribute an attempt to one mission's async tree. But a
counterpart spawned from inside a parent's tree INHERITS the parent's store, so the same
misattribution reappears one level down and the delegation boundary would have to re-scope
explicitly. That is a real design rather than a smaller one: it changes the guard, the wiring and
the delegation boundary together. It is the better long answer and it is NOT what this decision
takes.

## 3. The decision

A mission of one tier may not START while a mission of the OTHER tier is inside its kernel run.
The refusal is typed and names the tier that is in flight.

The exclusion is PROCESS-WIDE, because the guard it protects is process-wide, and there are three
separate harness service instances that must share one registry:
`src/harness/local-routes.mjs`, `src/cloud/routes.mjs` and `src/delegation/cloud-adapter.mjs`.

NOT IMPLEMENTED YET. Two constraints are recorded now so the implementation cannot get them wrong:

- the registry must wrap ONLY `await kernel.runMission(...)`, never the whole `runMission` -
  wrapping the whole function would keep a parent registered across its own delegation loop and
  make it refuse its own counterpart;
- it must release in a `finally`, so a mission that throws cannot lock the other tier out for the
  life of the process.

## 4. What this decision does not do

- It changes nothing today: the cloud tier is OFF, so no cross-tier overlap can occur.
- It does not implement the registry. That is the next step and needs a RED-first contract.
- It does not decide whether a registered `write-file: ALLOW` policy may authorise a write; that is
  the separate reachability question in `docs/audit/2026-12-05-write-binding-reachability.md`.
- Owner acceptance: NOT_GRANTED. No commit was made.


## IMPLEMENTED 2026-12-05 - the registry is code

**Status: IMPLEMENTED and TESTED. Not owner-accepted.**

The decision above is now in `src/harness/service.mjs`.

- **Mesh gate:** run in `mutate` mode BEFORE the write this time (`"decision": "ALLOWED"`, `ACTIVE_ASSIGNMENT_MATCH`, owner `minimax`). The lapse recorded in section 6 of `docs/design/2026-12-05-harness-write-binding.md` was not repeated.
- **The registry:** `const IN_FLIGHT_TIERS = new Map()` at module level, so all four callers share one instance. `harness/local-routes.mjs` and `cloud/routes.mjs` import the module statically; `delegation/cloud-adapter.mjs` imports the SAME specifier dynamically (`await import('../harness/service.mjs')`, no query string), so it is the same module record and not a second copy.
- **Where the check sits:** after the own-computer refusal and before the mission is registered, so a refused mission leaves no entry in the registries and no context behind. Nothing between the check and the registration awaits, so the two are one step and not two.
- **What is held:** only `await kernel.runMission(...)`, released in a `finally`. The delegation loop still runs after the kernel run, so a parent can still start a counterpart of the other tier.
- **The refusal:** `{ ok: false, error: 'MISSION_TIER_OVERLAP_REFUSED', detail: { tier_in_flight, mission_id, requested_tier } }`. `mission_id` names the mission that is IN FLIGHT, not the one that was refused.
- **Unknown tiers:** the refusal fires only when the two tiers are known to DIFFER. `resolveModel` always yields a tier string (an object input defaults to `'local'`, a registered id reads the registry's own tier), so this is a guard against an unlabelled mission rather than a live path.

### Evidence

| Step | Result |
|---|---|
| Contract | `tests/harness-tier-exclusion-contract.test.mjs`, 6 laws, 5,944 bytes |
| RED | 6 tests, 3 pass, 3 fail, exit 1 - L1, L2 and L6, the three that assert the refusal exists |
| GREEN | 6 tests, 6 pass, 0 fail, exit 0 |
| Neighbours | 14 contracts run one file at a time: **145 tests, 145 pass, 0 fail, 0 skipped, every file exit 0** |
| Host at the time | 5,706 MB free RAM, pagefile 8,871 of 16,384 MB in use, CPU 10% |

The neighbours were `harness-tier-exclusion`, `harness-write-binding`, `phase4-own-computer`, `harness-kernel`, `cloud-delegation-parity`, `cloud-surface`, `harness-egress-wiring`, `harness-egress-loopback`, `harness-local-provider`, `harness-local-mission-route`, `harness-delegation-counterpart`, `harness-review-capabilities`, `harness-own-computer-binding` and `cloud-real-mission`.

`cloud-delegation-parity` and `harness-delegation-counterpart` are the two that matter most: they run a cloud mission and a local mission, and both still pass, because they run them one after the other and because the delegation loop runs after the kernel run. Neither needed a change.

### Full suite - run 2026-12-05

The whole suite was run after BOTH changes, at **concurrency 2** instead of the default fan-out, because the operator reported the laptop lagging and heating and the pagefile was already 8.8 GB into a 16 GB allocation. Concurrency 2 keeps at most two test processes alive at once.

| Reading | Value |
|---|---|
| Tests | 1349 |
| Pass | 1344 |
| Fail | 0 |
| Skipped | 5 |
| Exit | 0 |
| Elapsed | 264.3 s |

The count reconciles exactly against the last full green before these two changes (1331 / 1326 / 0 / 5): 1326 + 12 (the write-binding contract) + 6 (the tier-exclusion contract) = 1344. Nothing else appeared and nothing disappeared.

This is the canonical command `node --test --test-reporter=tap 'tests/**/*.test.mjs'` with `--test-concurrency=2` added. The flag changes how many files run at once; it does not change what any test asserts.

### Still owed

The ten-surface walkthrough has NOT been re-run since F1-F5 were fixed, so those five fixes are contract-proven and not instrument-measured. It is about 17 minutes of browser work and it stays deferred: the operator reported the machine lagging and heating, and the host-pressure skill forbids launching a heavy run on a host the operator has said is struggling.


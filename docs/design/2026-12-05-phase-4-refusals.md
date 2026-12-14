# Phase 4 - refusals, part 1: a refusal is typed, and it is never a success

Date: 2026-12-05. Branch feature/plum-circuit-r5-hands. No commit made.

## The plan's claim was not evidenced

The plan said "typed refusal codes for the eight 500 routes". No document in the
repository lists eight such routes, and a scan of the route table (149 branches)
did not produce eight either. The number was replaced by a measurement.

What the measurement found: 19 branches call a module with no try/catch and no
typed validation. Sixteen are read-only GET projections, where a failure is a
genuine fault and a 500 is the honest answer. Three are mutating POST routes:

- /api/assessment/refresh  - takes no client input, so a failure is a real fault
- /api/memory/retract      - already answers a typed 404/400
- /api/pending/decide      - THE DEFECT

## What was actually wrong

1. **/api/pending/decide answered 500 for a client mistake.** decidePending()
   throws a TYPED error (PENDING_NOT_FOUND, PENDING_ALREADY_DECIDED,
   INVALID_DECISION) and the route had no catch, so the dispatch handler turned
   it into 500 INTERNAL_ERROR and threw the typed code away. Measured: an
   unknown id and an invalid decision both answered 500.

2. **/api/droid/action had an unbounded vocabulary.** The route defaulted a
   missing action to the literal string 'unknown', recorded it, published it on
   the bus and answered 200 { ok: true }. An action the daemon does not
   understand was reported as one that had happened.

3. **/api/droid/supervisor answered a refusal with HTTP 200.** Its
   { ok: false, error: 'UNKNOWN_ACTION' } was a 200, so the deck's jpost()
   treated the refusal as accepted and re-rendered.

4. **/api/godot/presets** now answers a typed 403 for an unauthorised project.
   This was the call site I had left uncovered in the containment slice; it is
   now driven by a contract.

## The design

- The droid action vocabulary is declared ONCE in src/droid/bridge.mjs
  (DROID_ACTIONS: move, deck, bubble, mic_on, mic_off, pause) and the route
  refuses anything else with DROID_ACTION_REQUIRED / DROID_ACTION_UNKNOWN.
  A contract reads the overlay's own C# source and fails if the overlay sends
  an action the daemon does not declare - so the two cannot drift apart.
- A route maps the module's OWN typed codes to a status and re-throws anything
  it does not recognise. A genuine internal fault stays a 500; it is never
  dressed up as a client error.
- A refusal is never answered with a 2xx.

## Left alone, deliberately

- /api/pending/execute already guards its client cases up front. Its only
  remaining throw is a race between the status check and the result write - a
  genuine fault, which should stay a 500.
- The 16 read-only GET projections keep their 500 on failure.

## Evidence

- tests/http-refusal-contract.test.mjs: 11 laws on a scratch daemon (temporary
  CIPHER_HOME, injected HttpAccess, no credential provisioned, no engine or
  model started).
- Watched RED first: 11 tests, 3 pass, 8 fail, runner exit 1. Two failures were
  the proven 500s; one earlier RED was my own fixture (the "outside" directory
  sat inside the scratch Cipher home, which is an authorised root) and was
  fixed before the real RED.
- GREEN: 11 of 11, runner exit 0.
- Neighbours (droid, pending, supervisor, http, boundary, containment):
  95 pass, 0 fail, 5 pre-existing skips.

## Not covered, stated plainly

- The workstation-index wrapper for godot_presets (src/workstation/index.mjs)
  is now driven by tests/workstation-godot-presets-contract.test.mjs: 4 laws,
  green on the FIRST run, so it is a regression guard and not a fix. No defect
  was found and no product code changed. What it does not isolate: the same
  typed refusal would also reach the caller through invokeCapability's own
  catch, so the laws prove the END-TO-END behaviour the plan named, not the
  wrapper's specific code shape.
- No other route was re-audited for an untyped refusal beyond the scan above.

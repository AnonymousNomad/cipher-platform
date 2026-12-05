# Desktop chat offline state - batch 3

Date: 2026-12-05. Surface: desktop chat (src/ui/desktop/app.js, index.html).
Found by: reading the RENDERED SCREENSHOTS of the post-fix ten-surface
walkthrough, not by any contract. The contract that had passed for this route
asserted on a recorded stub call instead of on visible text, so it could not
see what the screenshot showed.

## What the operator would have seen

With /api/session dead, the render was:

    the daemon did not answer - it is not running, or not on 127.0.0.1:8741
    | checking | CONNECTING
    | The turn closed with a failure. Nothing here is guessed.
    | Fault | FAULT | UNREACHABLE

and the thread column was completely empty.

Five defects, all of them lies:

1. The presence panel said a TURN CLOSED WITH A FAILURE. No turn was ever
   sent, so none closed. The fault copy was reused for a transport fault.
2. The state note named no route and hardcoded the production port
   127.0.0.1:8741. The isolated daemon was on 8799, so the port was wrong
   as well as hardcoded.
3. The history rail still said CONNECTING and the 04 ENGINE card still said
   checking, although the app had already concluded the daemon was down.
   Those words are the shipped HTML placeholders; nothing replaced them
   because boot() never ran on this path.
4. The thread was empty. There was no fault card anywhere in the column the
   operator is actually looking at.
5. The route that proved the daemon was down - /api/session - appeared
   nowhere on screen.

## Root cause

    function setState(name) { ... }

takes ONE parameter. The offline branch called

    setState('fault', '/api/session could not be read - the daemon did not answer');

and JavaScript silently discarded the second argument. The route name was
never rendered. The contract that had passed asserted on the stub call, so it
recorded the argument as delivered and never looked at the text.

## The fix

- A new first-class state, offline, with its own honest copy: label NO DAEMON,
  name Daemon down, sub "The daemon did not answer. No turn was sent." The
  turn-failure copy is untouched and still belongs to a failed turn.
- resolveFace() decides offline FIRST, so the face is still decided in one
  place, and applyPresence shows the fault mode for it.
- The route that proved the fault travels with the state (S.offlineRoute, taken
  from the error's own path), so the surface names the route instead of a
  hardcoded port.
- paintOffline() replaces every placeholder: the rail becomes NO DAEMON with a
  line naming the route, the engine card says it was never probed and why, and
  the thread carries a fault card that names the route and the origin the page
  actually asked.
- The pair panel's static sentence hardcoded 127.0.0.1:8741; it now carries
  id="pair-where" and showPair() writes the real origin into it.

## A second defect found while fixing this one

recover() was armed with setInterval(recover, 5000) and never disarmed. After
the daemon came back, every poll re-ran boot(), and boot() begins with
el.col.replaceChildren() - so the thread the operator was reading was replaced
every five seconds, and each poll added another refreshEngine interval. The
retry is now armed once and dropped once: recovery clears the interval, drops
the handle, and a later call returns immediately.

## Measurement

Contract: tests/desktop-offline-honesty-contract.test.mjs. It extracts the
shipped functions and runs them with a stubbed transport and a recording DOM,
and it seeds the DOM placeholders from the shipped HTML, so a case can prove
the placeholder was REPLACED rather than merely absent.

    RED   12 tests, 2 pass, 10 fail   (both controls passed; no harness defect)
    GREEN 12 tests, 12 pass, 0 fail

Neighbouring contracts after the fix: surface-route-honesty 48/48,
circuit-route-honesty 6/6, stream-loss-honesty 7/7.

Controls, both still passing after the fix:
- a daemon that answers must not cry fault, and must boot the thread and probe
  the engine;
- a turn that really failed must keep "The turn closed with a failure".

## Labels

- IMPLEMENTED: the offline state, paintOffline, the origin line, the recovery
  guard.
- TESTED: the 12-case contract above, RED then GREEN, controls included.
- VERIFIED: the shipped functions, run under the contract, now render the route,
  the real origin, no placeholder and no false turn-failure claim.
- NOT VERIFIED: the live browser render of the fixed offline state. The
  ten-surface walkthrough has NOT been re-run since this fix, so the
  desktop-chat review rows in the post-fix record are NOT closed by this work.
  They stay open until the instrument measures this tree again.
- NOT VERIFIED: the recovered-daemon behaviour against a real daemon restart.
  The contract proves the timer is dropped and boot runs once; it does not
  prove a live recovery.

## New finding, recorded and NOT fixed

openPending() persists the FULL args of a blocked tool call into the append-only
pending ledger, and describeToolArgs() renders every argument value verbatim
(up to 120 characters each) into the approval panel that the operator reads.
A credential carried in a tool's arguments would therefore be written to disk
and shown on screen.

It is not fixed here because the record's args are load-bearing: the comment in
pending.mjs states that the arguments the APPROVED action runs with come from
the record, never from the approval request, so approving cannot smuggle in
different arguments. Redacting that field would corrupt the action the operator
approved. The correction needs its own contract and its own decision; it is
recorded as an open security item.

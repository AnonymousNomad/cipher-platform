# 2026-12-04 - The seat choice control on the Missions local-helper form

Status: IMPLEMENTED, TESTED, VERIFIED in an isolated instance. NOT owner-accepted. Committed as 6141351.

## 1. The gap this closes

The delegation lane could name a seat or a job over HTTP (proved the same day,
PASS_DELEGATION_HTTP, 38/38). No surface let the operator choose. The Missions
local-helper form in src/ui/deck.js built its POST payload from role, objective,
context, project_root, evidence_paths, acceptance_criteria, constraints and
approved only - never seat, never job. The delegation record's own section 9
recommended that such a control belongs where delegation already lives, and
never on the chat face.

## 2. Where it was built, and where it was not

Built on the Missions local-helper form in src/ui/deck.js - the only delegation
surface in the product.

MEASURED: src/ui/desktop (the shipped desktop app) contains no local-helper or
delegation surface at all - zero matches for delegation/local, local-helper or
localHelper. The desktop RUN surface is owner-accepted and was NOT edited.

Consequence, stated rather than hidden: the operator can choose a seat from the
control deck (opened by the droid or by the /delegate command), not from the
desktop app. Putting a delegation surface on the desktop app touches an
owner-accepted surface and is the operator's decision, not a silent edit.

## 3. The control - my design decision, open to correction

One select, "Which model answers", built from the read-only GET /api/seats
projection:

- default "Cipher - the resident model (default)": sends neither seat nor job,
  the unchanged path;
- "Best seat for a kind of work": one option per job in the seat table
  (assistant, research, code, plan, game, sidecar), disabled when no CONFIGURED
  sidecar seat offers that job;
- "A specific seat": one option per sidecar seat, disabled with the reason in
  its tooltip when its endpoint is not configured;
- the production seat is never offered as a seat - the server refuses it with
  LOCAL_HELPER_SEAT_NOT_A_SIDECAR;
- a note under the control states that a seat's engine must already be running,
  that this panel does not start one, and that Cipher never substitutes another
  model.

The choice becomes request keys in routingPayload(): seat:<id> sends seat,
job:<job> sends job, an empty choice sends nothing, and anything else is refused
in the UI and never posted. Both keys are never sent together.

## 4. What changed

- NEW src/ui/local-helper-routing.js (5,371 bytes): routingChoices,
  routingSelectMarkup, routingPayload. No DOM and no server access.
- MODIFIED src/ui/deck.js (+12 / -1): imports the module, reads /api/seats in
  missions(), renders the control, resolves the choice before posting, and the
  task card now reads "Answered by <seat label>" when a seat served.
- NEW tests/local-helper-seat-control.test.mjs (7,864 bytes, 12 tests).
- NEW scripts/prove-seat-control.mjs (29,425 bytes).
- No other product source changed. Committed as 6141351; nothing else from this increment was staged.

## 5. Test-first evidence

- RED: 11 tests, 11 failed, every one ERR_MODULE_NOT_FOUND - the module did not
  exist.
- One expectation of mine was wrong before implementation and was corrected
  rather than worked around: the attribute data-local-helper-routing is emitted
  by the module, not by deck.js source. The rendered-markup test keeps that
  assertion, so the behaviour is still covered.
- After the module: 10 pass, the 2 deck-wiring tests still failed.
- After wiring: 12 pass, 0 fail.
- Regression subset, 11 files, 123 tests, 0 fail: local-helper-surface,
  delegation-local-helper, delegation-local-project-evidence,
  delegation-route-availability, seat-delegation, seat-delegation-broker,
  seat-team, seat-launcher, seat-identity-gate, continuity-delegation-snapshot,
  surface-b-composition-contract.

- Full canonical suite after the change: 845 tests, 840 pass, 0 fail, 5 skipped,
  233,510 ms, exit 0. The same suite measured 833 tests, 828 pass, 0 fail,
  5 skipped before this increment; the 12 new tests are the ones above.

## 6. The proof - PASS_SEAT_CONTROL, 40 checks, 40 true

Isolated instance: scratch CIPHER_HOME on L:, seat distill-cpu on 8794 started
by the product's own launcher (ready 3,276 ms), scratch Cipher daemon on 8796,
resident port 8795 held by the instrument's own socket so the supervisor could
only refuse. The deck was opened through the product's own /delegate command;
the first-run commissioning dialog was dismissed with its own "Not now" button.

| What was measured | Result |
|---|---|
| Control rendered | 12 options: default, 6 jobs, 5 sidecar seats |
| Unconfigured seats | offered disabled, labelled "not configured" |
| Production seat | never offered as a seat |
| Turn A, operator named the seat | POST carried seat=distill-cpu and no job; COMPLETE in 31,660 ms; 316 chars |
| Turn A card | "Answered by Cipher Forge distill (CPU sidecar)" |
| Turn A attribution | engine.seat and attribution.seat = distill-cpu; independent_model true; shared_model false |
| Turn B, operator named the job sidecar | POST carried job=sidecar and no seat; COMPLETE in 24,015 ms; 91 chars |
| Turn B card | names the same seat - the router chose it |
| Forced disabled option | the browser's own form data omits it: form routing value null; nothing posted |
| Task list | exactly the two intended tasks |
| Node-side requests | 7, all http://127.0.0.1:8794 (the seat this proof started) |
| Browser requests | 158, all loopback; 0 external |
| Console / page errors | 0 / 0 |
| Production pids | 8741 -> 11208 and 8788 -> 2336, unchanged before and after |
| Seat stopped | by the launcher, OWNER_RECORD_VERIFIED, port released |
| Ports after | 8794, 8795 and 8796 all released |

Both answers were real and correct. The seat emitted its own template artefacts
(a trailing [RESPONSE] block, a "THE ANSWER IS:" prefix) - observed, not a
product defect.

## 7. Defects in my instrument, all corrected before the verdict

1. First run: the product's first-run commissioning dialog intercepted every
   click, so the form was never reached. The instrument now dismisses it with
   the dialog's own "Not now" button, which records a local preference and
   starts no scan.
2. Two checks passed VACUOUSLY when no options had been read - .every over an
   empty list is true. They now require a non-empty option list. The verdict of
   that run was still FAIL because the presence check caught it.
3. The turn reader took the FIRST card in the history, which after a second turn
   is the previous turn's finished task; a probe then "settled" in 624 ms
   against the wrong task. The reader now identifies the NEW card by diffing
   ids, and two checks require the task ids to be distinct and the cards new.
4. The forced disabled-option probe clicked submit. The browser's own form
   serialisation omits a disabled option, so that click posted a DEFAULT
   (resident) turn this proof never intended to drive. Replaced with a probe
   that asks the browser what the form would send and posts nothing.
5. The credential-path check required every turn to carry a post body and a
   final record; it now covers the two turns that post, and a new check requires
   exactly two tasks to exist.

## 8. What the accidental resident turn showed

From the superseded run: the unintended default turn FAILED with
LOCAL_ENGINE_NOT_CERTIFIED while the resident port was held. No seat was
substituted and no resident engine was spawned. Task
child-045865ef-bc5a-497b-840f-9ff93f28ed1e in
L:\CipherScratch\seat-control-2026-12-04T22-06-07-250Z.

## 9. Not proven

- The default (resident) choice was not driven end to end in the passing run;
  the resident port is deliberately held so no resident engine can answer.
- One seat only - distill-cpu, the CPU sidecar. No GPU seat was started.
- A seat still cannot be started or stopped from the product: the launcher in
  src/engine/seat-launcher.mjs has no HTTP route, so a seat option is only
  usable when its engine is already running.
- The desktop app has no delegation surface at all (section 2).
- The server's refusal of an unconfigured seat is covered by
  tests/seat-delegation.test.mjs:146, not by this proof.
- No owner visual acceptance.

## 10. Artifacts

- artifacts/seat-control-2026-12-04T22-10-34-599Z/report.json - 23,464 bytes,
  SHA-256 3688D8E6B8981AE809880393AC284DA070020E0888FB477509B3ED03625B3777,
  scanned: 0 64-hex values.
- missions-seat-control.png and missions-seat-control-history.png in the same
  directory.
- Superseded runs: ...T22-04-28-723Z (blocked by the commissioning dialog) and
  ...T22-06-07-250Z (wrong card read, plus the unintended default turn).
- MODEL lease 7667eac8 taken 22:04:27Z, RELEASED 22:12:35Z.

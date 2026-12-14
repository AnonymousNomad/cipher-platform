# Endurance record - 2026-12-05T11-04-01-904Z

Instrument: `scripts/endurance-instrument.mjs`, run against an isolated daemon on 127.0.0.1:8801 with the resident port 8802 held by the instrument itself.

- Verdict: **PASS_WITH_REVIEWS**
- Cases: 20 (18 pass, 0 fail, 0 review, 2 not measured)
- External origins: 0; production ports contacted: 0
- Run failure: none

## Memory, observed and never manufactured

Free memory 7890 MB before and 7799 MB after, of 16307 MB total. The resident size of the instrument process, which hosts the daemon in the same process, went from 55 MB to 90 MB.

No memory was allocated to create pressure: PRESSURE_OBSERVED_NEVER_MANUFACTURED - this instrument shares the machine with a live walkthrough and with the operator.

## Cases

| case | group | status | reason |
| --- | --- | --- | --- |
| concurrency-read-20 | concurrency | PASS | answered 200 |
| concurrency-mixed-24 | concurrency | PASS | answered 200 |
| concurrency-chat-8 | concurrency | PASS | answered 200 |
| health-after-load | concurrency | PASS | status 200 |
| turn-idle-after-load | concurrency | PASS | status 200 |
| abort-chat-mid-turn | abort | PASS | the client aborted the request on purpose |
| health-after-abort | abort | PASS | status 200 |
| turn-idle-after-abort | abort | PASS | status 200 |
| delegation-refuses-unapproved | cancellation | PASS | status 403 OPERATOR_CONFIRMATION_REQUIRED |
| delegation-cancel-invalid-id | cancellation | PASS | status 400 INVALID_LOCAL_HELPER_CANCEL |
| delegation-cancel-unknown-id | cancellation | PASS | status 404 LOCAL_HELPER_NOT_FOUND |
| delegation-approved-turn | cancellation | PASS | answered 200 |
| marker-write | restart | PASS | answered 200 |
| marker-read-before-restart | restart | PASS | the answer carries endurance-marker-2026-12-05T11-04-01-904Z |
| restart-fresh-daemon-answers | restart | PASS | status 200 |
| restart-marker-survives | restart | PASS | the answer carries endurance-marker-2026-12-05T11-04-01-904Z |
| memory-observed | memory | PASS | free 7890 -> 7799 MB, rss 55 -> 90 MB |
| hygiene-clean | hygiene | PASS | no listener on 8801 or 8802 and no child process survived |
| long-running-turn | abort | NOT_MEASURED | NOT_MEASURED - a long-running turn needs a resident engine, and this instrument holds the resident port so nothing can spawn one |
| seat-start-stop-cycle | hygiene | NOT_MEASURED | NOT_MEASURED - no product route starts or stops a seat; src/engine/seat-launcher.mjs has no HTTP surface |

## What this record does not prove

- long-running-turn: NOT_MEASURED - a long-running turn needs a resident engine, and this instrument holds the resident port so nothing can spawn one
- seat-start-stop-cycle: NOT_MEASURED - no product route starts or stops a seat; src/engine/seat-launcher.mjs has no HTTP surface


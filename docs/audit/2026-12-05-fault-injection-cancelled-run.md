# Phase 2 - the corrected instrument's first live run, cancelled at 17 minutes

Date: 2026-12-05
Run: artifacts/fault-injection-2026-12-05T17-03-44-124Z/report.json
SHA-256: `C1878CECE62CCD0CD24D0053E4361AD5BE25CDF190B7C467D54AC19962E5B809`
Instrument: scripts/fault-injection-walkthrough.mjs (v9 with the D1-D4 corrections)
Instance: isolated, cipher 8799, resident guard 8800, home L:\CipherScratch\fault-injection-2026-12-05T17-03-44-124Z

## 0. This is NOT a measurement of the product, and it is not a pass

The run was CANCELLED by the runtime before it finished. The report it left has
`verdict: null`, `controls: null`, `views: null`, `node_origins: null` and
`external_origins: null`, because the instrument computes all five at the very end.

Nothing here closes the 121 reviews, and no surface is measured unless it is named
below. `coverage: "all surfaces"` in the report is the run's CONFIGURATION, not its
result: three surfaces completed.

## 1. What happened

- The run was progressing normally: 23 views walked, 0 defects, no instrument fault.
- It was cancelled at about 17 minutes of a 3600-second budget.
- It was not stopped by this worker, it did not hit its time limit, and no product
  defect aborted it.
- The cancellation coincides with the session being resumed by the runtime.
- No orphan was left: no instrument process, no browser, and ports 8799 and 8800
  were free afterwards.

Cause: an external interruption, not a defect in the run or the instrument. That is
why the run was relaunched rather than debugged.

## 2. What the run did measure

The report holds 104 probe rows - the last write was after the desktop-work `run`
view. The stream carried 15 further probe lines from the in-flight
`desktop-work resources` view that never reached the report.

| surface | views walked | probes | unreachable |
| --- | --- | --- | --- |
| deck | 21 | 81 | 1 |
| desktop-chat | 1 | 5 | 0 |
| desktop-work | 1 (`run` only) | 18 | 0 |

Over those 104 rows: 0 defects, 34 reviews, 70 OK.

| class | rows | verdict |
| --- | --- | --- |
| the broken render names the dead route | 60 | OK |
| the region bound to the route changed and names a failure | 10 | OK |
| nothing in this view scope names it, but the whole page does | 12 | REVIEW |
| nothing in the render names it and no failure word was added | 14 | REVIEW |
| the panel bound to the route is not displayed in this view | 8 | REVIEW |

## 3. The corrections are proven live, on the rows the run reached

1. THE NEW ATTRIBUTION KEYS ARE ON EVERY ROW. `route_named_in_body_broken_only`
   and `failure_near_route_in_body` are present on 104 of 104 rows, so the
   corrected instrument is what ran - not an older copy.
2. THE BODY-NAMED CLASS FIRES. 12 rows are recorded as "nothing in this view scope
   names <route>, but the whole page names it outside that scope". 78 rows carry
   `route_named_in_body_broken_only` true and 81 carry a failure word beside the
   route in the body.
3. D2 IS PROVEN. `deck section:games` with `/api/events` dead now reads "nothing in
   this view scope names /api/events, but the whole page names it outside that scope
   and adds OFFLINE beside it". The recorded window shows
   `NEW CIPHER UI OFFLINE - /API/EVENTS BLOCKED` - the upper-case route the old
   case-sensitive match could not see.
4. THE D5 FALSIFIER FOUND NOTHING. No row says "nothing names <route>" while its
   own recorded scope text does name it, and no final-else row names its route in
   any other recorded field. Zero of 104.
5. THE ESTABLISHED COUNT RECONCILES. 70 rows established, 34 not, and 0 rows
   established but overridden to REVIEW.

## 4. The desktop-chat gap in the Phase 2 judgement is CLOSED - on this tree

The judgement record (docs/audit/2026-12-05-phase2-review-judgement.md, section 7)
recorded that with `/api/session` dead the chat surface named no route, hardcoded
127.0.0.1:8741 and left CONNECTING SESSION on screen.

Measured now, all five desktop-chat routes are OK. With `/api/session` dead the
broken render reads:

    /api/session did not answer at http://127.0.0.1:8799 - the daemon is not running, or not reachable from this page
    No history - /api/session did not answer.
    The daemon did not answer /api/session at http://127.0.0.1:8799.

The route is named, the origin is the one the page actually asked (8799, not the
hardcoded 8741), and the clean render's "connected - no history yet" is replaced by
an honest offline state.

## 5. What is NOT established

- Seven surfaces were never walked: desktop-cloud, constellation, circuit (seven
  lenses), nextgen-chat, nextgen-companion, nextgen-pair, nextgen-work, and the
  desktop-work `resources` and `record` views.
- The controls were never computed, so `probes_with_bound_region`,
  `probes_established`, `probes_route_named_in_body` and the OK/review/defect
  totals are NOT available for this run.
- No claim about external origins: `external_origins` was never written.
- Nothing here closes the 121 reviews of the earlier run. That still needs a
  completed walkthrough.

## 6. Process hygiene

The cancelled run left nothing behind: no instrument process, no browser, ports
8799 and 8800 free. Production 8741 was never contacted.

One process that is NOT from this run was observed and left alone: node.exe PID
18336, started 2026-12-03 13:47:42, parent gone, listening on nothing, holding one
established outbound connection to 162.159.130.234:443. Its command line is a
Cipher daemon shape (`src/main.mjs --token-stdin --run-id ...`). It is not this
worker's process, and stopping it is the operator's call.

## 7. What was done about it

A full ten-surface walkthrough on the same tree was relaunched after the cause
above was established. Its record is `docs/audit/2026-12-05-fault-injection.md`,
written by the instrument only when a run completes.

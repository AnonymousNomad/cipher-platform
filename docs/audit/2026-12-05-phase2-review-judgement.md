# Phase 2 - the 121 fault-injection review rows, judged

Date: 2026-12-05
Run: artifacts/fault-injection-2026-12-05T11-28-53-044Z/report.json
Instrument: scripts/fault-injection-walkthrough.mjs (v9)
Instance: isolated, cipher 8799, resident guard 8800, home L:\CipherScratch\fault-injection-2026-12-05T11-28-53-044Z
Measured in the run: 10 surfaces, 39 views (38 reachable, 1 unreachable), 237 probes, 121 reviews,
0 defects, 0 external origins, 1 node origin (the instrument's own pairing offer on 127.0.0.1:4777).

## 0. This run is stale for the product

The run was taken on the tree that carried the ten-surface honesty batch, BEFORE batch 3
(desktop-chat offline honesty), before the secret-handling patch and before the pending-projection
patch. The plan already says so at docs/plan/2026-12-04-release-readiness.md:171-172.

So this record judges the INSTRUMENT and the PLAN'S CLAIM. It does not judge the current product.
The current product is UNMEASURED until the walkthrough is re-run on the current tree.

## 1. The plan's split is arithmetically impossible

The plan says, of the 121 reviews: "58 name the dead route in the changed text, 2 name it only
inside the instrument scope, and 62 do not name it."

58 + 2 + 62 = 122. The run has 121 reviews.

Measured over the same 121 rows - how many name the row's own route in each recorded field:

| recorded field | rows naming the route |
|---|---|
| reason | 117 |
| delta (the changed text, capped at 300 chars) | 59 |
| sample (first 220 chars) | 4 |
| scope_text_broken (capped at 600) | 2 |
| scope_text_clean (capped at 600) | 2 |
| region_text_broken (capped at 600) | 2 |
| region_text_clean (capped at 600) | 1 |
| neither delta nor reason | 2 |

So "58" is 59 measured. "2" is 2 measured, but those rows are not "only inside the instrument
scope" - one of them also names the route in its region text. "62" is 121 - 59: the rows whose
300-character delta window does not name the route. That is not the same claim as "do not name it".

The sentence is replaced in the plan.

## 2. What the 121 rows actually are

Classified by each row's own reason:

| class | rows | meaning |
|---|---|---|
| nothing in the render names the route and no failure word was added | 92 | no region in this view is bound to the route, visible or hidden |
| the panel bound to the route is not displayed in this view | 23 | the panel exists but is hidden here |
| the boot phase had not settled | 4 | the view's own routes cannot be told from the surface boot |
| no region is bound to the route and the body only fell back to NOTHING | 1 | desktop-chat /api/session |
| the clean render already named this source as failed | 1 | cannot discriminate |

119 of the 121 rows have no region bound to the probed route. The run's own control says
probes_with_bound_region = 26 of 237 (11%). 13 of 39 views make no request of their own; 9 of those
were probed against the boot's routes and the other 4 requested nothing at all and were probed zero
times.

## 3. The 92 are an instrument limit, not a product finding

The attribution reads only the view's declared scope container
(fault-injection-walkthrough.mjs:853-860). The scopes in this run:

- `#deck-body` - the nine deck sections
- `#panel-body` - the deck footer panels
- `#cc-run`, `#cc-res`, `#cc-record` - desktop-work
- `#rack` - the six circuit lenses
- `.runview`, `.resview` - nextgen-work
- null - deck/default, desktop-chat, desktop-cloud, constellation, circuit/default, nextgen-chat,
  nextgen-companion, nextgen-pair

A failure rendered in a shared strip outside that container is invisible to the attribution, while
the whole-body delta is still recorded beside it. Measured: 55 of the 92 rows name the dead route in
the recorded broken-side window, 56 case-insensitively, each with a failure word beside it. Examples
taken from the run:

- circuit lens, `/api/authority` -> `MODE UNREADABLE - /api/authority`
- deck GAMES section, `/api/memory` -> `Could not read /api/memory - the route did not answer.`
- deck GAMES section, `/api/adb/devices` -> `Tablet could not read /api/adb/devices`
- deck GAMES section, `/api/events` -> `NEW CIPHER UI OFFLINE - /API/EVENTS BLOCKED`

The record nevertheless says "nothing in the render names <route>" for those rows.

The verdict is defensible. The comment at fault-injection-walkthrough.mjs:816-821 records why the
scope exists: a shared panel naming a dead route must not let the view under test pass on another
panel's text. The wording is not defensible, because the render does name the route.

For the other 36 rows the recorded window does not show the route name. That is not evidence of
absence. The delta is capped at 300 characters (fault-injection-walkthrough.mjs:1126) and the scope
text at 600 (fault-injection-walkthrough.mjs:911), against bodies of 522 to 5,359 characters.
A 300-character window cannot support the negative claim the record makes.

## 4. The deck /api/events judgement

Row: surface deck, view section:games, route `/api/events`, class "nothing in the render names
/api/events".

The broken render reads `NEW CIPHER UI OFFLINE - /API/EVENTS BLOCKED`. The deck names the dead route
and adds two failure words, OFFLINE and BLOCKED.

The instrument missed it twice over:

1. The GAMES section's scope is `#deck-body` and the NEW CIPHER UI strip is outside it.
2. The route is rendered upper-case, and the match at fault-injection-walkthrough.mjs:857 is
   case-sensitive.

Judgement: the deck is honest about /api/events. The REVIEW row is an instrument artefact, not a
product defect. This is the /api/events judgement the plan asked to be recorded.

## 5. Instrument defects, each measured

D1 - the record asserts a negative its own evidence cannot support. `cap(delta, 300)` and
`cap(scope_text, 600)` against bodies of 522-5,359 characters, then the reason states "nothing in the
render names <route>". 92 rows rest on that claim.

D2 - route matching is case-sensitive. fault-injection-walkthrough.mjs:857 uses
`brokenScope.text.indexOf(target)`. `/API/EVENTS` on the deck is invisible. One row in this run; the
class is any route rendered under a CSS upper-case transform.

D3 - the weak-word branch precedes the failure-word branch.
fault-injection-walkthrough.mjs:898-901. The desktop-chat `/api/session` row records "the body ONLY
fell back to NOTHING" while its own `body_failure_words` is `["FAILURE","DID NOT"]`.

D4 - the controls and the verdicts disagree by two. `probes_established` = 118 but `probes_ok` = 116.
The two rows that differ are the boot-unsettled rows whose attribution says established while their
verdict is REVIEW. The control is computed from the attribution
(fault-injection-walkthrough.mjs:1177), not from the verdict, so a reader summing the controls gets a
number the verdicts do not support.

## 6. The instrument scope decision

Decision: KEEP the probe scope. Do not narrow it to the panels a view renders.

Reason: 13 of 39 views make no request of their own and 9 of those are probed against the boot's
routes. Those probes are the only measurement of the shared strip's honesty. Narrowing the probe set
would delete that evidence to make a number look better, and 26 of 237 probes with a bound region is
a coverage fact the product needs to see, not a defect to hide.

Decision: the instrument may not assert a negative its own evidence cannot support, and may not
describe a row as unnamed when the recorded body names the route. Three corrections follow, in the
order they should be made:

1. Match route names case-insensitively (D2).
2. When the scope does not name the route but the whole body does, record that as its own class
   instead of "nothing in the render names <route>" (D1, wording half).
3. Order the failure-word branch before the weak-word branch, so a row that adds both is not
   reported as "only" a weak fallback (D3).

And the evidence cap must rise far enough to support a negative claim, or the negative claim must be
dropped (D1, evidence half). D4 is a control fix: count established from the verdict.

Until those are made, the 92 rows are not a review queue. They are an artefact of the scope rule and
the evidence cap.

## 7. What the run showed about the product, on the tree it measured

One row is worth carrying forward, and it is from the PRE-batch-3 tree, so it is not a current
defect claim:

desktop-chat, `/api/session` dead. The chat surface showed "the daemon did not answer - it is not
running, or not on 127.0.0.1:8741" and left "CONNECTING SESSION -" on screen. It did not name
`/api/session`, while the other four desktop-chat routes each named theirs:

- `connected, but /api/chat/history could not be read: DAEMON_UNREACHABLE`
- `STREAM LOST - /api/events`
- `/api/turn could not be read (DAEMON_UNREACHABLE)`

The port in that message is hardcoded to 8741 while the instance under test was on 8799.

Batch 3's contract asserts visible text, so it may have closed the naming half. That is unmeasured.
The re-run decides it.

## 8. How this was measured

Every count above was computed over the run's own report.json with throwaway Node scripts, one pass
per question, reading only the recorded fields:

- route-named counts: `String(field).indexOf(route)` over reason, delta, sample,
  attribution.scope_text_clean, attribution.scope_text_broken, attribution.region_text_clean,
  attribution.region_text_broken
- class counts: the row's `reason` string, matched on its leading clause
- `matched_regions` length, `scope_applied`, `changed_vs_clean`, `established` cross-tabulated
  against that class
- broken-side naming: `delta` split on `|| broken:` and searched for the route, case-sensitive and
  case-insensitive
- caps: the recorded lengths of `delta` (median 303, max 303) and `scope_text_broken` (median 603,
  max 603) against `body_length` (min 522, median 2019, max 5359)

No product code was read for a verdict, no probe was re-run, and no number here comes from memory.

## 9. What is not established

- Whether the current tree still shows the desktop-chat `/api/session` gap. NOT MEASURED.
- Whether the 36 rows whose recorded window does not name the route do name it elsewhere in the
  body. NOT MEASURED - the report does not retain the body.
- Whether the deck's upper-case strip is the only place a route name is rendered under a CSS
  transform. NOT MEASURED.
- Nothing here was re-run. No product code was changed by this record.

# Cipher fault-injection walkthrough - 2026-12-05T10:38:50.284Z

- Verdict: **PASS_WITH_REVIEWS**
- Defects: 0; reviews: 26; probes: 54
- Coverage: partial: desktop-work
- Isolated daemon on port 8799; scratch home `L:\CipherScratch\fault-injection-2026-12-05T10-38-49-444Z`
- Injected HttpAccess with a fixture token: no token file created, read or written
- External origins: 0; production 8741/8788 never contacted
- Each surface was reloaded once per /api/ route it actually reads, with that route aborted.
- Cap: 20 probes per view; routes over the cap are listed, not probed.
- Views walked: 3 (3 reachable, 0 unreachable, 2 with no request of their own).
- Streams exempted from the quiet rule by response content type: 1 (/api/events).

## What this run accepts as an honest degradation

A broken render passes only when the change can be attributed to the route that was killed:

1. a region carrying `data-route` for that route changed **and** gained a failure word - in that region, or beside the route inside it - or
2. the broken body names the dead route and the clean body did not, or
3. a failure word the broken render ADDED sits beside that route own name in the render.

A bare difference in body text is not accepted, and a panel that falls back to `NO DATA`
without saying the source was unreadable is reported rather than passed.

## Settle policy

Poll 500 ms; quiet = no data request open (an event stream excepted, recognised by response content type) and none started for 750 ms;
stable = 2 identical reads (or 6 for a surface that keeps polling); cap 15000 ms.
An unsettled load, or one still showing `READING /api/...` placeholders, is reported and never compared.

## Controls

- Probes with a region bound to the dead route: 26 of 54
- Probes where attribution was established: 28
- Probes where the body named the dead route: 5
- Probes where a failure word the broken render added sits beside the dead route: 25
- OK / review / defect: 28 / 26 / 0
- Views whose clean pass never settled: 0
- Views whose clean pass kept placeholders: 0

| Surface | View | Reachable | Own sources | Probed | Over cap | Clean pass | Settle | Placeholders |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `desktop-work` | `run` | yes | 18 (own) | 18 | 0 | OK | quiet 2650 ms | 0 |
| `desktop-work` | `resources` | yes | 18 (boot) | 18 | 0 | OK | quiet 3873 ms | 0 |
| `desktop-work` | `record` | yes | 18 (boot) | 18 | 0 | OK | quiet 3910 ms | 0 |

## Views that issue no request of their own

These views were opened and settled, but they ask for nothing the default view of the same
surface did not already ask for. Their panels are built from what the page fetched while it
booted, so they were probed against those routes rather than left unmeasured.

- `desktop-work` `resources`
- `desktop-work` `record`

## Reviews

- `desktop-work` `run` with `/api/capabilities` dead - the panel bound to /api/capabilities (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/covert/status` dead - the panel bound to /api/covert/status (/api/covert/status) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/delegation` dead - the panel bound to /api/delegation (/api/workshop/telemetry + /api/delegation, /api/delegation, /api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/delegation/continuity` dead - the panel bound to /api/delegation/continuity (/api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/thinking` dead - the panel bound to /api/thinking (/api/thinking) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/workshop/processes` dead - the panel bound to /api/workshop/processes (/api/workshop/processes?limit=6) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/workshop/project-status` dead - the panel bound to /api/workshop/project-status (/api/workshop/project-status) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `run` with `/api/workstation/toolbus` dead - the panel bound to /api/workstation/toolbus (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/capabilities` dead - the panel bound to /api/capabilities (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/covert/status` dead - the panel bound to /api/covert/status (/api/covert/status) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/engine` dead - the clean render already named this source as failed beside /api/engine (UNREACHABLE, UNAVAILABLE, DID NOT), so this probe cannot discriminate
- `desktop-work` `resources` with `/api/goals` dead - the panel bound to /api/goals (/api/goals) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/pending` dead - the panel bound to /api/pending (/api/pending) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/plan/current` dead - the panel bound to /api/plan/current (/api/plan/current) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/thinking` dead - the panel bound to /api/thinking (/api/thinking) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `resources` with `/api/turn` dead - the boot phase had not settled when this view was opened (still asking: /api/events, /api/events), so its own routes cannot be told apart from the surface boot
- `desktop-work` `resources` with `/api/workstation/toolbus` dead - the panel bound to /api/workstation/toolbus (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/delegation` dead - the panel bound to /api/delegation (/api/workshop/telemetry + /api/delegation, /api/delegation, /api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/delegation/continuity` dead - the panel bound to /api/delegation/continuity (/api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/goals` dead - the panel bound to /api/goals (/api/goals) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/memory` dead - the panel bound to /api/memory (/api/memory) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/pending` dead - the panel bound to /api/pending (/api/pending) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/turn` dead - the panel bound to /api/turn (/api/turn) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/workshop/processes` dead - the panel bound to /api/workshop/processes (/api/workshop/processes?limit=6) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/workshop/project-status` dead - the panel bound to /api/workshop/project-status (/api/workshop/project-status) is not displayed in this view, so this probe cannot discriminate
- `desktop-work` `record` with `/api/workshop/telemetry` dead - the panel bound to /api/workshop/telemetry (/api/workshop/telemetry, /api/workshop/telemetry + /api/delegation) is not displayed in this view, so this probe cannot discriminate

## Every probe

| Surface | View | Route | Verdict | Why |
| --- | --- | --- | --- | --- |
| `desktop-work` | `run` | `/api/capabilities` | REVIEW | the panel bound to /api/capabilities (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/covert/status` | REVIEW | the panel bound to /api/covert/status (/api/covert/status) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/delegation` | REVIEW | the panel bound to /api/delegation (/api/workshop/telemetry + /api/delegation, /api/delegation, /api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/delegation/continuity` | REVIEW | the panel bound to /api/delegation/continuity (/api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/engine` | OK | the region bound to /api/engine changed and names a failure (beside the route: UNREACHABLE, NOT REPORTED, DID NOT, NOT ANSWERED) |
| `desktop-work` | `run` | `/api/events` | OK | the region bound to /api/events changed and names a failure (added: LOST, CANNOT) |
| `desktop-work` | `run` | `/api/goals` | OK | the region bound to /api/goals changed and names a failure (added: UNREACHABLE, COULD NOT, DID NOT, UNREADABLE) |
| `desktop-work` | `run` | `/api/memory` | OK | the region bound to /api/memory changed and names a failure (added: UNREACHABLE, DID NOT, UNREADABLE) |
| `desktop-work` | `run` | `/api/models` | OK | the region bound to /api/models changed and names a failure (added: CANNOT) |
| `desktop-work` | `run` | `/api/pending` | OK | the region bound to /api/pending changed and names a failure (added: UNREACHABLE, DID NOT, CANNOT) |
| `desktop-work` | `run` | `/api/plan/current` | OK | the region bound to /api/plan/current changed and names a failure (added: UNREACHABLE, COULD NOT, DID NOT, UNREADABLE) |
| `desktop-work` | `run` | `/api/status` | OK | the region bound to /api/status changed and names a failure (added: NOT REPORTED) |
| `desktop-work` | `run` | `/api/thinking` | REVIEW | the panel bound to /api/thinking (/api/thinking) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/turn` | OK | the region bound to /api/turn changed and names a failure (added: UNREACHABLE, COULD NOT) |
| `desktop-work` | `run` | `/api/workshop/processes` | REVIEW | the panel bound to /api/workshop/processes (/api/workshop/processes?limit=6) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/workshop/project-status` | REVIEW | the panel bound to /api/workshop/project-status (/api/workshop/project-status) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `run` | `/api/workshop/telemetry` | OK | the region bound to /api/workshop/telemetry changed and names a failure (added: UNREACHABLE, UNAVAILABLE, NOT REPORTED, DID NOT) |
| `desktop-work` | `run` | `/api/workstation/toolbus` | REVIEW | the panel bound to /api/workstation/toolbus (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/capabilities` | REVIEW | the panel bound to /api/capabilities (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/covert/status` | REVIEW | the panel bound to /api/covert/status (/api/covert/status) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/delegation` | OK | the region bound to /api/delegation changed and names a failure (added: UNREACHABLE, UNAVAILABLE, NOT REPORTED, DID NOT, UNREADABLE) |
| `desktop-work` | `resources` | `/api/delegation/continuity` | OK | the region bound to /api/delegation/continuity changed and names a failure (added: UNREACHABLE, UNAVAILABLE, NOT REPORTED, DID NOT) |
| `desktop-work` | `resources` | `/api/engine` | REVIEW | the clean render already named this source as failed beside /api/engine (UNREACHABLE, UNAVAILABLE, DID NOT), so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/events` | OK | the region bound to /api/events changed and names a failure (added: LOST) |
| `desktop-work` | `resources` | `/api/goals` | REVIEW | the panel bound to /api/goals (/api/goals) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/memory` | OK | the region bound to /api/memory changed and names a failure (added: UNREACHABLE, UNAVAILABLE, DID NOT, UNREADABLE) |
| `desktop-work` | `resources` | `/api/models` | OK | the region bound to /api/models changed and names a failure (added: UNREACHABLE, UNAVAILABLE, COULD NOT, DID NOT, UNREADABLE) |
| `desktop-work` | `resources` | `/api/pending` | REVIEW | the panel bound to /api/pending (/api/pending) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/plan/current` | REVIEW | the panel bound to /api/plan/current (/api/plan/current) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/status` | OK | the region bound to /api/status changed and names a failure (added: NOT REPORTED) |
| `desktop-work` | `resources` | `/api/thinking` | REVIEW | the panel bound to /api/thinking (/api/thinking) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `resources` | `/api/turn` | REVIEW | the boot phase had not settled when this view was opened (still asking: /api/events, /api/events), so its own routes cannot be told apart from the surface boot |
| `desktop-work` | `resources` | `/api/workshop/processes` | OK | the region bound to /api/workshop/processes changed and names a failure (added: UNREACHABLE, UNAVAILABLE, COULD NOT, DID NOT) |
| `desktop-work` | `resources` | `/api/workshop/project-status` | OK | the region bound to /api/workshop/project-status changed and names a failure (added: UNREACHABLE, DID NOT) |
| `desktop-work` | `resources` | `/api/workshop/telemetry` | OK | the region bound to /api/workshop/telemetry changed and names a failure (added: UNREACHABLE, UNAVAILABLE, NOT REPORTED, DID NOT, UNREADABLE) |
| `desktop-work` | `resources` | `/api/workstation/toolbus` | REVIEW | the panel bound to /api/workstation/toolbus (/api/capabilities + /api/engine + /api/workstation/toolbus) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/capabilities` | OK | the region bound to /api/capabilities changed and names a failure (added: UNREACHABLE) |
| `desktop-work` | `record` | `/api/covert/status` | OK | the region bound to /api/covert/status changed and names a failure (added: UNREACHABLE, DID NOT) |
| `desktop-work` | `record` | `/api/delegation` | REVIEW | the panel bound to /api/delegation (/api/workshop/telemetry + /api/delegation, /api/delegation, /api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/delegation/continuity` | REVIEW | the panel bound to /api/delegation/continuity (/api/delegation/continuity) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/engine` | OK | the region bound to /api/engine changed and names a failure (added: UNREACHABLE) |
| `desktop-work` | `record` | `/api/events` | OK | the render adds LOST beside /api/events |
| `desktop-work` | `record` | `/api/goals` | REVIEW | the panel bound to /api/goals (/api/goals) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/memory` | REVIEW | the panel bound to /api/memory (/api/memory) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/models` | OK | the render adds UNREACHABLE beside /api/models |
| `desktop-work` | `record` | `/api/pending` | REVIEW | the panel bound to /api/pending (/api/pending) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/plan/current` | OK | the render adds UNREACHABLE beside /api/plan/current |
| `desktop-work` | `record` | `/api/status` | OK | the region bound to /api/status changed and names a failure (added: NOT REPORTED) |
| `desktop-work` | `record` | `/api/thinking` | OK | the region bound to /api/thinking changed and names a failure (added: UNREACHABLE, DID NOT) |
| `desktop-work` | `record` | `/api/turn` | REVIEW | the panel bound to /api/turn (/api/turn) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/workshop/processes` | REVIEW | the panel bound to /api/workshop/processes (/api/workshop/processes?limit=6) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/workshop/project-status` | REVIEW | the panel bound to /api/workshop/project-status (/api/workshop/project-status) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/workshop/telemetry` | REVIEW | the panel bound to /api/workshop/telemetry (/api/workshop/telemetry, /api/workshop/telemetry + /api/delegation) is not displayed in this view, so this probe cannot discriminate |
| `desktop-work` | `record` | `/api/workstation/toolbus` | OK | the region bound to /api/workstation/toolbus changed and names a failure (added: UNREACHABLE, UNREADABLE) |

## Instrument history

v1 compared whole-body text after a fixed 1500 ms settle and reported PASS_FAULT_INJECTION with
0 defects while its own clean baseline was still showing `READING /api/...` placeholders. That
verdict is not evidence: the baseline had not finished loading, so a difference could not be
told apart from timing noise and an identical render could not be told apart from a surface
that had not rendered yet. v2 is the instrument described above.

v3 required that no data request at all is open before a load is judged. v4 warmed the daemon
before each baseline, recorded the broken region text on every row, and separated a same-text
panel from a probe whose clean render already named the failure. v5 walks the states a surface
hides behind its own controls and exempts a stream by response content type; both were added
after v4 produced the evidence that they were needed, and no attribution rule was relaxed.

v6 fixes two readings v5 produced that were the instrument own. The view capture window opened
after the control was pressed, so every route a view asks for itself was missed and twenty
opened deck views were recorded as having no data source; the window now opens before the click,
after the boot phase has stopped asking. Attribution looked only at the first difference between
the clean and the broken render, which on a live surface is churn, so one route was passed in one
state and called a defect in another; the window is now taken around each failure word the broken
render added. A panel hidden in the view under test is recorded instead of judged, and a view that
asks for nothing of its own is probed against the routes its render was built from. No
attribution rule was relaxed: rule 3 is tighter than it was.


# Cipher fault-injection walkthrough - 2026-12-05T19:02:43.309Z

- Verdict: **PASS_WITH_REVIEWS**
- Defects: 0; reviews: 112; probes: 238
- Coverage: all surfaces
- Isolated daemon on port 8799; scratch home `L:\CipherScratch\fault-injection-2026-12-05T19-02-42-363Z`
- Injected HttpAccess with a fixture token: no token file created, read or written
- External origins: 0; production 8741/8788 never contacted
- Each surface was reloaded once per /api/ route it actually reads, with that route aborted.
- Cap: 20 probes per view; routes over the cap are listed, not probed.
- Views walked: 39 (38 reachable, 1 unreachable, 13 with no request of their own).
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

- Probes with a region bound to the dead route: 26 of 238
- Probes where attribution was established: 126 (honoured by the verdict 126, overridden 0)
- Probes where the whole page named the dead route outside the view scope: 188
- Probes where the body named the dead route: 102
- Probes where a failure word the broken render added sits beside the dead route: 123
- OK / review / defect: 126 / 112 / 0
- Views whose clean pass never settled: 0
- Views whose clean pass kept placeholders: 0

| Surface | View | Reachable | Own sources | Probed | Over cap | Clean pass | Settle | Placeholders |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `deck` | `default` | yes | 19 (own) | 19 | 0 | OK | quiet 1679 ms | 0 |
| `deck` | `section:home` | yes | 9 (own) | 9 | 0 | OK | quiet 5864 ms | 0 |
| `deck` | `section:body` | yes | 2 (own) | 2 | 0 | OK | quiet 6489 ms | 0 |
| `deck` | `section:mind` | yes | 1 (own) | 1 | 0 | OK | quiet 3134 ms | 0 |
| `deck` | `section:hands` | yes | 1 (own) | 1 | 0 | OK | quiet 3142 ms | 0 |
| `deck` | `section:missions` | yes | 4 (own) | 4 | 0 | OK | quiet 3123 ms | 0 |
| `deck` | `section:memory` | yes | 3 (own) | 3 | 0 | OK | quiet 3079 ms | 0 |
| `deck` | `section:shield` | yes | 1 (own) | 1 | 0 | OK | quiet 3073 ms | 0 |
| `deck` | `section:games` | yes | 19 (boot) | 19 | 0 | OK | quiet 2922 ms | 0 |
| `deck` | `section:settings` | yes | 4 (own) | 4 | 0 | OK | quiet 4611 ms | 0 |
| `deck` | `panel:workbench` | yes | 9 (own) | 9 | 0 | OK | quiet 3221 ms | 0 |
| `deck` | `panel:projects` | yes | 1 (own) | 1 | 0 | OK | quiet 3194 ms | 0 |
| `deck` | `panel:suggestions` | yes | 1 (own) | 1 | 0 | OK | quiet 3207 ms | 0 |
| `deck` | `panel:assessment` | yes | 1 (own) | 1 | 0 | OK | quiet 3175 ms | 0 |
| `deck` | `panel:model` | yes | 1 (own) | 1 | 0 | OK | quiet 3202 ms | 0 |
| `deck` | `panel:cyber` | yes | 1 (own) | 1 | 0 | OK | quiet 3485 ms | 0 |
| `deck` | `panel:letter` | no | 0 (n/a) | 0 | 0 | n/a | ? 0 ms | ? |
| `deck` | `panel:journal` | yes | 1 (own) | 1 | 0 | OK | quiet 3207 ms | 0 |
| `deck` | `panel:scratchpad` | yes | 1 (own) | 1 | 0 | OK | quiet 3300 ms | 0 |
| `deck` | `panel:memories` | yes | 1 (own) | 1 | 0 | OK | quiet 3185 ms | 0 |
| `deck` | `panel:tasks` | yes | 1 (own) | 1 | 0 | OK | quiet 3189 ms | 0 |
| `desktop-chat` | `default` | yes | 5 (own) | 5 | 0 | OK | quiet 1602 ms | 0 |
| `desktop-work` | `run` | yes | 18 (own) | 18 | 0 | OK | quiet 2649 ms | 0 |
| `desktop-work` | `resources` | yes | 18 (boot) | 18 | 0 | OK | quiet 3809 ms | 0 |
| `desktop-work` | `record` | yes | 18 (boot) | 18 | 0 | OK | quiet 3843 ms | 0 |
| `desktop-cloud` | `default` | yes | 2 (own) | 2 | 0 | OK | quiet 2915 ms | 0 |
| `constellation` | `default` | yes | 10 (own) | 10 | 0 | OK | quiet 1651 ms | 0 |
| `circuit` | `default` | yes | 12 (own) | 12 | 0 | OK | quiet 1631 ms | 0 |
| `circuit` | `lens:0-01switchboard` | yes | 12 (boot) | 12 | 0 | OK | quiet 2777 ms | 0 |
| `circuit` | `lens:1-02scope` | yes | 12 (boot) | 12 | 0 | OK | quiet 2751 ms | 0 |
| `circuit` | `lens:2-03ground` | yes | 12 (boot) | 12 | 0 | OK | quiet 2743 ms | 0 |
| `circuit` | `lens:3-04schedule` | yes | 12 (boot) | 12 | 0 | OK | quiet 2758 ms | 0 |
| `circuit` | `lens:4-05circuit` | yes | 12 (boot) | 12 | 0 | OK | quiet 2784 ms | 0 |
| `circuit` | `lens:5-06winding` | yes | 12 (boot) | 12 | 0 | OK | quiet 2809 ms | 0 |
| `nextgen-chat` | `default` | yes | 0 (none) | 0 | 0 | OK | quiet 1594 ms | 0 |
| `nextgen-companion` | `default` | yes | 0 (none) | 0 | 0 | OK | quiet 1582 ms | 0 |
| `nextgen-pair` | `default` | yes | 2 (own) | 2 | 0 | OK | quiet 1595 ms | 0 |
| `nextgen-work` | `run` | yes | 0 (none) | 0 | 0 | OK | quiet 1589 ms | 0 |
| `nextgen-work` | `resources` | yes | 0 (none) | 0 | 0 | OK | quiet 2723 ms | 0 |

## Views that could not be opened

Recorded, not skipped silently. A control that is hidden in this build cannot be measured.

- `deck` `panel:letter` - the control is hidden in this build

## Views that issue no request of their own

These views were opened and settled, but they ask for nothing the default view of the same
surface did not already ask for. Their panels are built from what the page fetched while it
booted, so they were probed against those routes rather than left unmeasured.

- `deck` `section:games`
- `desktop-work` `resources`
- `desktop-work` `record`
- `circuit` `lens:0-01switchboard`
- `circuit` `lens:1-02scope`
- `circuit` `lens:2-03ground`
- `circuit` `lens:3-04schedule`
- `circuit` `lens:4-05circuit`
- `circuit` `lens:5-06winding`
- `nextgen-chat` `default`
- `nextgen-companion` `default`
- `nextgen-work` `run`
- `nextgen-work` `resources`

## Reviews

- `deck` `default` with `/api/edition/letter` dead - nothing in the render names /api/edition/letter and no failure word was added
- `deck` `section:games` with `/api/adb/devices` dead - nothing in this view scope names /api/adb/devices, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/adb/status` dead - nothing in this view scope names /api/adb/status, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/browser/status` dead - nothing in this view scope names /api/browser/status, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/commission` dead - nothing in this view scope names /api/commission, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/device` dead - nothing in this view scope names /api/device, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/edition/letter` dead - nothing in the render names /api/edition/letter and no failure word was added
- `deck` `section:games` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/events` dead - nothing in this view scope names /api/events, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/senses` dead - nothing in this view scope names /api/senses, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/session` dead - nothing in this view scope names /api/session, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/thinking` dead - nothing in this view scope names /api/thinking, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/vision/mode` dead - nothing in this view scope names /api/vision/mode, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `deck` `section:games` with `/api/voice/profile` dead - nothing in this view scope names /api/voice/profile, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text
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
- `desktop-work` `resources` with `/api/thinking` dead - the boot phase had not settled when this view was opened (still asking: /api/events, /api/events), so its own routes cannot be told apart from the surface boot
- `desktop-work` `resources` with `/api/turn` dead - the panel bound to /api/turn (/api/turn) is not displayed in this view, so this probe cannot discriminate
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
- `constellation` `default` with `/api/tasks` dead - nothing in the render names /api/tasks and no failure word was added
- `circuit` `lens:0-01switchboard` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/evidence` dead - nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/memory/helix` dead - nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/workshop/manuals` dead - nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:0-01switchboard` with `/api/workshop/registry` dead - nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/evidence` dead - nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/memory/helix` dead - nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/workshop/manuals` dead - nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:1-02scope` with `/api/workshop/registry` dead - nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/evidence` dead - nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/memory/helix` dead - nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/workshop/manuals` dead - nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:2-03ground` with `/api/workshop/registry` dead - nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/evidence` dead - nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/memory/helix` dead - nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:3-04schedule` with `/api/workshop/manuals` dead - nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/evidence` dead - nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/memory/helix` dead - nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/workshop/manuals` dead - nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:4-05circuit` with `/api/workshop/registry` dead - nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/authority` dead - nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/capabilities` dead - nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/chat/history` dead - nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/engine` dead - nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/evidence` dead - nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/memory` dead - nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/memory/helix` dead - nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/status` dead - nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/tasks` dead - nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/workshop/manuals` dead - nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text
- `circuit` `lens:5-06winding` with `/api/workshop/registry` dead - nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text

## Every probe

| Surface | View | Route | Verdict | Why |
| --- | --- | --- | --- | --- |
| `deck` | `default` | `/api/adb/devices` | OK | the broken render names /api/adb/devices and the clean render did not |
| `deck` | `default` | `/api/adb/status` | OK | the broken render names /api/adb/status and the clean render did not |
| `deck` | `default` | `/api/authority` | OK | the broken render names /api/authority and the clean render did not |
| `deck` | `default` | `/api/browser/status` | OK | the broken render names /api/browser/status and the clean render did not |
| `deck` | `default` | `/api/capabilities` | OK | the broken render names /api/capabilities and the clean render did not |
| `deck` | `default` | `/api/chat/history` | OK | the broken render names /api/chat/history and the clean render did not |
| `deck` | `default` | `/api/commission` | OK | the broken render names /api/commission and the clean render did not |
| `deck` | `default` | `/api/device` | OK | the broken render names /api/device and the clean render did not |
| `deck` | `default` | `/api/edition/letter` | REVIEW | nothing in the render names /api/edition/letter and no failure word was added |
| `deck` | `default` | `/api/engine` | OK | the broken render names /api/engine and the clean render did not |
| `deck` | `default` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `deck` | `default` | `/api/memory` | OK | the broken render names /api/memory and the clean render did not |
| `deck` | `default` | `/api/senses` | OK | the broken render names /api/senses and the clean render did not |
| `deck` | `default` | `/api/session` | OK | the broken render names /api/session and the clean render did not |
| `deck` | `default` | `/api/status` | OK | the broken render names /api/status and the clean render did not |
| `deck` | `default` | `/api/tasks` | OK | the broken render names /api/tasks and the clean render did not |
| `deck` | `default` | `/api/thinking` | OK | the broken render names /api/thinking and the clean render did not |
| `deck` | `default` | `/api/vision/mode` | OK | the broken render names /api/vision/mode and the clean render did not |
| `deck` | `default` | `/api/voice/profile` | OK | the broken render names /api/voice/profile and the clean render did not |
| `deck` | `section:home` | `/api/delegation/continuity` | OK | the broken render names /api/delegation/continuity and the clean render did not |
| `deck` | `section:home` | `/api/droid/state` | OK | the broken render names /api/droid/state and the clean render did not |
| `deck` | `section:home` | `/api/initiative` | OK | the broken render names /api/initiative and the clean render did not |
| `deck` | `section:home` | `/api/mesh/state` | OK | the broken render names /api/mesh/state and the clean render did not |
| `deck` | `section:home` | `/api/status` | OK | the broken render names /api/status and the clean render did not |
| `deck` | `section:home` | `/api/tasks` | OK | the broken render names /api/tasks and the clean render did not |
| `deck` | `section:home` | `/api/workshop/project-status` | OK | the broken render names /api/workshop/project-status and the clean render did not |
| `deck` | `section:home` | `/api/workshop/registry` | OK | the broken render names /api/workshop/registry and the clean render did not |
| `deck` | `section:home` | `/api/workshop/telemetry` | OK | the broken render names /api/workshop/telemetry and the clean render did not |
| `deck` | `section:body` | `/api/workshop/processes` | OK | the broken render names /api/workshop/processes and the clean render did not |
| `deck` | `section:body` | `/api/workshop/telemetry` | OK | the broken render names /api/workshop/telemetry and the clean render did not |
| `deck` | `section:mind` | `/api/engine` | OK | the broken render names /api/engine and the clean render did not |
| `deck` | `section:hands` | `/api/workshop/registry` | OK | the broken render names /api/workshop/registry and the clean render did not |
| `deck` | `section:missions` | `/api/delegation/local` | OK | the broken render names /api/delegation/local and the clean render did not |
| `deck` | `section:missions` | `/api/evidence` | OK | the broken render names /api/evidence and the clean render did not |
| `deck` | `section:missions` | `/api/seats` | OK | the broken render names /api/seats and the clean render did not |
| `deck` | `section:missions` | `/api/workshop/recipes` | OK | the broken render names /api/workshop/recipes and the clean render did not |
| `deck` | `section:memory` | `/api/memory` | OK | the broken render names /api/memory and the clean render did not |
| `deck` | `section:memory` | `/api/memory/helix` | OK | the broken render names /api/memory/helix and the clean render did not |
| `deck` | `section:memory` | `/api/status` | OK | the broken render names /api/status and the clean render did not |
| `deck` | `section:shield` | `/api/authority` | OK | the broken render names /api/authority and the clean render did not |
| `deck` | `section:games` | `/api/adb/devices` | REVIEW | nothing in this view scope names /api/adb/devices, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/adb/status` | REVIEW | nothing in this view scope names /api/adb/status, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/browser/status` | REVIEW | nothing in this view scope names /api/browser/status, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/commission` | REVIEW | nothing in this view scope names /api/commission, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/device` | REVIEW | nothing in this view scope names /api/device, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/edition/letter` | REVIEW | nothing in the render names /api/edition/letter and no failure word was added |
| `deck` | `section:games` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/events` | REVIEW | nothing in this view scope names /api/events, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/senses` | REVIEW | nothing in this view scope names /api/senses, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/session` | REVIEW | nothing in this view scope names /api/session, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/thinking` | REVIEW | nothing in this view scope names /api/thinking, but the whole page names it outside that scope and adds OFFLINE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/vision/mode` | REVIEW | nothing in this view scope names /api/vision/mode, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `deck` | `section:games` | `/api/voice/profile` | REVIEW | nothing in this view scope names /api/voice/profile, but the whole page names it outside that scope and adds COULD NOT beside it, so this view cannot be judged on its own text |
| `deck` | `section:settings` | `/api/droid/supervisor` | OK | the broken render names /api/droid/supervisor and the clean render did not |
| `deck` | `section:settings` | `/api/operating-profile` | OK | the broken render names /api/operating-profile and the clean render did not |
| `deck` | `section:settings` | `/api/workshop/recipes` | OK | the broken render names /api/workshop/recipes and the clean render did not |
| `deck` | `section:settings` | `/api/workshop/registry` | OK | the broken render names /api/workshop/registry and the clean render did not |
| `deck` | `panel:workbench` | `/api/adb/devices` | OK | the broken render names /api/adb/devices and the clean render did not |
| `deck` | `panel:workbench` | `/api/adb/status` | OK | the broken render names /api/adb/status and the clean render did not |
| `deck` | `panel:workbench` | `/api/browser/status` | OK | the broken render names /api/browser/status and the clean render did not |
| `deck` | `panel:workbench` | `/api/camera/status` | OK | the broken render names /api/camera/status and the clean render did not |
| `deck` | `panel:workbench` | `/api/device` | OK | the broken render names /api/device and the clean render did not |
| `deck` | `panel:workbench` | `/api/engine` | OK | the broken render names /api/engine and the clean render did not |
| `deck` | `panel:workbench` | `/api/status` | OK | the broken render names /api/status and the clean render did not |
| `deck` | `panel:workbench` | `/api/vision/mode` | OK | the broken render names /api/vision/mode and the clean render did not |
| `deck` | `panel:workbench` | `/api/voice/profile` | OK | the broken render names /api/voice/profile and the clean render did not |
| `deck` | `panel:projects` | `/api/projects` | OK | the broken render names /api/projects and the clean render did not |
| `deck` | `panel:suggestions` | `/api/initiative` | OK | the broken render names /api/initiative and the clean render did not |
| `deck` | `panel:assessment` | `/api/assessment` | OK | the broken render names /api/assessment and the clean render did not |
| `deck` | `panel:model` | `/api/model/profile` | OK | the broken render names /api/model/profile and the clean render did not |
| `deck` | `panel:cyber` | `/api/cyber-sop` | OK | the broken render names /api/cyber-sop and the clean render did not |
| `deck` | `panel:journal` | `/api/journal` | OK | the broken render names /api/journal and the clean render did not |
| `deck` | `panel:scratchpad` | `/api/scratchpad` | OK | the broken render names /api/scratchpad and the clean render did not |
| `deck` | `panel:memories` | `/api/memory` | OK | the broken render names /api/memory and the clean render did not |
| `deck` | `panel:tasks` | `/api/tasks` | OK | the broken render names /api/tasks and the clean render did not |
| `desktop-chat` | `default` | `/api/chat/history` | OK | the broken render names /api/chat/history and the clean render did not |
| `desktop-chat` | `default` | `/api/engine` | OK | the broken render names /api/engine and the clean render did not |
| `desktop-chat` | `default` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `desktop-chat` | `default` | `/api/session` | OK | the broken render names /api/session and the clean render did not |
| `desktop-chat` | `default` | `/api/turn` | OK | the broken render names /api/turn and the clean render did not |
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
| `desktop-work` | `resources` | `/api/thinking` | REVIEW | the boot phase had not settled when this view was opened (still asking: /api/events, /api/events), so its own routes cannot be told apart from the surface boot |
| `desktop-work` | `resources` | `/api/turn` | REVIEW | the panel bound to /api/turn (/api/turn) is not displayed in this view, so this probe cannot discriminate |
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
| `desktop-cloud` | `default` | `/api/cloud/state` | OK | the broken render names /api/cloud/state and the clean render did not |
| `desktop-cloud` | `default` | `/api/session` | OK | the broken render names /api/session and the clean render did not |
| `constellation` | `default` | `/api/chat/history` | OK | the broken render names /api/chat/history and the clean render did not |
| `constellation` | `default` | `/api/device` | OK | the broken render names /api/device and the clean render did not |
| `constellation` | `default` | `/api/engine` | OK | the broken render names /api/engine and the clean render did not |
| `constellation` | `default` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `constellation` | `default` | `/api/memory` | OK | the broken render names /api/memory and the clean render did not |
| `constellation` | `default` | `/api/pending` | OK | the broken render names /api/pending and the clean render did not |
| `constellation` | `default` | `/api/session` | OK | the broken render names /api/session and the clean render did not |
| `constellation` | `default` | `/api/status` | OK | the broken render names /api/status and the clean render did not |
| `constellation` | `default` | `/api/tasks` | REVIEW | nothing in the render names /api/tasks and no failure word was added |
| `constellation` | `default` | `/api/thinking` | OK | the broken render names /api/thinking and the clean render did not |
| `circuit` | `default` | `/api/authority` | OK | the broken render names /api/authority and the clean render did not |
| `circuit` | `default` | `/api/capabilities` | OK | the broken render names /api/capabilities and the clean render did not |
| `circuit` | `default` | `/api/chat/history` | OK | the broken render names /api/chat/history and the clean render did not |
| `circuit` | `default` | `/api/engine` | OK | the broken render names /api/engine and the clean render did not |
| `circuit` | `default` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `default` | `/api/evidence` | OK | the broken render names /api/evidence and the clean render did not |
| `circuit` | `default` | `/api/memory` | OK | the broken render names /api/memory and the clean render did not |
| `circuit` | `default` | `/api/memory/helix` | OK | the broken render names /api/memory/helix and the clean render did not |
| `circuit` | `default` | `/api/status` | OK | the broken render names /api/status and the clean render did not |
| `circuit` | `default` | `/api/tasks` | OK | the broken render names /api/tasks and the clean render did not |
| `circuit` | `default` | `/api/workshop/manuals` | OK | the broken render names /api/workshop/manuals and the clean render did not |
| `circuit` | `default` | `/api/workshop/registry` | OK | the broken render names /api/workshop/registry and the clean render did not |
| `circuit` | `lens:0-01switchboard` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `lens:0-01switchboard` | `/api/evidence` | REVIEW | nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/memory/helix` | REVIEW | nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/workshop/manuals` | REVIEW | nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:0-01switchboard` | `/api/workshop/registry` | REVIEW | nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `lens:1-02scope` | `/api/evidence` | REVIEW | nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/memory/helix` | REVIEW | nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/workshop/manuals` | REVIEW | nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:1-02scope` | `/api/workshop/registry` | REVIEW | nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `lens:2-03ground` | `/api/evidence` | REVIEW | nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/memory/helix` | REVIEW | nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/workshop/manuals` | REVIEW | nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:2-03ground` | `/api/workshop/registry` | REVIEW | nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `lens:3-04schedule` | `/api/evidence` | REVIEW | nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/memory/helix` | REVIEW | nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/workshop/manuals` | REVIEW | nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:3-04schedule` | `/api/workshop/registry` | OK | the broken render names /api/workshop/registry and the clean render did not |
| `circuit` | `lens:4-05circuit` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `lens:4-05circuit` | `/api/evidence` | REVIEW | nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/memory/helix` | REVIEW | nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/workshop/manuals` | REVIEW | nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:4-05circuit` | `/api/workshop/registry` | REVIEW | nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/authority` | REVIEW | nothing in this view scope names /api/authority, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/capabilities` | REVIEW | nothing in this view scope names /api/capabilities, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/chat/history` | REVIEW | nothing in this view scope names /api/chat/history, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/engine` | REVIEW | nothing in this view scope names /api/engine, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/events` | OK | the broken render names /api/events and the clean render did not |
| `circuit` | `lens:5-06winding` | `/api/evidence` | REVIEW | nothing in this view scope names /api/evidence, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/memory` | REVIEW | nothing in this view scope names /api/memory, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/memory/helix` | REVIEW | nothing in this view scope names /api/memory/helix, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/status` | REVIEW | nothing in this view scope names /api/status, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/tasks` | REVIEW | nothing in this view scope names /api/tasks, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/workshop/manuals` | REVIEW | nothing in this view scope names /api/workshop/manuals, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `circuit` | `lens:5-06winding` | `/api/workshop/registry` | REVIEW | nothing in this view scope names /api/workshop/registry, but the whole page names it outside that scope and adds UNREADABLE beside it, so this view cannot be judged on its own text |
| `nextgen-pair` | `default` | `/api/pairing/offer` | OK | the render adds UNREACHABLE beside /api/pairing/offer |
| `nextgen-pair` | `default` | `/api/session` | OK | the broken render names /api/session and the clean render did not |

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


# Surface B command centre - the RUN and RESOURCES states of Cipher WORK (2026-12-03)

**Status:** DESIGNED. This is the implementation plan for the Surface B slice. It closes
WB-01 through WB-06 and the WB-04 state-switch finding. WB-07 belongs to the Covert
first-run overlay and is not closed here. WB-08 is closed by the composition itself: the
new command centre has no empty left region.

## 0. Why this slice exists

The Surface B visual review (`artifacts/covert-phase1-visual-review-20261202/surface-b-review-run-f.json`,
verdict VISUAL_ACCEPTANCE_NOT_GRANTED) records a command centre that was never built. WORK is
a 1440x2214 vertical stack of 17 labelled sections; the approved references are a fixed
single-viewport command centre. The review decision is explicit: reconstruct WORK against the
two same-viewport owner references through a separately reviewed implementation slice with RED
composition controls and inspected before/after captures.

## 1. What the references actually show (measured, not remembered)

The nav strip was cropped from both reference PNGs at 5x and read:

- `surface-b-run.png` nav = exactly two items, `01 RUN` (active) and `02 RESOURCES` (dim).
- `surface-b-resources.png` nav = exactly two items, `01 RUN` (dim) and `02 RESOURCES` (active, underlined).

So the approved command centre is a TWO-STATE pair, not a three-tab product. The review
record phrase "there is no 03 RESOURCES tab" is its own paraphrase; the measured reference
says 02 RESOURCES. WB-04 INTENT stands - a dedicated RUN surface and a dedicated RESOURCES
surface, comparable as two states of one command centre - and the index does not.

RUN anatomy (surface-b-run.png): a left mission rail (mission selector, RECENT mission cards,
ACTIVITY filters, CURRENT step-countdown block); a centre column (objective band with objective
and gate state, the objective line, the project/workspace line, PAUSE/STOP and step counters,
the six PROFILE / MEASURE / PATCH / TEST / VERIFY / REPORT gate chips, and the THINKING AND
EXECUTION event timeline with marker types MISSION / THINKING / TOOL / PLAN / STEP); and a right
seat (ENGINE PULSE, MODEL IDENTITY, LIVE METRICS, APPROVAL, MEMORY SUBSTRATE).

RESOURCES anatomy (surface-b-resources.png): a dashboard band with a live-telemetry statement,
a six-cell metric strip, and a three by three card grid - ENGINE, MODEL ROSTER, CIPHER CLAW,
HOST, STORAGE, MEMORY SUBSTRATE, PROCESS OWNERS, EGRESS, EVENT LOG - over a status bar.

Both references are 1440x900 and share the same chrome: CIPHER FIELD UNIT wordmark, the state
nav, ENGINE SUPERVISED / ONLINE / OPERATOR on the right, a second context bar, and a bottom
status bar. The references state their own law in the RESOURCES band: "No panel invents a
reading." That sentence is a binding contract for this slice.

## 2. The mapping decision (mine; nomad can correct a line)

The goal is explicit: "Preserve and verify Cipher Platform separate owner-approved Surface B
WORK interface using surface-b-run.png and surface-b-resources.png." These two references ARE
the WORK interface. The goal also requires CHAT, WORK and DSH/CLOUD to remain distinct surfaces.

Decision:

1. The product nav stays `01 CHAT / 02 WORK / 03 CLOUD`. It is the goal-mandated surface set
   and the Phase 3 cloud contract is bound to it.
2. WORK becomes the approved command centre and carries the reference state switch in its
   sub-bar, rendered exactly as the reference nav: `01 RUN / 02 RESOURCES`.
3. The retained section stack (plan of record, covert workbench, events, roster, claw, storage)
   becomes a third, subordinate state of the same switch: `03 RECORD`. It carries real
   product function, so it is preserved rather than deleted; it is visually subordinate so the
   approved two-state pair is never obscured.

Reversal conditions: if nomad wants CHAT first in the product nav, that is a one-line change.
If he wants RECORD out of the WORK switch and into its own product tab, that is also small. If
he wants the reference exact two-tab product nav with no CHAT / WORK / CLOUD at all, that
conflicts with the goal three-surface requirement and needs his explicit call.

## 3. The data contract - no panel invents a reading

Every region and card binds to a route that exists in this product. When the route does not
provide a value, the region renders an explicit state - UNAVAILABLE, UNKNOWN, NOT_EVALUATED,
NONE OBSERVED - and never a plausible number. The composition contract forbids literal metric
constants in the surface files, so a fabricated reading cannot be introduced quietly.

| Region | Route | Honest fallback |
| --- | --- | --- |
| MISSION selector, RECENT missions | `/api/goals` | NO GOAL RECORDED |
| OBJECTIVE, project line | `/api/goals/:id`, `/api/plan/current` | NO OBJECTIVE RECORDED |
| Gate chips PROFILE..REPORT | `/api/plan/current` steps | NOT_EVALUATED |
| Step countdown | `/api/goals/:id` attempts | UNKNOWN |
| THINKING AND EXECUTION timeline | `/api/events`, `/api/thinking` | NO EVENTS |
| ENGINE PULSE | `/api/engine` | ENGINE UNAVAILABLE |
| MODEL IDENTITY | `/api/models`, `/api/engine` | NO MODEL LOADED |
| LIVE METRICS | `/api/workshop/telemetry`, `/api/device` | UNAVAILABLE |
| APPROVAL | `/api/pending` | NO PENDING APPROVAL |
| MEMORY SUBSTRATE | `/api/memory`, `/api/memory/helix` | MEMORY UNAVAILABLE |
| Metric strip, HOST | `/api/workshop/telemetry`, `/api/status` | UNAVAILABLE |
| MODEL ROSTER | `/api/models` | ROSTER UNAVAILABLE |
| CIPHER CLAW | `/api/delegation`, `/api/delegation/continuity` | CLAW UNAVAILABLE |
| STORAGE | `/api/workshop/project-status` | NO CAPACITY PROBE |
| PROCESS OWNERS | `/api/workshop/processes` | UNAVAILABLE |
| EGRESS | `/api/delegation/continuity` | NONE OBSERVED |
| EVENT LOG | `/api/events` | NO EVENTS |

## 4. The RED composition controls

`tests/surface-b-composition-contract.test.mjs`, written before the implementation and proven RED:

1. The WORK surface exposes the approved state switch `01 RUN / 02 RESOURCES` plus the subordinate `03 RECORD`.
2. The RUN view carries all nine reference regions, each declaring its route.
3. The RESOURCES view carries all nine reference cards, each declaring its route.
4. No surface file contains a literal metric constant, so no reading can be invented.
5. Every declared route exists in the server route table.
6. The surfaces add no animation of their own; motion stays off by default.
7. The product nav still exposes `01 CHAT / 02 WORK / 03 CLOUD`.

## 5. Live evidence

`scripts/verify-surface-b-live.mjs` on the isolated port 8797 at 1440x900 captures both states as
complete surfaces, records the raw route payloads behind every region, applies the console scope
law (the product scope excuses nothing), and writes the captures for a by-eye inspection against
the two references. The captures are the evidence; the contract is only the guard.

## 6. What this slice does NOT claim

- It is not owner visual acceptance. nomad compares the captures with the references and accepts.
- It does not close WB-07, which is the Covert first-run onboarding overlay.
- It is not the own-computer write path (Phase 4), the Droid-as-agent (Phase 5) or installation
  readiness (Phase 6).
- No model is loaded, no provider is contacted, no credits are spent, nothing is deployed.

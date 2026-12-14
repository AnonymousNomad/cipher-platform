# OWNER ACCEPTANCE - instrument surface on the WORK screen

Date: 2026-12-04 (UTC 01:55 / local 2026-12-03 19:55, -06:00). Recorded by: minimax (MiniMax-M4).
Project: `E:\pc-manager`, branch `feature/plum-circuit-r5-hands`.
Scope: the instrument surface treatment of the WORK **RUN** screen only.
Mode: this file is the operator's decision record. It changes no source and starts no service.

---

## 1. What the operator accepted

The operator accepted the instrument surface built into the real WORK screen, on top of the
three-surface design approved on 2026-11-19
(`C:\CipherProtect\ui-design-deepseek\OWNER_ACCEPTANCE-20261119.md`).

| commit | subject | change |
|---|---|---|
| `aebce74df1eda9ff21c5921abc48b03c72d60c5d` | Build the five approved advances into the WORK surface | 5 files, +393 / -18 |
| `0e028fdf27c2258d91dbe7599a3ad33ae0fcd8eb` | Build the instrument surface into the WORK screen | 3 files, +242 / -2 |

The five advances are: the violet living edge, the engine pulse as the only motion, one plain
sentence per panel, honesty as shape, and only the approval stamp asks.

The treatment is carried by one new stylesheet, `src/ui/desktop/design-instrument.css`, scoped
under `body.instrument`, so it can be removed without touching the approved design.

## 2. The operator's words

First message, 2026-12-04T01:55:13Z, verbatim:

> I approve of your new proposal I apologize I didn't fully look at everything I approve

Second message, 2026-12-04 before 02:06Z, excerpt:

> I disregard what I said about didn't look at everything I looked at everything after I accidentally sent that message I approve

The operator withdrew the caveat himself: he states he reviewed everything after the first message
was sent by accident. The acceptance is recorded as a full acceptance of the RUN surface as built.

## 3. What this acceptance does NOT cover

- **RESOURCES and RECORD** still render the previous flat cards on the new plate. The instrument
  treatment is scoped to RUN; no acceptance is claimed for the other two states.
- **The populated RUN screen has not been observed since the build.** The only capture taken after
  the instrument build is the isolated live-verifier run with the engine unreachable, so every
  panel shows its honest empty state.
- **Two violet living edges are built but unobserved on screen**: the engine pulse panel when the
  engine answers, and the approval panel when a decision is open. The approval panel's violet edge
  was corrected from the CSS cascade, not from a render.
- **The pulse tube has no fade at its ends**, unlike the design study; the element was left alone
  because the live verifier watches it.
- **The live-metrics unavailable-readings sentence branch** has never been observed rendered.

## 4. Evidence, recorded separately from the acceptance

A green gate is never visual acceptance. These measurements were taken on the tree at `0e028fd`.
They support the build; they are not the operator's decision.

- Focused contract tests: 39 tests, 39 pass, 0 fail.
- Full suite: 718 tests, 713 pass, 0 fail, 5 skipped, 233.6 s.
- Isolated live WORK-surface verifier: `PASS_SURFACE_B_LIVE`, no failing checks. Reports at
  `E:\pc-manager\artifacts\surface-b-live-2026-12-04T01-41-02-115Z\report.json` and
  `E:\pc-manager\artifacts\surface-b-live-2026-12-04T01-44-18-518Z\report.json`.

Those two reports still carry an `owner_acceptance` value of `NOT_GRANTED`, with the note that
these captures are evidence for the operator decision, not the decision. They were deliberately
left unchanged: they are evidence of that run, not a decision record. This file is the decision
record.

## 5. Provenance of the design

The instrument study was rejected twice by eye before delivery. v1 read as a dark app with a
scanline texture and flat cards; v2 overshot, with the plate too bright and the grain coarse and
loud. v3 was delivered and approved. The first two attempts were never built.

## 6. Authorisation for this record

Written under the operator's explicit authorisation of 2026-12-04T02:06:07Z. The session goal is
paused; this record is the only change made under that authorisation and it is committed on its
own path list.

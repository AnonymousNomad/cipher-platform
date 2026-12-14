# Owner acceptance - the operator status strip on the RUN surface

Date: 2026-12-04
Recorded by: minimax (MiniMax Code), pc-manager assignment ACTIVE
Branch: feature/plum-circuit-r5-hands
Build in scope: 655ebb4c78b80ba462b04b9c5192481ea8da3666

## What the operator approved

The operator was shown the real RUN capture from the live verifier and a
labelled sheet of the three photographed lamp states, together with a plain
description of what the strip does, the two defects found by eye and repaired,
and the list of what has not been observed. The operator was then asked,
through the questionnaire panel:

> The status strip is built and verified but uncommitted. Approve it so I can
> commit the six files, or hold for changes?

The operator selected:

> Approve - commit the six files

Questionnaire request id: ask_642cba755fd07a7c486cad59, submitted 2026-12-04.

## What the acceptance covers

- The status strip across the top of the RUN surface: the lamp, the act word,
  the plain sentence and the rate reading.
- The four approved lamp colours: violet for the mind, cyan for the machine,
  amber for the operator, red for a fault, and an unlit lens when nothing is
  happening.
- The heartbeat tempo and height following the engine measured rate, and
  resting when no rate has been measured.
- The two defects found by eye during verification and repaired before this
  acceptance: the plain sentence no longer slides when the act word changes
  length, and the rate line names the turn the rate came from.

## What the acceptance does NOT cover

- The screen with a real engine running. Every capture was taken in the live
  verifier isolated scratch home, where no engine answers, so the lamp reads
  FAULT there.
- The amber NEEDS YOU state, which was never photographed because no pending
  decision exists in that home. It uses the same code path as the three states
  that were photographed.
- The normal form of the rate reading - the model name plus a measured rate -
  which has not been seen with a real engine.
- RESOURCES and RECORD. The strip was built on RUN only, by the worker
  decision; the operator has not ruled on it.
- Any context-window fill reading. No route on this platform publishes it and
  none was invented. An example sentence shown earlier in this session carried
  a window percentage that is not in the build.

## Evidence kept separate from the decision

- Live verifier report:
  E:\pc-manager\artifacts\surface-b-live-2026-12-04T02-24-19-942Z\report.json
  Verdict PASS_SURFACE_B_LIVE. Its own owner_acceptance field still reads
  NOT_GRANTED and was deliberately left unchanged: that field records the run,
  not the operator decision.
- Focused contract tests: 44 tests, 44 pass, 0 fail.
- Full suite, fresh run: 723 tests, 718 pass, 0 fail, 5 skipped.
- Captures in the same directory: surface-b-run.png, surface-b-lamp-decode.png,
  surface-b-lamp-web.png, surface-b-lamp-closed.png.

## What was not done

Nothing was deleted, no service was restarted, no production listener was
touched, no model or weight was loaded, and no network egress was made. The
HEAVY_CPU lease taken for the verifier was released.

# Phase 4 — the full suite, classified

**Date:** 2026-12-08 (first run) · **2026-12-10 (re-run after the context-window wiring)**
**Status: MEASURED twice. The classification is complete, and the second run shows the change to the
resident turn path introduced NO new failure and removed three.**

**Evidence:** evidence/full-suite.tap, evidence/full-suite-classification.json,
evidence/full-suite-after-window.tap, evidence/full-suite-classification-after-window.json
**Script:** scripts/phase04-suite-classify.mjs

## The runs

| | first run | re-run after the window wiring |
|---|---|---|
| tests | 1427 | **1450** |
| pass | 1350 | **1376** |
| fail | 71 | **68** |
| skipped | 6 | 6 |
| duration | 5.9 min | 5.9 min (356,548 ms) |

Both ran from the project root with a scratch home and no resident engine. The 23 new tests are this
agent's own (the spoken-turn receipt, the speech-to-text runnability, the context-window policy), and the
three failures that disappeared are the two defects that were fixed: projection-r1 (one) and
terminal-sandbox (two). **The change to src/resident.mjs introduced no new failure.**

## The classification, by failure

The earlier table did not add up to the measured 71. This one does, and every row is counted from the
classifier's own output and the TAP. The 68 remaining failures are the SAME set as the 71 minus the three
that are now fixed.

| class | failures | what it is |
|---|---|---|
| bound to a client path that does not exist | 33 | 21 single-file failures plus all 12 of local-helper-seat-control. The absent paths are src/ui/app.js, src/ui/daily-operations.js, src/ui/slash-commands.js, src/ui/circuit/app.js, src/ui/constellation/cipher-pending.js, src/ui/constellation/cipher-shell.js, src/ui/desktop/covert-panel.mjs, src/ui/desktop/work.html, src/ui/desktop/plan-ui.mjs, src/ui/nextgen/pair.html, src/ui/local-helper-routing.js and src/ui/deck.js. 10 of the local-helper cases fail on the missing module import and 2 on ENOENT. |
| panel-source-honesty-contract | 12 | reads src/ui/desktop/command-centre.js, which EXISTS; every failure is SyntaxError: Unexpected token export from the test's own loader, which evaluates an ES-module source as a function body. The client is not implicated; the test cannot run. |
| desktop-offline-honesty-contract | 12 | assertions against the shipped client (src/ui/desktop/app.js and index.html exist). Two are assertion failures — the shipped pieces were found, and the rail placeholder — and ten are failures of the cases that drive a fake daemon. This is phase 7's client. |
| model and engine identity | 7 | model-swap-identity 3, r3n-model-binding 2, runtime-identity 2. The ledger already carries the roster naming artifacts that are not on disk, and runtime-identity needs the live engine, which was not running. |
| needs the live resident engine | 1 | l3-goal-recovery: the measured reason is "the engine stayed unavailable after 13 waits". Environmental, not a defect. |
| superseded by a decision | 1 | cloud-surface-contract asserts a third tab labelled CLOUD; D37 decided two tabs. |
| test-side preconditions; the shipped client is clean | 2 | ui-icon-declared and ui-inline-script-csp — see below. |
| **total** | **68** | |

The two classes that were real, and are now fixed: **projection-r1** (the three voice capabilities this
agent added in phase 9 were in no task profile, so they could never be shown to the model) and
**terminal-sandbox** (this agent's own test depended on the process working directory). Both are gone from
the re-run.

## The two UI honesty tests

Both require at least five shipped UI pages; the client ships two (src/ui/desktop/index.html and
src/ui/desktop/cloud.html). ui-icon-declared additionally resolves the declared icon href against src/ui
instead of against the page's own directory, so it looks for src/ui/icon.svg. Measured directly: both pages
declare icon.svg, src/ui/desktop/icon.svg EXISTS at 383 bytes — the path a browser resolves — and neither
page carries an inline executable script element. **The shipped client has neither defect; both tests do.**

## The finding that is not about the suite

**The product's own storage matrix classifies E: as DEGRADED.** Measured: a terminal preflight against the
product root answers allowed false, verdict RESTRICTED, reason "DEGRADED storage + VERIFY_HEAVY: heavy
writes/reflection against degraded media require explicit operator approval", while a scratch directory
answers allowed true, verdict PERMITTED, "storage classified HEALTHY". That is what made two of this
agent's own terminal-sandbox cases fail inside the full suite and pass alone.

## What this does not claim

- It does not decide whether the client should ship five pages. That is phase 7's question, and the face is
  now OWNER-ACCEPTED.
- It does not repair the panel-source-honesty loader or the desktop-offline-honesty expectations. Both are
  phase 7's client, and neither was changed to make a test pass.
- It does not classify the model and engine identity failures beyond what the ledger already carries: they
  need the model files on disk and a live engine.

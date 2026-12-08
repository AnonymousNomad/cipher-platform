# Phase 4 — the full suite, classified

**Date:** 2026-12-08 · **Status: MEASURED, and the classification is now complete. Two of the classes were
real defects; both are fixed and verified in this session.**
**Evidence:** this file, evidence/full-suite.tap, evidence/full-suite-classification.json
**Script:** scripts/phase04-suite-classify.mjs

## The run

node --test over tests/**/*.test.mjs, from the project root, with a scratch home and no resident engine.

**1427 tests · 1350 pass · 71 fail · 6 skipped · 5.9 minutes.**

One of the two confounds the ledger named is removed: this run is from the project root. The other stands —
no resident engine was running.

## The classification, by failure

The earlier table did not add up to the measured 71. This one does, and every row is counted from
evidence/full-suite-classification.json and the TAP.

| class | failures | what it is |
|---|---|---|
| bound to a client path that does not exist | 33 | 21 single-file failures plus all 12 of local-helper-seat-control. The absent paths are src/ui/app.js, src/ui/daily-operations.js, src/ui/slash-commands.js, src/ui/circuit/app.js, src/ui/constellation/cipher-pending.js, src/ui/constellation/cipher-shell.js, src/ui/desktop/covert-panel.mjs, src/ui/desktop/work.html, src/ui/desktop/plan-ui.mjs, src/ui/nextgen/pair.html, src/ui/local-helper-routing.js and src/ui/deck.js. 10 of the local-helper cases fail on the missing module import and 2 on ENOENT. |
| panel-source-honesty-contract | 12 | reads src/ui/desktop/command-centre.js, which EXISTS; every failure is SyntaxError: Unexpected token export from the test's own loader, which evaluates an ES-module source as a function body. The client is not implicated; the test cannot run. |
| desktop-offline-honesty-contract | 12 | assertions against the shipped client (src/ui/desktop/app.js and index.html exist). Two are assertion failures — the shipped pieces were found, and the rail placeholder — and ten are failures of the cases that drive a fake daemon. This is phase 7's client. |
| model and engine identity | 7 | model-swap-identity 3, r3n-model-binding 2, runtime-identity 2. The ledger already carries the roster naming artifacts that are not on disk, and runtime-identity needs the live engine, which was not running. |
| needs the live resident engine | 1 | l3-goal-recovery: the measured reason is "the engine stayed unavailable after 13 waits". Environmental, not a defect. |
| terminal-sandbox | 2 | MY OWN TEST DEFECT, fixed and verified — see below. |
| superseded by a decision | 1 | cloud-surface-contract asserts a third tab labelled CLOUD; D37 decided two tabs. |
| a real invariant break, found and fixed | 1 | projection-r1 — see below. |
| test-side preconditions; the shipped client is clean | 2 | ui-icon-declared and ui-inline-script-csp — see below. |
| **total** | **71** | |

## The two classes that were real

**projection-r1 — the three voice capabilities were unreachable.** The test asserts that every capability in
the universe is reachable from some task profile. The three capabilities this agent added in phase 9
(voice_live_status, voice_live_set, voice_spoken_turn) were in the bus and in no profile, so they could never
be shown to the model. That is a real break of the projection contract, introduced by my own work. Fixed by
adding them to the voice profile, where they follow the same law as audio_mode and audio_listen_once: the
model may name them, the status is a read, and the two that act are class 1 and need the operator's approval on
every call. **Verified: projection-r1 is 11 of 11.**

**ui-icon-declared and ui-inline-script-csp — the tests fail before they examine anything, and one resolves a
path wrongly.** Both require at least five shipped UI pages; the client ships two
(src/ui/desktop/index.html and src/ui/desktop/cloud.html). ui-icon-declared additionally resolves the declared
icon href against src/ui instead of against the page's own directory, so it looks for src/ui/icon.svg. Measured
directly: both pages declare icon.svg, and src/ui/desktop/icon.svg EXISTS at 383 bytes — the path a browser
resolves. Neither page carries an inline executable script element. **The shipped client has neither defect;
both tests do.**

## The finding that is not about the suite

**The product's own storage matrix classifies E: as DEGRADED.** Measured: a terminal preflight against the
product root answers allowed false, verdict RESTRICTED, reason "DEGRADED storage + VERIFY_HEAVY: heavy
writes/reflection against degraded media require explicit operator approval", while a scratch directory answers
allowed true, verdict PERMITTED, "storage classified HEALTHY".

That is what made two of my own terminal-sandbox cases fail inside the full suite and pass alone: they inherited
the process working directory. The test now names its own working directory, and it passes from the product
root — 5 of 5, verified.

## What this does not claim

- It does not decide whether the client should ship five pages. That is phase 7's question, and the face is
  awaiting the operator's acceptance.
- It does not repair the panel-source-honesty loader or the desktop-offline-honesty expectations. Both are
  phase 7's client, and neither was changed to make a test pass.
- It does not classify the model and engine identity failures beyond what the ledger already carries: they
  need the model files on disk and a live engine.

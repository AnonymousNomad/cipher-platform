# Phase 4 — the full suite, classified

**Date:** 2026-12-08 · **Status: MEASURED. The ledger's unclassified failure count is replaced by a run and a
classification; part of the classification is itself still open.**
**Evidence:** this file, evidence/full-suite.tap, evidence/full-suite-classification.json
**Script:** scripts/phase04-suite-classify.mjs

## The run

node --test over tests/**/*.test.mjs, from the project root, with a scratch home and no resident engine.

**1427 tests · 1350 pass · 71 fail · 6 skipped · 5.9 minutes.**

One of the two confounds the ledger named is removed: this run is from the project root. The other stands —
no resident engine was running.

## What the failures are

| class | count | what it is |
|---|---|---|
| tests bound to client paths that do not exist | 24 | verified absent: src/ui/app.js, src/ui/deck.js, src/ui/daily-operations.js, src/ui/slash-commands.js, src/ui/circuit/app.js, src/ui/constellation/cipher-shell.js, src/ui/desktop/covert-panel.mjs, src/ui/desktop/work.html |
| panel-source-honesty-contract | 12 | reads src/ui/desktop/command-centre.js, which EXISTS; every failure is SyntaxError: Unexpected token export from the test's own loader, which evaluates an ES-module source as a function body |
| desktop-offline-honesty-contract | 12 | reads src/ui/desktop/app.js and src/ui/desktop/index.html, which exist; the failures are assertions against the shipped client |
| local-helper-seat-control | 12 | reads src/ui/deck.js, which does not exist, and its module import fails |
| model-swap-identity, r3n-model-binding, runtime-identity | 7 | assertion failures; runtime-identity needs the live engine, which was not running, and the ledger already carries the missing model files |
| terminal-sandbox | 2 | MY OWN TEST DEFECT, fixed and verified — see below |
| cloud-surface-contract | 1 | the third-tab assertion the two-tab decision supersedes |
| single failures in other files | 13 | NOT YET CLASSIFIED |

## The finding that is not about the suite

**The product's own storage matrix classifies E: as DEGRADED.** Measured: a terminal preflight against the
product root answers allowed false, verdict RESTRICTED, reason "DEGRADED storage + VERIFY_HEAVY: heavy
writes/reflection against degraded media require explicit operator approval", while a scratch directory answers
allowed true, verdict PERMITTED, "storage classified HEALTHY".

That is what made two of my own terminal-sandbox cases fail inside the full suite and pass alone: they inherited
the process working directory. The test now names its own working directory, and it passes from the product
root — 5 of 5, verified.

## What this does not claim

- It does not classify the 13 single failures; they need a look.
- It does not say whether the desktop-offline-honesty assertions describe a real client defect or an expectation
  that drifted: that is phase 7's client, and the face is still awaiting the operator's acceptance.
- It does not classify local-helper-seat-control beyond what was measured: one path absent and one import that
  fails.
- It does not change any test to make it pass. The one test change is my own, and it fixes a dependence on the
  working directory that the test should never have had.

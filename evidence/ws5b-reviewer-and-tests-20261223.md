WS-5b reviewer and tests - 2026-12-23

1. CHANGES
Source: src/harness/cloud-delegation-reviewer.mjs - selectCloudReviewTarget now refuses DELEGATION_SLOT_REQUIRED when no slot is named (:138); runCloudPrompt/askCloudDelegation (:263,:399) require an explicit slot, send effort/context to transport.chat ('NOT_SET' when unset) and max_tokens when configured; createCloudDelegationReviewer (:346) reads request.reviewer effort/context and records reviewer_effort/context and SET/NOT_SET states in notes/result (:383,:437). delegation-turn.mjs and advisor.mjs needed no change.

Tests (each carries a dated 2026-12-23 comment):
- tests/cloud-real-mission.test.mjs:177 - asserts PROVIDER_REQUIRED for a provider-less cloud mission, then the fixture:true run proves NOT_A_MODEL_RESULT, NOT_RUN, NONE, zero credits.
- tests/delegation-mode-cloud.test.mjs:78 - no-slot call asserts no-reviewer / DELEGATION_REVIEWER_NOT_CONFIGURED with zero chat calls; named ctx.delegationSlot:'nvidia' proves the hosted reviewer.
- tests/delegation-turn.test.mjs:60 - ctx.delegationFixture:true; adds fixture:true, NO_MODEL, FIXTURE_VERDICT_NOT_A_MODEL and zero-credit assertions.
- tests/delegation-turn.test.mjs:216 - sets CIPHER_DELEGATION_FIXTURE=1 in try/finally; adds fixture tag and zero-credit assertions.
- tests/harness-delegation-counterpart.test.mjs:30 - withFixtureSwitch helper; wraps cloud parent/subtask runs (:138,:165,:200,:229); :200 adds NONE/zero credits; :214 now also asserts ALLOW so it cannot pass on the refusal receipt's FIXTURE defaults.
- tests/harness-own-computer-production-wiring.test.mjs:248 - asserts PROVIDER_REQUIRED (not OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION), then the fixture:true run proves sources are exactly ['session'].
New: tests/cloud-delegation-reviewer-explicit.test.mjs (3 tests: no-slot refusal with zero transport calls; named slot used with effort/context/max_tokens or NOT_SET; named-not-ready refuses).

2. VALIDATION
node --test --import ./tests/isolation.mjs tests/cloud-real-mission.test.mjs tests/delegation-mode-cloud.test.mjs tests/delegation-turn.test.mjs tests/harness-delegation-counterpart.test.mjs tests/harness-own-computer-production-wiring.test.mjs tests/cloud-delegation-reviewer-explicit.test.mjs -> 50 tests, 50 pass, 0 fail, 0 skipped.
Wider batch: the four WS-5 files + all listed suites + tests/cloud-prompt-budget.test.mjs -> 187 tests, 187 pass, 0 fail, 0 skipped.
Node: E:\nodejs\node-v26.4.0-win-x64\node.exe. Daemon check: node src/tui/main.mjs --check -> daemon READY, exit 0.

3. UNVERIFIED / DELIBERATELY NOT CHANGED
- Effort/context reach the transport call; the owned-but-not-mine src/cloud/transport.mjs still forwards only max_tokens into the HTTP payload (not owned; unchanged).
- No files outside ownership were touched; no git operations; no live slot enabled (the new test uses isolated temp state).
- Full suite not run (forbidden by assignment).

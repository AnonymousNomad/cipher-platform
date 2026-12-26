1. WHAT CHANGED

- src/ui/desktop/reasoning.js
  :113 evidenceLine now renders an explicit cloud form (NOT APPLICABLE + provider honesty: provider, model_result, gate, egress, credits/cost, refusal) and marks a missing evidence object 'serving evidence NOT MEASURED'.
  :135 usageLine, :147 delegationLine, :164 guardRefusalsLine: shared receipt rows; unmeasured values stay null and print NOT MEASURED.
  :308 normaliseTurnEvidence(input, options) returns exactly { reply, mark, evidence, usage, failure, delegation, guard_refusals }. Local body: serving evidence passed through unchanged, usage from body.usage/mark.usage, guard_refusals from body/data, delegation from body. Cloud mission body (detected by run/honesty envelope): evidence = { status:'NOT_APPLICABLE', matches_serving_model:false, reason:'CLOUD_MISSION_NO_LOCAL_SERVING_MODEL', honesty }, usage normalised from honesty.usage, guard_refusals null, delegation from non-empty receipts. Missing values stay null (never filled in).
  :319 cloudTurnFromMission builds on the cloud normaliser and carries evidence/usage/delegation; failure stays omitted when answered.
- src/ui/desktop/app.js:10,735,774-778: appendTurn normalises every turn and renders reply, mark, evidence, usage, delegation, guard_refusals from that one object (local and cloud branches).
- src/tui/main.mjs:35,267,296-300: renderTurn normalises body and renders the same fields; cloudMissionToTurn output carries the cloud evidence.
- src/harness/local-routes.mjs:37,134-154: local mission opens turnState({source:'local'}), sets prefill/conversation, adds measured tokens, closes in finally with ok/fault.

2. TESTS (from E:\pc-manager, isolation preload)

- Fail-before: node --test --import ./tests/isolation.mjs tests/ws5-turn-evidence-normaliser.test.mjs tests/ws5-local-mission-turn-state.test.mjs -> tests 3, pass 0, fail 3 (missing normalise/delegationLine exports; local mission source null, no open turn event).
- After: same command -> tests 9, pass 9, fail 0.
- Required regression set (ws4-client-receipt, ws4-terminal-receipt, stage1-reasoning, desktop-chat-contract, desktop-affordances, turn-cancel-desktop, terminal-client, terminal-cloud-selection, cloud-provider-parity, cloud-real-mission, harness-local-mission-route, cloud-surface-contract) -> tests 109, pass 109, fail 0.
- Collateral set (route-refusal-status, harness-pending-execute-route-contract, longitudinal, chat-engine-card, desktop-ecg-pulse, desktop-markdown, turn-cancel-terminal) -> tests 60, pass 60, fail 0.
- New tests: tests/ws5-turn-evidence-normaliser.test.mjs (normaliser, three real-slot transport/provider/service fixtures, face + terminal parity) and tests/ws5-local-mission-turn-state.test.mjs.

3. NOT VERIFIED: a live cloud mission (costs credits, parent decides); daemon state untouched.

4. FINDINGS NOT FIXED
- Plan says three provider slots; four are declared (amd-token-plan2 included); fixtures cover minimax, nvidia, amd-token-plan.
- History rows carry no evidence/usage, so reloaded turns now print NOT MEASURED for both (honest; persistence is out of lane).
- A /api/local/mission body has no mark/serving evidence; normaliser leaves them null rather than inventing.

# WS-2 ITEM 11 — desktop affordances (steer / queue / compact / receipts)

1. WHAT CHANGED
- src/ui/desktop/app.js:510 paintDelivery keeps STEER/QUEUE disabled with a reason when idle; :558 deliver posts /api/chat with the chosen delivery and paints the operator line only on acceptance (a refusal is a note, input retained); :601 steerOrQueue; :612 compactSession posts /api/session/compact {requestedBy:'operator'} with CSRF and prints the archived receipt or the refusal; :659 receiptLines / :686 refreshAffordances read /api/session/affordances after a turn closes and print queued-delivered-after-turn and STEER_NOT_SEEN receipts once; :872 send() makes a plain SEND during a live turn steer (as the terminal does); :841 closed-frame refresh; :953 post-turn refresh; :976-982 handlers; :1013-1015 seam exports.
- src/ui/desktop/index.html:122 COMPACT control, :123-126 STEER/QUEUE group, :84 transcript route label names /api/session/affordances.
- tests/desktop-affordances.test.mjs (NEW, 8 fake-DOM tests).
- src/ui/desktop/command-centre.js untouched. No fork or side-chat control added: both are records only today (plan WS-2 item 10 / section 6.6, owner decision pending).

2. VALIDATION (from E:\pc-manager, node E:\nodejs\node-v26.4.0-win-x64\node.exe --test --import ./tests/isolation.mjs ...)
- FAIL-BEFORE: tests/desktop-affordances.test.mjs -> exit 1, tests 8, pass 0, fail 8.
- PASS-AFTER: same file -> exit 0, tests 8, pass 8, fail 0.
- Required suites (desktop-affordances, desktop-chat-contract, stage1-reasoning, ws4-client-receipt, turn-cancel-desktop, desktop-markdown, desktop-swap-cloud-display, chat-engine-card, ui-inline-script-csp, ui-pairing-state-visible, desktop-ecg-pulse): 68 pass, 0 fail.
- Additional face contracts (local-helper-seat-control, covert-work-ui, desktop-live-control, desktop-goal-controls, desktop-model-lineup, surface-b-composition-contract, secret-handling-contract, constellation-shell-api, app-pane-honesty, deck-boot-session, stream-loss-honesty, silent-failure-honesty, surface-route-honesty, plan-work-contract, panel-source-honesty): 44 pass, 0 fail.

3. NOT VERIFIED
Real-browser render and a live busy turn are the parent's job. Tested instead: shipped app.js in a fake DOM with stubbed same-origin fetch, a live turn via seam.applyTurn({live:true}), 202 accepted and 409 refusal bodies, compact success/refusal envelopes, and an affordances body carrying STEER_NOT_SEEN and queued delivery.

4. FINDINGS NOT FIXED
- src/workstation/index.mjs:802-803 collapses conversation_compact's {ok:false, reason} to CAPABILITY_FAILED (result.reason is not read as error/detail), so the live refusal text loses COMPACT_REFUSED_WHILE_A_TURN_IS_LIVE; capability code outside this slice.

WS-2 item 8 — per-call output ceiling (2026-12-23)

1. Changes
- src/harness/turn-budget.mjs:98,112 — added OUTPUT_FLOOR_TOKENS = 256 and callOutputLimit(): ceiling = min(caller ceiling, outputReserveTokens, remaining room), remaining room = maximumTokens - promptTokens - 64; outputAllowance charges thinking (0 before generation); limit = min(caller ceiling, remaining room, max(floor, allowance)). Floor 256 because the B5 wire default completion budget is 256 tokens (DEFAULT_MAX_TOKENS in covert-client.mjs): below that a reply is a fragment; the floor stops a small window cutting a legitimate reply while remaining room still bounds the request.
- src/resident.mjs:2407-2412 — callMaxTokens now comes from callOutputLimit; :2511-2512 records output_allowance (outputAllowance result, floor, remaining room, limit) and output_limit_tokens on the existing receipt; ceiling_tokens remains the limit passed. :1648 outputLimitReached() detects finish_reason 'length' or a truncated stream; :2654-2693 ends the turn as named failure OUTPUT_LIMIT_REACHED (state concerned) carrying ceiling_tokens, produced_chars, produced_tokens, produced_excerpt and never the partial text as the answer; THINKING_INCOMPLETE and CANCELLED handling unchanged and evaluated first; :1615 lists the new kind.
- src/engine/covert-client.mjs:253,298,353-360,604-606 — streaming no longer fabricates 'stop' when its final chunk never arrived; available results expose finish_reason, stream_truncated, truncated. provider.mjs unchanged: providerChat already forwards opts (maxTokens) through.
- NEW tests/ws2-output-ceiling.test.mjs (7 tests).

2. Tests (repo root E:\pc-manager, node E:\nodejs\node-v26.4.0-win-x64\node.exe)
- Fail-before: node --test --import ./tests/isolation.mjs tests/ws2-output-ceiling.test.mjs -> tests 7, pass 1, fail 6 (missing helper; no receipt ceiling record; length and stream-truncated replies finished observant; client finish_reason undefined). The normal-reply control passed before and after.
- Pass-after: same command -> tests 7, pass 7, fail 0.
- Regression (same runner, 18 files): ws2-output-ceiling, manual-compact-resident-context, turn-budget, turn-state, engine-chat-cancel, turn-cancel-engine, turn-cancel-resident, chat-mode, thinking-output-ceiling, cold-prompt-count, execution-trace, turn-context-window, engine-empty-reply, identity-turn-record, ws4-terminal-receipt, ws4-client-receipt, named-capability-gate, acceptance/task-completion.contract -> tests 139, pass 139, fail 0, skipped 0.
- No full-suite run; no daemon/model touched; no git operations.

3. Not fixed
- Receipt is recorded but client rendering of the ceiling receipt stays WS-4 scope (untouched).

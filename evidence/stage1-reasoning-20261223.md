STAGE 1 - REASONING READABILITY (2026-12-23)

1. Changed
- src/ui/desktop/reasoning.js (new): pure extraction/wording - reasoningFromTurn:27, reasoningFromBody:67, cloudReasoning:82, headerInfo:98, stateText:104, noSummaryLine:119, foldOnFinish:131, logAtEnd:137.
- src/ui/desktop/app.js: one card per turn kept in the log - thinkState:220, beginReasoning:380, finishReasoning:424 (no SSE no-summary claim; folds only if unopened), readTurnRecord:440 + settleTurnReasoning:458 (history, then body, then SSE, then honest empty/not-read), appendReasoningCard:486, appendTurn:525, loadHistory:578; EXPAND FULL/COPY 335/347; scroll follows only at log end 236-244; cloud turns get the no-reasoning-channel card.
- src/ui/desktop/index.html:90-93: header info span + EXPAND FULL/COPY row.
- src/ui/desktop/design-instrument.css:121-128: info header, expanded state, actions; still purple card, green writing.
- src/tui/render.mjs:127,146: wrap soft-breaks long tokens.
- src/tui/commands.mjs:14,469-490: /history prints reasoning under a model / N ch / thinking header, or "no reasoning summary recorded".
- tests/stage1-reasoning.test.mjs (new).

2. Validation
- node --test tests/stage1-reasoning.test.mjs -> 19 pass, 0 fail.
- Same file plus 11 existing desktop/TUI test files (desktop-chat-contract, desktop-swap-cloud-display, chat-engine-card, terminal-client, tui-mode, terminal-palette, terminal-cloud-selection, ui-inline-script-csp, ui-pairing-state-visible, desktop-markdown, desktop-model-lineup) -> 102 pass, 0 fail.
- Read-only live /history (GET /api/chat/history?limit=2): 1212-ch reasoning printed with header; pong turn printed the honest line.
- Driver audit-20261223/ui/capture-reasoning.mjs; shots in audit-20261223/ui/shots/stage1-reasoning-{before,after}-*.png. No stray msedge/chrome.

3. After screenshots
- Before: 0 cards. After 1280x720 top: purple THINKING PROCESS bar between operator line and [cipher/cipher] reply, meta "no summary", right header "gemma-...-Q4_K_M / 0 ch / thinking NOT REPORTED"; log content 2454->3497px.
- 1280 open: green mono reasoning "The user is reporting a "TOOL PROTOCOL ERROR..."", header "complete / 1212 ch / thinking on"; body 180px, scrollHeight 425.
- 1280 expanded: max-height none, text 427px, COLLAPSE pressed; in the 178px log the action row sits below the visible window.
- 1920 top: 20 cards interleaved. Open: 180px preview ends "3. **Determine the best response**..."; expanded shows the clipped continuation ("violation or error, I should acknowledge..."), card 513px. Purple/green identity, box lines, honesty words unchanged.

4. Not fixed
- 1280x720: 178px log hides an opened card's lower half/actions until log scroll (WS-9 item 8).
- Summary-less turns each add a collapsed card, crowding the 720p log.
- Pre-existing: /history reply lines reach width+4.
- No-trace turns show model "cipher / 0 ch / thinking NOT REPORTED".

5. Not verified
- No chat POST sent: live SSE path and just-finished live card are DOM-test verified only.
- COPY not clicked in capture; wiring/disabled state probe/test only.
- TUI /history ran non-interactively (mode none), no TTY colour run.
- Full suite not run.
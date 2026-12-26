# Cipher Platform — UI/UX Audit (2026-12-23)

Scope: everything the operator sees and touches. Desktop face `E:\pc-manager\src\ui\desktop\`, terminal client `E:\pc-manager\src\tui\`, desktop shell `E:\pc-manager\desktop-app\`.
Live face audited: http://127.0.0.1:8741/desktop/index.html (tier `cipher`, daemon READY, main 7ad176c + build 0.1.0), headless Edge (new), exact viewports via CDP `Emulation.setDeviceMetricsOverride`.
Harness written for this audit (only files created under `audit-20261223\ui\`): `capture-ui.mjs`, `probe-ui.mjs`, `probe-ui2.mjs`, `probe-ui3.mjs`; raw evidence `ui\shots\ui-observations.json`, `ui-probe.json`, `ui-probe2.json`, `ui-probe3.json`.
Read-only: no product file modified; no daemon/engine/model started, stopped or prompted; no credential read.
Theme identity (owner-approved) is treated as a constraint: neon blue/violet/pink on the dark plate, box-drawn frames, two-line Parrot prompt, purple/green THINKING PROCESS card, ECG pulse. No palette redesign proposed.

## Inventory

| Surface / control | Where | Handler? | States shown | Verdict |
|---|---|---|---|---|
| Tabs `01 LOCAL` / `02 CLOUD` | header, every face page | navigation | active underline (`:hover` text) | OK; active tab is colour/border only (LOW) |
| `ENGINE` chip (top-right) | header | none (read-only) | NOT READ / READY / BUSY / NOT READY / UNREACHABLE, tone class | OK; 10px label |
| `OPERATOR` pill | header | none | static | LOW: looks like a control (account/menu) but is a label |
| sub bar `CAPTURED · REFRESH 5 S · LOOPBACK ONLY` | under header | none | captured clock updates 15 s | LOW: `REFRESH 5 S` is wrong (panels refresh on 5/15/2 s timers) and `--dim` 2.5:1 |
| MISSION list (`#cc-goals`) | left col, 1st card | none | `goals not read` / `NONE RECORDED` / `route not served` / 4 rows | HIGH: 4 of 50 goals are the same paragraph verbatim (`/api/goals` probe: 50 goals, 4 identical objective texts); status is plain appended text, not a state pill |
| CURRENT (STEP/ELAPSED/STOPS) | left col | none | NOT MEASURED forever; note "answered without a step list" | MEDIUM: three permanent NOT MEASURED rows + note, no actionable content |
| ACTIVITY (`FILTERS: ALL - TOOLS - GATES`, `EVENTS: 60 RECORDED`) | left col | none | count or ROUTE NOT READ | MEDIUM: `FILTERS` row reads as filter controls but is inert text |
| AUTHORITY | left col | none | WAITING count, ASKED always NOT MEASURED | LOW: duplicates APPROVAL card |
| LIVE voice card + `TURN LIVE ON` | left col, last (below fold at 1280×720: y=1210) | yes, `live-control.js` | OFF/ARMED/REFUSED/UNREADABLE, capture state, disabled when unqualified, WORKING while in flight | OK states; buried at the bottom of the left column |
| OBJECTIVE card | centre, 1st | none | objective, PROJECT/EGRESS | HIGH: duplicates MISSION[0] and footer GOAL |
| `PAUSE` `STOP` buttons | OBJECTIVE card | **NO handler anywhere in `src/ui`** (grep: only index.html:76) | enabled, cursor pointer, click does nothing, zero feedback | **BLOCKER**: two prominent live-looking controls are dead; no stop exists in the terminal either (no /stop command; Ctrl+C detaches and the daemon keeps working) |
| plan steps strip (`#cc-steps`) | centre, 2nd card | none | "no steps read" dashed box | MEDIUM: empty card consumes ~110px above the chat at 720p |
| state rail IDLE/WORKING/THINKING/DONE/ERROR | transcript header | none | one lit pill; others `--dim` 9px | MEDIUM: inactive states 2.5:1 contrast at 9px |
| presence tag "LIVE" | transcript header | none | shown only while a turn is live | OK (truthful) |
| lamp (`cc-act-word` = IDLE/REPLYING/BUSY/FAULT/WAITING) | transcript header right | none | engine verdict word | OK |
| THINKING PROCESS card (`details#think-block`) | transcript | summary click opens/folds | hidden at idle; live: "thinking process" pulse; complete: folds; empty: "no summary" | See Reasoning Readability (BLOCKER/HIGH set) |
| transcript log (`#chat-log`) | transcript | scroll (Chrome keyboard-focusable scroller) | 20 turns; `aria-live="polite"` | MEDIUM: 178px window for 2454px of history at 1280×720; no timestamps, per-turn copy, or jump-to-latest |
| composer input `#chat-input` | transcript footer | Enter/submit → `send()` | placeholder; not cleared until success | OK; 33px high, mono 12px |
| `TALK` / `PLAN` / `BUILD` | composer | click sets `state.mode` | `.on` = violet border + ink text only | MEDIUM: active mode is colour-only, no `aria-pressed`, not persisted (resets to TALK on reload); terminal prompt shows `BUILD`-labelled default in /help |
| `THINKING ON / INSTANT` | composer | `toggleThinking()` POST /api/thinking; re-reads on failure | THINKING NOT READ (disabled) / UNAVAILABLE (disabled) / ON / INSTANT, `aria-pressed` | OK states; label switches noun→"INSTANT" (LOW); terminal prompt shows no thinking state |
| `SEND` | composer | form submit | green; not disabled while sending, re-entry silently ignored | MEDIUM: no busy/disabled state; a second Enter does nothing visible |
| `MODEL` button + menu (`#cc-model-btn`, `#cc-model-menu`) | composer | open/close, Escape, outside click; rows: SWAP / USE | open state, active row, SWAP on ready tiers, USE on cloud, cloud loads lazily | See below |
| → local `SWAP` | menu row | `swapTier()` POST /api/models/swap; progress in ENGINE PULSE `#cc-swap` | note text in menu; swap bar top-right | MEDIUM: one click reloads the live engine, no confirm, buttons stay enabled during swap, not blocked during a live turn; list is rebuilt every 15 s (focus lost) |
| → cloud `USE` | menu row | `pickCloud()` | label → `CLOUD / <model>`, ENGINE PULSE → `CLOUD`, status line names it | HIGH: one click silently re-routes every later message to a metered cloud provider; only small labels change |
| → on-disk rows | menu | none (read-only) | "- ON DISK", hover title synopsis | OK |
| landmark `ECG / pulse` | ENGINE PULSE card | rAF/80 ms poll `pulse.js` | idle flat; working/replying/tool/... colours; reduced-motion static | OK, honest (flat at idle) |
| `##tokens/s` + `FIRST TOKEN` | ENGINE PULSE | read `/api/turn` tps/ttft_ms | NOT MEASURED until a measured turn | LOW: waste of the top-right card when idle (two "NOT MEASURED" columns wrap to 3 lines) |
| swap bar `#cc-swap` | ENGINE PULSE | `watchSwap` 1 s poll | label, phase, seconds, bar | OK |
| MODEL IDENTITY card | right col | read-only | dot tone + model name + build | OK; name wraps mid-token via `<wbr>`; dot is colour-only |
| LIVE METRICS | right col | read-only (5 s) | VALUE / UNAVAILABLE / UNSUPPORTED / STALE / ENGINE NOT ANSWERED | OK |
| APPROVAL card + `APPROVE` `DENY` | right col, 5th | buttons wired to `decide()`; no-op with no pending | "No decision is waiting." | HIGH: buttons always enabled, click silently does nothing (probe: text/state unchanged, cursor pointer); at 1280×720 the buttons sit at y=682 below the 600px right column's visible edge — hidden behind the footer zone |
| MEMORY SUBSTRATE | right col | read-only | count + note | OK (static info) |
| SUBAGENTS + STOP | right col | STOP wired | rows, note "N task(s) on record - N active" | LOW: objective truncated at 80 chars with no ellipsis/title; 6-row cap with no "more" |
| delegation modal | overlay | DELEGATE / DENY wired | hidden unless a cloud_ask question pending | MEDIUM: `role=dialog aria-modal` but focus never moves into it, no Escape, no focus trap |
| CLOUD tab: PROVIDERS / HONESTY / MISSION / RECEIPTS / DISCOVERY / TYPED LIMITS | `cloud.html` | ENABLE/DISABLE/DISCOVER/RUN wired | initial "projection not read" persists while the slow route loads; then rows or "this projection carries no provider block" | BLOCKER: page cannot scroll (see States); when loaded, the bottom cards are cut off |
| CLOUD MISSION `RUN` | cloud.html | `run()` POST /api/cloud/mission | raw JSON in `<pre>`; no busy/disabled, no progress | HIGH: long call with zero progress indication; result is truncated JSON (240-char cap on act results) |
| TUI prompt (two-line box) | `render.mjs promptLines` | — | `● READY/CLOUD · tier · MODE` | OK at ≥ ~56 cols; wraps past 2 rows in narrow terminals (84-char line at width 50) which the palette redraw assumes cannot happen |
| TUI slash palette | `main.mjs drawComposer` / `render.mjs renderPalette` | keys handled | ❯ selection, hints, n–m of N | OK; hint line itself is ~44 chars and overflows a 40-col terminal |
| TUI status line while working | `main.mjs statusLine` | SSE frames + 1 s ticker | phase · tokens · tok/s · ttft · "thinking process N ch" | OK, and the only place reasoning volume is shown |
| TUI reply + THINKING PROCESS box | `main.mjs renderTurn` | — | purple box above reply, footer mark/evidence/state | OK for the live turn; not for old turns |
| TUI /history | `commands.mjs history` | — | operator, reply, mark.summary | HIGH: does not print reasoning even though the API serves it |
| TUI commands (/approve /deny /tasks /goals /memory /evidence /theme /mode /model /thinking /steer /queue …) | `commands.mjs` | all wired | boxed tables, ok/err lines | OK; no stop/cancel command |
| Shell window (CipherDesktop) | `MainForm.cs` | health wait, launcher start | "Starting Cipher..." → "Starting the Cipher daemon..." (up to 180 s) → "Loading Cipher..." → face | MEDIUM: failure label says "Press F5 or reopen the app" but the WebView is hidden at that point and the form has no key handler |

## Screenshots reviewed

- `E:\cipher-platform\audit-20261223\ui\shots\1280x720-top.png` — 3 columns; left MISSION shows 4 identical goals; objective repeated; transcript log is 178px tall; right column shows APPROVAL title but APPROVE/DENY are cut below the column edge; footer right side wraps to 3 lines and is clipped at the viewport bottom.
- `...\shots\1920x1080-top.png` — full wall visible: MISSION/CURRENT/ACTIVITY/AUTHORITY left, transcript log 612px with 20 turns, ENGINE PULSE/MODEL IDENTITY/LIVE METRICS/APPROVAL/MEMORY/SUBAGENTS right; footer single line; no THINKING card at idle.
- `...\shots\900x700-top.png` — centre column 276px: objective wraps 5 lines, BUDGET/STEP tags clipped, rail cut off after DONE (ERROR pill unseen), chat log collapses to a 22px black sliver, composer is pushed out of the visible column, footer text collides.
- `...\shots\1280x720-model-menu.png` — 340×540 menu rises over the transcript and overlaps the sub bar; local list with ACTIVE/SWAP, on-disk list, cloud list scrolls below; long names ellipsised without visible tooltip.
- `...\shots\1920x1080-model-menu.png` — 340×900 menu covers the centre top; 5 local tiers + 7 on-disk + ~20 cloud rows each with a USE button.
- `...\shots\1280x720-input-focus.png` — composer wrapped to two rows (prompt/input/modes/THINKING on row 1, model + SEND on row 2); programmatic focus shows no ring on the input.
- `...\shots\1280x720-tab-focus.png` — after 8 real Tab presses focus is on TALK with a visible default UA white focus box (focus works, unthemed).
- `...\shots\1280x720-think-expanded.png` — injected 949-char summary in the real card: card is 216px inside the 178px log so its header is scrolled out of view, inner box 180px with scrollHeight 289 → two nested scrollbars for ~10 visible lines.
- `...\shots\1280x720-think-folded.png` — folded card is a 28px purple bar "▸ THINKING PROCESS … complete" sitting under the last exchange, above the composer.
- `...\shots\1280x720-cloud-top.png` — CLOUD tab with data loaded: PROVIDERS (4 slots), HONESTY, MISSION form cut at the ACCEPTANCE field, RECEIPTS; DISCOVERY and TYPED LIMITS never visible; no scrollbar.
- `...\shots\1280x720-cloud-after-scroll-try.png` — CLOUD tab during the slow load: "projection not read" placeholders in PROVIDERS/RECEIPTS; `window.scrollTo(0,500)` leaves scrollY at 0.
- `...\shots\1280x720-work-route.png` — `/desktop/work.html` is a bare unstyled "not found".
- `...\ui\repo-capture\home-chat.png` — repo script at 1680×1050: same picture; footer MODEL line wraps to 3 rows and is clipped by the window bottom.

## Daily-use judgement

- HIGH · `app.js:380 loadHistory` + `index.html` transcript — the chat is the job, but at 1280×720 the log is 178px (~9 lines) for a 2454px transcript while the top ~265px of the centre column restates the same failing-test goal that the left MISSION card prints four times; fixed looks like: chat takes the centre at full height, objective appears once, the rest of the instrument wall stays available without pushing the conversation down.
- HIGH · `index.html:76` PAUSE/STOP dead — the first controls an engineer looks for when a run goes wrong do nothing; fixed looks like either working handlers or controls that are visibly absent/disabled with a reason.
- HIGH · right column order at 1280×720 — APPROVAL is 5th of 6 cards and its buttons sit below the column's visible edge; a pending approval has no banner, toast or auto-hoist, so the one thing that blocks the machine can be off-screen; fixed looks like APPROVAL hoisting to the top of the right column (or a small ALERT bar under the header) whenever WAITING > 0, with the buttons in view.
- MEDIUM · left MISSION card — 50 goals on record, the same objective four times (statuses stopped/stopped/stopped/exhausted); fixed looks like grouping by objective (one line + count + state chips) or showing only active/recent, with full list on demand.
- MEDIUM · "no steps read" card + CURRENT(NOT MEASURED ×3) + "The plan route answered without a step list" — three panels reporting the same non-reading above the chat; fixed looks like one collapsed strip when the plan route has no steps.
- MEDIUM · `design-instrument.css:156 .foot` — footer repeats ENGINE/MODEL/GOAL/APPROVAL/EGRESS already on screen, wraps into 26px and is clipped at 1280/1440/1680; fixed looks like one non-wrapping line (ellipsis/nowrap) with only build · engine · model · egress.
- MEDIUM · composer at 1280×720 — five 9px controls wrap onto two rows with SEND orphaned at the left of row 2 (296,647) next to the model picker; fixed looks like keeping the prompt row to input + modes + SEND and letting the model/thinking chips stay on a quieter second line.
- MEDIUM · transcript has no per-turn affordances — no timestamp, no model (shows `[cipher/cipher]`), no copy, no collapse of long replies (md-pre capped at 260px), no "back to latest"; fixed looks like a quiet right-aligned stamp/copy on each block and a sticky-to-bottom behaviour.
- LOW · sub bar and `LOOPBACK ONLY`/`REFRESH 5 S` — decorative metadata consumes the second header row at 10px `--dim`; harmless to identity, candidate for trimming only if space is needed.
- LOW · `OPERATOR` pill — reads as a menu button, is static; either make it show the operator/build or restyle as text.
- MEDIUM · cloud pick inside the MODEL menu — the composer model button label is the only persistent hint on that row that egress changed; fixed looks like the composer row itself turning into a clearly coloured "CLOUD / model — messages go off-machine" state and the SEND button changing tone while a cloud pick is active.

## Reasoning readability

Verdict: the live THINKING PROCESS card is a good, readable instrument, and it is the only place the operator can see reasoning — but the face keeps exactly one turn's reasoning, destroys it on the next send, and never reads the reasoning that history already serves; for daily "read the model's reasoning at my own pace" this is not sufficient yet.

- BLOCKER · `app.js:227 resetReasoning` — the single `#think-block` is reused and hidden at the start of every `send()`, so once a new message is sent the previous turn's reasoning card disappears from the transcript; fixed looks like one card per turn, created once and left in place.
- BLOCKER · `app.js:380 loadHistory` + `ui-probe2.json` — `/api/chat/history` turns carry `execution_trace` with `model.reasoning_summary.delta` (57 frames) and `model.reasoning_summary.completed` (1070 and 1486 chars in two of the last four turns), yet `appendTurn` renders only operator/reply, and `commands.mjs history` prints only reply+mark — after a reload all earlier reasoning is lost to both clients though the daemon serves it; fixed looks like each historical turn rendering its summary into a folded THINKING PROCESS card.
- HIGH · `app.js:270 finishReasoning` — when no summary text was received the face writes "No reasoning summary was returned for this turn — the model answered directly." This is asserted from the SSE lane alone: the POST body's `reasoning_summary` (which the TUI reads, main.mjs) is never checked and history is never consulted; fixed looks like falling back to the response body/history first and then saying only what is provable ("no summary text was recorded for this turn").
- HIGH · `design-instrument.css:120 .think-text` — expanded card body is capped at 180px with its own scrollbar; inside a 178px log at 1280×720 a 949-char summary made the card 216px, so the header itself scrolled out of the log view (1280x720-think-expanded.png); fixed looks like an "expand full" state that lifts the height cap (or renders the card in a reader overlay at full height) while keeping the 180px preview default.
- HIGH · no model, volume or setting on the card — the header shows only "THINKING PROCESS / thinking… / streaming / complete / no summary" (9px meta); neither the model that produced it, the char/token count, nor whether thinking was ON are on the card, while `/api/turn` already exposes `tokens`/`ceiling` and the TUI status line prints "thinking process N ch"; fixed looks like "THINKING PROCESS · gemma-4-E4B … · 1,486 ch · thinking on" in the header and a count in the meta.
- MEDIUM · forced fold — `finishReasoning()` always sets `open = false`; if the operator expanded the card mid-stream to read, it snaps shut when the turn ends; fixed looks like folding only if the operator has not manually opened it.
- MEDIUM · no copy/select-all control — reasoning is plain text in a scroll box; copying a long summary means dragging inside a 180px window; fixed looks like a small COPY button in the card header (clipboard write with a visible "copied" ack).
- MEDIUM · stale fold on live re-render — `paintReasoning()` rewrites `textContent` on every delta and calls `scrollLogToEnd`, so reading earlier text while streaming pulls the transcript to the bottom on each chunk; fixed looks like pinning the reader while they are scrolled up.
- MEDIUM · cloud turns never open the card — the cloud branch in `send()` returns before `beginReasoning()`; cloud replies have no reasoning card at all and no note that none exists; fixed looks like the same card with an honest "cloud mission — no reasoning channel" state.
- MEDIUM · terminal — `main.mjs renderTurn` prints the summary in full above the reply (good, scrollback keeps past turns) only when `body.reasoning_summary` or the SSE summary arrived; if neither did, nothing at all is printed, so "model emitted none" and "stream missed" look identical; fixed looks like the same one-line "no summary recorded" footer the face shows.
- MEDIUM · terminal narrow/goal — `wrap` splits on spaces only and `box()` clips to inner width, so a 200-char unbroken token in reasoning is cut with "…" (measured: box line lengths 50 at width 50, "AAAA…"); fixed looks like soft-breaking long tokens in `wrap` before `box` clips.
- LOW · terminal box title — the THINKING PROCESS box carries no model name or count (the reply box below carries the model in its title); adding "· N ch" to the title makes the two surfaces match.

## States and feedback

- BLOCKER · `design-cloud-ui.css` + `design-instrument.css:9` — the CLOUD page inherits `html,body{height:100%;overflow:hidden}` from the local face while `.app{min-height:100vh}` grows past it; with data loaded (1280x720-cloud-top.png) DISCOVERY/TYPED LIMITS and the bottom of MISSION are unreachable and `scrollTo` is a no-op (probe: docScrollH=720, scrollY stays 0); fixed looks like the cloud page scrolling normally (override body overflow/height in `design-cloud-ui.css` or let `.app` own the scroll).
- BLOCKER/HIGH · `app.js send()` cloud branch — a cloud mission is a blocking `fetch` with no stream, no elapsed clock, flat pulse and a static "WORKING" rail pill for a request that can take minutes (1280×720 rail is 9px); fixed looks like an elapsed timer and stage text near the composer plus an error line in the transcript on refusal.
- HIGH · `app.js:507` — a local turn whose reply is empty paints only the operator line, sets the rail DONE and gives no note (known defect: empty reply as success); fixed looks like a visible "the model returned no text (state: …)" line in `--warn`, never DONE alone.
- HIGH · no notice for a newly pending approval — `paintPending` updates the card in place and the footer counter; at 1280×720 that card is below the right column edge; fixed looks like hoisting the card + a header-level indicator when WAITING > 0.
- MEDIUM · turn receipt is invisible on the face — after a reply the transcript has no model, timing, state, evidence or delivery; the terminal prints "model · elapsed · state · serving evidence"; the operator cannot tell which model answered or why a turn was slow; fixed looks like the terminal's one-line footer stamped under each reply.
- MEDIUM · `[cipher/cipher]` on every historical reply — `app.js:342` falls back to `seam.model || 'cipher'` because history turns carry no `model` (mark.model holds it); `seam.model` is the engine gguf name once `/api/engine` lands, so load order decides between `cipher/cipher` and `cipher/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` (seen in the 900×700 capture); fixed looks like using `turn.mark.model` (shortened) or a clean "unknown model" label once.
- MEDIUM · no busy state on the face composer — SEND stays green and clickable while a turn is in flight (`state.sending` silently drops the click); fixed looks like SEND disabled/labelled "WORKING" and an elapsed indicator in the composer row.
- MEDIUM · refusal/error visibility — refusals are appended as the same purple `.note` used for ordinary notes and the ERROR pill is a 9px chip in the transcript header; fixed looks like error text in `--warn`/`--bad` and the status line in ENGINE PULSE naming the refusal.
- MEDIUM · startup / offline — first paint shows a wall of NOT READ / NOT MEASURED with no "reading…" state, and if the daemon drops mid-session each card degrades separately with no single banner; fixed looks like a distinct loading label and one header chip state or banner for "daemon unreachable" (the ENGINE chip already has UNREACHABLE).
- MEDIUM · CLOUD page loading vs failure — initial "projection not read" is shown for several seconds while `/api/cloud/state` is slow (1280x720-cloud-after-scroll-try.png) and a failed read reads "this projection carries no provider block", which asserts something about the daemon rather than "route did not answer"; fixed looks like "reading…" then the honest failure wording.
- MEDIUM · shell failure text — `MainForm.cs` shows "Cipher face failed to load (…). Press F5 or reopen the app." after hiding the WebView and registering no key handler; fixed looks like a real F5/Retry button (or a key handler calling `Navigate`) and a progress line during the up-to-180 s daemon wait.
- LOW · `decide()` — APPROVE/DENY are not disabled while the decide/execute POST is in flight (a double click re-sends) and do nothing with feedback when nothing is pending; fixed looks like disabled-until-pending plus a busy label.
- LOW · swap — SWAP buttons remain enabled while a swap is running and during a live turn; fixed looks like disabling them with "SWAPPING…" until `watchSwap` ends.
- LOW · `send()` cloud refusal wording is a good example ("The cloud mission was refused: …") — keep; but the face never shows the cloud mission's elapsed/completion the way the TUI does.

## Accessibility and ergonomics

- MEDIUM · contrast: `--dim #4d5762` on card `#14191e` is 2.48:1 (on `#0f1317` 2.57:1) — used by `.lx` inactive rail states (9px), `.sep` (REFRESH 5 S, LOOPBACK ONLY), `h2 code` endpoint paths (10px), `.stamp`, `.swap-meta` (9px), `.tab i`, model group `code`; fixed looks like state-bearing text using `--mute` (4.7:1) or a slightly lifted dim, keeping `--dim` only for rules and decorative separators.
- MEDIUM · font sizes: 9px for mode buttons (`.mode`), rail pills (`.lx`), THINKING title/meta, pulse labels, footer, sub bar, model-row status (9.5px); fixed looks like 10px minimum for labels that carry state (not a density change for readings).
- MEDIUM · hit targets: mode buttons 46–52×23, thinking 104×23, model 156×23 (below the 24px WCAG 2.5.8 minimum); SEND/PAUSE/STOP/APPROVE/DENY are 26px high; fixed looks like 28px min-height on the composer row and buttons.
- MEDIUM · responsive collapse: `design-instrument.css:38 .cols` has no width breakpoints at all; at 900×700 the centre column is 276px, the log is 22px, the composer falls outside the visible column and the footer overlaps; the shell's own `MinimumSize` is 960×600, inside that broken zone; fixed looks like a `@media (max-width: ~1080px)` that hides/stacks the side columns below the chat and keeps log ≥ 200px and composer visible.
- LOW · focus styling: no authored `:focus-visible` rules for face controls; the UA default ring renders as a visible white box (1280x720-tab-focus.png) so keyboard use works but looks foreign on the dark plate; fixed looks like `outline: 1px solid var(--cyan); outline-offset: 2px` on the existing controls.
- MEDIUM · tab order jumps — second stop after the tabs is `TURN LIVE ON` at y=1210 (below the fold of the left column), then PAUSE/STOP, then the composer; fixed looks like the composer reachable straight after the header (DOM order: centre before side columns, or a skip link).
- MEDIUM · modal a11y — delegation modal has no focus move/trap/Escape; the model menu has no `role="menu"`/arrow-key navigation (Tab walks ~20 buttons; the list is `replaceChildren`-rebuilt every 15 s by `paintLineup`, dropping focus); fixed looks like focus moving to the dialog/menu, arrow keys, and patching rows in place instead of rebuilding.
- LOW · colour-only signals: active TALK/PLAN/BUILD is border colour only (add `aria-pressed` like the thinking toggle and a non-colour cue); the MODEL IDENTITY dot's tone (ok/warn/bad) is colour-only inside the card (the word is only in the header chip).
- LOW · `aria-live="polite"` on the whole `#chat-log` (index.html:94) — during streaming every delta mutates the live region; fixed looks like `aria-live` off while streaming and an announcement on the completed reply.
- OK · reduced motion: `@media (prefers-reduced-motion: reduce)` stops the think pulse and swap fill, and pulse.js falls back to `staticBeatPoints` (flat when idle).
- OK · text overflow: zero horizontal overflow at 1280×720, 1920×1080 and 900×700 (probe overflowCount 0 at all three); the breakage at 900 is vertical/column collapse, not sideways overflow.
- LOW · TUI narrow prompt: `promptLines` only truncates cwd at 34 chars; at width 50 with a long cwd the top line is 84 visible chars and wraps to 3 rows (measured), which the palette redraw's `\x1b[1A` step-up assumes is always 2 rows; fixed looks like clamping the left part so `leftPlain + state ≤ width`, plus using the real prompt row count in `drawComposer`.

## Face vs terminal consistency

- Palette/type: identical hexes (blue #39c5e6, purple #8f6cf8, pink #ff4fb8, ink #c8d0d8, mute #78838f, dim #4d5762) and the same "purple box, green words" reasoning treatment — good; the TUI adds the pink wordmark, which is fine.
- Reasoning volume: TUI status line and reasoning are better than the face — "thinking process N ch" live, full summary in a box, kept in scrollback; the face shows neither count nor past turns and folds to 180px — the face should match the terminal's honesty at minimum.
- History: TUI `/history` prints `mark.summary` (which contains the model) and replies; the face prints `[cipher/cipher]` and no mark/state; neither prints reasoning or `execution_trace` reasoning.
- Stop: the face shows dead PAUSE/STOP; the terminal has no /stop and Ctrl+C prints "the daemon keeps working on the turn even if you leave" — neither client can stop a live turn, so the visible difference is that only one lies about it.
- Default mode: face boots with TALK active (`app.js state.mode='talk'`); `commands.mjs` describes build as "(default)" — one product should state one default (or both read the persisted mode).
- Thinking state: face shows THINKING ON/INSTANT in the composer; the TUI prompt shows `● READY · tier · MODE` but not thinking; `/thinking` reports it. Adding a small ON/OFF tag to the TUI prompt matches the face.
- Terminology: "THINKING PROCESS" shared ✓; face "ENGINE PULSE / READY" vs TUI "● READY / engine"; face "TALK/PLAN/BUILD" vs TUI prompt tag "TALK/PLAN/BUILD" ✓; TUI "/tasks, /approvals, /goals, /history" have no face equivalents in text form (face cards) — acceptable.
- Cloud selection: face keeps the pick in page state only (lost on reload, not shared with the terminal's `selection` file); the terminal persists its cloud pick in the selection file — switching from TUI back to the face silently ignores the terminal's selected cloud model. One shared selection source would prevent the two clients disagreeing about where a message goes.
- Status honesty: both use NOT MEASURED / NOT READ vocabulary ✓; face "no summary" vs terminal silence for the same situation is the main mismatch to close.

## Known code-level defects — how they look to the operator

- Turn receipt dropped: after a reply the face shows only the transcript line and the rail flipping to IDLE; no model, timing, state, serving evidence or delivery is anywhere on the face (terminal prints the footer line).
- Empty cloud reply as success: operator line followed by "(the cloud mission completed with no text)" styled like a normal answer, rail DONE.
- Wrong model label: every history reply reads `[cipher/cipher]`, or the raw `.gguf` filename when `/api/engine` beat history, or `cipher/cloud:<provider>/<model>` for cloud.
- No reasoning volume/ceiling: the thinking card header shows "complete" only; ENGINE PULSE's tps/first-token show NOT MEASURED until a turn; nothing shows tokens vs ceiling.
- "No reasoning summary was returned…" on a missed stream: the purple card says the model answered directly even when the reasoning was produced and is stored in history.

## Quick wins

1. Wire PAUSE/STOP (or remove/disable them with a reason) so no visible control is dead — `index.html:76`.
2. Keep one THINKING PROCESS card per turn (create per turn, never `resetReasoning` the old one) and paint reasoning from `/api/chat/history` `execution_trace` (`model.reasoning_summary.completed`/`delta`) in both face and `/history`; add model + char count + COPY to the card header, and fall back to the POST body's `reasoning_summary` before ever saying "no summary".
3. Cloud page scroll fix: override the inherited `body{height:100%;overflow:hidden}` for `cloud.html` so DISCOVERY/TYPED LIMITS/RUN are reachable at 1280×720.
4. APPROVAL card: disable APPROVE/DENY when nothing is waiting (and while in flight); hoist the card to the top of the right column when WAITING > 0.
5. Footer: `white-space:nowrap; overflow:hidden` (or trim to build · engine · model · egress) so it stops wrapping to 3 clipped lines at 1280/1440/1680.
6. `--dim`→`--mute` for the inactive rail pills, `.sep`, endpoint paths, `.stamp` (2.5:1 → 4.7:1); 9px→10px for state-bearing labels only.
7. Narrow layout: one `@media (max-width:1080px)` rule hiding the left/right columns (or stacking them under the transcript) and keeping the composer in view at the shell's 960×600 minimum.
8. Goals card: group by objective (one row + count + state) so the left column stops showing four copies.
9. Cloud pick guard: when a cloud pick is active, show a clear "CLOUD / model — messages go off-machine" state on the composer row and require an explicit confirm on USE/SWAP (and block SWAP while a turn is live).
10. TUI: clamp `promptLines` left part to the terminal width so the two-line prompt never wraps; add `· N ch` to the THINKING PROCESS box title; print a one-line "no reasoning summary recorded" footer when empty.

## Larger changes

- Chat-first layout: make the transcript the main surface (full-height centre, objective once), move MISSION/CURRENT/ACTIVITY/AUTHORITY/LIVE and LIVE METRICS/MEMORY/SUBAGENTS into a compact left rail/drawer or an "INSTRUMENT" tab, keep ENGINE PULSE + MODEL IDENTITY + APPROVAL pinned. Trade-off: the at-a-glance wall moves one click away, so keep it one tab/click and preserve all cards; gains ~260px vertical for the conversation at 720p.
- A reasoning reader: full-height overlay/drawer per turn (or expand-in-place) with copy, char/token count, model, thinking on/off, `model.reasoning_capability` status, and a truthful "not recorded" state; persisted from history. Trade-off: repository/history retention and size limits, plus a decision on how much reasoning history is kept on disk.
- True cancellation: daemon-side cancel/abort route wired to STOP/PAUSE (face) and `/stop` (TUI). Trade-off: engine + daemon work, not UI-only; until then the controls should not exist.
- Model menu rework: anchored popover that does not cover the transcript, proper menu roles + arrow keys, in-place row updates (no 15 s `replaceChildren`), confirm/disabled states during swap or live turn, cloud group collapsed behind a disclosure. Trade-off: ~150 lines of JS/CSS and a rewrite of `paintLineup`.
- Cloud mission feedback: stream or at least elapsed + stage + refusal line in the transcript (shared turn renderer for local and cloud), plus unify the CLOUD tab and the composer cloud pick on one selection source shared with the terminal's selection file. Trade-off: daemon mission route may need a progress surface; cloud page and local face get a shared renderer.
- Shell: give the failure state a Retry/F5 control (and a key handler), show a progress countdown during the up-to-180 s daemon wait, and raise `MinimumSize` to the layout's true minimum once the breakpoint exists. Trade-off: trivial, but depends on the breakpoint decision.

## Do NOT change

- The neon-blue / violet / pink palette on the dark plate (#13171b/#14191e/#0f1317, cyan #39c5e6, violet #8f6cf8, pink #ff4fb8) and the Bahnschrift-label / Cascadia-mono-readings pairing.
- The box-drawn terminal transcript lines `┌─[operator@cipher]─[~]` / `└──╼ $` and `┌─[cipher/…]`.
- The THINKING PROCESS card as a purple card with green writing — only extend it (model, count, copy, full-height reader), never recolour or merge it into the reply.
- The ENGINE PULSE with its ECG that is flat at idle and beats only on a live turn, colours per activity, and reduced-motion static beat.
- The 3-column instrument wall itself (cards with coloured left edges and `/api/…` path labels), the `CIPHER FIELD UNIT` brand with orb, and the `01 LOCAL` / `02 CLOUD` tabs.
- The composer's TALK / PLAN / BUILD + THINKING toggle + MODEL disclosure and the green SEND.
- The TUI's six-row block-letter wordmark, two-line Parrot prompt, `● READY · tier · MODE` tag and the slash palette under the prompt.
- The honesty vocabulary: NOT MEASURED, NOT READ, NOT REPORTED, ROUTE NOT READ, dashed empty boxes — never replace with zeros or blanks.
- "LOOPBACK ONLY", "THIS MACHINE", "CIPHER FIELD UNIT - LOCAL-FIRST DEVELOPMENT CONSOLE" identity copy, and the no-self-animation rule (nothing decorative moves on its own; the pulse beats only because a turn is live).

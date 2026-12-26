# WS4 identity label — cipher/<model actually serving>

Date: 2026-12-23
Lane: E:\pc-manager (owner requirement, verbatim 2026-12-23 20:07: the identity line reads
`cipher/<current model>` and never `cipher/cipher`).

## What was wrong

The desktop transcript reply line built `[cipher/<model>]` with the fallback chain
`mark.model || turn.model || seam.model || 'cipher'`, so a turn whose receipt carried no
model printed `[cipher/cipher]` (the actor repeated as the model), and the streaming block
borrowed the engine-card / menu-pick `seam.model` (also `'cipher'` when absent).
The terminal prompt's identity segment read `[operator@cipher]` and never named the
serving model at all.

## Changes (file:line)

- `E:\pc-manager\src\tui\render.mjs:131-145` — new `ACTOR = 'cipher'`,
  `MODEL_NOT_REPORTED = 'model NOT REPORTED'`, `modelText()` and `identityLabel()`:
  actor/model identity; empty or actor-repeating model → `model NOT REPORTED`.
- `E:\pc-manager\src\tui\render.mjs:147-176` — `promptLines()` now composes the left
  identity segment as `[cipher/<model>]` (replacing `[operator@cipher]`), clips a long
  model name so the row keeps its width, and leaves the `● READY · tier · MODE` tag
  shape and colours untouched.
- `E:\pc-manager\src\tui\main.mjs:174-178,188` — `refreshContext()` records
  `servingModel` from the daemon's serving identity record: `/api/models.live_model`
  (`binding.model`, the same model the turn receipt mark carries), falling back to the
  engine block's `model`. Offline state clears it (`:158`).
- `E:\pc-manager\src\tui\main.mjs:206-210` — exported `promptModel(engine)`: the
  cloud label `cloud:<provider>/<model>` when a cloud model is selected, otherwise
  `servingModel`; empty when the daemon reported none.
- `E:\pc-manager\src\tui\main.mjs:678` — `setPrompt()` passes `model: promptModel(e)`
  to `promptLines` instead of `user: 'operator', host: 'cipher'`. `refreshContext` is
  already re-run after `/model` / `/cloud` and the swap waiter, so a swap updates the
  prompt without a reload.
- `E:\pc-manager\src\ui\desktop\app.js:729-741` — `MODEL_NOT_REPORTED`,
  `identityModel()` (empty or actor-repeating model → `model NOT REPORTED`) and
  `identityWho()` producing `┌─[cipher/<model>]`.
- `E:\pc-manager\src\ui\desktop\app.js:763-766` — `appendTurn()` reply line uses the
  turn's own receipt `mark.model` (then `turn.model`); dropped `seam.model` and the
  `'cipher'` fallback.
- `E:\pc-manager\src\ui\desktop\app.js:886-889` — the live `model.delta` block carries
  no turn receipt yet, so it paints `identityWho('')` (`model NOT REPORTED`) instead of
  the engine card / menu pick `seam.model`; the completed turn replaces it with its mark.
- `E:\pc-manager\tests\terminal-client.test.mjs:92-95` — updated the existing prompt
  assertion that pinned the OLD label `[operator@cipher]`; it now passes `model` and
  asserts `[cipher/LFM3-Omni-2B.gguf]` while keeping the `● READY · tier` and width
  assertions. Reason: the old expectation asserted the replaced identity text.

## Tests added

`E:\pc-manager\tests\ws4-identity-label.test.mjs` — 10 boundary tests:
- terminal prompt: known model → `[cipher/<model>]`, tag and width intact; missing model
  and actor-repeating model → `[cipher/model NOT REPORTED]`, never `cipher/cipher`;
  identity changes with the serving model; `refreshContext` follows `live_model` A→B
  without reload; empty serving record → honest label; cloud label `cloud:provider/model`.
- desktop: receipt model rendered; unreported model → `model NOT REPORTED` (with
  `seam.model='cipher'` present); model switch A→B in one session; live streaming block
  does not borrow the engine card / menu pick.

## Fail-before / pass-after

Command (from `E:\pc-manager`):
`node --test --import ./tests/isolation.mjs tests/ws4-identity-label.test.mjs`

- Fail-before (unmodified src, new test only): **0 pass / 10 fail** on the first run
  (missing `promptModel` export plus wrong labels); after relaxing only the import to a
  namespace access so the label assertions could run: **2 pass / 8 fail**. Observed
  failures included the real bug: desktop unknown-model and live-stream cases produced
  `['┌─[cipher/cipher]']` (expected `['┌─[cipher/model NOT REPORTED]']`), and the terminal
  prompt produced `┌──[operator@cipher]-[E:/pc-manager]…` (no model identity).
- Pass-after: **10 pass / 0 fail**.

## Targeted regression set (touched modules)

Files: terminal-client, terminal-cloud-selection, tui-mode, terminal-palette,
ws4-palette-repaint, desktop-chat-contract, desktop-swap-cloud-display, stage1-reasoning,
desktop-affordances, desktop-markdown, desktop-ecg-pulse, turn-cancel-desktop,
turn-cancel-terminal, ws4-terminal-receipt, ws4-client-receipt, ws4-ceiling-live,
ws5-turn-evidence-normaliser.

Result: **139 pass / 0 fail / 0 cancelled** (exit 0).

## Not verified / limits

- No live daemon, no real model swap, no browser render: all desktop checks run the shipped
  `app.js` against a fake DOM/fetch; terminal checks call the shipped `render.mjs` /
  main.mjs exports against fake clients. The full suite was not run (parent runs it).
- The terminal live prompt after a swap updates when `refreshContext` next runs (the
  `/model` command handler and `awaitSwapReady` already call it); a swap performed out of
  band (e.g. another client) updates on the next refresh, not via a new push.
- Desktop identity during streaming deliberately shows `model NOT REPORTED` until the
  completed turn's receipt arrives; adding a model field to the SSE frame was out of lane.
- The THINKING PROCESS card's own fallback model name in `app.js` was left untouched (not
  the identity line); it does not produce `cipher/cipher`.

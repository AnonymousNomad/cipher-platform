# Composer & settings reference research — 2026-12-26
Operator correction that triggered this: "the plan build and daily chat should be a drop down window … nobody has a button for compaction it's a slash command or the model does it automatically … you will start operating strictly with discipline … research first."

## Sources opened (2026-12-26)
- opencode docs — Agents: https://opencode.ai/docs/agents/ ; Compaction: https://opencode.ai/docs/compaction/ ; TUI: https://opencode.ai/docs/tui/
- Claude Code docs — Commands: https://code.claude.com/docs/en/slash-commands ; How Claude Code works: https://code.claude.com/docs/en/how-claude-code-works
- ZCode (Z.ai, open source) — packages/ui/src/v4/composer/V4ComposerToolbar.tsx at https://github.com/zai-org/ZCode/blob/29628c9acdb81b703bbd4080c207a0e7ce5e276e/packages/ui/src/v4/composer/V4ComposerToolbar.tsx
- MiniMax Code — README at https://github.com/MiniMax-AI/minimax-code plus the operator's own photos of the MiniMax Code app (Agents, Agent execution settings, MCP, Browser, Advisor & default model, General, Settings sidebar, and his session composer).

## Findings

### 1. Mode / agent selection is a selector (dropdown), never a row of mode buttons
- opencode: built-in primary agents (Plan and Build); agents are selected as the active agent; selection is driven by slash commands (/agents) and the command palette (Ctrl+P), not permanent buttons; maintenance agents (compaction, title, summary) are hidden and cannot be selected at all.
- ZCode V4ComposerToolbar: the composer toolbar gathers four compact display controls — ModelConfigSelect, ChatModeSwitchControl (a mode switch control), ThoughtLevelCycleControl, ChatContextUsage. Model, thinking depth and mode "only update the next Submission's Composer intent". No mode button row.
- MiniMax Code: Plan Mode is a toggle (Shift+Tab / /plan, full view Ctrl+O); model and thinking effort live behind /model; the composer shows the model ("DeepSeek-Flash-1214 max" in the operator photo) and a context usage readout ("228k tokens").

### 2. Compaction is automatic and/or a slash command — never a composer button
- opencode: "Automatic compaction is on by default"; when a session approaches the context limit OpenCode summarizes the conversation and keeps the most recent ~15k tokens; settings auto=true, background=true, buffer "15%" (min 16k); manual compaction is an API request (POST /api/session/:id/compact), not a toolbar button.
- Claude Code: "Claude Code manages context automatically as you approach the auto-compact window. It compacts the conversation into a summary." Manual: /compact [instructions]; window: /autocompact [auto|<tokens>]; /context shows what is filling the window.
- MiniMax Code: cache-friendly auto-compaction (compactionTriggerAt, dedicated compaction.model, prompt-cache prefix reuse). No compact button in the composer.
- ZCode V4ComposerToolbar: no compact control in the toolbar at all (only Model / Mode / Thought / ContextUsage).

### 3. Slash commands and a command palette carry secondary actions
- opencode TUI: type "/" to list slash commands and filter; Ctrl+P opens the command palette for every action in the current view; /agents, /models, /new, /sessions, /undo, /redo, /editor; models also via Ctrl+X M and F2 cycles recent models.
- Claude Code: type "/" to see available commands and filter; /plan, /model, /effort, /context, /compact, /autocompact.
- MiniMax Code: /plan, /review, /goal (token budgets), /model (model + thinking effort), /provider, /status.

### 4. The composer itself is: input + a small control bar + one primary action
- Common shape across references: text/attachment input; compact controls for mode/agent, model, thinking/effort, context usage; a single primary send/stop control; queuing/interruption are contextual (Esc / busy state), not always-visible buttons.
- ZCode: "模型/思考深度/context usage 三件套" (the model / thinking-depth / context-usage triad) placed on the composer toolbar; mode switch is the fourth compact control.
- MiniMax Code photo: composer shows the model name/clickable select, a colleague/agent chip, context token count, plus/send; no row of mode or action buttons.

### 5. Settings screens (MiniMax Code photos)
- Grouped section headers above rounded cards; each row = title + one-line description + right-aligned control (toggle switch, select, numeric input with unit, action button); sidebar with Return to app, Search settings, grouped nav with icons; status chips (Beta, Needs re-authorization).
- This matches the UI density spec (plans/UI_DENSITY_PROFESSIONAL_PASS_20261226.md).

## What Cipher's composer has today (src/ui/desktop/index.html, P2 screenshot)
Ten controls crowded into #chat-form: mode-talk, mode-plan, mode-build (three buttons), thinking-toggle, cc-model-btn, chat-compact, chat-steer, chat-queue, chat-stop, chat-send — plus a mode-hint line and a separate turn-strip line. This is the "button soup" the operator called out; it matches none of the references.

## Corrected composer design (supersedes the composer part of the density spec)
Layout: transcript, then a composer panel with:
1. Textarea (Enter sends, Shift+Enter newline) — keeps #chat-input.
2. One compact toolbar row under the textarea:
   - MODE select (#chat-mode, styled .select): BUILD — tools with approvals / PLAN — read-only / TALK — prose only. Replaces #mode-talk/#mode-plan/#mode-build buttons and the mode-hint paragraph (the hint becomes the option/description text in the dropdown or its title attr). state.mode values talk/plan/build unchanged. Optional later: Shift+Tab cycles mode (MiniMax parity).
   - MODEL button (#cc-model-btn) opening the existing menu, which gains: THINKING ON/OFF row (replaces #thinking-toggle button), and the ADVISOR group (main + advisor selection, P3) — ZCode-style "model / thinking / mode / context" triad.
   - CONTEXT readout inline right side: CTX 2.8k/4.6k · 60.1% · FITS (from existing turn strip / context_meter) — #cc-turn-strip stays as the detailed line or is merged.
   - Primary action: SEND (#chat-send) when idle; while a turn is live the primary action is STOP (#chat-stop) and two contextual small actions STEER / QUEUE appear only while live (both hidden by default; existing ids kept so wiring/tests survive).
3. Slash command palette in the compose box: typing "/" at the start opens a filtered list (↑/↓, Enter runs, Esc closes): /compact (POST /api/session/compact — replaces the COMPACT button), /mode <talk|plan|build>, /model, /advisor, /context, /new. The same commands exist in the TUI. #chat-compact button is removed from the composer.
4. Remove permanent #chat-compact, #thinking-toggle, and the always-visible STEER/QUEUE buttons from the idle state. No COMPACT button anywhere in the UI.
5. Compaction itself stays automatic at the checkpoint (H3 context meter FITS/AT_CHECKPOINT/OVER) and manual only through /compact or the TUI — per opencode/Claude Code/MiniMax Code.

## Settings redesign (unchanged from the density spec)
D1 tokens + .set-shell/.set-group/.set-card/.set-row/.switch/.select/.num; Settings hub sections rebuilt as title+description+control rows; palette and box-line accents kept.

## Verification plan for the redesign
- Screenshots at 1680x1050: composer idle (dropdowns only), composer live (STOP + contextual STEER/QUEUE), model menu with thinking + advisor, slash palette open (/compact filtered), Settings Advisor & MCP rows, 01 LOCAL full face. Read every screenshot by eye.
- Tests: composer DOM contract (ids preserved/removed as designed), slash palette pure logic, mode select wiring, TUI parity; full gate green; zero console errors.

## Sequence
1. C-1 Composer correction (mode dropdown, remove compact/thinking buttons, contextual steer/queue, slash palette, inline ctx) + tests + screenshots.
2. D1 settings density pass (tokens/components, Settings hub Advisor/Models/Subagents/MCP/Cloud rows, sidebar groups).
3. P3 advisor picker inside the model menu (uses the new controls).
4. D1c/D1d/D1e remaining pages + LOCAL spacing pass.
5. P4 closed loop + cache parity; P5 competitor matrix + security pass.

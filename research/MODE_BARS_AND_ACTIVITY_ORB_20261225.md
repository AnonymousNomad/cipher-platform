# Mode bars and the activity indicator (heartbeat → orb) — research

_2026-12-25, Cipher Platform lane. Operator request. Research only; nothing built. The indicator belongs inside the merged glass RESOURCES card (slice 4); the mode bars are a later slice._

## 1. Operator direction (condensed, verbatim fragments)
- "the plan mode ... the work mode and the daily chat mode all need to be bars and carry their own proper permissions or whatnot just like it does in opencode";
- "the EKG heartbeat in the top right hand corner is only a heartbeat and it's crystal clear if you're in daily chat or planning and when the model is doing thinking or talking it changes a different color - it reflects what the model's doing";
- "then when you go to build mode it becomes a spherical translucent ball that glows different colors letting you know what the model is currently doing — tool calling, debugging, working, replying ... it spins ... it reflects the speed of the tokens being output and a color reflects what the model is currently doing";
- research it, create a skill from the research, one thing at a time.

## 2. What exists in Cipher (read from source)
- **Modes** (`src/chat-mode.mjs`, face buttons in `index.html`): TALK / PLAN / BUILD are composer modes, never tabs. Face opens in BUILD and remembers (D226). TALK = conversation only, no tools (the hint names the blocked capability); PLAN = class-0 tools only, nothing on the machine changes; BUILD = full loop with tools, changes ask approval.
- **The pulse contract** (`src/ui/desktop/pulse.js`): FLAT at idle; **a beat is an event, never a clock** (output chunk, reasoning summary chunk, tool start/finish); beats paced by the measured arrival rate clamped to BEAT_MIN_MS 200 … BEAT_MAX_MS 1600; OUTPUT_QUIET_MS 1400; PULSE states: idle, working, replying, tool, searching, debugging, error; inputs are real frames: turn frames, model.delta chunks, execution.trace (tool.execution.started/completed, model.reasoning_summary.delta).
- **The EKG** lives in the ENGINE PULSE card (top right, `#cc-ecg-svg`), coloured by `data-activity` (`design-instrument.css:149-155`): idle dim, working cyan, replying violet, tool copper, searching mint, debugging warn, error bad. The activity word is printed in the card.

## 3. Reference: opencode (primary docs, fetched 2026-12-25)
- `opencode.ai/docs/agents`: agents have a mode (primary | subagent | all); the built-in primary agents are **Build** (tools allowed by default, .env reads ask) and **Plan** (explores and plans without editing normal project files). Tab switches the agent in the TUI.
- `opencode.ai/docs/permissions`: a per-agent ordered policy of rules `{action, resource, effect: allow | ask | deny}`; actions include read, edit, shell, subagent, skill, question, webfetch, websearch, external_directory, MCP tools. Base policy allows all and asks on `*.env` reads; Plan denies edits except files under `~/.opencode/plan`.
- MiniMax Code: permission modes ask/auto/full with a persisted allow/deny/ask rule store; Codex: approval_policy + sandbox_mode.
- The shape: **a mode is a named permission set, and the UI shows which one is active.**

## 4. Design proposal (for correction; built in slice order)
### 4.1 The mode bar (later slice)
- A full-width strip directly under the top bar (where the `.sub` strip sits), box-drawn and coloured by mode:
  `┌─[ MODE · BUILD ]─[ tools: all · approvals on · sandbox opt-in ]──────────`
- TALK = pink (voice), PLAN = blue (the read-only machine), BUILD = green (acting). The bar restates the active mode's permission set from the product's own law — one line, no new authority.
- Switching mode (buttons or Tab) changes the bar, the composer hint and the mode colour together.

### 4.2 The activity indicator (inside the merged glass RESOURCES card)
- **One component, two forms, one truth layer** (pulse.js): `activity()` and the measured chunk rate. The pulse law is unchanged.
- **TALK and PLAN**: flat EKG strip — beats only when events move; colour by activity.
- **BUILD**: a translucent glowing orb — CSS-only: radial highlight + a rotating conic-gradient shell masked to a circle + soft drop-shadow glow.
  - spin period = clamp(6000 / chunks_per_s, 500, 4000) ms — named constants next to BEAT_MIN_MS/BEAT_MAX_MS; idle = no spin, dim;
  - glow hue = activity; `prefers-reduced-motion` = no spin, static glow; `aria-hidden` on the orb, the activity word is the textual channel.
- **Activity colours in the three-neon palette** (replaces cyan/violet/copper/mint): idle dim · working blue · replying pink · tool blue-soft · searching blue · debugging green · error red. Colour is never the only channel.
- Considered, not chosen: WebGL shader (GPU cost for no better read), canvas 2D render loop (extra moving part), any elapsed-time pulse or fake progress (dishonest — banned by the pulse contract).

## 5. Skill
`skills/activity-indicator-truth/SKILL.md` — the invariants, the mapping, the rate formula and the test list.

# UI density & professional pass — operator feedback and design spec (2026-12-26)

Operator feedback (2026-12-26, with 8 photos of MiniMax Code as the reference):
"our cipher platform is cramped and unprofessional. I love our theme and design but it still feels....lacking — compare our design to these". Photo 8 also shows the composer line: "Do I need to send you some more pictures of the designs and whatnot from other apps and how they look because right now ours still feels cramped".

## What the reference (MiniMax Code settings, photos 1-7) does
- Left sidebar: "Return to app", a full-width Search settings input, then grouped nav with section labels (Preferences / Plugins / Management / Coding / Archived), each item with a 16px icon; the active item is a rounded pill (soft #2a2f3a).
- Content: one centered column (~720-760px) with generous margins; a section title sits ABOVE each card group ("Advisor & default model", "Reviews & timeout", "Application", "Notifications").
- Cards: rounded (~12px radius) translucent grey surfaces with hairline separators; rows inside have large padding (~14-18px vertical).
- Row anatomy: title (semibold ~14-15px sans) + description (12-13px muted, explains what the setting does and its trade-off) on the left; control right-aligned (pill toggle switch, select with chevron, numeric input with unit, or action button).
- Controls: real toggle switches (teal when on), selects ("Regular reviews", "M4 max"), compact number inputs with unit ("10 steps", "300 s"), secondary buttons ("Change", "Open system notification settings", "Install ↗").
- Status chips: "Beta", "Needs re-authorization" (warn colour), read-only rows (Data directory C:\MiniMaxData + Change).
- Agents page: list of agents with avatars/icons on the left, detail form on the right (Portrait, Name, Model, System prompt, Save) — clean form hierarchy.
- MCP page: "Servers · 5" + search on one line; rows with icon, name + type, one-line description, status chip, right-aligned toggle.
- Mode picker: two large selectable cards (icon, title, description, radio dot).
- Typography is sans-serif throughout, sentence case, quiet tracking; colour is reserved for interactive accents and state.

## What Cipher does today (P2 screenshots evidence/p2-20261226/)
- Palette is good and stays: slate #13171b, ink #98a2ac, violet #8f6cf8, cyan #39c5e6, mint #3fd0b0, ok/warn/bad, copper, pink. Binding.
- Identity is strong: box-line leads (┌─[ TITLE ]────), /api/route tags, terminal/receipt language, EKG/orb. Keep as accent, not as the only structure.
- The "cramped, lacking" causes, concretely:
  1. Almost all UI text is 9-11px ALL-CAPS mono with wide letter-spacing (.14-.24em) — titles, labels and descriptions all look like telemetry; nothing reads as a normal sentence.
  2. Settings pages: content card sits at the top-left of a 1680x1050 page and ends at ~y=330 — ~65% of the viewport is blank below; the column is narrow; controls are tiny text buttons ("ON/OFF", "REGULAR/WHEN ASKED", +/-) with no explanation; rows are bare label/value pairs in 10px mono.
  3. No descriptions or help text on any control — the operator has to know what "review mode" or "subagents concurrency" means before clicking.
  4. Controls look like debug switches, not app controls: no toggle switches, selects are raw, buttons are 10px uppercase mono.
  5. Cards have tight padding (~10-12px), 1px borders and small radii; panels feel packed edge to edge (3-column LOCAL face, 9-10px labels everywhere).
  6. No iconography in navigation (settings nav is text-only uppercase).
  7. Whitespace is uneven: dense panels at the top, ocean of empty space below.

## Decisions for the redesign (theme preserved, no new hues)
Principle: "a modern app chrome living inside Cipher's field-instrument shell." Keep palette + box-line accents on primary identity cards and the transcript; convert settings, forms and controls to a professional app layout.

### Tokens (additive CSS custom properties)
- Type: --font-ui: "Segoe UI Variable","Segoe UI",system-ui,sans-serif (labels, prose, buttons, settings); --font-mono stays for values, paths, endpoints, receipts, code. Sizes: --fs-title 15px/600, --fs-row 14px/600, --fs-body 13px, --fs-desc 12.5px, --fs-label 11px (600, tracking .06em, uppercase only for section eyebrows/tags), --fs-tag 10px, --lh 1.45.
- Spacing: 4/8/12/16/20/24/32 scale. Card radius 10px, control radius 7px, pill 999px. Card padding 18px 20px; row padding 14px 18px; gap between cards 14px; gap between groups 28px.
- Surfaces: --surface #171c23, --surface-2 #1c222b, hairline --line rgba(152,162,172,.14), active-nav #232a35, hover row rgba(152,162,172,.06). Existing hue variables bind (no new colours).

### Components (new classes, additive)
- .set-shell: sidebar 236px (sticky, own scroll) + content column max-width 880px, padding 28px 36px; "← RETURN TO APP" top; search input styled; nav groups with eyebrow labels + 16px glyph slot; active item pill.
- .set-group: section title (13px semibold, sentence case, muted) above a .set-card.
- .set-card: rounded surface, hairline border, overflow hidden; .set-row: grid 1fr auto, padding 14px 18px, hairline between rows; .set-row-title 14px 600 + optional .tag (Beta/warn chip); .set-row-desc 12.5px mute; .set-row-control right-aligned.
- .switch: 44x24 pill toggle (mint when on, knob 18px, role=switch aria-checked), used for on/off settings (advisor enable, subagents enable, etc.).
- .select: styled select (surface, hairline, chevron, 13px); .num: compact numeric input + unit suffix; .btn stays but gains 12.5px sans UI label, 32px min-height; .btn-primary accent.
- .mode-card (for later General/execution mode card style); .badge/.tag for Beta and warning states.
- Keep .card/box-lead for LOCAL face primary cards and transcript; settings pages use .set-card (box-line only as a small accent in the section heading code tag or dropped).

### Page plan
- D1a Tokens + components CSS (additive; no layout change yet) + visual-contract test for the tokens/classes.
- D1b SETTINGS hub shell + the five main sections (Advisor, Models, Subagents, MCP, Cloud) converted to .set-group/.set-card/.set-row with descriptions and real controls (keep existing ids so wiring/tests survive; replace ON/OFF pairs with .switch where it is a boolean; selects for review mode; number inputs with units for timeout/concurrency/runtime). Advisor section mirrors the reference: Advisor switch + description; Default advisor model select (from /api/delegation/settings + discovered cloud models, presets amd-token-plan DeepSeek-V4.1-Flash / Qwen4-35B-A3B); When the advisor joins select (Regular reviews / Only when asked); Consultation timeout number+unit; effort/context read-only until configured. The sidebar gets grouped nav + icons + search + Return to app + section eyebrow.
- D1c Remaining settings (Projects tree, SOPs, Hooks) into the same shell; Projects tree keeps its left tree/right detail layout.
- D1d Slots page + 02 CLOUD page into the same shell/components (providers as rows with chips, honesty as label/value grid, mission form as rows).
- D1e 01 LOCAL face spacing & type pass (card padding/gaps, sentence-case descriptions at 12.5-13px UI font, mono only for values/receipts, segmented rail tabs, 32px buttons, calmer label count) — structure and box-lead identity stay.
- P3 advisor picker then uses the new .switch/.select in the composer model menu.

### Acceptance
- Side-by-side screenshots at 1680x1050 for SETTINGS Advisor, General-like section, MCP, Slots, 02 CLOUD, 01 LOCAL; judged by eye against the reference photos.
- Every settings control has a one-line description; boolean settings use a .switch; no descriptive text below 12px; only tags/labels at 10-11px; consistent 4/8 spacing; palette unchanged (no new hue added).
- Existing ids preserved (wiring register still passes: 0 unmatched refs, 87/87 controls wired); full gate green; zero console errors.

## Order
D1a → D1b (settings main sections, includes Advisor/Models/Subagents/MCP/Cloud) → D1d (slots/cloud page) → D1c/D1e (remaining settings + LOCAL spacing pass) → P3 advisor picker on the new components → P4 (closed loop + cache) → P5 (competitor matrix/security).

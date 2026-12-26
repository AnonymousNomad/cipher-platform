# UI theme remaster — design spec (slice 1: palette + box-line linework)

_2026-12-25, Cipher Platform lane. Status: DRAFT for operator review. Nothing built._
_Operator inputs: questionnaire ask_b68df24f9cd87bf7ac00fa04 and the message before it._

## 0. Operator direction (verbatim)
- "the UI and the terminal client UI and the theme all need to be remastered as well ... inspired by Parrot OS but we can use our own unique color palette like charcoal gray, neon pink, neon blue, neon green but using the same box line ... that Parrot OS uses but make our own distinct unique look inspired by them."
- "I don't want to completely change the theme I like our theme."
- "the name indicator needs to be ... pinked and the words need to be green then ... my name indicator operator needs to be the opposite of that"; "the lines I don't leave out the lines that Parrot OS has I love their line structure their box lines or whatnot I want to keep that whole design build off that and improve."
- Choices taken: theme tokens FIRST; merge ENGINE PULSE + MODEL IDENTITY + LIVE METRICS into the glass RESOURCES card (slice 4); vendor xterm.js; TERMINAL panel = right-rail tab; the operator's own terminals are NEVER readable by the model; scratchpad loaded by the harness at each step.

## 1. What exists today (read from source)
- Face CSS tokens, `src/ui/desktop/design-instrument.css:1-6`:
  --plate #13171b, --panel #171c21, --panel2 #1b2127, --line #252c34, --linesoft #1d2329, --ink #c8d0d8, --mute #78838f, --dim #4d5762, --cyan #39c5e6, --violet #8f6cf8, --copper #d49a52, --mint #3fd0b0, --ok #3fb950, --warn #d9a441, --bad #e5484d.
  The file has 67 literal hex colours and 145 var() references; accent tokens are used --cyan 10, --violet 13, --copper 2, --mint 1, --ok 4, --warn 3, --bad 3 times.
- The face transcript already draws Parrot's two-line prompt (`app.js:597-598, 765, 778-779, 791-792`):
  operator: `┌─[operator@cipher]─[~]` over `└──╼ $ <message>`  (.tl.op .who = var(--ok), .tl.model .who = var(--cyan), design-instrument.css:79-80)
  model:    `┌─[cipher/<model>]` over `└──╼ $ <reply>`
- The TUI terminal client already has the Parrot-derived look with Cipher colours (`src/tui/theme.mjs`, `render.mjs:144-174`):
  PALETTE blue #39c5e6, pink #ff4fb8, purple #8f6cf8, mint #3fd0b0, ink #c8d0d8, mute #78838f, dim #4d5762, ok #3fb950, warn #d9a441, bad #e5484d, white #e8f2f8; wordmark flow blue -> purple -> pink; prompt `┌──[cipher/<model>]-[~/pc-manager]─────── ● READY` over `└─$ ` (┌── blue, [identity] pink, cwd purple, frame fill dim, └─ blue, $ pink).
  Tests pin this in `tests/terminal-client.test.mjs` (flowAt(0)=blue, flowAt(1)=pink, box/prompt shapes) — any theme change updates those tests deliberately.
- Parrot reference (research/PARROT_TERMINAL_RESEARCH_20261225.md): Konsole GreenOnBlack (bg 0,0,0; fg #18f018), zsh prompt `┌[host]─[HH:MM-dd/mm]─[dir]` / `└╼user$`; docs form `┌─[user@parrot]─[~]` / `└──╼ $`.

## 2. Goal of slice 1
One palette for the whole product (face + TUI), Parrot's box-line structure kept and extended to the cards, layout and behaviour unchanged. Every later slice (terminal panel, glass card) is styled from these tokens. Evidence: before/after screenshots, a palette-parity test, the full suite.

## 3. The palette — one source: `src/tui/theme.mjs` PALETTE; the face `:root` mirrors it

### Surfaces (charcoal; unchanged in kind, pulled slightly neutral)
| role | token | value |
|---|---|---|
| charcoal plate | --plate | #101317 |
| panel | --panel | #15191e |
| panel raised | --panel2 | #1a1f25 |
| line (box lines, borders) | --line | #27303a |
| line soft | --linesoft | #1d2329 |
| chrome ink (labels only, never speech) | --ink | #b9c3cd |
| mute / dim | --mute #7c8794 / --dim #4d5762 | secondary chrome |

### The three neons — the rule: THE NAME TELLS YOU WHO; THE OTHER COLOUR IS THEIR VOICE
| colour | token | value | meaning | where |
|---|---|---|---|---|
| neon pink | --pink | #ff4fb8 | the operator's NAME + Cipher's VOICE + attention | operator name indicator (.tl.op .who); **Cipher's answer words** (.tl.model .say); the cipher `└──╼ $` mark; active tab; approval card; focus ring; the working pulse; wordmark flow end |
| neon green | --green | #3dff8f | YOUR VOICE + "good" | **operator's words** (.tl.op .say); the cipher name indicator (.tl.model .who); READY; exit 0; SEND; success chips |
| neon blue | --blue | #39c5e6 | Cipher's MACHINERY + structure | box lines and prompt frames; routes (/api/…), links, cwd; **the reasoning trace card** (frame blue; thinking text pale blue #9fdcff) |
| red | --bad | #ff5566 | errors only | .chip.err, failed states |

- **Purple retires.** TUI: `purple` leaves PALETTE; wordmark flow = blue -> pink; cwd moves to blue. Face: `--violet`, `--copper`, `--warn` become aliases of `--pink`; `--cyan`, `--mint` aliases of `--blue`; `--ok` alias of `--green`. Every existing rule keeps working through the aliases.
- Contrast measured on the panel (#15191e): pink ~5.8:1, green ~13:1, blue ~8.5:1, pale blue on the log plate ≥ 9:1 — recorded again from the rendered tokens in the test.
- Face CSS literal hexes (67): audited; palette colours become var(); non-palette literals (shadows, gradients) stay literal.

## 4. Speaker colours (final)
- **operator block** (.tl.op): `.who` = pink; `.say` = green (its `└──╼ $` mark is green with the words).
- **cipher block** (.tl.model): `.who` = green; `.say` = pink (its `└──╼ $` mark is pink with the words).
- **reasoning trace** (.think card and .tl .reason): blue — frame #39c5e6 on a charcoal-blue tint, thinking text pale blue #9fdcff, the flow line blue; the purple card and the green thinking text of today retire.
- **chrome** (card titles, labels, notes): ink/mute — chrome is not speech.
- TUI follows the same scheme: prompt name indicator [cipher/<model>] green, `└─$` pink (glyph unified below), frame blue; an operator's own lines in a TUI session: name indicator pink, words green.

## 5. Box-line linework (kept from Parrot, extended)
1. **Transcript blocks**: Parrot's two-line shape everywhere, glyph set `┌─[name]─[dir]` over `└──╼ $` (operator) / `┌─[cipher/<model>]` over `└──╼ $` (cipher). The TUI prompt moves to the same glyphs (it used `┌──[..]-[..]` / `└─$`); the right-hand state pill `● READY` stays.
2. **Card headers** in the face become box leads: `┌─[ ENGINE PULSE ]──── /api/engine` and a closing `└─` on the card's last line (CSS pseudo-elements; no new layout).
3. **Terminal panel** (slice 2) uses the same prompt and frame glyphs.
4. Not done: no outer page frame, no glyph borders around every card.

## 6. Files
- `src/tui/theme.mjs` (PALETTE: blue/pink/green/ink/mute/dim/bad/white; FLOW two stops), `src/tui/render.mjs` prompt/box colours and glyphs, `src/tui/commands.mjs` if it names colours.
- `src/ui/desktop/design-instrument.css` (:root tokens, aliases, speaker colours, card box leads, literal-hex audit), `src/ui/desktop/design-cloud-ui.css` if it carries accents.
- `src/ui/desktop/app.js`: the operator/model block markup only if a glyph change needs it; no behaviour change.
- Tests: update `tests/terminal-client.test.mjs` where it pins the old glyph/colour; NEW `tests/theme-palette.test.mjs`: the face :root values equal the TUI PALETTE values for the shared roles, the aliases resolve, no retired accent hex remains in the face CSS, contrast ratios computed from the tokens meet the thresholds.

## 7. Acceptance (slice 1)
- Full suite green with the new palette-parity test and the updated TUI tests.
- Screenshots: `evidence/face-20261225/theme-before.png` and `theme-after.png` (1656x1308) taken through the real daemon, looked at; operator block pink name / green words; cipher block green name; card headers box-led.
- A TUI render captured with colour forced (`FORCE_COLOR=1`) showing the prompt/wordmark in the new palette.
- Contrast ratios recorded; grep proof that no old accent hex (#39c5e6 used only as the blue token value, #8f6cf8, #d49a52, #3fd0b0 absent from the face CSS outside the TUI palette source).
- No console errors in the capture; no layout shift (same card rectangles).

## 8. Later slices (for context; each gets its own plan after this one ships)
2. Terminal panel: xterm.js vendored (MIT, pinned version + SHA-256 + licence file), right-rail tab (STATUS | TERMINAL), AGENT feed following the model's runs.
3. The terminals: operator sessions (ConPTY helper, never model-readable) and the model's persistent PTY + background jobs + tail truncation with full log path.
4. Glass RESOURCES card: merges ENGINE PULSE + MODEL IDENTITY + LIVE METRICS; RAM/VRAM/CPU, engine verdict, tok/s, first token, context bar (used tokens / ctx), fit badge (fits/tight/low), translucent surface.
5. Scratchpad per-step continuity for small models; captures moved out of the notes folder.

## 9. Resolved
- The cipher block's words: pink words, green name indicator (the operator's rule: the name tells you who, the other colour is their voice).
- TUI prompt glyphs unify to the Parrot form (approved).
- Spec approved (ask_f1734547de4b17dc90316d84); implementation plan written next.

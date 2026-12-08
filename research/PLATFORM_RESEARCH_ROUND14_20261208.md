# PLATFORM RESEARCH — ROUND 14, 2026-12-08

Scope: **MiniMax Code itself** — how it is set up, what its settings expose, and what it has available.
The owner asked for this because he suspected there are things we have discussed, designed or thought
about that already exist there. He was right.

Region `en`, so the sources are the global product index and its pages. Nothing here is a China-region
entitlement.

---

## 0. Provenance

| label | meaning |
|---|---|
| OPENED | the page was fetched and read in this session |
| LOCAL | a file on this machine, with its path |

---

## 1. Three of Cipher's settled decisions are confirmed by the vendor's own documentation

This is worth stating first, because it is the first time a settled Cipher decision has been checked
against the product it was modelled on.

- **Finding 18 confirmed verbatim.** "Prefix cache binds to Model + Reasoning Level. Switching levels
  mid-thread forces a full-price recompute of your entire history; steer locally via per-message nudges,
  Advisor, or Side Chat, and start a fresh session when changing levels between stages."
- **Finding 20 confirmed verbatim.** Rewind: "The conversation and files rewind together. Before you
  click Confirm, each affected file is listed with its action (Restore, Delete, or Skip); files with
  conflicts are skipped instead of overwritten."
- **Finding 21 confirmed verbatim.** "Keep manual approval for delete, overwrite, upload, and outbound
  messaging actions." And for extensions: "each allow covers only that one call."

## 2. The context engine — this is the biggest thing Cipher's plan does not have

MiniMax Code does **not** treat a large window as the answer. M4 defaults to a **400K** window and
M3.1 Flash to **512K**; selecting 1M shows a "Higher usage" hint. The stated reason is context rot:
past roughly **300K–400K** tokens the model starts missing constraints set at the beginning, and an agent
re-sends the whole workbench on every one of a 30–90 step loop.

The compaction is **two-stage and loss-aware**:

**Stage 1 — silent tool-output archiving, before the window is full.** Whenever cumulative tool-result
text exceeds **256 KiB**, and older bulky outputs can free more than 256 KiB while fully protecting **the
latest 5 complete tool rounds, every error result, and control states**, the runtime writes those older
outputs to local files and leaves a **one-line path receipt** in place. Two wins at once: **zero
summarisation loss, because no model call is made**, and exact recoverability when the model needs to
re-read a line.

**Stage 2 — a watermark-triggered 8-section checkpoint.** It reserves single-turn output room first,
**capped at 1/4 of the window**, and triggers at **95% of the remaining capacity** rather than waiting
for an overflow. Raw snapshots stay on disk, and the visible chat history is left intact.

**What this means for Cipher.** Round 3 settled that Cipher's design is built on long stable prefixes and
that reuse is worth a measured 7.5x reuse-TTFT speedup. Stage 1 is the mechanism that keeps a long session
from paying for itself twice: it removes bulk **without** touching the prefix and **without** a model call,
which is exactly what a prefix-cache discipline needs. Cipher's plan has no equivalent.

## 3. Advisor — a second model at defined trigger points, without breaking the cache

With Advisor on, the main model hands the **whole conversation** to a second model and continues with its
advice. The main model decides when, and the documented trigger set is specific:

- **before acting** — after reading code and gathering facts, before writing anything;
- **when stuck** — the same error keeps coming back, or the approach is not converging;
- **before changing approach** — before dropping the current plan;
- **when it believes the task is done** — it saves the deliverable first, then asks for a review.

The advisor's **effort and context window are independent of the main model's**, and using it does **not**
switch the main model, so the prompt cache survives. The main model takes the advice seriously but not
blindly: if a step fails or evidence contradicts a point, it states the conflict and consults once more.
It is Beta, desktop v3.1.18 and later, local conversations only.

**What this means for Cipher.** Cipher's plan has a judge arm and bidirectional delegation, but neither is
this shape. Advisor is a *reviewer with a trigger set*, not a second opinion on request — and it is
deliberately built so the expensive part (the main model's cache) is untouched.

## 4. Four conversation affordances Cipher's plan does not carry

| affordance | what it does |
|---|---|
| **Steer** | While a task runs, send a message and choose Steer to put it into the *current* task; the alternative is **Queue**, and the default is a Settings choice under Follow-up behavior |
| **Side Chat** | A parallel conversation off the main chat — from the `/` menu, or by selecting text and choosing Add to side chat — then bring conclusions back or turn it into its own session |
| **Compact** | Manual context compaction when the task is idle; earlier context is summarised so the same chat continues |
| **Fork session** | Branch with the current context to try another approach; the original session stays untouched |

Cipher's plan has Rewind and a mode dropdown. It has no way to steer a running task, no side channel, no
manual compaction, and no fork. **Fork is the one that pairs with Cipher's own decision** that a model
switch starts a new session: fork is how you try the other model without losing the thread you were on.

## 5. The reasoning ladder, and two costs Cipher's face does not show

Five tiers plus Default: `low`, `medium`, `high`, `xhigh`, `max`. The guidance is to match the level to the
task — medium or high for everyday work, max for 3D, games and heavy architecture — and to nudge a single
turn with one trailing line rather than moving the dial.

Two costs are stated plainly and Cipher's face does not show either:

- **Collapsed reasoning still bills in full.** The UI collapses reasoning into a "Thought" pill, but every
  raw reasoning token counts toward output — often **5x to 8x** the visible reply on an over-thought turn.
- **A shared single-turn ceiling.** M4 has a **128K** single-turn output cap shared across thinking, visible
  reply and tool calls. Excessive thinking can exhaust it and force a retry.

The three named over-thinking traps are worth carrying into Cipher's SOP corpus: blind pre-drafting before
inspecting files, multi-pass second-guessing loops, and overkill on routine edits.

## 6. Model pairing — a role split, not a single winner

"Let M4 think and review, let M3.1 Flash look up and build." When the main session uses M4, the built-in
`Auto` subagents run on M3.1 Flash automatically. The escalation order is explicit: **raise reasoning
first, switch models last** — start at Flash-medium, raise the level, add the M4 advisor, and only then
move the main model. For multi-turn Goals: draft with M4, drive with Flash, and cap spend with
`/goal budget=50K`. Repeat roles are bound to dedicated models in Agent Team, and **Compact model** is a
setting.

## 7. Goal — the shape of the thing the owner is about to set

A Goal states the final outcome; MiniMax Code keeps working until the outcome is achieved, progress is
blocked, or the owner pauses it. The documentation is explicit that a Goal is **not unrestricted
background automation**: it stays subject to task scope, user control, available budget, and evidence that
can actually be verified.

An actionable Goal defines four things: **the final outcome**, **the evidence that proves completion**,
**the constraints that must remain true**, and **the stop conditions**. It can be edited, paused, resumed
or cleared at any time, and it carries a token budget.

Cipher's master goal already carries outcome, done-conditions and rules. It does **not** carry a token
budget, and it should.

## 8. Permissions — the list is short and it is the right list

Approval may be required for: reading files outside the workspace; editing or deleting files; running
commands; tools with external side effects; actions requested through Remote Control or messaging
channels; previewing an extension the Agent wrote in the conversation; and an extension calling an MCP
tool, where **each allow covers only that one call**.

## 9. What Cipher's plan should take from this round

1. **Two-stage loss-aware compaction**, with Stage 1 archiving tool outputs to disk behind a one-line path
   receipt and protecting the latest 5 tool rounds, every error and control state — no model call, no
   prefix change.
2. **A context-window default that is not the maximum**, with the rot threshold stated.
3. **Advisor**, with the four trigger points and an independent effort and context window.
4. **Steer / Queue, Side Chat, Compact, Fork session** — four affordances, one of which (Fork) directly
   serves Cipher's own model-switch decision.
5. **A single-turn output ceiling that counts thinking**, and a receipt that shows reasoning volume rather
   than hiding it behind a collapsed pill.
6. **A token budget on the goal**, as a first-class control.
7. **Model pairing as a role split** with escalation by reasoning level before model.

## 10. Still open after this round

- **Whether any of this is reachable from Cipher's own engine.** Everything above is MiniMax Code's
  product behaviour, not a library. Cipher would implement its own, and the dossier read path is still
  unwired.
- **Nothing here was measured on this machine.**

## 11. Sources

| # | source | label |
|---|---|---|
| 1 | [MiniMax Code documentation index](https://agent.minimax.io/docs/llms.txt) — the full feature surface | OPENED |
| 2 | [Tips](https://agent.minimax.io/docs/code/get-started/tips.md) — the ten affordances, Rewind's exact semantics | OPENED |
| 3 | [Context and Compaction](https://agent.minimax.io/docs/code/get-started/context-and-compaction.md) — two-stage compaction, 256 KiB archiving, the watermarks, 400K vs 1M | OPENED |
| 4 | [Thinking and Reasoning Levels](https://agent.minimax.io/docs/code/get-started/thinking-and-effort.md) — the ladder, the cache rule, the 128K cap, the billing of collapsed reasoning | OPENED |
| 5 | [Model Pairing](https://agent.minimax.io/docs/code/get-started/model-pairing.md) — role split, escalation order, Auto subagents, Compact model | OPENED |
| 6 | [Goal](https://agent.minimax.io/docs/code/desktop/goal.md) — outcome, evidence, constraints, stop conditions, budget | OPENED |
| 7 | [Advisor](https://agent.minimax.io/docs/code/agents/advisor.md) — the four trigger points, independent effort and context | OPENED |
| 8 | [Permissions and Safety](https://agent.minimax.io/docs/code/workflows/permissions.md) — the approval list | OPENED |
| 9 | [Shortcuts and Mini Window](https://agent.minimax.io/docs/code/desktop/shortcuts.md) — global shortcuts, command palette, mini window | OPENED |
| 10 | `C:/MiniMaxData/.builtin-skills/minimax-code-product/references/workflows.md` — the bundled product reference that routes the surface | LOCAL |

**Counted: 10 sources. 9 OPENED, 1 LOCAL.**

# PLATFORM RESEARCH — ROUND 6, 2026-12-07

Scope: **the settings surface and inference controls**, plus **how MiniMax Code itself handles a
conversation** — inline suggestions, running commands, steering a live turn, rewinding.

Rounds 1–5 covered harness effects, verification, context management, constrained decoding, serving
engines, architecture, MCP scale, memory, cloud routing, evaluation, sandboxing, multimodal,
orchestration, the context engine, Covert offloading, metacognition, skills, the Agent Workstation,
and UI and interaction design. **This round does not re-derive any of it.**

**Nothing in this round was measured on this machine.**

---

## 0. How to read the provenance labels

| label | meaning |
|---|---|
| OPENED | I fetched the page this session and read the text the claim comes from. |
| SEARCH-SNIPPET | Only the search result text was seen. The page itself was not opened. |
| SECONDARY | A vendor blog or page compiling other people's results. Numbers are not first-hand. |
| OFFICIAL | The vendor's own product documentation for the product being described. |
| LOCAL | Evidence from this repository or this machine. Outranks any web claim about this box. |
| NOT VERIFIED | Recorded as a claim, not established. |

---

## 1. The one rule that organises every setting: when does it take effect?

Most settings questions are really one question — **what does changing this cost, and when does it
apply?** Three independent sources answer it the same way, and the answer is the spine of the whole
settings surface.

**MiniMax Code, from its own local-runtime documentation** (OFFICIAL, read from the installed skill
reference):

> A configuration change **affects new conversations**; an existing conversation keeps the runtime
> context it started with until it rotates.

> The runtime lifecycle belongs to the app, **not to a daemon command**. When the runtime seems down, or
> a configuration change needs a full reload, restart the app.

> A new model is missing from the picker — it is missing from the **provider whitelist** in
> `config.yaml`.

**Osaurus, a local-LLM application** (SEARCH-SNIPPET, vendor docs):

> Each local model **captures the saved cache policy when it loads**; changing the KV-retention policy
> **unloads resident models** so the next load cannot retain the old cap.

**Cipher's own Q2** (LOCAL): a prefix change is a full prefill, and prefix reuse is worth a measured
**7.5x reuse-TTFT speedup** — turn 3 with 150 reused tokens, CPU 776.9 ms against GPU 103.8 ms.

### The four clocks

| clock | what belongs here | what changing it costs |
|---|---|---|
| **load-time** | model file, quantisation, GPU layer placement, KV type, context size, threads | the model unloads and reloads; on a 6 GiB card that is the placement problem in Q1 all over again |
| **session-start** | system prompt, tool set, scaffold, reasoning level, memory set | a new prefix, so a full prefill on the next turn |
| **per-turn** | temperature, top-p, top-k, repeat penalty, seed, max tokens, a steering line | nothing |
| **never** | anything that would change a scored probe's reproducibility without saying so | the probe stops reproducing, and the platform's evidence becomes worthless |

**The rule to adopt:** every setting is labelled with its clock, and the label is shown in the UI next
to the control. A control that costs a reload must say so before it is touched. This is the same
honesty Q3 already demands for probe queueing, applied to settings.

---

## 2. The settings surface Cipher should have

Organised by clock, because that is what the operator actually needs to know.

| clock | setting | why it belongs here |
|---|---|---|
| load-time | model artifact + quantisation | Q7: a role score earned at one quantisation does not transfer to another |
| load-time | GPU layer placement | Q1's whole problem; the planner's envelope governs it |
| load-time | KV cache type | Q7 sets q8_0 as default; round 3's benchmark says it is a per-workload decision, not a default |
| load-time | context size | the admission envelope changes with it |
| session-start | tool set | Q4: tools are fixed per session because changing them costs a full prefill |
| session-start | scaffold / role | round 3: a scaffold qualified for one model is not qualified for another |
| session-start | reasoning level | section 4 — this is the expensive one |
| session-start | memory set | round 3's skill retrieval is harness-side, never model-chosen |
| per-turn | sampling parameters | section 3 |
| per-turn | steering line | section 4 |
| never | probe determinism | section 3 |

**Two settings MiniMax Code has that Cipher should consider, from its official tips page** (OFFICIAL):

- **Settings → Follow-up behavior** — the default for a message sent while a task runs: **Queue** or
  **Steer**. Cipher has PAUSE and STOP on the face and no equivalent; this is the missing control.
- **Settings → Memory summary** — view, edit or delete what the platform remembers. Cipher shows a
  record count and nothing else.

---

## 3. Inference controls: expose, fix, or forbid

The parameter set a local runtime exposes is well established. One vendor's table (SECONDARY — a
documentation site, not research, and not this platform's defaults):

| parameter | default | range |
|---|---|---|
| max tokens | 512 | 1–8192 |
| temperature | 0.7 | 0.0–2.0 |
| top P | 0.9 | 0.0–1.0 |
| top K | 40 | 0–200 |
| repeat penalty | 1.1 | 0.0–3.0 |
| seed | -1 (random) | — |
| num GPU layers | -1 (auto) | -1–200 |
| context size | 2048 | 128–131072 |
| num threads | 0 (auto) | 0–128 |

**Those numbers are not recommendations.** They are one product's defaults. Adopt the *set*, not the
values.

### Expose — per-turn, and free

Temperature, top-p, top-k, repeat penalty, seed, max tokens. All of them are per-turn, so none of them
touches the prefix cache. Two conditions:

1. **The seed and every sampling value go in the receipt.** The platform's rule is that every
   meaningful action leaves a receipt; a turn whose sampling is unreported cannot be replayed.
2. **Max tokens is bounded by the admission envelope**, not by the operator. Q1's planner decides what
   fits.

### Fix — never an operator control

- **Greedy decoding on a scored probe.** Q5 recorded that MTP matched the greedy answer in only 7 of 50
  cases, which is why speculative decoding is off for probes. A probe that can drift stops being
  evidence. Sampling must be forced, not offered, on any scored run.
- **Grammar.** Q4: constrain the shape after the model has decided, never the decision, and never a
  union grammar for `tool_choice="auto"`.
- **Placement.** Q1's planner owns it. An operator-chosen layer count is how a 6 GiB card stops fitting.

### Forbid as a quality dial

**“Think harder.”** Three independent lines say it is not where the gain is:

- Round 3, AI4AI (arXiv 2608.12307): harness gains came from offloading reasoning into deterministic
  code, routing and format enforcement — explicitly **not** from reasoning more extensively or
  sampling more broadly.
- Round 4, ICML 2026: the post-SFT small model **fails to find the stopping point** of its own
  reasoning and produces verbose, repetitive output.
- MiniMax Code's own documentation (OFFICIAL) describes the failure from the other side: on a
  straightforward feature the model may spend minutes inside its thinking block, *"drafting hundreds
  of lines of speculative code before reading a file, then repeating 'Wait, let me reconsider…' three
  or four times"*.

---

## 4. Reasoning depth: the rule Cipher needs, and it is already in your research

MiniMax Code's official page on thinking levels states three principles (OFFICIAL):

> 1. **Match the level to task complexity.** Use medium or high for everyday coding — quality matches
>    max on simple and standard tasks at far lower latency and spend — and step up to max for 3D,
>    games, and heavy creative or architectural challenges.
> 2. **Nudge single turns with one trailing line**, without affecting the rest of the session.
> 3. **One session, one level, to protect prefix cache.** Prefix cache binds to **Model + Reasoning
>    Level**. Switching levels mid-thread forces a full-price recompute of your entire history.

**The third principle is not a nicety on this platform — it is a prefill bill.** Q2 measured the
reuse-TTFT win at **7.5x** (turn 3 with 150 reused tokens: CPU 776.9 ms against GPU 103.8 ms), and a
prefix change is a full prefill. On one warm slot with a 4B resident, changing the reasoning level
mid-thread is the difference between a warm turn and a cold one.

**So the Cipher rule is:**

1. **Reasoning level is a session-start setting. Never per-turn.** It is shown on the face as part of
   the session's identity, next to the model, because the two together are the cache key.
2. **Per-turn depth variation happens through a steering line**, which costs nothing.
3. **There is no “think harder” control.** A model that cannot find its own stopping point should not
   be given a bigger budget as a quality dial.

**What is unverified:** none of this is measured on this box. Whether a reasoning level is even
available on the resident model is an open question, and the engine's flag surface is still unread.

---

## 5. What MiniMax Code actually does in a conversation

From its official tips page (OFFICIAL). Ten affordances, each described by the vendor:

| # | affordance | what it does | Cipher today |
|---|---|---|---|
| 1 | **@ mentions** | type `@` in the composer to pick a file, folder, session, plugin or subagent; it becomes a tag read directly, so no paths are typed | round 5 required mention-style context references; not built |
| 2 | **Plan** | `/` then Plan; complex tasks are structured first and **you review the plan before any work starts** | the six-step pipeline exists; the review-before-work gate does not |
| 3 | **Rewind** | click Rewind on a message; **conversation and files rewind together** | **not present** — see section 6 |
| 4 | **Steer** | while a task runs, send a message and choose Steer to put it into the current task; it adjusts course as it goes | not present; the face has PAUSE and STOP only |
| 5 | **Side Chat** | `/` then Side Chat, or select text and Add to side chat; discuss on the side, bring conclusions back or make it a separate session | not present |
| 6 | **Goal** | `/` then Goal; say what done looks like; it keeps working until met or blocked | the mission loop is in the design brief; no finish line on the face |
| 7 | **Compact** | when idle, `/` then Compact; earlier context is summarised so you can keep going in the same chat | Q2's prefix model and round 3's summariser role exist; not exposed |
| 8 | **Fork session** | branch off with the current context; the original session stays untouched | the dossier has hash-chained revisions; no session fork |
| 9 | **Memory** | say "Remember: ..." with Use memory on; view, edit or delete it in **Settings → Memory summary** | a record count and nothing else |
| 10 | **Schedules** | "Every day at 9 AM..." or Schedules in the sidebar; a new chat each run or one dedicated chat | not present |

**The permission model, from the same vendor** (OFFICIAL). Actions that may require approval:

> reading files outside the workspace · editing or deleting files · **running commands** · tools with
> external side effects · actions requested through Remote Control or messaging channels · previewing an
> extension the Agent wrote in the conversation · **an extension calling an MCP tool, where each allow
> covers only that one call**.

> Start conservatively when using a new project. Reduce confirmation frequency only for trusted,
> low-risk routines. **Keep manual approval for delete, overwrite, upload and outbound messaging.**

That last sentence is a rule Cipher should adopt verbatim. It is narrower and safer than a general
"reduce prompts" setting, and it names exactly the four classes that round 4's cumulative-authorization
finding says must never be batched.

---

## 6. Rewind is the one Cipher is missing, and the substrate is already there

The vendor's description (OFFICIAL):

> Click **Rewind** on the message you want to go back to. **The conversation and files rewind together.**
> Before you click Confirm, **each affected file is listed with its action (Restore, Delete, or Skip)**;
> **files with conflicts are skipped instead of overwritten.**

**Cipher already has what makes this cheap.** Q2's `TurnSpec { stable, tail }` means the stable prefix
survives a rewind, so going back a turn does not cost a full prefill. The dossier's hash-chained
revisions mean a file state is recoverable rather than guessed. The approval matrix already classifies
write-file, so the per-file Restore / Delete / Skip choice has a home.

**The rule worth copying is the last one: conflicts are skipped, not overwritten.** That is the same
principle as Q4's authority hazard — never silently destroy a refusal or a file. A rewind that
overwrites an operator's own edit is a data-loss bug wearing a convenience costume.

---

## 7. What this round changes for Cipher

1. **Every setting carries its clock, and the clock is shown next to the control.** Load-time,
   session-start, per-turn, never. A control that costs a model reload says so before it is touched.
   (MiniMax Code runtime docs, OFFICIAL; Osaurus cache-policy capture; Q2, LOCAL.)
2. **Reasoning level is session-start only, shown next to the model as part of the cache key.** No
   "think harder" control anywhere. Per-turn depth variation happens through a steering line, which
   costs nothing. (MiniMax Code's own three principles, OFFICIAL; Q2's measured 7.5x reuse-TTFT.)
3. **Sampling is exposed per-turn, and every value goes in the receipt.** Greedy is forced on scored
   probes, never offered. (Q5, Q4, LOCAL.)
4. **A Follow-up behavior setting — Queue or Steer.** This is the control missing beside PAUSE and
   STOP. (MiniMax Code, OFFICIAL.)
5. **Memory summary: view, edit and delete, not a count.** (MiniMax Code, OFFICIAL.)
6. **Rewind, with per-file Restore / Delete / Skip and skip-on-conflict.** The substrate exists.
7. **Approval scope narrows:** each allow covers one call, and manual approval stays for delete,
   overwrite, upload and outbound messaging. (MiniMax Code, OFFICIAL; round 4's cumulative
   authorization finding.)

### Does not change

- **The engine pin.** Nothing here touches b11946, and the flag surface is still unread.
- **Round 3's rules.** No confidence-based routing or display; the harness routes tools and skills.
- **Round 4's architecture.** The verdict layer, the small tool surface, the browser trust layer and
  the workstation RAM budget all stand.
- **The programme mandate.** No training appears anywhere in this round.

---

## 8. Still open after six rounds

- **Cloud-tab economics** — partial, from round 2. Three endpoints, the cost model, the routing
  economics.
- **How the engine gets extended or replaced** — r7 cannot be patched, and that blocks multimodal,
  the speculative-decoding flags and MoE expert caching. No research.
- **Installability, packaging and updates** — the G11 gate is a clean-install run with zero unexplained
  skips. No research note.
- **What the workstation costs in RAM on this machine** — every round-4 figure is from other hardware.
- **Which flags the pinned b11946 build exposes** — one command, needs his word.
- **Whether a reasoning level exists on the resident model at all** — unverified.
- **The two pending UI adjustments** — two tabs (01 LOCAL / 02 CLOUD) and three composer modes
  (TALK / PLAN / BUILD). Both are small edits to the real source now.
- **The goal itself.** D03's exit gate is his decision that the corpus is complete enough to start
  Phase 2, not the agent's.

---

## 9. Sources

| # | source | label |
|---|---|---|
| 1 | [MiniMax Code — Tips](https://agent.minimax.io/docs/code/get-started/tips.md) — 10 desktop affordances | OFFICIAL |
| 2 | [MiniMax Code — Permissions and Safety](https://agent.minimax.io/docs/code/workflows/permissions.md) | OFFICIAL |
| 3 | [MiniMax Code — Thinking & Reasoning Levels](https://agent.minimax.io/docs/code/get-started/thinking-and-effort.md) | OFFICIAL |
| 4 | [MiniMax Code docs index](https://agent.minimax.io/docs/llms.txt) — region en | OFFICIAL |
| 5 | MiniMax Code local runtime reference — installed skill `minimax-code-product`, `references/local-runtime.md` | OFFICIAL |
| 6 | [Osaurus — Inference Runtime](https://docs.osaurus.ai/inference-runtime) — settings tree, cache policy capture | SEARCH-SNIPPET |
| 7 | [Inference parameters](https://docs.georgy.dev/runtime-local-llm/inference-parameters/) — parameter table and defaults | SECONDARY |
| 8 | [How do self-hosted AI agents work?](https://plane.so/blog/how-do-self-hosted-ai-agents-work) — layer inventory | SECONDARY |

**Local research this round builds on and does not re-derive:** q01-offload-planner.md (placement),
q02-kv-prefix-reuse.md (prefix identity, the 7.5x reuse-TTFT measurement), q04-tool-call-grammar.md
(constrain shape not decision, forced grammar as authority hazard), q05-speculative-decoding.md (off for
scored probes), q07-pascal-quantization.md (K-quants, q8_0 KV, quantisation is part of the artifact
profile), round 3 (no confidence-based anything; harness-side routing), round 4 (cumulative
authorization, the verdict layer), round 5 (the settings and affordances must be reachable from the
face).

# Cipher Platform — planning repository

**State: the product is built and gated.** The product repository is `E:/pc-manager`. On
2026-12-24 `main` and `origin/main` stood at `06301fa` after a pre-push gate of 2,218 of 2,218 tests,
with the feature branch ahead of it; `AGENT_NOTES.md` carries the current sha and gate counts. This
repository holds the plan, the evidence and the decisions: no code, installs, commits, restarts or
deletions happen from it without the owner's explicit word, one phase at a time.

This repository holds the complete plan for rebuilding Cipher Platform from the ground up as
nomad's own equivalent of ChatGPT / MiniMax Code / OpenCode, for running his own models: software
development, video game development, coding and local AI assistance.

The platform is its own always-on **server** that hosts the models. A desktop client with exactly
two tabs, **01 LOCAL** and **02 CLOUD**, sits on top of it. One harness, one memory, one identity,
so that many different models feel like one model.

## The three decisions that shape everything

1. **Engine trunk (owner, 2026-12-07).** The certified `E:\covert-engine-r7` build keeps serving.
   The own Rust runtime advances. Cutover happens on a **named benchmark**, not on a date.
   See `decisions/D01-engine-trunk.md`.
2. **Harness Sync (owner, 2026-12-07).** Strict environment binding with cheap re-probing; credits
   are not a blocker; a declined probe serves the model marked **not measured** with conservative
   defaults, and absence is never a zero. See `decisions/D02-harness-sync.md`.
3. **Planning scope (owner, 2026-12-07).** Every phase is planned, documented and skill-covered
   **before** any building starts. See `decisions/D03-planning-scope.md`.

## Layout

| path | what it holds |
|---|---|
| `decisions/` | the decision log and the three governing decisions, with the evidence that forced them |
| `evidence/` | measured facts about this machine and this estate, each with the path it came from |
| `research/` | one note per research question (Q1–Q15), each with sources and a provenance label |
| `phases/` | one document per phase (0–10): purpose, entry gate, work, exit gate, skills, risks |
| `skills/` | one Agent Skills directory per gap (G1–G14) plus the platform skills the phases call |
| `references/` | the two owner-approved UI reference images |

## How to read a research note

Every note states **what to do**, **why**, **what not to do**, **open issues**, **dependencies**
and a **threat matrix**, and every source carries a provenance label:

- `OPENED` — the page was fetched and read in this session.
- `PRIOR-OPENED` — the page was fetched and read earlier in this same session, before compaction.
- `SEARCH-SNIPPET` — only the search result text was seen. **Not evidence of the page's content.**
- `LOCAL` — a file on this machine, with its path. Local evidence outranks any web claim about
  this machine.

## Rules that bind every phase

- No silent degradation. A run that does not use the GPU fails loudly or reports it.
- Two compute modes are reported separately and never blended into one figure.
- A cache hit is measured, never asserted.
- No unmeasured model is served silently.
- Absence is never a zero. "Not measured" is its own state.
- Every meaningful action leaves a receipt; every failure is recorded rather than buried.
- A green gate is never visual acceptance.
- Never read, print, log, hash or store a provider key value. Name the variable, never the value.
- The Nomad Chronicles are unreleased commercial IP: cite the path and the concepts, never the prose.

## What this repository is not

It is not Covert Coder. Covert Coder (`E:\aide-sovereign-workbench`, remote `covert-coder.git`) is a
separate product — the IDE — and is deferred until Cipher Platform is finished. The two are never
merged into one product, plan, directive or brief.

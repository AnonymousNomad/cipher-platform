# Phase 5 — the memory layers, declared as context sources

**Date:** 2026-12-08 · **Status: work item 1 IMPLEMENTED and VERIFIED; the phase's exit gate is NOT met** ·
**Code:** `src/harness/memory-layers.mjs`, `src/harness/schema.mjs`, `tests/memory-layers.test.mjs`

## What this machine actually has — MEASURED from the live Cipher home

| directory | files | bytes | note |
|---|---|---|---|
| identity | 3 | 8,247 | `identity.json`, `personality.json`, `personality.json.r3n-preimage` |
| journal | 35 | 97,151 | daily `.jsonl` from 2026-10-20 onward |
| memory | 8 | 760,541 | `working`, `operator`, `self`, `device`, plus `helix/events.jsonl` and `helix/state.json` — and **two zero-byte `.tmp` files** |
| **research** | **0** | — | **EMPTY — confirms the risk the phase document recorded** |
| state | 1,906 | 31,258,350 | includes `chat-session.jsonl` at 1,167,399 B |

The live home was read, never written.

## What was built

The context vocabulary gained four memory kinds — `memory-working`, `memory-session`,
`memory-episodic`, `memory-semantic` — because a memory layer is not a workspace and should not be
labelled as one. **No test pinned that list**, so extending it broke nothing: the harness contract suite
is unchanged at **174 of 174**.

Three layers are declared, each with an exact scope, a read class and a grant:

| layer | source |
|---|---|
| `memory.working` | `memory/working.jsonl` |
| `memory.session` | `state/chat-session.jsonl` |
| `memory.episodic` | `journal/` |

**The semantic layer is reported as undeclared rather than invented.** `research/` is empty and
`memory/helix/` has not been assessed, so there is no source to declare.

## The provenance a recalled entry carries

Every entry carries its **date**, its **source path** and its **evidence hash**. That is what lets a
memory disagree with the operator's recollection and say why, instead of quietly agreeing.

## Verified — 7 of 7, against a temporary home

- the layers that exist are declared, each with its grant
- a layer with no source is reported **absent**, never declared as empty
- the semantic layer is named as undeclared
- **a layer without an approved grant is refused** — a memory layer is not readable without one
- a recalled entry carries date, source and sha256
- a revoked layer leaves the next projection and the removal is recorded
- the projection is bounded and says when it truncated

## What this step does NOT do

- **No product path calls `declareMemoryLayers` yet.** The layers can be declared; nothing declares them.
- `memory/helix/` and `archive/` remain **unassessed** — their role is not guessed here.
- Identity versioning (work item 3) and the skill read/author path (work item 4) are not started.
- **The exit gate is not addressed, and it has a hard prerequisite:** it asks for two different models
  holding one continuous identity across a switch, shown in a transcript. This machine currently serves
  one local model, no cloud credential is present, and the second roster model is a 6 GB artifact on a
  6 GB card. That constraint has to be resolved before the gate can be attempted.

## A memory may contradict the operator's recollection, and must say why

`reportContradiction()` records the disagreement as a **receipted event, never a rewrite**: the memory
stays exactly as it was written, and the receipt carries the entry's own `sha256`, its source and its
date alongside what the operator said. A contradiction that cannot cite its entry is **refused** — you
cannot contradict what you cannot point at.

Verified 4 of 4: a contradiction cites the entry and sets `memory_rewritten: false`; an entry without
provenance is refused; an empty claim and an anonymous report are each refused by name; and no entry at
all is a hard error rather than a quiet refusal. The layer suite is unchanged at 7 of 7.

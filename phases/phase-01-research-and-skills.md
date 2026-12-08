# Phase 1 — Research and skills

**Status: WRITTEN. Two named open issues remain; see below.**

## Purpose

Answer every research question with a source, and give every gap a skill, so that no phase starts
building on a guess.

## Entry gate

Phase 0's folder exists. Met.

## What was produced

- **15 research notes**, `research/q01`–`q15`, each stating what to do, why, what not to do, open
  issues, dependencies and a threat matrix. Every source carries a provenance label:
  `OPENED`, `PRIOR-OPENED`, `SEARCH-SNIPPET` or `LOCAL`.
- **20 skills** in `skills/`: one per gap in the ide-landscape register (G1–G14) plus six platform
  skills the engine and Harness Sync phases call. The mapping table is in `skills/README.md`.
- **`evidence/LOCAL_EVIDENCE.md`** — the measured facts about this machine, each with its path.

## The three questions the plan asked that are now answered differently

1. **Q6 assumed CUDA.** The certified build ships Vulkan and no CUDA backend. The own runtime's
   CUDA backend was built and qualified on this card a month earlier. Both facts are in `q06`.
2. **Q1 assumed no placement planner exists.** Two do — `gguf::plan_placement` in r7 and the
   admission envelope in P4. The work is to unify them.
3. **Q9 assumed the accelerator was merely invisible to the environment key.** It is — but a Vulkan
   run has no representation at all, so the engine that is serving today cannot be described by the
   dossier.

## Exit gate

**Every research question answered with a source, and every gap has a skill.** Met, with two named
open issues that are open **by design**, not by omission:

- **Q7** — the i-quant question is deliberately unresolved because two sources contradict each
  other and neither is a measurement on this box. The note says to measure it.
- **Q10** — the existing batteries measure letters rather than real tool calls, and no battery can
  measure placement while the producer pins CPU. Both are recorded as work for Phase 4.

## What not to do

- Do not treat a `SEARCH-SNIPPET` source as evidence of a page's content.
- Do not promote a research note's recommendation into a decision without the owner's word where the
  note says the choice is his.
- Do not let a skill become a place to hide an unresolved question. Open issues stay in the note.

## Risks

- The notes will age. Q13's terms have already changed once; the note says to re-check at Phase 7.

## Skills used

`claim-and-evidence-discipline`

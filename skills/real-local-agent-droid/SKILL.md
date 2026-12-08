---
name: real-local-agent-droid
description: Build the Droid as a real agent with real inputs, sourced findings, approval-routed actions, provenance and explicit failure states - never as decoration. Use when designing or building any ambient or local agent surface.
---

# The Droid is a real agent

Covers gap **G10** (local agent surface, severity high). Phase 5.

## What to do

1. **Real inputs** — a named context projection, never a scripted animation.
2. **Findings that reference their source.**
3. **Actions routed through the approval matrix** like any other action.
4. **Provenance** — which receipt, which evidence hash.
5. **Explicit failure states**: no finding, blocked, refused, failed, stale.
6. **State-driven animation.** Animation is a projection of state, never the source of state.
7. **The variant persists across reload**, and the variant is the operator's choice, not a surprise.
8. **Proof by a real loop**: create, observe, correct, save, reload, reuse — **plus a clean negative
   control** where nothing is wrong and the Droid must say so.

## Why

The operator named a local agent and rejected a decorative one. A decorative Droid is exactly a
glyph in an empty band. Acceptance is the loop's evidence, not the animation: a Droid that looks
alive but cannot cite a receipt is decorative, and the gate must fail it.

## What not to do

- Do not accept the animation as proof.
- Do not ship without the negative control. A gate that cannot fail is not a gate.
- Do not let the Droid act outside the approval matrix.
- Do not let the variant change on its own.

## Issues

- The negative control is the part most likely to be skipped, and it is the part that makes the
  gate meaningful.
- "Stale" needs a definition: a finding whose evidence has expired is stale, not wrong.

## Dependencies

`own-computer-context-contract`, the approval matrix (Phase 5).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| the Droid is decorative | the operator is misled by a lively animation | the gate is the loop's evidence; no receipt, no pass |
| the negative control is omitted | the Droid always finds something | a clean run where it must say nothing is wrong |
| the Droid acts outside the matrix | an ambient agent gains undeclared authority | every action is routed and receipted |
| a finding has no source | a confident assertion with no provenance | findings reference their source, always |
| the variant changes silently | the operator's choice is overwritten | the variant persists and is the operator's |

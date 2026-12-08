# Phase 5 — Harness core

**Status: PLANNED. Not authorised to build.**

## Purpose

The harness is the product; the surfaces are views onto it. This phase builds the six registries,
the mission loop, the context contract, the approval matrix, the evidence format, replay and the
learning loop.

## Entry gate

Phase 4's dossier read path exists, because the model registry must be **measured** before the
harness routes anything. A harness with a hypothesis table is the thing this project is replacing.

## Work items

1. **Six registries**: model, context sources, tools, policy, mission, evidence. The rule that makes
   the sovereign claim auditable rather than rhetorical: **no plugin may reach the network or the
   filesystem except through a registry entry.**
2. **Mission loop**: goal → round → step → tool call → observation → step state. A round is the unit
   of resumability and budget; a step is the unit of evidence.
3. **The context contract** — the owner's central idea and the hardest thing in the landscape to
   copy. A source declares its capability, exact scope, read/observe/write class, grant and an
   observability record. The model receives a projection of the declared scope and nothing else, and
   the operator can read exactly what the model saw. Gap **G9, severity critical**.
4. **Approval matrix** over capability classes: read, observe, write-file, write-process, network,
   credential, model-swap, provider-change, production-restart, install. Local refusal happens
   **before** network activity. No self-approval.
5. **Raw evidence**, never summarised. A later grader must be able to re-score without re-running
   the model.
6. **Replay**: a recorded tool-call sequence replays with no model call. Gap **G8**.
7. **The write path** with checkpoints and reversibility. Gaps **G2** and **G3**, both critical.
8. **MCP tool mounting** with an honest health state. Gap **G4**.
9. **The Droid as a real agent**, not decoration. Gap **G10**.
10. **The learning loop**: versioned, auditable, reversible artefacts carrying the observation, the
    evidence hash, the scope, a confidence and a supersession chain. Nothing is learned silently.

## Exit gates

- **A mission interrupted at any step resumes from its last checkpoint with zero lost receipts.**
- The register's own gates for G2, G3 and G9: a scoped edit writes exactly one named file, passes a
  named test and emits a receipt with the file hash; restore-to-previous-content is byte-equal after
  a deliberately failed edit; a model answers a live-workspace question only from the supplied
  projection and names the source it used.
- The Droid's loop: create, observe, correct, save, reload, reuse — **plus a clean negative control**
  where nothing is wrong and the Droid must say so.

## What not to do

- Do not refactor `resident.mjs` in place as the base. It is a reference; port its proven
  behaviours as tests.
- Do not let the Droid be a glyph in an empty band. It is an agent with real inputs, findings that
  cite their source, actions routed through the approval matrix, provenance, and explicit failure
  states.
- Do not add a persona mode. One continuous identity (see `research/q12`).
- Do not propose gradient training anywhere in the learning loop. The programme mandate forbids it
  for the first-party core.
- Do not let a write path exist without a checkpoint and a receipt.

## Risks

| risk | why it matters |
|---|---|
| the write path is the hard one | every write must respect the approval matrix that already exists |
| a green gate is mistaken for acceptance | the Droid's gate is the loop's evidence, not its animation |
| the context contract is treated as a display | it is a contract; if it is a panel, G9 is still open |

## Skills used

`own-computer-context-contract`, `agent-write-path`, `reversible-writes`, `mcp-tool-mounting`,
`deterministic-replay`, `real-local-agent-droid`, `claim-and-evidence-discipline`

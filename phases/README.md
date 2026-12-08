# Phases

Every phase runs **research → skill → decision → build**, and the owner approves the start of each
one. No phase begins building while the previous phase's exit gate is unmet.

**Nothing in this repository is built.** These documents are the plan. The owner's instruction of
2026-12-07 is that every phase is planned, documented and skill-covered before any building starts,
and that building then proceeds one phase at a time on his word.

## The phase set

| # | phase | produces | exit gate in one line |
|---|---|---|---|
| 0 | [Project skeleton](phase-00-skeleton.md) | this repository | the owner has read it and agrees where it lives |
| 1 | [Research and skills](phase-01-research-and-skills.md) | 15 notes, 20 skills | every question answered with a source; every gap has a skill |
| 2 | [Engine advancement](phase-02-engine-advancement.md) | placement, prefix reuse, grammar, residency | the cutover benchmark in `decisions/D01-engine-trunk.md` |
| 3 | [Model server](phase-03-model-server.md) | always-on host, streaming, telemetry | a killed client loses no receipt |
| 4 | [Harness Sync](phase-04-harness-sync.md) | gate, ladder, read path, longitudinal evidence | an unknown model is never served silently |
| 5 | [Harness core](phase-05-harness-core.md) | registries, mission loop, contract, approvals, replay | a mission resumes with zero lost receipts |
| 6 | [Memory, identity, skills](phase-06-memory-identity-skills.md) | four layers, the journal, one persona | one identity across a model switch, in a transcript |
| 7 | [Cloud](phase-07-cloud.md) | one adapter over three providers | same evidence schema as a local turn |
| 8 | [Client](phase-08-client.md) | the approved two-tab face | rendered images compared by eye — a green gate is not acceptance |
| 9 | [Environment](phase-09-environment.md) | sandbox, terminal, egress proof | a sandboxed action provably has no outside effect |
| 10 | [Integration and record](phase-10-integration-and-record.md) | acceptance and the honest record | owner acceptance, recorded separately from passing tests |

## Reconciling two phase numberings

The design brief (`E:\pc-manager\docs\design\2026-12-02-sovereign-harness-design-brief.md`) maps
its gap register to its own phases 2–6. **This repository's numbering supersedes it.** The gaps are
the same; the phases are re-sequenced around the engine and the server, which the brief does not
cover at all.

| brief phase | gaps (ide-landscape register) | lands in this plan |
|---|---|---|
| 2 — shared harness and model registry | G1, G8, G13 | Phase 4 (registry as a dossier read path) and Phase 5 (replay); G13 also in Phase 3 |
| 3 — cloud surface | G12, G6 | Phase 7 |
| 4 — own-computer contract and write path | G2, G3, G5, G9, G14 | Phase 5 (contract, write path, reversibility) and Phase 9 (egress proof, offline completion) |
| 5 — the Droid | G10 | Phase 5, as a real agent with its own gate |
| 6 — full acceptance | G4, G7, G11 | Phase 5 (MCP mounting), Phase 3 (session resumability), Phase 10 (clean install) |

**Engine phases have no gap id.** The gap register is a landscape register about the harness and the
IDE; it says nothing about the runtime. Phases 2 and 3 are governed by the research notes
(Q1, Q2, Q3, Q6, Q7) and by `decisions/D01-engine-trunk.md` instead.

**Gap id collision, recorded.** `G11`–`G14` exist in **two** registers with different meanings.
This repository uses the **ide-landscape** register
(`docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md`), where G11
is installability. Always name the register with the id.

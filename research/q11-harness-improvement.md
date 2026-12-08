# Q11 — What are the existing harness and orchestrator worth?

**Answer: the design is the right shape and is ahead of the code. Keep the design as the
specification, keep the code as a reference and a source of tests, and rebuild the harness core
against the brief's six registries. Do not build on the existing harness files as a base.**

## What exists — LOCAL

- `E:\pc-manager\src\harness` — 19 files, 151,315 B.
- `E:\pc-manager\src\resident.mjs` — the orchestrator, 206,545 B in **one file**. The project's own
  test `tests/orchestration-recovery.test.mjs` is what establishes that `resident.mjs` is the
  orchestrator rather than a folder.
- `src/harness/model-adapters.mjs` — a static `MODEL_ROLE_TABLE` where **every row is
  `HYPOTHESIS_NOT_SCORED`**, plus `STRUCTURAL_PATCHES` whose basis is a vendor benchmark number. Its
  own comment says "only a scored run on our own instrument promotes a model into a role".
- `src/models/registry.mjs` — 20,501 B, a hand-written per-model roster (see Q15).
- `docs/design/2026-12-02-sovereign-harness-design-brief.md` — 47,027 B, self-labelled
  **"DESIGNED (research-grounded) and PARTLY BUILT"**.

## The design brief's architecture — this is the part worth keeping

1. **Six registries**: model, context sources, tools, policy, mission, evidence. "No plugin may reach
   the network or the filesystem except through a registry entry. That single rule is what makes the
   sovereign claim auditable rather than rhetorical."
2. **Mission loop**: goal → round → step → tool call → observation → step state. A round is the unit
   of resumability and budget; a step is the unit of evidence. Re-entrant: a mission interrupted at
   any step resumes from the last checkpoint with the same context budget and zero lost receipts.
3. **Context contract** — the operator's central idea and the hardest to copy. A source declares the
   capability, the exact scope, the read/observe/write class, the grant and an observability record.
   The model receives a projection of the declared scope and nothing else, and the operator can read
   exactly what the model saw.
4. **Approval matrix** over capability classes: read, observe, write-file, write-process, network,
   credential, model-swap, provider-change, production-restart, install. Local refusal happens
   **before** network activity.
5. **Evidence format** — raw, never summarised. A later grader must be able to re-score without
   re-running the model.
6. **Replay** — a recorded tool-call sequence replays with no model call.
7. **Learning loop** — versioned, auditable, reversible artefacts carrying the observation, the
   evidence hash, the scope, a confidence and a supersession chain. Nothing is learned silently. No
   gradient training is proposed anywhere in this programme.

## The gap register — read this session

`docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md`, G1–G14, with
severity and measurable acceptance for each. The brief maps them to phases 2–6:

| phase | gaps | gate |
|---|---|---|
| 2 — shared harness and model registry | G1, G8, G13 | one scored run per model per role on one instrument, raw evidence retained |
| 3 — cloud surface | G12, G6 | a cloud turn emits the same evidence schema as a local turn, in the same UI |
| 4 — own-computer contract and write path | G2, G3, G5, G9, G14 | a scoped edit writes exactly one named file, passes a named test, emits a receipt with the file hash; a full mission under network capture shows zero external connections |
| 5 — the Droid | G10 | create, observe, correct, save, reload, reuse, with a clean negative control |
| 6 — full acceptance | G4, G7, G11 | clean-install run with zero unexplained skips and an evidence file |

**Collision warning, from the register itself:** `G11`–`G14` in this register are **different gaps**
from `G11`–`G15` in `docs/research/2026-12-05-competitor-refresh.md`. This register's G11 is
installability; the refresh's G11 is a per-resource permission rule language. Every reference must
name the register. This repository's `skills/` uses the **ide-landscape** numbering.

## What to do

1. **Rebuild the harness core against the six registries.** The registries are the architecture; the
   existing files are an implementation that predates the dossier.
2. **Port the orchestrator's proven behaviours as tests, not as code.** Restart survival and
   recovery are the valuable part of a 206 KB single file; the file itself is not a base.
3. **Replace the static role table with the dossier read path** (Q8). Keep the table as the fallback
   for capabilities that are not measured — never as a promotion.
4. **Build the context contract first.** The register says it is the hardest to copy and the most
   honest expression of the sovereign claim, and G9 marks it **critical**.
5. **Keep `registry.mjs` and reconcile it** — do not delete it (Q15).

## What not to do

- Do not treat the brief as a build. It says "PARTLY BUILT" and names its own unbuilt phases.
- Do not split `resident.mjs` by refactoring it in place. It is a reference now; the rebuild is
  cleaner and the tests come with it.
- Do not promote a model from `STRUCTURAL_PATCHES`. Those cite vendor benchmarks, which justify a
  hypothesis and never a promotion.

## Open issues

- The brief's section 9 non-goal "No paid or subscription service" and decision 2's "it costs no
  credits" **contradict the owner's 2026-12-07 withdrawal of the credits rule**. Recorded, not edited —
  `E:\pc-manager` is not being modified by this project.
- The register is valid as of 2026-12-02 and says so itself.

## Dependencies

Q8 (the wire), Q15 (vocabulary), Phases 4, 5, 6.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| the brief is mistaken for a working system | plans assume capabilities that do not exist | every phase document states its entry gate as a measurement |
| a vendor benchmark is treated as a promotion | a model is trusted without our own evidence | only a scored run on our own instrument promotes |
| a stale constraint in the old brief is inherited | the platform refuses a capability the owner wants | the credits withdrawal is recorded in `decisions/DECISION_LOG.md` |
| a 206 KB orchestrator is extended rather than rebuilt | the harness core never gets its registries | rebuild against the registries; port behaviours as tests |
| gap ids are mixed between the two registers | work is planned against the wrong gap | always name the register with the id |

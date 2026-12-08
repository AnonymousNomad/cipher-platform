# Q15 — Mapping the roster labels onto the dossier's truthful states

**Answer: every label becomes a dossier state **plus** the original string preserved verbatim. No
label is dropped, because several of them carry facts the dossier has no field for — including
rejections, which are evidence.**

## The two vocabularies

**Dossier states** (`eligible_roles`, `crates/covert-dossier`):
`UNQUALIFIED` / `ACCEPTED` / `VERIFIED` / `EXPIRED`.

**Roster labels** observed in `E:\pc-manager\src\models\registry.mjs`:
`PRESENT_UNVERIFIED` (the default), `R7_CERTIFIED`, `R7_TEXT_CERTIFIED`,
`MODEL_LEVEL_HISTORICAL_ENGINE`, `NOT_CERTIFIED`, `HISTORICAL_QUALIFIED`,
`HISTORICAL_RUNTIME_LIFECYCLE_ONLY`, `PHASE_A_REAL_BLOCK_ONLY`,
`CANDIDATE_EXECUTED_NOT_FULLY_QUALIFIED`, `NOT_TESTED`, `ROLE_FIT_REJECTED`,
`ARTIFACT_OBSERVED_ONLY`, `UPSTREAM_PINNED_LOCAL_ABSENT`, and one **compound** label:
`V1_PASS; V2_PARTIAL; V3_FAIL; V4_FAIL; V5_PASS; NEGATIVE_MATRIX_5_OF_5`.

## The mapping

| roster label | dossier state | what must be preserved with it |
|---|---|---|
| `R7_CERTIFIED` | `ACCEPTED` | the runtime scope (`covert-engine-r7`) and the certification receipt |
| `R7_TEXT_CERTIFIED` | `ACCEPTED`, **scoped** | text only — the omni model's mmproj attachment is unimplemented |
| `HISTORICAL_QUALIFIED` | `EXPIRED` or `UNQUALIFIED` | it qualified a **different artifact or runtime**; it must never silently become accepted |
| `HISTORICAL_RUNTIME_LIFECYCLE_ONLY` | `UNQUALIFIED` | lifecycle evidence only; role fit was never measured |
| `MODEL_LEVEL_HISTORICAL_ENGINE` | `UNQUALIFIED` | qualified at model level on an engine that is not the current one |
| `PRESENT_UNVERIFIED`, `ARTIFACT_OBSERVED_ONLY` | `UNQUALIFIED` | the artifact is known; behaviour is **not measured** |
| `NOT_TESTED`, `UPSTREAM_PINNED_LOCAL_ABSENT` | `UNQUALIFIED` | **"not measured" is its own state — never a zero** |
| `NOT_CERTIFIED` | `UNQUALIFIED` | a negative result; keep the reason |
| `ROLE_FIT_REJECTED` | `UNQUALIFIED` | a **measured rejection** (e.g. 2/13, 9/22). This is evidence, not an absence |
| `CANDIDATE_EXECUTED_NOT_FULLY_QUALIFIED` | `UNQUALIFIED` | it ran; the gate set was not completed |
| `PHASE_A_REAL_BLOCK_ONLY` | `UNQUALIFIED` | a real tensor execution on an isolated research branch; serving is not implemented |
| the compound internvl label | `UNQUALIFIED` | **preserve the per-battery results verbatim** — six separate outcomes in one string |

## What else the roster carries that the dossier has no field for

- `runtime_scope` — free text such as "R7 load/inference qualified; unsafe as agent brain", or
  "certified first-inference CPU engine; current C copy hash mismatch". These are real, specific
  facts. Some of them are **warnings**.
- `worker` — attribution, sometimes explicit ("DeepSeek", "GLM / ZCode"), sometimes
  "receipt worker field absent".
- `evidence_refs` — paths to the receipts. Several point at `E:\covert-engine-north-mini-code`,
  which exists.
- `recorded_sha256_prefix` where the full hash was not captured, and `bytes`/`sha256` left
  `null` where the artifact was never observed.
- `projector_file` and `projector_sha256` for multimodal models — a second artifact with its own
  identity.
- `legacy_aliases`.

## What to do

1. **Migrate, do not delete.** Every row becomes a dossier entry plus a preserved original label,
   plus the preserved `runtime_scope`, `worker` and `evidence_refs`.
2. **Add a "not measured" state that is not zero**, and make the client show it. This is the owner's
   own rule and it is already in the plan's acceptance criteria.
3. **Preserve rejections.** `ROLE_FIT_REJECTED` with its score is more valuable than an absence.
4. **Split the compound label** into per-battery results, and keep the original string.
5. **Re-probe anything whose state is `EXPIRED`** rather than resurrecting it. A historical
   qualification on a different artifact is a different qualification input (Q9).

## What not to do

- Do not map `HISTORICAL_QUALIFIED` to `ACCEPTED`. It describes a different artifact or runtime,
  and promoting it would be a false receipt.
- Do not drop a label because it has no dossier equivalent. That is the exact case where the label
  is carrying information.
- Do not treat a null `sha256` as an empty hash. It means "not observed".
- Do not let a rejection decay into "not measured" over time. It was measured.

## Open issues

- The dossier's `env_key` cannot describe a Vulkan run (Q9), so the `R7_CERTIFIED` rows cannot be
  represented in the dossier **at all** until the identity model is extended. This blocks the
  migration of the most important rows first.
- Several `evidence_refs` point into trees that were deleted or moved in the 2026-12-07 cut; those
  references need checking before they are trusted.

## Dependencies

Q8 (identity model), Q9 (environment key), Phase 4.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a historical qualification is promoted | a model is trusted on evidence from a different artifact | map to EXPIRED/UNQUALIFIED with the reason preserved |
| a label with no equivalent is dropped | real information is destroyed during migration | every label is preserved verbatim alongside the state |
| a rejection decays into an absence | a measured negative disappears | rejections are first-class and never decay |
| a null hash is read as an empty hash | an unobserved artifact looks verified | null means "not observed", and the UI says so |
| a warning in `runtime_scope` is lost | "unsafe as agent brain" stops being visible | preserve the free text and surface it |

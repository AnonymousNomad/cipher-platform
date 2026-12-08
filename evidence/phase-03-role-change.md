# Phase 3 — a role stops being a hypothesis

**Date:** 2026-12-08 · **Status: VERIFIED at role level** ·
**Code:** `E:\pc-manager\tests\fixtures\qualification.mjs`, `E:\pc-manager\tests\dossier-qualification.test.mjs`

The exit gate's third condition is that **the adapter's behaviour demonstrably changes when the dossier
changes**. Until this step that was proven only at revision level — a different `env_key` and revision
id. A role is what the harness actually serves, so the proof needed a role.

## How a real qualification was produced

Nothing here forges a digest. The fixture drives the substrate's own chain end to end:

1. `build --accept` — the artifact revision the qualification attaches to.
2. `battery init` — the battery manifest, built by the substrate.
3. a bundle written with a **placeholder** stamp.
4. `qualification stamp` — the substrate computes the battery and result digests and fills the stamp.
5. `qualification ingest --accept` — full validation, then acceptance.

The substrate refused nothing, which means every binding held: the battery triple matched the manifest,
the aggregate recomputed from the per-case results, both evidence references verified against real file
digests, and the stamp was bound to this exact artifact, environment, battery and result.

The fixture declares an **external** scorer identity with 64-hex digests. The in-repo scorer's digests
are compiled in, and a fixture has no claim to them — declaring them would have been a forged identity.

## What the two stores show

| | plain store | qualified store |
|---|---|---|
| `role_qualification_count` | 0 | 1 |
| eligible roles for `resident` | absent | present |
| what the adapter serves | static rows, every one `HYPOTHESIS_NOT_SCORED` | `source: 'dossier'`, the measured role |

**2 of 2 pass.** With nothing measured at all, every row still carries `HYPOTHESIS_NOT_SCORED` — a
hypothesis is never promoted by being the only thing available.

## Where the exit gate stands

| condition | state |
|---|---|
| a tampered dossier is refused | **MET** — proven against the real substrate, with no fallback past the refusal |
| the adapter's behaviour changes when the dossier changes | **MET at role level** — a hypothesis becomes a measured role |
| an unknown model is never served silently | **DECIDED, NOT WIRED** — the gate refuses an unknown model, but nothing in the product routes through it yet |

The last row is the honest gap. The role table is currently **display only**: nothing in the product
makes a routing decision from it, so there is no serving path for the gate to stand in. Until a routing
decision exists and consults `roleAssignments` and `decideOnboarding`, the gate is proven and unused.

## Still open in this phase

- a surface that lets the operator grant a probe permission — the store records decisions, nothing makes
  them;
- the probe itself — the ladder decides, nothing runs;
- L3 longitudinal evidence;
- the producer still does not state its runtime, and the CPU pins are untouched.

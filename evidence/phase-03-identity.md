# Phase 3 — the identity model can now describe the run that actually happened

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED in the dossier crate; exit gate NOT met** ·
**Code:** `E:\covert-engine\crates\covert-dossier` · **Evidence:** `crates/covert-dossier/tests/d4_identity.rs`

**Phase 3's entry gate:** "The dossier's environment key must be able to express the run that actually
happened." Before this step it could not: `env_key` was a hash over six components, `backend_policy` has
no Vulkan value, and the host fingerprint reported `accelerator: null`. The engine that is serving
therefore had no dossier representation at all.

## What changed

**1. A bounded accelerator identity in the host fingerprint** (`host.rs`). `accelerator` is now either
`null` — **not observed**, exactly as before — or a sorted array of `{vendor, model, vram_class_gib}`.
No serials, no GUIDs, no PCI ids, no paths, and deliberately **no driver version**, because a driver bump
would re-key every qualification on the box.

On this machine the probe reads `NVIDIA GeForce GTX 1060, 6144` and the fingerprint now carries
`[{"vendor":"NVIDIA","model":"NVIDIA GeForce GTX 1060","vram_class_gib":8}]` — 6 GiB lands in class 8,
the same power-of-two rule the RAM class already uses.

**2. A runtime-kind term in the environment key** (`ids.rs`). New
`env_key_with_runtime(..., runtime, ...)` hashes a seventh component,
`{kind, backend, placement}`, built by `runtime_term()`. A field the caller cannot state stays
**null — not observed — and is never guessed**. `builder.rs` and `ledger.rs` now read the term from the
engine report itself.

**The six-argument `env_key` was kept, and it is not the same key as before.** It now hashes an
explicit null runtime, so every key it computes differs from the pre-extension key. That is the intended
re-key, not an accident.

## The consequence that must not be silent

**Every previously computed `env_key` changes.** A qualification earned under the old key is a
different qualification input: it must be **re-probed, never migrated**. The skill governing this work
states that a re-key is a permission event and must be surfaced to the operator. This is that surface.

## Verified

`cargo test -p covert-dossier` — **49 tests, 0 failures**, two consecutive clean runs, exit 0. Five of
them are new (`tests/d4_identity.rs`):

| test | what it pins |
|---|---|
| `a_stated_runtime_changes_the_key` | kind, backend and placement each change the key |
| `an_unobserved_runtime_never_equals_a_described_one` | a run that did not state its runtime can never inherit a described run's key |
| `the_runtime_term_records_absence_as_null` | an unstated field stays null, never a guess |
| `the_accelerator_is_part_of_identity` | two different cards cannot share an environment key |
| `the_accelerator_probe_is_null_or_well_formed` | null is a legal answer; an observed entry carries no serial and no driver version |

## Two defects found and fixed while building this

1. **The probe queried a field this driver rejects.** `nvidia-smi` answered
   `Field "vendor_name" is not a valid field to query` (exit 2), so the first version observed nothing.
   The query is now `name,memory.total` and the vendor is stated as NVIDIA — `nvidia-smi` only ever
   reports NVIDIA devices, so that is a fact, not an inference from a model string.
2. **A live probe inside an identity function is a determinism hazard.** If `nvidia-smi` failed on the
   second call of a build, one run would produce two different environment keys. The observation is now
   taken **once per process** (`OnceLock`). The residual is deliberate and documented: a probe that
   fails at build time yields "not observed", which is a different key — so the re-key must surface as a
   re-probe, never be swallowed.

## One unexplained failure, recorded as it happened

One full-suite run reported **`d1_contracts`: 10 passed, 1 failed**. It was run in `--quiet` mode, so
the failing test was never identified. Three later full runs — one before the cache change and two after
— passed 49 of 49. **NOT ESTABLISHED** whether it was related to this change; the live-probe
nondeterminism above is a plausible cause and has been removed within a process, but that is a
hypothesis, not a finding.

## What this step does NOT do

- **The producer still does not state its runtime.** `crates/covert-engine/src/bin/covert-harness.rs`
  calls the six-argument `env_key`, so its qualifications carry a **null** runtime term — honest, and
  visibly distinct from a described run, but not yet described.
- **The CPU pins are untouched.** `covert-harness.rs:67` and `:310` and `covert-daemon/src/state.rs:204`
  still hard-code `DeviceKind::Cpu`, so no probe can measure GPU behaviour yet.
- **The harness read path is not built.** The JS harness still serves its static `MODEL_ROLE_TABLE`
  where every row is `HYPOTHESIS_NOT_SCORED`.

## Governance and state

Worker Mesh `assignment.check(project=covert-engine, mode=mutate)` returned **ALLOWED**,
`ACTIVE_ASSIGNMENT_MATCH`. A `HEAVY_CPU` lease was taken for the build and **released**. The repo's own
instructions were read first; the assignment forbids commits without the operator's word, so **nothing is
committed** — the change sits in the working tree beside another lane's dirty files, which were left
untouched. Volume E: reports Healthy with 93.2 GB free; the repo's notes record a persistent bad sector
on that disk, so no bulk operation was run.

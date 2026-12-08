# Phase 3 — the dossier read path, and the refusal that cannot be routed around

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED against the real substrate; exit gate NOT met** ·
**Code:** `E:\pc-manager\src\harness\dossier.mjs`, `E:\pc-manager\tests\dossier-read-path.test.mjs`

## The design decision

The substrate owns verification: it recomputes the revision id from the canonical payload, checks the
parent chain and the acceptance receipt, and refuses on any mismatch. **The harness does not
re-implement that in JavaScript.** A second implementation of the one rule that decides whether evidence
may be trusted is a second place for it to drift, and a false green there would be the worst possible
failure. The read path asks the substrate and treats any failure as a refusal.

Three answers, and only three:

| answer | meaning | what the caller may do |
|---|---|---|
| `NOT_MEASURED` | no substrate, no store, or no accepted revision | may fall back to a hypothesis, and must label it one |
| `REFUSED` | the substrate refused the store | **may not fall back** — a tampered dossier is not a missing dossier |
| `MEASURED` | the substrate verified the current revision and answered | serve the dossier's answer |

## Verified against the real substrate

**5 of 5 pass** (`dossier-read-path.test.mjs`), driving the substrate's own CLI. The suite **fails rather
than skips** when the binary is absent — a skipped read-path test would be a false green.

| test | what it proves |
|---|---|
| no substrate → `NOT_MEASURED` | the static table is served, and **every row still carries `HYPOTHESIS_NOT_SCORED`** — an unmeasured role is never promoted by being the only thing available |
| empty store → `NOT_MEASURED` | absence is not a refusal |
| accepted revision → `MEASURED` | the identity is the dossier's own: 64-hex `artifact_profile_id` and `env_key`, receipt authority preserved |
| tampered payload → `REFUSED` | changing `env_key` inside the accepted revision makes the recomputed id disagree, and `roleAssignments` serves **nothing** — no fallback past a refusal |
| two dossiers → different answers | a different engine revision is a different environment, and both the `env_key` and the revision id change |

**The harness contract suite is unchanged: 174 tests, 174 pass, 0 fail**, across the same 17 files.

## What this step does NOT do

- **Nothing on this machine is measured.** A search of the whole engine tree for a dossier store
  returns **no `current.json` anywhere**, so no qualification has ever been accepted here. The read path
  therefore answers `NOT_MEASURED` for every model today — which is the correct answer, and exactly what
  "an unmeasured model is never served silently" requires.
- **The fixture is a fixture.** The test store is built by the CLI from a synthetic engine report. It
  proves the read path and the refusal; it is not a qualification of any real model.
- **No role qualification has been ingested.** The tests prove that a *revision* is read and verified and
  that a tampered one is refused; they do not yet show a role moving from UNQUALIFIED to eligible.
- **The onboarding gate and the probe ladder are not built.** Nothing yet detects an unknown model and
  asks permission to probe.
- **The producer still does not state its runtime**, and **the CPU pins are untouched**.

## Governance

`pc-manager` is an ACTIVE assignment of this worker. The read path and its test are **uncommitted**, as
are the phase-2 product changes and the Rust identity work in `E:\covert-engine` — the engine
assignment requires the operator's word for a commit. Nothing is running; no store was left behind
outside the test's own temp directories, which it removes.

# Phase 3 — the role surface now reads the dossier

**Date:** 2026-12-08 · **Status: WIRED and VERIFIED on the one surface that consumes roles** ·
**Code:** `src/cloud/projection.mjs`, `src/cloud/routes.mjs`, `src/harness/dossier.mjs`,
`tests/cloud-dossier-roles.test.mjs`

## What was wired

`projectCloudState` gained two optional inputs, `roles` and `roleSource`, and reports
`role_source` beside them. A new `projectCloudStateWithDossier` resolves the roles through
`roleAssignments` and passes them in; the `cloud-state` route now calls it, with the dossier located
from `CIPHER_DOSSIER_BIN` / `CIPHER_DOSSIER_STORE` and an optional `CIPHER_DOSSIER_TASK_CLASS`.

A role question may now be asked with only a task class: the query then runs against the identity the
**verified** revision already carries, so it can never be asked about an artifact the dossier does not
describe.

## Verified — 3 of 3

| situation | what the surface shows |
|---|---|
| no dossier configured | unchanged: `role_source: static-hypothesis`, every row `HYPOTHESIS_NOT_SCORED`, `dossier.status: NOT_MEASURED` |
| a refused dossier | `role_source: refused` and **the role list is empty** — a refusal is not served around |
| a qualified dossier with a task class | `role_source: dossier`, and the measured role replaces its hypothesis |

## A pre-existing failure in the cloud surface contract, established as not mine

`tests/cloud-surface-contract.test.mjs` fails **7 of 9**, every one an `ENOENT` on
`src/ui/desktop/cloud.html`, `index.html`, `cloud.js` or `design-cloud-ui.css`.

**`git ls-tree -r HEAD -- src/ui/desktop` returns zero files**, and the directory is absent from the
working tree. The baseline commit `556ca38` ("remove the UI face and desktop shell, rebuild from
scratch") removed them. Those failures pre-date this work and belong to **phase 7, the client face**,
which does not exist yet. They are recorded here, not fixed here.

`cloud-operator-routes` is **10 of 10** and calls the projection directly.

## A mistake of mine, and its repair

While adding the wrapper I used a whole-file write where an edit was required, which **overwrote**
`src/cloud/projection.mjs` with 26 lines. The file had been clean before my session touched it, so
`git checkout -- src/cloud/projection.mjs` restored the committed version and lost only my own three
edits. Those were redone with `edit`, the wrapper appended the same way, and the result verified:
**183 lines**, both modules parse, and the suites above pass.

## What this wiring does NOT do

The surface is a **display**. The resident's model choice does not consult the gate, so "an unknown
model is never served silently" is now visible on the face — rows carry their status and a refusal
empties them — but there is still no routing decision for the gate to stand in. That remains the phase's
blocker.

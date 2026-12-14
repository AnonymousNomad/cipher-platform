# The production own computer wiring - what was measured, 2026-12-05

Companion to `docs/design/2026-12-05-operator-approval-surface.md` (section 11) and
`docs/plan/2026-12-05-finish-line.md`.

## What was wrong when this build started

The approval surface was complete and the write path was still unreachable. An approved `file_write`
answered `FILE_WRITE_NO_BUS`, because no production service bound an own computer - the second of
the two independent reasons recorded in section 9.3 of the design. A mission's context carried only
the session.

Two measurements changed the plan before any code was written.

1. **`projectRoots()` is not a scope.** The earlier plan was to declare the registry's roots as the
   harness scope. MEASURED on this machine: 31 roots, every one a discovery-scan entry
   (`cipher-project-registry/1`, generated 2026-10-28, `status: DISCOVERED_UNASSIGNED`), owned by six
   different workers, with an arbitrary first root (`E:\NomadicCreedGodotRPG`). The decision was
   revised to ONE operator-configured project (D14).
2. **The cloud seam cannot carry an own computer.** `src/harness/service.mjs` refuses any mission
   whose execution is not local once one is bound (`OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION`), so
   binding one to `cloudService` would have refused every cloud mission. The wiring is local-only
   (D16) and the cloud seam is unchanged.

## What this build added

- `src/harness/production-own-computer.mjs` (new, 3,152 bytes): the factory that builds the own
  computer from `CIPHER_HARNESS_PROJECT` - the real workstation bus (`invoke`,
  `invokeOperatorApproved`), one root, one repo, `paths: []`, `namedFiles: []`, and a checkpoint root
  under Cipher home state. Unset, blank, relative or inside the operator exclusion means no own
  computer at all (D15).
- `src/harness/local-routes.mjs` (5,900 bytes): `localRouteInternals.createOwnComputer` and
  `ownComputer: localRouteInternals.createOwnComputer()` on `localService` only.
- `src/harness/write-path.mjs` (8,489 bytes): a gate refusal on the before-hash no longer reports
  `TARGET_NOT_FOUND`.

## The defect the red laws exposed

A refusal could reach the operator as a missing file. The write path's before-hash refusal answered
`TARGET_NOT_FOUND` even when the bus had refused the call, so an approved write into a project
another worker owns would have told the operator the target was absent when the truth was that the
Assignment gate refused it. L15 measures the refusal code; the path now answers the gate's own code
with `gate` on the receipt, and `TARGET_NOT_FOUND` is left to mean what it says.

## The numbers

| contract | before | after |
|---|---|---|
| `harness-own-computer-production-wiring` | did not exist | RED 16 tests / 1 pass / 15 fail, exit 1 -> GREEN 16 / 16, exit 0 |
| full suite at concurrency 2 | 1421 tests / 1416 pass / 0 fail / 5 skipped, exit 0 | 1437 tests / 1432 pass / 0 fail / 5 skipped, exit 0, 0 failing lines |

On the RED run the only green law was L12, the cloud guard, which the contract labels a GUARD
because it asserts behaviour that must NOT change. The suite grew by exactly the 16 new laws
(1421 -> 1437), so the full run includes the new contract.

Neighbours measured green on the built tree, all exit 0: `tests/harness-*.test.mjs` 167 / 167;
`tests/phase4-*.test.mjs` 16 / 16; `tests/pending*.test.mjs` 17 / 17;
`tests/constellation-*.test.mjs` 11 / 11.

## What the suite measured

The full run was a background task from 2026-12-05T20:34:42.459Z to 2026-12-05T20:39:31.284Z
(288.8 s of task wall clock). All four files below were last modified BEFORE that run started, and
the newest file under `src/` and `tests/` is older than the run, so the numbers above describe this
tree and no later edit.

| file | bytes | sha256 |
|---|---|---|
| `src/harness/production-own-computer.mjs` | 3,152 | `35edf50d0eca50398ea09af7158412ac3862c957761ac26857ac22e20fab83dd` |
| `src/harness/local-routes.mjs` | 5,900 | `c1a4085199fe72a4b7d2c2c609353c1d54a42c8653b5fbf7a0a3febaf642dfd7` |
| `src/harness/write-path.mjs` | 8,489 | `541b6eb3e2acf56297475130d553c9e5b9cd4018aa3d628ff69a5bcd6a3b3b7d` |
| `tests/harness-own-computer-production-wiring.test.mjs` | 18,303 | `748510e7f497d1d1558b450f554f7c43539d2f6161a3c46eb535bb1b744ca590` |

## What is not true

- **The installed product's actor cannot write the operator's project today.** MEASURED: the
  production daemon declares `CIPHER_PRODUCTION=1`, so `actorWorker()` is `cipher`, and the live Mesh
  ledger holds `pc-manager` ACTIVE under `minimax` (`cipher` owns only `black-vector`). A production
  approved write into `E:\pc-manager` is refused `PROJECT_NOT_ASSIGNED` until the actor/assignment
  question is decided. The Mesh forbids two ACTIVE owners (`ASSIGNMENT_CONFLICT`) and the ledger was
  not touched.
- The cloud tier has no own computer and no write bus; a cloud mission's approved write answers
  `FILE_WRITE_NO_BUS` by name. Widening that is an operator decision.
- The seam is process-wide and single-project: the scope is frozen when `localService` is built at
  module import, so there is no per-mission project selection. Ownership is still checked live per
  call.
- The own computer names no file contents (`paths: []`, `namedFiles: []`).
- Whether `git_diff` is bounded was NOT verified.
- No commit was made, nothing was installed, no model was called, no network egress, no credit spent,
  no key read.

# The approval surface build - what was measured, 2026-12-05

Companion to `docs/design/2026-12-05-operator-approval-surface.md` (section 10) and
`docs/plan/2026-12-05-finish-line.md`.

## What was wrong when this build started

Five contracts were red and undiagnosed. They were not five defects.

1. **One syntax error, four files.** `src/harness/write-path.mjs` carried a stray `)` left by an
   earlier patch - `Unexpected token ')'`, located with `node --check` at line 88. Every contract that
   imports the write path, directly or through the binding or the seam, failed to load. One token
   repaired it.
2. **Two laws measured the wrong thing.** The seam contract's L9 and L12 asserted
   `bus.calls.length === 0` on a bus the mission's own machine-context observation had already used
   (measured: `fs_read`, `git_status`, `git_diff`, `process_inspect`, `device_state`,
   `workstation_hardware`, twice, all during the mission). The refusals were correct - the denied
   execute added zero calls, 12 before and 12 after. The laws now measure the delta the execute path
   adds, plus a new assertion that no write ever reached the bus.

## What this build added

- the seam opens ONE pending record per ASK, deduped per run + tool + argument hash;
- `POST /api/harness/pending/execute` runs the seam that owns the mission and answers `executed_by`;
- the constellation panel sends a seam record to that route and a workstation record to
  `/api/pending/execute`;
- `pending` is bound on the local and cloud seams, and deliberately NOT on the delegation adapter's
  per-task service;
- `projectPending` withholds a second copy of the arguments that was reaching the browser.

## The two defects the red laws exposed

1. **A write could run behind no mission.** `approvalInvoke` passed a `null` mission context into
   `internalInvoke`, which refused only two tools, so an approved record naming a mission the seam
   never ran executed the write. L16 expected `false` and got `true`. Now `MISSION_CONTEXT_UNAVAILABLE`,
   and the record names the tier so the route runs the owning seam.
2. **A second copy of the arguments reached the browser.** Measured at `.pending.result.call.args.text`
   on the real route. `projectPending` withheld only the top-level `args`, while the kernel's evidence
   row keeps the arguments of the call it ran and the bridge records that whole result. Now withheld,
   with `call_args_withheld`.

## The numbers

| contract | before | after |
|---|---|---|
| `harness-pending-execute-contract` | 1 test, 0 pass (the file would not load) | 16 / 16 |
| `harness-write-binding-contract` | 12 tests, 1 pass | 12 / 12 |
| `harness-own-computer-binding` | the file would not load | 4 / 4 |
| `phase4-own-computer-contract` | 16 tests, 10 pass | 16 / 16 |
| `pending-projection-contract` | 8 / 8 | 9 / 9 |
| `harness-pending-execute-route-contract` | did not exist | 12 / 12 |
| `constellation-pending-approval-contract` | 6 / 6 | 10 / 10 |

## What is not true

No production service binds an own computer, so an approved `file_write` still answers
`FILE_WRITE_NO_BUS`. The approval path is complete and the write path is still unreachable. No commit
was made, nothing was installed, no model was called, no network egress, no credit spent.
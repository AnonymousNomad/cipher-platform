# The local model receives the machine - what was measured, 2026-12-05

Companion to `docs/design/2026-12-05-local-model-provider.md` (section 9) and
`docs/plan/2026-12-05-finish-line.md`.

## What was wrong when this build started

The production own computer had just been wired and the write path proven - and the model could
not see the machine it had been given.

MEASURED, from the code:

1. `src/harness/kernel.mjs:177` projects the context contract on EVERY step of a mission and hands
   the whole projection to `provider.next({ projection, ... })`.
2. `src/harness/local-provider.mjs` reduced that projection with `contextSummary()`, so the prompt
   carried only `{ id, kind, granted, error }` per source.
3. No seam tool could answer instead: `context_observe` returns the same shape, and the seam
   exposes no capability that reads the machine directly.

So a local mission read this machine through the real bus - workspace, git, processes, resources -
and then told the model nothing about it. The requirement is that the model RECEIVE and USE that
context.

The rule had a reason: the machine does not travel. On the cloud path that is true and it stands.
On the local path the engine is loopback-only - a non-loopback endpoint is refused with
`LOCAL_ENGINE_NOT_LOOPBACK` - and the provider already sends tool results to that engine as user
messages, so the strip protected nothing and only blinded the model.

## The decision that was reversed

`docs/design/2026-12-05-local-model-provider.md` section 5 recorded "the machine's context payload
never travels" as an honesty property, and `tests/harness-local-provider.test.mjs` held it as a
green law. That law was written when no production service bound an own computer, so a local
mission's projection was session-only and the law cost nothing.

**D17 - the local provider hands the model a BOUNDED digest of the machine; the cloud provider
keeps the shape-only rule.** The digest is bounded because the resident context is 8192 tokens and
the tool catalogue already fills a large part of it. Nothing leaves this machine: the digest goes
to a loopback engine, and the cloud provider's own summary still never reads a payload - a GUARD
law now holds that.

## What this build added

- `src/harness/own-computer.mjs`: `OWN_COMPUTER_DIFF_CAP` (8,000 characters) and `boundDiff()`.
  MEASURED: `src/workstation/v0/git.mjs` `diff()` runs `git -C repo diff` with a 20 s timeout and
  NO byte cap and returns the whole stdout, and the kernel projects the contract on every step. A
  truncated diff reports `truncated`, `chars` and `cap`.
- `src/harness/local-provider.mjs`: `machineDigest()` - per-source readings (workspace names, counts
  and file hashes; branch, head, change counts and a clipped diff; the process rows; the resource
  readings; the session), `MACHINE_DIGEST_CAP` (6,000 characters) and `capDigest()`, which drops the
  largest reading BY NAME when the block is over budget.
- `tests/harness-local-machine-context.test.mjs`: 7 laws.
- `tests/harness-local-provider.test.mjs`: the one law the wiring made wrong is REVISED, with the
  reason recorded in the file.

## The defect the second red run exposed

The first implementation reported the length of the text it was handed. The projection bounds a
diff at 8,000 characters, so a 500,018-character diff was reported to the model as 8,000 - a
reading that under-reports what the bus returned. `clip()` now takes the length the bus actually
returned, and `truncated` is true whenever the text is not the whole diff.

## The numbers

| measurement | result |
|---|---|
| RED, before the implementation | 21 tests, 15 pass, 6 fail, exit 1 - L1, L2, L3, L4, L6 and the revised law |
| first GREEN attempt | 20 pass, 1 fail (L2) - the under-reported length above |
| GREEN | 21 / 21, exit 0 |
| `tests/harness-*.test.mjs` | 174 / 174, exit 0 |
| `tests/phase4-*.test.mjs` | 16 / 16, exit 0 |
| `tests/pending*.test.mjs` | 17 / 17, exit 0 |
| `tests/constellation-*.test.mjs` | 11 / 11, exit 0 |
| full suite at concurrency 2 | 1444 tests, 1439 pass, 0 fail, 5 skipped, exit 0, 0 failing lines |

The suite grew by exactly the 7 new laws (1437 -> 1444).

## What the suite measured

The full run was a background task that ended at 2026-12-05T20:56:15.744Z.
All four files below were last modified before that run started.

| file | bytes | sha256 |
|---|---|---|
| `src\harness\own-computer.mjs` | 12514 | `0e2aae825fb237e2dcf89fc0ed036b3a16c299d2cb0f029edf705e3fa7e86d89` |
| `src\harness\local-provider.mjs` | 17851 | `2ee52484aca72a3a097e60cc95b77f5e809db42f02621e4716d926ac102ea2a3` |
| `tests\harness-local-machine-context.test.mjs` | 10880 | `0de3359721f838b611473d98ce554dcd4d13eb798a4746390a7ff686f672b68f` |
| `tests\harness-local-provider.test.mjs` | 13956 | `1545f4ea6379d67f87046f1eed84733f5be15512aff938400ca92193e775daa4` |

## What is not true

- **The model has not RECEIVED this on a real engine.** Every law injects a stub chat and a stub
  gate. The laws prove the prompt carries the machine and that it is bounded; they do not prove a
  real model used it. That needs the certified engine with a model loaded, which is starting a
  service on his machine.
- The digest carries no file CONTENTS: names, counts, hashes and a clipped diff only. A targeted
  read is still not reachable from a seam tool.
- The kernel still projects the whole contract on EVERY step, so the machine is re-read per step.
  With the diff now bounded that cost is bounded, but it is not free, and a per-mission read-once
  would weaken the live Assignment gate - so it is recorded, not built.
- `git_diff` on the workstation bus is still unbounded for other callers; only this projection
  bounds it.
- No commit was made, nothing was installed, no model was called, no network egress, no credit
  spent, no key read.

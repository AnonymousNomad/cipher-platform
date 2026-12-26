# WS-2 item 2 — approval execution context across a process boundary (2026-12-23)

## What changed

- `src/harness/service.mjs:401-415` — `resolveApprovalContext` now resolves the
  approval execution context ONLY from the durable store keyed by `mission_id`,
  verifies the persisted context hash against the hash the pending record carries
  (`context.mission_context_sha256`), and returns `MISSION_CONTEXT_UNAVAILABLE` when
  the record has no mission id/hash or no persisted context, and
  `MISSION_CONTEXT_MISMATCH` when the hashes disagree. The in-memory `contexts`
  Map is no longer consulted for approved executions (it remains for
  `invokeForReplay`).
- `src/harness/service.mjs:341` — corrected the persistence-failure comment: an
  unpersisted context keeps its hash on the record and later refuses by name; it
  does not silently stay in-memory-only.
- `src/harness/service.mjs:931-935` — approval invoke comment updated to state the
  durable-only rule.
- `tests/ws2-approval-context-binding.test.mjs` — new, 4 boundary tests:
  - B1: approved record executed in a FRESH child process over the same durable
    store runs `file_write` exactly once and succeeds; persisted context is
    asserted minimal (`objective, acceptance, model{id,tier,execution}`) and its
    hash equals the record's.
  - B2: the same record executed again from another fresh process answers the
    item-1 at-most-once guard (`409 PENDING_ALREADY_EXECUTED`) and runs nothing.
  - B3: persisted context whose hash disagrees with the record (self-consistent
    rewrite AND content-only rewrite) is refused with `MISSION_CONTEXT_MISMATCH`
    and the capability never reaches the bus.
  - B4: (a) fresh process with a record naming a never-persisted mission ->
    `MISSION_CONTEXT_UNAVAILABLE`; (b) same process where the mission IS in the
    in-memory `contexts` Map but nothing was persisted -> `MISSION_CONTEXT_UNAVAILABLE`
    (no silent in-memory fallback).
- `tests/harness-pending-execute-contract.test.mjs:133-141` — test harness now
  binds `missionJournalDir` (a scratch dir) like production seams. Reason: approval
  execution context resolves only from the durable store; assertions unchanged.
- `tests/harness-own-computer-production-wiring.test.mjs:323-327` — L15 service now
  binds `missionJournalDir` for the same reason; assertions unchanged.

Note: the item-1 approvals slice had already landed the persistence core
(`src/harness/service.mjs:293-416, 720-738`; see
`evidence/stage1-approvals-20261223.md`). This lane removed the in-memory fallback
and added the fresh-process + no-persisted-context boundary evidence.

## Fail-before (new test file against the pre-change tree)

- `node --test --import ./tests/isolation.mjs tests/ws2-approval-context-binding.test.mjs`
  -> 4 tests, 3 pass, 1 fail (exit 1).
- Failing test: B4, at the in-memory fallback assertion
  (`execB.ok` was `true`, expected `false` — the live `contexts` Map was used with
  nothing persisted).
- B1-B3 passed before the edit because the item-1 slice already persisted the
  context. The original pre-persistence implementation's fail-before is recorded
  in `evidence/stage1-approvals-20261223.md` (4/4 fail: second generic request
  200 not 409; fresh child process 200 not 409; persisted context file absent;
  tamper test found no context file).

## Pass-after

- New boundary file: 4 tests, 4 pass, 0 fail (exit 0).
- Targeted approval/harness regression (12 files: ws2 boundary, approval-single-execution-boundary,
  approval-idempotency, approval-endpoint, harness-pending-execute-contract,
  harness-pending-execute-route-contract, harness-own-computer-production-wiring,
  harness-approval-wait-contract, harness-bound-approval-contract,
  harness-no-self-approval-contract, pending, desktop-approval-execute-contract):
  94 tests, 94 pass, 0 fail (exit 0).
- Service-importing harness regression (25 files: cloud-cache-prefix,
  cloud-computer-use-seam, cloud-mission-provider-required, cloud-provider-parity,
  cloud-rate-limit, cloud-real-mission, harness-cloud-session-release,
  harness-delegation-counterpart, harness-local-machine-context,
  harness-local-provider, harness-own-computer-binding, harness-review-capabilities,
  harness-tier-exclusion-contract, longitudinal, ws5-turn-evidence-normaliser,
  harness-kernel-contract, harness-write-binding-contract,
  harness-policy-override-honesty-contract, harness-egress-wiring-contract,
  harness-local-mission-route, computer-use-approval, route-refusal-status,
  operator-route-approval-boundary, pending-projection-contract,
  plan-approval-gate): 182 tests, 182 pass, 0 fail (exit 0).
- All runs used the isolation preload `--import ./tests/isolation.mjs` from
  `E:\pc-manager` with `E:\nodejs\node-v26.4.0-win-x64\node.exe`.

## Not verified

- A real daemon restart was NOT performed (no daemon start/stop/restart in this
  lane). Cross-process behaviour was proven with fresh child Node processes over
  the same temporary CIPHER_HOME durable store, not the live daemon.
- The full suite was not run (the parent runs it through the pre-push gate).
- Live state under `E:\CipherHome` was not read or written; tests used temporary
  homes only.
- The rebuilt context uses the fresh process's ownComputer wiring (roots/bus) and
  contract; only the minimal mission context is persisted and hash-verified.
- No credential value was read, printed or hashed; the persisted context key set
  was asserted to be the minimal three keys.

## Out-of-lane findings (one line each)

- `service.invokeForReplay` remains in-memory-only (not part of approval execution).
- A context-mismatch refusal still consumes the item-1 guard's durable claim and records the refusal on the record (shared-guard behaviour, unchanged here).
- `evidence/stage1-approvals-20261223.md` already listed item-2 persistence under the item-1 slice, so the plan's WS-2 item 2 audit description is stale relative to that commit.

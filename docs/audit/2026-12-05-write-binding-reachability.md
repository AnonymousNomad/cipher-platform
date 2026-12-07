# Is the harness write binding reachable? - measured 2026-12-05

Date: 2026-12-05. Actor: minimax.
Question: the file-write binding added today demands `approval.by`. Can any product route supply it?
Answer: NO. Measured across every call site of the seam.

## 1. Every call site of the seam's runMission

| Call site | Passes `approval`? |
|---|---|
| `src/harness/local-routes.mjs:87` | NO |
| `src/cloud/routes.mjs:178` | NO |
| `src/cloud/routes.mjs:204` | NO |
| `src/delegation/cloud-adapter.mjs:133` | NO |
| `src/harness/service.mjs:408` (the delegate subtask) | NO |

Each passes `objective`, `acceptance_criteria`, `model`, `tier`, `execution`, and `provider` and/or
`delegations`. None passes `approval`.

## 2. The pending record is a different mechanism

A search of `src/pending.mjs` for `harness|seam|file_write|createHarnessService` returns ZERO
matches. `POST /api/pending/execute` runs a capability "from the PENDING RECORD" - that is the
workstation bus, not the harness seam. The two approval mechanisms are not connected to each other.

## 3. What follows

`policyVerdict` returns `ASK` for `write-file` when no policy entry exists, and `ASK` with no
`approval.by` is refused by the kernel BEFORE `invoke`. So:

- no policy entry - the kernel refuses the call and the binding is never reached;
- an operator policy entry `write-file: ALLOW` - the kernel ALLOWS, `invoke` is reached, and the
  binding refuses `FILE_WRITE_APPROVAL_REQUIRED`;
- `approval.by` supplied - the binding runs, and NO route supplies it.

THE BINDING IS THEREFORE UNREACHABLE UNDER EVERY CONFIGURATION THE PRODUCT CAN REACH TODAY.

## 4. The contradiction this exposes

`src/harness/service.mjs` states "ONE APPROVAL MATRIX ... This file does NOT register a second
copy of it". The binding's second demand is stricter than that matrix, so an operator who
registers `write-file: ALLOW` holds a policy the product silently ignores. Nothing lies - the
refusal is typed and honest - but a control the product offers has no effect and nothing says so.

## 5. The decision taken, and what would reverse it

DECISION: the per-call approval stays REQUIRED. A standing policy entry alone must not authorise
a write to the operator's machine, and the proven write path already demands `approval.by` as its
own law. What is missing is therefore a FEATURE and not a fix: an operator approval surface for a
harness tool call, so that the kernel's ASK can be answered at all.

REVERSED BY: an operator decision that a registered `write-file: ALLOW` policy should by itself
authorise a write. That would make the binding honour the kernel's matrix instead of the write
path's law. It is a security posture change, not a bug fix, and it is not taken here.

## 6. What this does not establish

- No mission was run. This is a reading of the five call sites and of `policyVerdict`.
- Whether a real model would ever emit a `file_write` step was not measured.
- No test was run for this record.

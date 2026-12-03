# Phase 4 - the own computer and the write path (Tranche 1)

Date: 2026-12-03 14:38Z (local 08:38, -06:00). Actor: minimax.
Status: DESIGNED, then IMPLEMENTED and GATED in the same tranche. Owner acceptance: NOT_GRANTED.
Authority: Worker Mesh `assignment.check(mode=mutate)` for `E:\pc-manager` returned ALLOWED
(`ACTIVE_ASSIGNMENT_MATCH`) at 2026-12-03 14:31Z before any mutation.
Supersedes: nothing. Subordinate to `docs/design/2026-12-02-sovereign-harness-design-brief.md`
sections 2.3, 2.4, 6 and 7, and to the brief decision 1 (the scoped single-file edit with a named
test comes first, and the checkpoint mechanism is built alongside it, not after it).

## 1. What this tranche delivers

- The own-computer context contract, BOUND to the real workstation tool bus, declaring the brief
  section 2.3 minimum source set: workspace, git, process, resource, terminal, session.
- The scoped write path: exactly ONE named file, a checkpoint taken before the write, a NAMED test
  that must run after the write, a receipt carrying the file hash, and a restore that puts the
  file back.
- An egress guard that observes the harness process for the duration of a mission.
- A contract test (RED-first) and a live instrument that writes a report artifact.

Non-scope for this tranche: the CIPHER / CLOUD surface wiring of the write path, the Droid, the
offline-completion measurement on the 6GB card, an OS-level packet capture, and the Phase 4 UI.
The phase is NOT complete when this tranche closes; the tranche is the first gate of Phase 4.

## 2. The gap in the current substrate (what was inspected, not assumed)

- `src/harness/context.mjs` declares a contract with `declare/revoke/project/request`, but NOTHING
  in the product declares a source set and nothing binds the contract to the workstation bus. The
  only declaration in the product is `defaultServiceContract()` in `src/harness/service.mjs`, which
  declares one `session` source whose payload is a hardcoded conversation name.
- `ContextContract.request()` calls `project()`, and `project()` fetches EVERY granted source. A
  request for one path therefore reads every other granted source on the machine. That is the
  opposite of "the model receives a projection of the declared scope and nothing else".
- `src/harness/service.mjs` binds `file_write`, `terminal_execute`, `network_probe` and
  `credential_read` to explicit refusals (`SERVICE_FILE_WRITE_NOT_BOUND` and friends). The write
  path therefore does not exist anywhere in the product.
- The workstation bus (`src/workstation/index.mjs`) already exposes everything a read projection
  needs - `fs_read`, `fs_find`, `fs_hash`, `git_status`, `git_diff`, `git_log`, `process_inspect`,
  `device_state`, `workstation_hardware`, `workstation_env`, `terminal_execute` - and it applies the
  assignment gate, the Authority gate and the receipt ledger. The own-computer sources bind to
  THAT bus and never re-implement it.

## 3. The laws of this tranche

- L1 THE CONTRACT IS THE ONLY DOOR. A model sees context only through a declared, granted source.
- L2 A REQUEST READS ONE SOURCE. A targeted request must not fetch any other source.
- L3 AN UNDECLARED TARGET IS REFUSED WITH UNKNOWN, AND THE REFUSAL IS RECEIPTED.
- L4 REVOCATION REMOVES THE SOURCE FROM THE NEXT PROJECTION AND THE REMOVAL IS RECORDED.
- L5 THE OPERATOR CAN READ EXACTLY WHAT THE MODEL READ. The payload the model received is
  retrievable by hash, and the projection names the capability and arguments it came from.
- L6 A SOURCE THAT THE PRODUCT CANNOT ACTUALLY READ SAYS SO. The terminal source has no bus
  capability for command history or current screen; it is declared and projects an explicit
  UNAVAILABLE state with the reason. It never projects a plausible substitute.
- L7 ONE SCOPED WRITE MEANS ONE NAMED FILE. A scope with two target paths is refused.
- L8 THE CHECKPOINT COMES BEFORE THE WRITE, AND IT IS THE PRIOR BYTES.
- L9 THE NAMED TEST RUNS AFTER THE WRITE, AND ITS EXIT CODE IS IN THE RECEIPT.
- L10 A FAILED TEST DOES NOT SILENTLY REVERT. The receipt states FAILED_TEST, keeps the
  checkpoint, and restore stays an explicit, separately approved action. Auto-revert would
  destroy the evidence the operator asked to see.
- L11 THE RECEIPT CARRIES THE FILE HASH. Before and after, measured, not asserted.
- L12 ZERO EXTERNAL CONNECTIONS IS A MEASUREMENT. The egress guard observes the harness process
  for the whole mission and the report carries the attempt count.

## 4. Architecture

- NEW `src/harness/own-computer.mjs` - the source plan, the contract builder and the bus-bound
  fetchers. Each projection entry names `capability`, `args`, `payload`, `observed_at`.
- NEW `src/harness/write-path.mjs` - `createScopedWritePath({bus, roots, checkpointRoot})` with
  `scope()`, `execute()` and `restore()`. Every mutation goes through the bus, so the assignment
  gate, the Authority gate and the receipt ledger all still apply.
- NEW `src/harness/egress-guard.mjs` - `withEgressGuard(fn)`; patches `net.connect`,
  `net.createConnection`, `tls.connect`, `http.request`, `https.request`, `globalThis.fetch`,
  `dns.lookup` and `dns.promises.lookup` for the duration of the call, records every attempt and
  restores the originals afterwards.
- EDIT `src/harness/context.mjs` - `request()` fetches only the matched source (L2).
- NEW `tests/phase4-own-computer-contract.test.mjs` - the RED-first contract.
- NEW `scripts/verify-phase4-own-computer.mjs` - the live instrument; writes
  `artifacts/phase4-own-computer-<stamp>/report.json`.

## 5. The gate (measurable, not descriptive)

1. `sources_declared` - all six kinds are declared with a scope and a grant.
2. `projection_is_bound_to_the_bus` - every projected source names a real workstation capability
   and its arguments, and the payload came from that capability.
3. `undeclared_target_is_refused` - a path outside the declared scope returns UNKNOWN and a
   REFUSED receipt.
4. `declared_target_is_answered` - a path inside the scope is answered and the answer names the
   source it used.
5. `revocation_removes_the_source` - after revocation the source is omitted with reason REVOKED
   and the removal is in the receipt log.
6. `scoped_write_writes_one_file` - the receipt names exactly one target file and the checkpoint.
7. `named_test_runs_and_passes` - the named test exit code is in the receipt and is zero.
8. `receipt_carries_the_file_hash` - before and after sha256 are measured and differ.
9. `restore_returns_the_before_hash` - after restore the file hash equals the before hash.
10. `egress_attempts_is_zero` - the guard observed zero outbound attempts for the mission.

## 6. Write-path state machine

SCOPED -> CHECKPOINTED -> WRITTEN -> TESTED -> (COMPLETE | FAILED_TEST) -> RESTORED.
Every transition is a receipted fact. A refusal before the checkpoint leaves the machine exactly
as it was found.

## 7. Decisions made here (and what would reverse them)

- D1 THE WRITE TARGET IS A SCRATCH FILE INSIDE A DECLARED ROOT, NOT A SOURCE FILE OF THE
  REPOSITORY. The read projections run against the REAL repository and the REAL machine; the
  write runs against a disposable workspace so the gate cannot damage the product. Reversed by an
  operator decision to run the gate against a named real file with a named real test.
- D2 THE NAMED TEST IS EXECUTED THROUGH `terminal_execute` WITH AN ARGV VECTOR, NOT A SHELL
  STRING, because the product has no `node` entry in its test-command table. The receipt carries
  the argv, the exit code and the parsed pass/fail counts.
- D3 NO AUTO-REVERT ON TEST FAILURE (L10).
- D4 THE EGRESS GUARD IS PROCESS-LEVEL. It does not observe sockets opened by child processes.
  The receipt says so in the same field that carries the count.

## 8. Honest limitations carried by this tranche

- The terminal source projects UNAVAILABLE, not a terminal history. The product does not expose
  one; the brief minimum source set is not fully satisfiable until it does.
- The egress proof is a process guard plus a capability-class audit, not an OS packet capture.
- The model in the instrument is the deterministic FIXTURE provider. The projections are real;
  the reasoning is not. No model was contacted and no credits were spent.
- Owner visual acceptance of any new surface is NOT_GRANTED; this tranche adds no new surface.

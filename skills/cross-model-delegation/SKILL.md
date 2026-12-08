---
name: cross-model-delegation
description: Delegate a bounded subtask between a local and a cloud model under one approval matrix, with a receipt naming the delegate and carrying its hashes. Use when one model needs another to do a bounded piece of work.
---

# Cross-model delegation

Covers gap **G6** (delegation, severity high). Phase 7.

## What to do

1. Delegate a **bounded** subtask with a declared scope, a declared budget and a declared return
   shape.
2. Both directions are allowed — local to cloud and cloud to local — under the **same** approval
   matrix.
3. The delegation receipt names the delegate, the artifacts it produced and their hashes.
4. A cloud delegate has no artifact to hash, so its identity comes from the cloud identity binding:
   provider, model identifier, endpoint, date.
5. The delegate never approves its own action.

## Why

Cline ships subagents and agent teams; OpenCode ships agents. We have delegation on one product and
not across the loop. The register's acceptance is a delegated subtask returning a receipt naming the
delegate, its artifacts and their hashes.

## What not to do

- Do not delegate unbounded work. A delegation is a task, not a transfer of authority.
- Do not let the two paths diverge anywhere but execution — same context contract, same approval
  matrix, same receipt format, same learning loop.
- Do not lose the hashes. Without them the delegation cannot be audited.

## Issues

- A delegated subtask that fails must return a failure receipt, not silence.
- Recursion must be bounded. A delegate that delegates needs a depth limit.

## Dependencies

Phase 7, `dossier-identity-and-env-key`, `harness-driven-cloud-surface`.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a delegate exceeds its scope | authority is laundered through a second model | bounded scope, same approval matrix |
| a cloud delegate's identity is unrecorded | the receipt cannot be tied to a model | the cloud identity binding |
| a delegate approves its own action | the approval matrix is bypassed | no self-approval, at any depth |
| unbounded recursion | a mission consumes the budget silently | a depth limit and a budget, both receipted |

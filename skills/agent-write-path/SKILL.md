---
name: agent-write-path
description: Let the local assistant act, through a scoped edit that writes exactly one named file, passes a named test, and emits a receipt with the file hash. Use when designing any capability that changes a file.
---

# Agent write path

Covers gap **G2** (agency, severity critical). Phase 5.

## What to do

1. Scope every write to a **named file list** and a **named test command**. An unscoped write is not
   a smaller task, it is a different one.
2. Route the write through the approval matrix before it happens. Local refusal happens **before**
   network activity.
3. Emit a receipt carrying the file hash, the test command, the exit code and the receipt id.
4. Checkpoint before the write, so the change is reversible. That is `reversible-writes`.
5. Prove it: a scoped edit writes exactly one named file, passes a named test, and emits a receipt
   with the file hash.

## Why

The IDE is read-only today — `callApproved()` refuses with `COVERT_MUTATIONS_DISABLED` before any
network activity — so the local assistant cannot act at all. Aider edits and commits, Cline edits
with approval, Zed edits. This is the gap the register calls critical.

## What not to do

- Do not write without a named test. An unchecked command is a harness error, not a model result.
- Do not self-approve. No pairing ritual and no manual token on the operator's own device.
- Do not widen a scoped edit because the model asked. A new scope is a new approval.
- Do not treat "the file changed" as success. The named test decides.

## Issues

- The write path is the hard gap: every write must respect the approval matrix that already exists.
- Reversibility (G3) is a hard dependency, not a nice-to-have.

## Dependencies

`reversible-writes`, `own-computer-context-contract`, the approval matrix (Phase 5).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| an unscoped write | the agent changes files nobody named | named file list, enforced before the write |
| a write with no test | silent breakage presented as success | a named test command and its exit code |
| self-approval | the approval matrix is decorative | no self-approval; the grant is the operator's |
| a write outside the declared scope | the model acts on a path it was never shown | the context contract refuses undeclared paths |
| a receipt without a hash | the change cannot be verified afterwards | the file hash is part of the receipt |

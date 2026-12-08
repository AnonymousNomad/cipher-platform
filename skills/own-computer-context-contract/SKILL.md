---
name: own-computer-context-contract
description: Make the own-computer idea a contract rather than a display - a declared, revocable, observable projection that the model receives and nothing more. Use when designing anything that lets a model see the machine.
---

# Own-computer context contract

Covers gap **G9** (own computer, severity critical). Phase 5 and 6.

## What to do

1. A context source declares: the capability it exposes, the **exact scope** (paths, git refs,
   process filters, resource selectors), the read/observe/write class, the grant (who approved it,
   when, for what mission) and an observability record.
2. The model receives a projection of the declared scope **and nothing else**.
3. The operator can display the exact context payload for any turn, with the same text the model
   received.
4. A revoked grant removes the source from the **next** projection, and the removal is recorded.
5. A question about an undeclared path is refused with `UNKNOWN`, and the refusal is receipted.
6. Minimum source set: workspace, git, process, resource (CPU, RAM, GPU, VRAM with the sampling
   time), terminal, session.

## Why

None of the landscape products ship this as a contract — they ship a chat box that can sometimes
read a file. It is the operator's central idea, the hardest thing in the landscape to copy, and the
most honest expression of "sovereign". The laptop panel exists today; nothing defines what a model
actually receives.

## What not to do

- Do not hand raw files or a raw directory listing. The contract declares a projection.
- Do not let a grant be implicit, permanent or unrevocable.
- Do not let the model name a source it did not receive. A model that cites a source it was never
  shown is inventing.
- Do not treat the panel as the contract. A display is not a boundary.

## Issues

- The acceptance is measurable and must be tested: a live-workspace question answered only from the
  supplied projection, naming the source used.
- The memory layers in `E:\CipherHome` are files today, not declared sources.

## Dependencies

Phase 5 (registries, approval matrix), Phase 6 (memory layers as sources).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a model reads outside the declared scope | the "sovereign" claim is false | scope is declared and enforced; undeclared paths return UNKNOWN |
| a grant is never revoked | access outlives the mission that needed it | expiry plus revocation, and the removal is recorded |
| the operator cannot see what the model saw | the contract is unauditable | the exact payload is displayable per turn |
| the model cites a source it never received | a fabricated provenance | provenance is checked against the projection |
| a resource reading has no sampling time | a stale number reads as live | every reading carries its sampling time |

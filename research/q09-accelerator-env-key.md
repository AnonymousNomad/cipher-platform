# Q9 — Does `backend_policy` compensate for `accelerator: null`?

**Answer: partly. A CPU qualification cannot be inherited by a CUDA run, because the policy differs
and the policy is inside the environment key. But three gaps remain, and the widest one is new: a
Vulkan run has no policy at all, so the engine that is serving today cannot be described.**

## What the code actually does — LOCAL

`crates/covert-dossier/src/host.rs`, `host_fingerprint()` returns exactly:

```
{ os, os_build, cpu_arch, cpu_features, core_topology, ram_class_gib, accelerator: null }
```

Its own header states the rule: bounded identity facts only; dynamic state (free RAM, thermal, load)
"is MEASUREMENT, never identity"; serials, machine GUIDs, usernames, paths and network identifiers
are all excluded. `ram_class_gib` is a power-of-two class.

`env_key` is a hash over
`[artifact_profile_id, engine_revision, ggml_revision, backend_policy, host_fingerprint, settings_hash]`.

`engine.rs:74` `resolve_backend_policy(device, requested)` returns `POLICY_CPU_CANONICAL` for CPU,
and `POLICY_CUDA_FAST` / `POLICY_CUDA_FULL` for CUDA. `engine.rs:82` raises
`BACKEND_POLICY_INVALID: policy '{}' requires --device cuda`. `tests/p3_unit.rs:181-189` pins all
four cases, including that `cuda-fast-v1` and `cuda-full-v1` are **refused** on a CPU device.

## The answer, precisely

| question | answer |
|---|---|
| Can a CPU qualification be inherited by a CUDA run? | **No.** The device kind changes the policy, the policy is inside `env_key`, and `qualification_for_env` filters by `env_key`. |
| Can a CUDA qualification be inherited by another CUDA GPU? | **Yes — and that is the bug.** Two different CUDA cards produce the same policy and the same `accelerator: null`. |
| Can a Vulkan run be represented? | **No.** There is no Vulkan policy. The certified engine has no `env_key` at all. |
| Does an unknown policy string pass silently? | **No.** It fails closed with `BACKEND_POLICY_INVALID`. That part is right. |

## What to do

1. **Add a bounded accelerator identity to the fingerprint**, in the same spirit as the existing
   exclusions: vendor, model name and a VRAM class. No serials, no GUIDs, no paths. This keeps the
   "measurement is not identity" rule intact while making the card part of identity.
2. **Add a runtime-kind term to `env_key`** — own-runtime vs llama.dll-backed, plus the backend
   actually used and the placement mode. Without this, the production engine is invisible to the
   dossier and Harness Sync cannot describe what it is measuring.
3. **Re-derive, do not migrate.** A qualification earned under the old key is a different
   qualification input; say so and re-probe. This is the price of strict binding, and the owner
   chose strict binding with cheap re-probing.
4. Keep the fail-closed behaviour on an unknown policy string. It is already correct.

## What not to do

- Do not put the full device string, a driver version or a PCI identifier into the fingerprint. The
  fingerprint is deliberately bounded, and a driver bump would invalidate every qualification.
- Do not treat `accelerator: null` as "no accelerator". It means "not observed".
- Do not let a re-key silently invalidate a dossier without telling the owner. A re-probe is a
  permission event.

## Open issues

- `ram_class_gib` is coarse: 16.1 GB and 31.9 GB both land in class 32. Not wrong, but it means two
  very different machines can share a class.
- `os_build` is in the fingerprint, so a Windows feature update invalidates every qualification on
  the box. That may be correct; it should be a decision, not an accident.

## Dependencies

Q6 (the device must be resolvable at all), Q8 (the identity model is the first Harness Sync task).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a qualification earned on a 6 GB card is applied to a 24 GB card | a placement decision that is wrong for the hardware | bounded accelerator identity in the fingerprint |
| a Vulkan run is recorded as a CUDA run | the dossier describes an engine that does not exist | runtime-kind term in `env_key` |
| a Windows update silently re-keys everything | every model becomes "not measured" overnight | decide explicitly whether `os_build` belongs in identity; surface the re-key |
| a policy typo passes | two different backends share a key | already fails closed — keep it that way |
| the key grows to include volatile state | qualifications expire on noise | keep the "measurement is never identity" rule |

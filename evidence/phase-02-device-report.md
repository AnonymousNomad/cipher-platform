# Phase 2 — the loud device report

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED** ·
**Evidence:** `evidence/phase-02-device-report.json`, `tests/provider-device.test.mjs`

**Requirement (phase work item 6):** "A loud device report. If the resolved device is CPU while a GPU
was requested, refuse." And from the phase's own prohibitions: "Do not report READY without naming the
device that was actually used."

## What changed

`src/engine/provider.mjs` now projects the engine's device block onto `/api/engine` and refuses a CPU
resolution while the platform asked for the GPU:

- `device` carries `selected_device`, `canonicality`, `fallback_status`, `allow_cpu_fallback`,
  `n_gpu_layers`, `device_name`, `gpu_requested`, `refused` and an `evidence` label.
- `ready` becomes **false** and `reason` becomes `DEVICE_CPU_WHILE_GPU_REQUESTED` when the engine
  reports a CPU device while the platform requested GPU layers.
- **Absence is never read as a CPU resolution.** With no device block there is nothing to refuse.
- The label is honest: the interim contract states `device_name` is a hard-coded string, so the
  projection says `claimed by the engine, not measured by the platform`.

## Verified against a fake engine — the refusal itself

The real engine cannot be asked to resolve to CPU on demand, so the refusal is exercised against a fake
`/v1/system`. **3 of 3 pass**:

| case | result |
|---|---|
| GPU resolution (`vulkan` / `GPU_VULKAN`) | `ready: true`, `reason: null`, `refused: false`, evidence label present |
| CPU resolution while GPU requested | `ready: false`, `reason: DEVICE_CPU_WHILE_GPU_REQUESTED`, `refused: true`, `certified: false` |
| no device block | `ready: true`, `refused: false` — absence is not a CPU resolution |

The turn-state suite still passes **20 of 20** after the change.

## Verified on the real engine

`GET /api/engine` while the certified engine was serving:

```
selected_device  vulkan
canonicality     GPU_VULKAN
fallback_status  NONE
n_gpu_layers     99
device_name      NVIDIA GeForce GTX 1060 (requested via llama.cpp Vulkan)
gpu_requested    true
refused          false
evidence         claimed by the engine, not measured by the platform
ready            true      reason null      certified true
```

**One discrepancy, recorded as measured:** the interim contract lists `allow_cpu_fallback: false`, and
the live engine did not report that field at all, so the projection shows `null`. The field is carried
through when present and stays null when absent — it is not defaulted to false.

Engine ready in **12,027 ms** on this run, against 30.2 s, 77.1 s and 77.4 s earlier today; the page
cache is warm and that number is not comparable to a cold start.

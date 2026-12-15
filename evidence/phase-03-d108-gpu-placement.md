# D108 — honest GPU placement and the HauhauCS baseline

**Date:** 2026-12-15 · **Engine revision:** VERIFIED / COMMITTED · **HauhauCS baseline:** PARTIAL / FIRST PLACEMENT FAILED

## Scope and preservation

- Isolated worktree: `E:\covert-engine-gpu-placement`, branch `cipher/gpu-placement`, base `59b3f76b75d9849e9edd706ca092255375df4712`.
- Committed revision: `b436a8e1356b54e897cb677720164b10bc9490b3` (`D108: make execution device selection explicit`).
- The dirty `E:\covert-engine` worktree and all other lanes were preserved. No production restart, model swap, download, credential access or promotion occurred.
- CPU remains the default. Explicit `--device` / `COVERT_DEVICE` selects a backend; invalid values fail closed. CLI flags take precedence over the environment, including an invalid environment value. A trailing `--device` is an error, not a CPU fallback.

## Engine verification

| Check | Result | Raw evidence |
|---|---:|---|
| Shared device-selection regressions | 4/4 pass | `evidence/d108-device-selection-final3.log` |
| Engine library | 9/9 pass | `evidence/d108-engine-lib-final3.log` |
| Daemon CLI | 3/3 pass | `evidence/d108-daemon-full-final3.log` |
| Daemon integration | 3/3 pass | `evidence/d108-daemon-full-final3.log` |
| Diff whitespace | clean | `git diff --check` |

The original daemon console failure was reproduced before correction. Its root cause was the test helper's `split("\\r\\n\\r\\n").nth(1)`, which retained only the segment before the first blank line in the CRLF JavaScript body. `split_once` now retains the complete body; the original `EventSource` assertion is unchanged. Temporary diagnostics were removed.

Red controls were preserved in `d108-red-daemon-invalid-env-valid-flag.log` and `d108-red-harness-trailing-device.log`. After the fix, the harness reports `missing value for --device`; the daemon unit regression directly proves valid-flag/invalid-environment precedence. The shell daemon control reaches the later port-parse error and is only supporting evidence, not the sole precedence proof.

Independent review: initial `bg_9b2fd46b-db4f-4445-8e63-483ad9f07bb3` returned FAIL for the two selection edge cases. Focused re-review `bg_23df4819-c497-4e71-80ec-6017bc144e1d` returned PASS with no new D108 blocker.

## HauhauCS measurement actually performed

- Artifact: `E:\models\gemma4-12b\Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf`.
- Identity already measured in D103: **7,381,381,760 bytes**, SHA-256 `59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134`. No new hash or download was needed for this probe.
- Runtime: owned r7 `E:\covert-engine-r7\covert-engine.exe` + its matching `llama.dll`, Gemma4 in-process, isolated port `8791`, scratch home on L:. The custom qwen2/lfm2 producer engine was not used for this Gemma4 artifact.
- MODEL lease `af17fd28-b11f-45bf-814a-7d70d020700e` was granted and then **RELEASED** after the failed run. No model process or selected listener remains.
- Probe specification: `E:\pc-manager\artifacts\d108-hauhaucs-hybrid16-series.json`.
- Placement: `n_gpu_layers=16`, `ctx=2048`, `threads=8`, `batch=256`, `ubatch=128`, `cpu_tensor=per_layer_token_embd.weight`, `--no-swa-full`, Vulkan. Four fixed role prompts (TOOL, CODE, AGENT, REFUSE) were declared before the run.

**Observed result: `FAIL_PLACEMENT_PROBE`.** The engine exited with code **3221226505 / 0xC0000409** during load-time Vulkan graph/warm-up work, after `sched_reserve` reported a **135.50 MiB** Vulkan compute buffer. The tail ends `fatal runtime error: Rust cannot catch foreign exceptions, aborting`. READY was never reached, no model identity response was obtained, and **zero role turns executed**. The probe recorded `port_closed_after: true`.

Raw reports (unmodified):

- `E:\pc-manager\artifacts\placement-hauhaucs-hybrid-16-2026-12-15T08-03-51-566Z\report.json`
- `E:\pc-manager\artifacts\placement-series-2026-12-15T08-03-51-029Z.json`
- `evidence/d108-hauhaucs-hybrid16.log`

The pre-run report measured **5.2 GiB free RAM**, **665 MiB VRAM used of 6,144 MiB**, and no Godot competitor. The separate live baseline measured 5,377 MiB free VRAM and no selected engine listeners. Resources were measured before admission; heavy work stayed serial.

## Boundary and next measurement

This is an honest runtime failure, not a model-quality score, not a role qualification, and not proof that the artifact is unusable in every placement. A CPU-only r7 control is the next isolated experiment to separate model/runtime compatibility from Vulkan placement; the same failed GPU configuration will not be repeated blindly. D108 remains open until that control and any justified follow-up are recorded.

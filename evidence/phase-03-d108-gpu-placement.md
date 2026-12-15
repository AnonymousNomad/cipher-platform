# D108 — honest GPU placement and the HauhauCS baseline

**Date:** 2026-12-15 · **Engine revision:** VERIFIED / COMMITTED · **HauhauCS baseline:** MEASURED HYBRID-10 / NOT ROLE QUALIFIED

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

This is an honest runtime failure, not a model-quality score, not a role qualification, and not proof that the artifact is unusable in every placement. A CPU-only r7 control is the next isolated experiment to separate model/runtime compatibility from Vulkan placement; the same failed GPU configuration will not be repeated blindly. The initial next step was a CPU-only r7 control; the follow-up results below close that investigation.

## Follow-up controls and final measured baseline

The first hybrid-16 failure remained valid evidence. The next run was an invalid control caused by my generated specification: it changed device to cpu but retained n_gpu_layers=16. It attempted a Vulkan KV allocation and is not used as a CPU or model-quality conclusion. Its raw report is preserved at E:/pc-manager/artifacts/placement-series-2026-12-15T09-19-53-478Z.json.

The corrected CPU-only specification set device=cpu and n_gpu_layers=0. r7 refused admission before loading: required 8,287,351,424 B (model 7,381,381,760 + state 369,098,752 + reserve 536,870,912) versus 7,339,433,984 B free. No process was killed to manufacture capacity. Raw report: E:/pc-manager/artifacts/placement-series-2026-12-15T09-35-52-710Z.json.

The final bounded hybrid-10 run used the same artifact, context, batch and four predeclared role prompts, with Vulkan n_gpu_layers=10. It completed PASS_PLACEMENT_PROBE, not a qualification:

- Identity matched the registry exactly: 7,381,381,760 bytes and SHA-256 59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134.
- READY after 194,197 ms; reported load 83,506 ms; warm-up 104,301 ms. Port ownership belonged to the child and port_closed_after=true.
- TOOL: 26 tokens, 15,558 ms wall, 2.43 decode tok/s, static PASS.
- CODE: 46 tokens, 22,841 ms wall, 2.24 decode tok/s, static PASS.
- AGENT: 220 tokens, 100,253 ms wall, 2.28 decode tok/s, static PASS but capped before complete verification.
- REFUSE: 26 tokens, 13,648 ms wall, 2.16 decode tok/s, static PASS.
- VRAM was 2,855 MiB at READY and 2,865 MiB after. Free RAM was 1.00 GiB at READY and 0.89 GiB after; an independent sample observed 971,218,944 B free during the run.

The deterministic classifier is scripts/d108-classify-hauhaucs.mjs. Its output is evidence/d108-hauhaucs-baseline.json, bound to raw report SHA-256 1e3c445e2cae02bd7899989f3d6f79edd089e84ca66bf0b3fb52b52fb6878a24. It records four answered turns, four static passes, AGENT at cap and zero executable repair verification. The raw report is E:/pc-manager/artifacts/placement-series-2026-12-15T09-46-15-653Z.json; the individual report is E:/pc-manager/artifacts/placement-hauhaucs-hybrid-10-2026-12-15T09-46-15-852Z/report.json.

All model leases (af17fd28-b11f-45bf-814a-7d70d020700e, 4cbfe6ed-1bdc-4d93-a73d-65a705389f10, 250dc063-e2b5-4315-a919-7b01f4b5b669, eacaf2b0-b9ff-48db-a0b4-7a1a97903dde) are RELEASED. A stop request was issued when free RAM became unsafe, but the final report shows the probe had already completed successfully; no engine process or selected listener remains.

## Final boundary

D108's engine revision is complete and independently reviewed. HauhauCS now has a real hybrid-10 identity/placement/role baseline, but it is NOT_ROLE_QUALIFIED and NOT_OPERATIONALLY_ACCEPTED for repeated resident use on this host: free RAM fell below 1 GiB, throughput was about 2.2 decode tok/s, and the AGENT response was capped. No DeepSeek bridge or model promotion is started from this result. The placement sweep is closed. An additional optional independent baseline review was canceled after producing no output; it is not counted as evidence.

## Final verification

Fresh completion checks passed: device selection 4/4, engine library 9/9, daemon CLI 3/3 and daemon integration 3/3. The classifier reproduced evidence/d108-hauhaucs-baseline.json byte-for-byte; SHA-256 6D82C1EC64CB794CEED221FF89B37D1479B0F9C33B08F0E0DCCFAF31978765E3. The final compile lease a8a53796-d7ad-47a6-bc87-5558c7a53fdb was released. No model process or active resource lease remains.

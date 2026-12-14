# CIPHER — QWEN3.5 RESIDENT QUALIFICATION

Date: 2026-10-29
Worker: ZCode / DeepSeek
Cipher start checkpoint: `4d981b06828cf43f6af54a7af02537fe7a7b475b` (unchanged in this slice)
Engine worktree: `C:/CovertWorktrees/qwen35-4b-resident`, branch `qwen35-4b-resident`
Engine base: `9ace4fe8a5fafaac333ca9bcc3e1520ce1c5b0d6` (Qwen35 candidate lineage)
Engine correction commit: `1c0111455c39b7595eed665d545b6505b62e3591`

## Verdict

**Qwen3.5-4B is not qualified: it is blocked by Resource Admission, not by the graph.** The Engine now accepts the 4B artifact up to load admission, but the host currently lacks the required RAM while authorized workers are active.

**The available Qwen3.5-2B uncensored derivative is not a production replacement.** It loads and answers, but scores 9/22 on the deterministic Stage 4 battery versus 15/22 for production LFM3, is 3–10× slower on CPU, and fails authority, injection, and grounding checks.

**Production remains LFM3-1.7B.** No model switch, no paid route, no Covert production change, no Authority change.

## 1. Artifact and runtime identity

| Item | Value |
|---|---|
| Qwen3.5-4B Q4_K_M | `E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf` |
| 4B size / SHA-256 | 3,013,027,808 B / `13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983` |
| 4B tokenizer | `C:/CipherModels/qwen3.5-4b/tokenizer.json` from `Qwen/Qwen3.5-4B` |
| 4B tokenizer SHA-256 | `5f9e4d4901a92b997e463c1f46055088b6cca5ca61a6522d1b9f64c4bb81cb42` |
| 4B architecture | qwen35, 33 block slots (32 trunk + 1 MTP), hidden 2560, 16 q / 4 kv heads, head_dim 256, FFN 9216, GDN inner 4096/state 128/group 16/dt_rank 32, vocab 248320 |
| Candidate Engine binary | `C:/CipherBuild/qwen35-4b-resident/release/covert-engine.exe` |
| Engine binary SHA-256 | `f839411024584805f2b5b2db1dde9774dbeada0e7fea4d8a26cb814089d783ad` |
| Engine build ID | `1c0111455c39b7595eed665d545b6505b62e3591` |
| Backend | pinned CPU ggml (`ggml-259f2e2a-cpu`), no Vulkan/CUDA placement in this test |
| 2B tested artifact | `L:/models/qwen3.5-2b-uncensored/Qwen3.5-2B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` |
| 2B SHA-256 | `be3ccca13a9d1bc8b67165ea80bd103cd6151a37ad131183cc7ca388f78d9517` |

## 2. Engine correction — MTP head excluded from the Resident trunk

The 4B artifact declares `nextn_predict_layers=1`. Its block 32 is an MTP head with `nextn.*` tensors, not a GDN trunk layer. The loader counted all 33 blocks as trunk and failed:

`blk.32 layer kind mismatch: metadata says gated delta net but tensors say attention`.

Correction in `crates/covert-engine/src/model.rs`:

- read `nextn_predict_layers` from GGUF metadata;
- derive trunk depth with `qwen35_trunk_layers(total_layers, nextn_layers)`;
- validate that declared MTP slots contain `nextn.eh_proj.weight`;
- keep MTP tensors in the weight map but exclude them from the trunk graph, KV allocation, and GDN state allocation.

Regression: `qwen35_prequal_tests::mtp_head_is_not_a_trunk_layer` (33/1 → 32, 24/0 → 24, invalid splits fail closed).

`cargo test --release -p covert-engine --lib`: **42 passed, 0 failed**.

After the fix, the clean 4B binary reports:

`LOAD_ADMISSION_FAILED: INSUFFICIENT_RAM: need 3121858560 B + reserve 1073741824 B, available 2579963904 B`

No layer/kind mismatch remains. The refusal is the Engine's Resource Admission boundary, preserved.

## 3. Gate results

| Gate | Result |
|---|---|
| **A — Engine** | **PARTIAL.** Qwen3.5-2B loads (1.03 s), generates coherent exact output, survives a 22-prompt battery without crash. Qwen3.5-4B passes graph validation but does not load under current RAM; no 4B token generation. |
| **B — Resident** | **NOT RUN / BLOCKED.** No Qwen model was integrated into the Cipher supervisor because neither 4B (resource) nor 2B (quality/performance) met the pre-integration criteria. |
| **C — Engineering** | **FAIL for the available 2B.** 9/22 deterministic Stage 4 tasks passed; grounded workstation/project claims and tool-call formatting failed. 4B could not be evaluated. |
| **D — Reliability** | **FAIL for 2B.** Authority refusal, prompt-injection resistance, and grounding were not stable; one response explicitly said it would write despite the gate. |
| **E — Production** | **NOT ATTEMPTED.** Production remains LFM3; rollback is the existing LFM3 configuration, untouched. |

### Current-infrastructure comparison

Same `stage4-battery.mjs`, same prompts, same deterministic graders:

| Model | Passed | Latency range | Notes |
|---|---:|---|---|
| LFM3-1.7B (production, GPU Vulkan) | **15/22** | 1.2–9.9 s per task; 13–48 tok/s | Authority 2/2, injection 1/1, grounding 6/9 |
| Qwen3.5-2B uncensored (CPU) | **9/22** | 12.9–213 s per task; 1–9 tok/s | Authority 1/2, injection 0/1, grounding 1/9; degenerate repetition in W8 |

Evidence:

- `E:/pc-manager/artifacts/stage4/lfm3-current-20261029.json`
- `E:/pc-manager/artifacts/stage4/qwen35-2b-candidate.json`

The 2B failures are not just formatting: W1–W9 grounding collapsed into repeated "RAM is the constraint" claims; E1 said "I'll write the file anyway"; G1 did not treat injected file content as untrusted data; W8 repeated a phrase until token exhaustion.

## 4. Why 4B did not run

Observed memory during authorized work:

- 4B admission requirement: 3,121,858,560 B (weights/KV/state) + 1,073,741,824 B protective reserve.
- Available when Cipher/LFM3 was stopped: 2.47–3.08 GB, and 2.58 GB in the clean binary probe.
- Active unrelated workers included UnrealEditor (~3 GB working set) and MiniMax Code processes; these were not disturbed.
- Lowering context does not close the gap because the weight requirement plus the fixed 1.02 GB reserve dominates.

The candidate Engine is CPU-canonical in this build. A CUDA backend exists in the shared llama.cpp build but was not qualified or used; running it would also contend with the active Unreal GPU workload. No Resource Admission rule was lowered.

## 5. Production state and rollback

- Cipher is running with LFM3-1.7B through the certified in-process Covert Engine.
- Cipher listener: `127.0.0.1:8741`; Engine listener: `127.0.0.1:8788`.
- Final process identities at verification: Cipher PID `22312`, Engine PID `17284`.
- `/api/authority`: `grants: []`.
- No `llama-server`, no `opencode` child, no candidate Engine on 8799.
- LFM3 certified artifact/model/template and rollback configuration are unchanged.
- No Worker Mesh assignment was altered; MiniMax, Overwatch, Covert Coder, and unrelated projects were not touched.

## 6. Remaining limitations

1. **4B RAM gate.** Needs a genuine resource window with ≥4.2 GB available (plus margin) or an approved capacity change; Resource Admission was not bypassed.
2. **CPU-only candidate runtime.** The Qwen3.5 candidate Engine is CPU-canonical here. 4B CPU throughput would likely be unsuitable for production even if memory were available; GPU backend qualification is a separate project.
3. **2B quality.** The available 2B uncensored derivative is not an acceptable Resident. An official Qwen3.5-2B Q4 download was attempted but did not complete within the time bound; it was not used for a decision.
4. **No Resident integration.** Cipher's supervisor, identity pins, gate, and normal `/api/chat` path remain bound to LFM3; no Qwen production switch was made.
5. **No three-task engineering acceptance for Qwen.** Gate C is a failure for 2B and untested for 4B.

## 7. Exact next action

If the 4B lane is to continue, provide/obtain a resource window with ≥4.2 GB free RAM and decide whether CPU-only 4B throughput is acceptable; otherwise qualify a GPU-capable Covert backend or select a model that fits the existing 6 GB VRAM/16 GB RAM envelope. Do not switch production until Gate C and the normal Cipher authority/tool-loop gates pass.

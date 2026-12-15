# North Mini Code — metadata-only roster assessment

Date: 2026-12-14. Status: **ASSESSED FROM EXISTING TEXT RECORDS / NOT A SERVING CANDIDATE YET.**

## Boundary

This assessment read only existing Markdown records and the current registry. **No GGUF/tensor bytes were read, hashed, mapped, loaded or executed.** No new engine test, download, product-code change or production restart occurred.

## What is actually established

- Artifact: `North-Mini-Code-1.0-UD-Q2_K_XL.gguf`, **10,480,001,120 B (9.76 GiB)**, architecture `cohere2moe`, Apache-2.0 in the prior metadata record.
- Prior full-file identity: SHA-256 `3d4687064b2309d79094481ca638b8556d5fa1b720b54d9a3b09cea2f8130ef5`. This assessment did not rehash it.
- Metadata: **30,484,303,872 total parameters / approximately 3.3B active**, 49 layers, 128 experts with top-8 routing, 442 tensors, 262,144-token vocabulary.
- Phase A on 2026-11-19 executed one real checkpoint block and an independent position-0 analytic invariant: **2/2 tests passed**, bitwise repeat determinism, scale-relative error `0.00006962457` against a `0.001` gate.
- Phase A also recorded the cost: full SHA pass **1,267,839 ms**, dense block **7,330 ms**, MoE block **20,350 ms**. These are block/harness measurements, not serving throughput.

Primary existing records:
- `E:/covert-engine-north-mini-code/records/NORTH_PHASE_A_REAL_TENSOR_EXECUTION-20261119.md`
- `E:/covert-engine-north-mini-code/records/NORTH_MINI_CODE_QUALIFICATION_CHECKPOINT_20261115.md`

## What remains unbuilt and unmeasured

Phase B is still open: production `cohere2moe` admission/dispatch, BPE/tokenizer integration, Command4 tool parsing, all-49-layer scheduling, generation/sampling, memory/expert residency, and an isolated whole-model inference run. Partial expert caching, demand-paged I/O, TTFT/decode speed and coding-agent behaviour are **NOT_MEASURED**.

Nomad's engine-bridge directive applies directly: these are first-party engineering tasks, not reasons to discard North. They are also not evidence that the bridge is finished.

## Fit assessment

The 9.76-GiB artifact fits the current E: free-space budget. Current read-only headroom at 2026-12-15T02:08:54Z was **4,811,382,784 B free RAM**, **5,077 MiB free VRAM**, **45,025,538,048 B free on E:** and no Godot process. Full residency is therefore not a sane default; demand-paged expert execution remains a design hypothesis, not a measured answer.

## Disposition: WATCH / PHASE B REQUIRED

North stays **PHASE_A_REAL_BLOCK_ONLY** and out of the selectable roster. Do not treat it as a qualified coding model or discard it as impossible. The next legitimate step, after the final lineup chooses whether North earns the work, is a properly admitted Phase-B engineering slice: tokenizer + generation + bounded whole-model inference, with fresh resource measurements and independent output/throughput receipts.

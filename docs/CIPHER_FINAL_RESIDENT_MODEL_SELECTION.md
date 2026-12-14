# CIPHER_FINAL_RESIDENT_MODEL_SELECTION

Date: 2026-10-27 · Author: glm-zcode (delegated technical recommendation) · Status: research complete, bounded qualification of finalist #1 in flight

## A. Research coverage

Searched: Hugging Face (deepseek-ai, Qwen, zai-org, bartowski, unsloth, DhruvalLabs, mmnga, ModelScope mirrors), official model cards, vLLM/Ollama issue trackers, Artificial Analysis, r/LocalLLaMA community tests (2026 tool-calling rounds), promptquorum/omidsaffari 2026 compact-model roundups, GLM family archive (this lane's own prior work).

Search criteria: 1B–4B class, coding + tool-use + instruction evidence, GGUF availability, license, hardware fit (16 GB shared RAM, CPU-canonical inference, ~2–2.5 GB resident target), Covert Engine compatibility (supported families: qwen2, lfm2, qwen35, glm4, chatglm).

## B. Comparison matrix

| candidate | publisher/date | params | arch (engine) | tool-use evidence | coding evidence | ctx | Q4 size | resident est. | license | verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| DeepSeek-R1-Distill-Qwen-1.5B | deepseek-ai 2025-01 | 1.5B (Qwen2.5-Math base) | qwen2 | WEAK: reasoning+tool-call conflict (vLLM #13700); unstable function calling (looped/empty) | math-heavy, not agent coding | 128k | ~1.0 GB | ~1.6 GB | MIT | REJECTED |
| DeepSeek-Coder-1.3B-Instruct | deepseek-ai 2023-11 | 1.3B | deepseek-coder (NEW family) | none native | dated | 16k | ~0.9 GB | ~1.5 GB | custom (commercial-use OK) | REJECTED |
| DeepSeek-Coder-6.7B / V2-Lite | deepseek-ai 2023–24 | 6.7B/16B MoE | deepseek (NEW family) | good | strong | 16k | 4.3 GB+ | ≫ target | custom | REJECTED (size) |
| GLM-4-9B / GLM-Edge-4B | zai-org 2024–25 | 9B/4B | glm4/chatglm | partial | partial | 2–32k | tested | 4.3/2.6 GB | GLM-4 license | REJECTED (operator P0, evidence archived) |
| Qwen3.5-2B official | Qwen 2026 | 2B hybrid GDN | qwen35 (supported, verified) | moderate | moderate | native 32k+ | ~1.2–1.5 GB | ~2.0–2.3 GB | Apache-2.0 | PAPER RESERVE |
| **Qwen2.5-Coder-3B-Instruct** | **Qwen 2024-09 (code-specific)** | **3B** | **qwen2 (P1 family, zero work)** | **native tool-call training (Hermes-style), strong benchmarks in class** | **code-specific SFT, best small coding evidence** | **32k** | **1.93 GB** | **~2.6 GB** | **Qwen Research (commercial-use permitted)** | **PRIMARY** |
| Qwen2.5-Coder-1.5B-Instruct | Qwen 2024-09 | 1.5B | qwen2 | native, weaker | good in class | 32k | ~0.99 GB | ~1.6 GB | Qwen Research | FALLBACK |

Evidence grades: official model cards = OFFICIAL; vLLM issues + Artificial Analysis = INDEPENDENT; r/LocalLLaMA + roundups = COMMUNITY; this machine's GLM/qwen35 measurements = MEASURED.

## C. DeepSeek verdict

**No qualifying DeepSeek candidate exists in the 1B–4B class.** The only small DeepSeek-derived model (R1-Distill-Qwen-1.5B) is (a) Qwen2.5-Math under the hood, (b) architecturally conflicted between thinking mode and tool calling in serving stacks, (c) documented unstable at function calling (looped/empty responses), and (d) inheritor of long thinking-chain latency — the exact failure class that disqualified R1-Distill and the 9B GLM on this CPU-only laptop. DeepSeek-Coder line is 2023-era with no tool training; larger sizes exceed the hardware target. DeepSeek preference not forced per mandate.

## D. Overall recommendation

**PRIMARY: Qwen2.5-Coder-3B-Instruct, Q4_K_M** (bartowski conversion, 1,929,903,360 B).
**FALLBACK: Qwen2.5-Coder-1.5B-Instruct, Q4_K_M.**
Why the primary wins for Cipher's complete workload: native tool-call training (the D2/D3 Stage-4 classes that killed GLM), code-specific SFT matching the modding/web/SE workload, qwen2 arch = zero Covert Engine work (P1 family, production-proven), 32k context fits the projection+tool-loop workload that broke GLM-Edge's 3072, and ~2.6 GB resident leaves real headroom.

## E. Resource assessment

Q4_K_M 1.93 GB weights + f16 KV at 8k ctx (~0.5 GB for 3B/32-layer class) + engine reserve 1.0 GiB ≈ **3.4 GiB admission requirement** — comfortable at ≥4 GB free, realistic under normal workstation load. Expected CPU generation 8–15 tok/s (3B, 8 threads, AVX2), prefill ~15–40 tok/s. Uncertainty: exact KV math verified at load; contention variance is the dominant factor (MEASURED on GLM/9B: 1–11 tok/s swing).

## F. Qualification evidence

In flight: artifact downloaded (verify SHA on completion), bounded gate on llama.cpp reference runtime (0.7.0-dev b11829) next: load, stable response, resource measurement, tool-schema check, one real code repair, one tool-driven task, zero unauthorized writes, no fabricated success. Personality/Projection system path reused as-is.

## G. Installation and integration path

- artifact: C:/CipherModels/qwen25-coder-3b/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf → relocate to E:/models/qwen25-coder-3b/ per E:-for-artifacts policy
- runtime: Covert Engine serve, qwen2 family (P1 path — no new code), ctx 8192, cpu-canonical
- tokenizer: official Qwen2.5-Coder-3B-Instruct tokenizer.json
- permissions: unchanged Authority; production binding changes ONLY after the full same-Cipher battery passes (current binding: certified LFM2.5 stays)
- rollback: restore certified LFM2.5 binding (documented supervisor args, exercised twice this session)

## H. Final engineering verdict

**CONDITIONALLY_QUALIFIED** — research gates passed (DeepSeek eliminated on evidence, Qwen2.5-Coder-3B best-in-class for the workload at the hardware envelope); final promotion requires the bounded reference-runtime gate + full same-Cipher battery on this exact artifact, in flight.

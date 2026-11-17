# GLM-4-9B-0414 Q3_K_S — artifact record (prequalification lane)

- path: C:/CipherModels/glm-4-9b-0414/THUDM_GLM-4-9B-0414-Q3_K_S.gguf
- publisher: bartowski/THUDM_GLM-4-9B-0414-GGUF (credible: 13.9k downloads)
- upstream: zai-org/GLM-4-9B-0414 (official lineage; official 9B line has
  NOT received the larger GLM agent enhancements — the battery decides)
- repo file size: 4,592,039,296 — LOCAL SIZE MATCHES EXACTLY
- sha256: f2385616559e8ed2314c501dc5f6a85f7c8348d02ee38ef4a4ff592eda02160c
  (HF tree API provided no LFS sha for this file; size match + GGUF parse +
  upstream-runtime load are the verification chain; bartowski publishes
  sha256_CHECKSUM files for its repos — cross-check below if present)
- GGUF: v3, 523 tensors, 37 KVs, general.architecture = **glm4** (native
  mainline llama.cpp support)
- runtime for prequal: L:/llama-cpp-vulkan/llama-server.exe 0.7.0-dev
  (build 11829, commit 184f65360)
- quant selection rationale: Q4_K_M (5.74 GiB weights) would leave <2 GiB
  for the OS+workstation under the 16 GB envelope; Q3_K_S (4.28 GiB) is the
  highest-quality quant that can plausibly stay resident. Q3_K_M (4.63 GiB)
  = fallback if Q3_K_S quality is insufficient AND headroom allows.
- NOTE: jfiekdjdk/GLM-4-9B-0414-abliterated exists (separate candidate per
  immutability invariant; only if official shows substantive refusals).

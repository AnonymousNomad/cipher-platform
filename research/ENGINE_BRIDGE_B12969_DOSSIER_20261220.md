# ENGINE BRIDGE DOSSIER — llama.cpp b12969 candidate for qwen4exp (Qwen4-35B-A3B)

**Written:** 2026-12-20 ~02:15 local (night shift, owner asleep; operations-manager lane per D105 bridge-building discipline)
**Status:** CANDIDATE READY + FFI-PROVEN. **NO CUTOVER PERFORMED.** Resident Covert Engine r7 (b11946-8ca4060b7) is untouched and remains the certified engine. The cutover decision is the owner's.

## 1. The blocker, verified from primary sources

- The Qwen4-35B-A3B artifact declares `general.architecture = qwen4exp` — read directly from the GGUF header of shard 1 (E:/models/qwen4-35b-a3b/Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf), with `tokenizer.ggml.pre = qwen4`, MoE expert keys, hybrid SSM keys, hyper-connection and indexer keys. SHA-verified artifact (D161).
- Covert Engine r7 runtime: `llama.dll` build **b11946-8ca4060b7** (E:/covert-engine-r7/CERTIFICATION.json, build_id covert-engine-inprocess-b11946-gemma4-r7-20261117).
- Official llama.cpp release **b12969** (2026-12-03, commit 74e7f4465) ships "model: qwen4 (#33626)" in its notes and carries the `qwen4exp` arch string in its llama.dll (verified by binary scan). This matches the recorded "needs >= b12969" requirement.

## 2. The candidate (acquired + verified tonight)

- Asset: llama-b12969-bin-win-vulkan-x64.zip, 38,595,017 B, SHA-256 3FEE05B4C7123A20A4A4C314B117AD87C31191565ED5BAF84AF90EE0766A344F, from the official ggml-org release (Unsloth backend NOT used, per the standing rule).
- Extracted to E:/llama-bench/b12969-vulkan/ (same layout convention as the existing b11960-vulkan bench dir). Banner: "version: 1.1.0-dev (build 12969, commit 74e7f4465)".

## 3. The decisive measurement: FFI compatibility (two smoke rounds)

Method: the certified r7 wrapper binary (covert-engine.exe, UNCHANGED, byte-for-byte the certified artifact) was copied into a sandbox dir E:/llama-bench/b12969-ffi-smoke/ containing ONLY the b12969 DLL set; launched with --llama-dll pointing at the candidate llama.dll, model LFM3-Omni-2B-Q4_K_M.gguf (1.3 GB, on disk), port 8799 (resident engine on 8788 untouched), bounded window, then killed.

Round 1 (60 s window): the wrapper began ingesting the model THROUGH the candidate dll (create_tensor ... done_getting_tensors) — FFI did not break at load. Window closed before bind (my timeout, not a failure).
Round 2 (150 s window): **bound=true at 37.3 s; GET /health -> HTTP 200 {"ok":true,"service":"covert-engine"}; GET /v1/models -> 401 Unauthorized (token gate held without credentials — correct).** Wrapper reported READY arch=lfm3 quant=Q4_K-Medium ctx=2048 layers=24 ngl=0 load_ms=33496 warmup_ms=2528; Vulkan graph built (Vulkan0 compute buffer 285.63 MiB). Zero stray processes after kill; resident engine alive throughout.

**Verdict (measured): the certified r7 wrapper runs UNCHANGED on the b12969 DLL set** — model load, digest/admission path, tokenizer, graph build, warmup, HTTP serve and the auth gate all work. The wrapper does NOT need a rebuild for function.

## 4. NOT proven (honest bounds)

- **qwen4exp live load: NOT TESTED — impossible on this machine tonight.** The artifact is 26.76 GB against 16 GB single-channel RAM (6.7 GB free) and a 6 GB GTX 1060. The recorded RAM blocker stands; a real qwen4 load/placement/throughput measurement is gated on the RAM purchase (tracker section C).
- A completion round-trip through the product's own protocol was not attempted (that belongs to the cutover phase with the product in the loop).
- GPU serving quality and gemma4 residency on the candidate were not measured (the resident gemma engine was left strictly untouched).
- The wrapper's stdout banner still prints the compiled-in string "backend=llama.cpp b11946-8ca4060b7" — cosmetic misreport until the wrapper is rebuilt; the loaded library is b12969 by construction (sandbox dir contains only candidate DLLs). Optional wrapper rebuild for honest version reporting, not required for function.

## 5. Cutover options for the owner (nothing below has been done)

- **Option A — in-place upgrade of r7's DLL set:** copy the b12969 DLLs over E:/covert-engine-r7 (zip + hash above allows exact restore = rollback), then re-run the certification discipline (the cert token COVERT_ENGINE_INPROCESS_RUNTIME_R7_FROZEN is frozen; re-certification is an owner-visible step). Reversible by restoring the recorded r7 set.
- **Option B — parallel evaluation (recommended while RAM gates qwen4):** keep r7 certified and resident for gemma; run the candidate as a second engine instance (bench dir is already isolated) for the qwen4 lane the moment RAM allows; product cutover only after a measured dossier revision exists.
- Either way, the engine cutover + re-certification + qwen4 placement (MoE offload) remain gated on the owner's go and the RAM purchase. The tracker's "engine-upgrade direction NEEDS OWNER" question is now decidable with evidence instead of in the abstract.

## 6. Evidence inventory (this lane)

- E:/llama-bench/llama-b12969-bin-win-vulkan-x64.zip (+ SHA-256 above)
- E:/llama-bench/b12969-vulkan/ (extracted candidate, 22 exes / 30 dlls)
- E:/llama-bench/b12969-ffi-smoke/ (sandbox: wrapper + candidate dlls, smoke-stdout.txt, smoke-stdout2.txt, smoke-stderr.txt, smoke-stderr2.txt, smoke-result.json [round 2 result])
- E:/cipher-platform/scripts/engine-b12969-ffi-smoke.ps1, engine-b12969-ffi-smoke2.ps1 (rerunnable)
- Primary-source receipts in this dossier: GGUF header arch string; release b12969 notes + asset list via api.github.com; CERTIFICATION.json launch contract.

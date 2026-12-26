# Release assets research — engine, model, ModelScope, Node

Date: 2026-12-24. Read-only research for the portable-ZIP first-run bootstrap (Covert Engine build + Gemma 4 E4B Heretic default model).
No product code changed, nothing installed, no weight file downloaded, nothing under `E:\covert-engine-r8` modified.
Every claim is tagged **MEASURED** (observed in this session, with command/URL) or **NOT_VERIFIED**.

---

## 1. Engine — `E:\covert-engine-r8\`

### 1.1 File inventory (MEASURED: PowerShell `Get-ChildItem -LiteralPath 'E:\covert-engine-r8' -Force -File`)

25 files, 0 subdirectories, **93,955,194 bytes total** (sum of all files in the directory).

| File | Bytes |
|---|---:|
| CERTIFICATION.json | 2,682 |
| covert-engine.exe | 747,008 |
| ggml-base.dll | 856,064 |
| ggml-cpu-alderlake.dll | 1,510,912 |
| ggml-cpu-cannonlake.dll | 1,746,432 |
| ggml-cpu-cascadelake.dll | 1,715,712 |
| ggml-cpu-cooperlake.dll | 1,725,440 |
| ggml-cpu-haswell.dll | 1,517,568 |
| ggml-cpu-icelake.dll | 1,724,416 |
| ggml-cpu-ivybridge.dll | 1,383,936 |
| ggml-cpu-piledriver.dll | 1,378,816 |
| ggml-cpu-sandybridge.dll | 1,355,264 |
| ggml-cpu-sapphirerapids.dll | 2,003,456 |
| ggml-cpu-skylakex.dll | 1,738,240 |
| ggml-cpu-sse42.dll | 977,408 |
| ggml-cpu-x64.dll | 970,240 |
| ggml-cpu-zen4.dll | 1,733,632 |
| ggml-rpc.dll | 248,832 |
| ggml-vulkan.dll | 43,316,224 |
| ggml.dll | 78,848 |
| libomp.dll | 856,064 |
| llama-common.dll | 8,859,136 |
| llama-server-impl.dll | 10,154,496 |
| llama.dll | 4,300,800 |
| mtmd.dll | 3,053,568 |

**Files that must ship = all 25 (93,955,194 bytes).** Compressed ZIP size not measured (NOT_VERIFIED).

### 1.2 Licence

- `E:\covert-engine-r8` contains **no LICENCE/README/NOTICE/THIRD-PARTY file** (MEASURED: `Get-ChildItem -Force | Where-Object { $_.Name -match 'LICEN|COPY|NOTICE|README|THIRD' }` returned nothing).
- `E:\covert-engine-r7-source` **does not exist** (MEASURED: `Test-Path` = missing). Sibling sources that do exist: `E:\covert-engine-r7-src` (git worktree) and `E:\covert-engine` (P0 research workspace).
- `E:\covert-engine-r7-src`: no licence-like file at depth <=2 outside `.git`, `target`, `third_party` (MEASURED). `E:\covert-engine`: no root licence file; licence files found are inside `third_party\llama.cpp` and build trees (MEASURED).
- **llama.cpp licence on disk** (MEASURED: read of `E:\covert-engine\third_party\llama.cpp\LICENSE`, 1,099 bytes):

  ```
  MIT License

  Copyright (c) 2023-2026 The ggml authors
  ```
  **MIT confirmed from the file on disk.** Same dir has `licenses\LICENSE-jsonhpp` (1,096 B, MIT for bundled nlohmann json) and `gguf-py\LICENSE` (1,093 B).
- **Covert engine's own crate declares MIT**: `E:\covert-engine-r7-src\crates\covert-engine-runtime\Cargo.toml` contains `license = "MIT"` (MEASURED). The other six crates (`covert-abi-ggml`, `covert-daemon`, `covert-dossier`, `covert-engine`, `covert-inspect`, `covert-probe`) have **no `license` field** (MEASURED).
- Recommendation-level note: the shipped r8 directory itself carries no licence or third-party notice file; MIT requires including the copyright/permission notice in copies.

### 1.3 Certification record (MEASURED: read of `E:\covert-engine-r8\CERTIFICATION.json`, 2,682 B)

- `status`: `CERTIFIED`; `token`: `COVERT_ENGINE_INPROCESS_RUNTIME_R8_FROZEN`
- `build_id`: `covert-engine-inprocess-b12969-allfam-r8-20261222`
- `source_head`: `4971a30afe3741c9b920ab241e3f4bb9853b1572`
- `binary_sha256`: `23e249f2227d95e93ca8d93f2ef51206cec03717dc591c4b5b6ed1d905e6e496`; `binary_size`: 747,008
- `llama_runtime`: `E:\covert-engine-r8\llama.dll`, build `b12969 (ggml-org release 74e7f4465, llama-b12969-bin-win-vulkan-x64)`, `library_sha256`: `a3321a42c8e55a26833594fd7fa7c95882ab1251ad3c21230903919e3ea2615b`
- `architecture_gate`: lfm3, lfm2, qwen2, qwen35, gemma4, deepseek2, qwen4exp, inkling2_loop
- `supersedes`: r7 build `covert-engine-inprocess-b11946-gemma4-r7-20261117` (binary sha `171dc6b4...`, r7 kept on disk as recovery artifact)
- `certified_at`: `2026-12-22T23:35:00Z`; `notes`: "Built 2026-12-22 from E:\covert-engine-r7-src (+14/-4 in llama.rs and main.rs) with CARGO_HOME=E:\cargo-home."
- **Machine**: no explicit machine/host field in the JSON; `known_limits` only says "this machine's storage" (so machine identity is NOT_VERIFIED beyond that text).
- **On-disk hashes re-verified this session** (MEASURED: `Get-FileHash`): covert-engine.exe = `23e249f2227d95e93ca8d93f2ef51206cec03717dc591c4b5b6ed1d905e6e496` (matches), llama.dll = `a3321a42c8e55a26833594fd7fa7c95882ab1251ad3c21230903919e3ea2615b` (matches).
- **Model SHA-256 is NOT in the r8 certification record**; the record names the architecture list and backend build only. The resident model digest appears in the platform's own records (see section 2).

### 1.4 Own source or only prebuilt binary

- **r8 is a prebuilt runtime directory only**: 25 binaries + CERTIFICATION.json, no `Cargo.toml`, no `src`, no `.rs` files (MEASURED).
- **Source exists on disk elsewhere**: `E:\covert-engine-r7-src\Cargo.toml` is a Cargo workspace whose members include `crates/covert-engine-runtime` (MEASURED); that crate contains `src/llama.rs` (94,920 B), `src/main.rs` (19,026 B), `src/http.rs` (51,932 B), `src/gguf.rs` (33,150 B), `src/sampling.rs` (4,046 B) plus vendored llama.h / ggml headers (MEASURED listing). The P0 `E:\covert-engine` workspace has crates `covert-inspect`, `covert-probe`, `covert-abi-ggml`, `covert-engine`, `covert-dossier`, `covert-daemon`, `covert-jni` and `third_party/llama.cpp` (MEASURED). The cert note ties the r8 build to `E:\covert-engine-r7-src`.
- Conclusion: the `covert-engine.exe` Rust runtime is his own source (MIT-declared crate); the compute library beside it (llama/ggml DLLs) is third-party llama.cpp b12969 per the cert.

### 1.5 Third-party code that restricts redistribution

- **llama.cpp DLL set** (`ggml*.dll`, `llama*.dll`, `mtmd.dll`): MIT per on-disk LICENSE (MEASURED above; no redistribution restriction beyond notice retention).
- **`libomp.dll`** (856,064 B): ASCII strings contain `LLVM` (24 hits), `OpenMP` (28), `Intel` (10); UTF-16 `LLVM` (4 hits). The literal string `Apache` appears 0 times in both ASCII and UTF-16 scans (MEASURED). This is the LLVM OpenMP runtime; its usual licence is Apache-2.0 WITH LLVM-exception, but **no licence text was found in r8 or read from disk**, so the exact terms are **NOT_VERIFIED** here. Flagged as the one binary whose attribution text must be confirmed before public distribution (NOT a known redistribution ban).
- **Vulkan**: `ggml-vulkan.dll` (43 MB) contains the string `vulkan-1.dll` once (MEASURED), i.e. it loads the system Vulkan loader at runtime; no `vulkan-1.dll` or Vulkan SDK runtime is bundled in r8 (MEASURED inventory). No Vulkan redistribution obligation from these files.
- **CUDA / onnxruntime / sherpa**: string scans of `ggml-vulkan.dll`, `covert-engine.exe`, `ggml.dll` for `onnxruntime`, `sherpa`, `cudart64`, `cublas` returned 0 hits each (MEASURED; `cuda` matched 1 hit in ggml.dll only, a substring match). No CUDA/onnxruntime/sherpa binaries are in the r8 inventory. A CUDA redist tree exists only under `E:\covert-engine\build\cuda_redist` (not shipped in r8).
- The string `b12969` does not appear in `ggml-vulkan.dll`, `llama.dll` or `ggml.dll` (MEASURED, 0 hits) — version provenance rests on the cert file + verified llama.dll hash.
- **Verdict**: nothing found in r8 that forbids redistribution; the open items are (a) adding MIT notice text for llama.cpp and the covert crate, (b) confirming/obtaining libomp (LLVM) notice text.

---

## 2. Model on disk

Path: `E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`

- **Size: 5,335,289,696 bytes** (MEASURED: `Get-Item`). Last write 2026-11-16T18:22:46Z (MEASURED).
- **SHA-256: `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc`** (MEASURED: `Get-FileHash -Algorithm SHA256`, streaming, full 5.33 GB read, completed in background task `bg_3b834ead...`).
- Directory `E:\models\gemma4-e4b` contains: the model, `gemma-4-E4B-it-mmproj-BF16.gguf` (991,552,000 B), `download-status.txt`, and three `.log` files (MEASURED listing).
- **No licence or README file beside the model** (MEASURED: recursive name match `LICEN|README|NOTICE|COPY` in `E:\models\gemma4-e4b` returned nothing). So **no local statement about redistribution** exists; NOT_VERIFIED from disk.
- `download-status.txt` shows the three files were fetched 2026-11-16 by a queue script; the script itself is no longer at the referenced temp path (MEASURED). No origin URL in the logs (MEASURED: regex search found none).
- Provenance (from local notes, MEASURED grep): `E:\cipher-platform\research\MODEL_LINEUP_TEXT_20261223.md:60` names `llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` / `...-Q4_K_M.gguf`; the same row says "Apache-2.0".
- Upstream confirmation (MEASURED: GET `https://huggingface.co/api/models/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` and `.../tree/main`): tree entry `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` has size 5,335,289,696 and LFS oid `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc` — **byte-identical to the on-disk file**. It also lists the mmproj (991,552,000 B, LFS oid `ffa64aeb...`).
- Upstream licence metadata (MEASURED, same API response / README raw fetch): `cardData.license = "apache-2.0"`, `license_link = https://ai.google.dev/gemma/docs/gemma_4_license`; README badge says "License: Apache 2.0, Authors: Google DeepMind"; README describes it as "a decensored version of google/gemma-4-E4B-it, made using Heretic v1.2.0 with Arbitrary-Rank Ablation (ARA)". Note the metadata is internally inconsistent (licence field says Apache-2.0 while the link targets the Gemma 4 licence page); the actual Gemma 4 terms text was **NOT_VERIFIED** (not fetched).
- Other E4B quants in the same HF repo (MEASURED tree): BF16 15,053,094,752; Q8_0 8,031,240,032; Q6_K 6,217,260,896; Q5_K_M 5,762,912,096; Q5_K_S 5,685,968,736.
- For reference: the non-heretic `gemma-4-E4B-it-Q4_K_M.gguf` (4,977,171,584 B) was also downloaded on 2026-11-16 and matches ModelScope's unsloth copy (see section 3).

---

## 3. ModelScope (anonymous read-only GETs)

Method: `web_fetch` GET only, no account, no token, no weight download. Endpoints used:
`https://modelscope.cn/openapi/v1/models?search=<term>&filter.library=gguf&page_size=20&sort=downloads` and `https://modelscope.cn/api/v1/models/{owner}/{repo}/repo/files?Revision=master&Recursive=true`.

### 3.1 Search results (MEASURED)

| Query | Filter | Result |
|---|---|---|
| `gemma4 heretic` | gguf | total_count 0 |
| `heretic` | none (all libraries) | total_count 0 |
| `gemma-4 uncensored` | gguf | total_count 0 |
| `uncensored` | gguf | total_count 0 |
| `ultra-uncensored-heretic` | gguf | total_count 0 |
| `gemma-4-E4B-it-ultra` | gguf | total_count 0 |
| `gemma-4-heretic` | gguf | total_count 0 |
| `llmfan46` | none | total_count 0 |
| `gemma-4-E4B` | gguf | base Gemma 4 E4B-it GGUFs only (table below) |
| `E4B` | gguf | same base repos plus unrelated E4B models |

### 3.2 Direct detail lookup (MEASURED)

`GET https://modelscope.cn/openapi/v1/models/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` -> HTTP 404 `{"code":"ResourceNotFound","message":"Resource not found: model not found"}`.

### 3.3 Plausible matches on ModelScope (all are base Gemma 4 E4B-it, not the heretic derivative) — MEASURED

| ModelScope id | Licence | Tasks | GGUF files | Q4_K_M-equivalent file: size / publisher SHA-256 | Any heretic/uncensored file in tree |
|---|---|---|---|---|---|
| `unsloth/gemma-4-E4B-it-GGUF` | apache-2.0 | image-text-to-text | 35 | `gemma-4-E4B-it-Q4_K_M.gguf` 4,977,171,584 / `85a896a047553e842f25297ee5b031d64ff30147d9c4af17b1e4b394cd1fab87` | none |
| `bartowski/google_gemma-4-E4B-it-GGUF` | apache-2.0 | image-text-to-text | 26 | `google_gemma-4-E4B-it-Q4_K_M.gguf` 5,405,170,144 / `d35a3aa7a6d47de237fd488bb6f7f3efd62908d828f85a63da0ee93acdbefe9f` | none |
| `lmstudio-community/gemma-4-E4B-it-GGUF` | apache-2.0 | (none listed) | 4 | `gemma-4-E4B-it-Q4_K_M.gguf` 5,335,291,936 / `0ffb122c8b6921f13cbc34186e052524d0b5803b17f4867b7197a561400b3770` | none |
| `ggml-org/gemma-4-E4B-it-GGUF` | apache-2.0 | any-to-any | 8 | no Q4_K_M; `gemma-4-E4B-it-Q4_0.gguf` 4,590,807,392 / `a555b900214b477d8880e7832e0b8925e139b0159640036b09fe472b6f2097f2` | none |
| `google/gemma-4-E4B-it-qat-q4_0-gguf` | apache-2.0 | any-to-any | 2 | no Q4_K_M; `gemma-4-E4B_q4_0-it.gguf` 5,154,941,280 / `676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee` | none |

Other repos returned by the `gemma-4-E4B` search and not checked file-by-file: `unsloth/gemma-4-E2B-it-GGUF`, `unsloth/gemma-4-E4B-it-qat-GGUF`, `unsloth/gemma-4-E2B-it-qat-GGUF`, `bartowski/google_gemma-4-E2B-it-GGUF`, `ggml-org/gemma-4-E2B-it-GGUF`, `google/gemma-4-E2B-it-qat-q4_0-gguf`, `unsloth/gemma-3n-E4B-it-GGUF`, `unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF`, `unsloth/medgemma-2-E4B-it-GGUF` (MEASURED search output; none are the heretic model).

### 3.4 Conclusion

**The exact artifact is NOT on ModelScope.** `f9dbbe3b...` (and the whole `llmfan46/...-heretic` repo) has no ModelScope counterpart: zero search hits for heretic/uncensored and a 404 on the direct owner/repo lookup. ModelScope holds only the base Gemma 4 E4B-it GGUFs and QAT variants (hashes above differ from the on-disk heretic file). The on-disk non-heretic `gemma-4-E4B-it-Q4_K_M.gguf` (4,977,171,584 B) is the same size as unsloth's ModelScope copy (hash equality with the local non-heretic file was not recomputed — NOT_VERIFIED).

---

## 4. Node — `E:\nodejs\node-v26.4.0-win-x64\`

MEASURED: `Get-ChildItem -Force`, `node.exe --version`, `Test-Path`, `Measure-Object`.

- **`node.exe --version` -> `v26.4.0`**; `node.exe` size **103,230,280 bytes**.
- **`npm.cmd` exists: True.** `npm.ps1`/`npm` (sh) also present; `npx` trio present.
- **`node_modules` exists: True**, containing `npm` plus global installs added by the operator: `.opencode-ai-3SSEl1GE`, `@bufferapp`, `@openai`, `@playwright`, `@shopify`, `@tiny-fish`, `@wonderwhy-er`, `cline`, `openclaw`, `yarn`.
- Total directory size: **1,871,534,674 bytes** (includes those extra global packages).
- Stock-dist files present: `CHANGELOG.md`, `LICENSE` (160,552 B), `README.md`, `node.exe`, `nodevars.bat`, `npm`, `npm.cmd`, `npm.ps1`, `npx`, `npx.cmd`, `npx.ps1`, `node_modules`.
- **Non-stock extras** in the top level: `buffer`/`.cmd`/`.ps1`, `cline*`, `codex*`, `openclaw*`, `opencode.cmd`, `opencode.cmd.pre-v2-20261027-092150.bak`, `playwright-cli*`, `shopify*`, `tinyfish*`, `yarn`/`yarnpkg` shims, `install_tools.bat`. A portable ZIP built from this directory as-is would carry operator-specific global tooling (and a `.bak`); the stock Node zip is the cleaner source.
- **SHASUMS check** (MEASURED: GET `https://nodejs.org/dist/v26.4.0/SHASUMS256.txt`, HTTP 200): the archive is listed as
  ```
  5f87d038c6ec442aa46b9126f8ca170acbd2f3b9b9152ca798cf54596a31e214  node-v26.4.0-win-x64.zip
  ```
- Matching of the local `node.exe` against the official zip is **NOT_VERIFIED** (the zip was not downloaded in this read-only task).

---

## Shipping blockers / risks (summary)

1. **Engine licence notices missing**: r8 has no LICENCE/NOTICE/THIRD-PARTY file. llama.cpp is MIT (text on disk in `E:\covert-engine\third_party\llama.cpp\LICENSE`), the covert crate declares MIT, but `libomp.dll` (LLVM OpenMP) has no licence text anywhere in r8 — its terms are NOT_VERIFIED from disk and must be confirmed and shipped as a notice. Nothing found forbids shipping the binaries.
2. **Engine cert has no model hash**: the r8 CERTIFICATION.json verifies binaries and backend build, not the model; the model digest must come from elsewhere in the product records.
3. **Model licence**: the GGUF file has no local licence/README. Upstream metadata says apache-2.0 with license_link pointing at the Gemma 4 licence page (inconsistent; terms text NOT_VERIFIED). It is a decensored (Heretic/ARA) derivative of google/gemma-4-E4B-it; redistribution obligations of the base model terms need review before public hosting/redistribution.
4. **Model not on ModelScope**: the bootstrap cannot fetch the exact heretic GGUF from ModelScope anonymously; HF is the only confirmed source seen (`llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF`, exact SHA-256 match). ModelScope only has base Gemma 4 E4B-it variants.
5. **Size**: model 5,335,289,696 B + mmproj 991,552,000 B; engine 93,955,194 B; Node dist as-is 1,871,534,674 B (prefer official `node-v26.4.0-win-x64.zip`, SHA-256 `5f87d038...214`).

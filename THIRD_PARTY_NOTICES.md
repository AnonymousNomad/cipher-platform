# Third-party notices

Cipher Platform's own source code in this repository is licensed under the Apache License 2.0
(`LICENSE`). This file records the other components the product calls or depends on, and the
licence texts that were read for them (licence gate, 2026-12-21 / 2026-12-22).

The repository **ships no model weights**, no engine binary and no third-party JavaScript, CSS,
font or icon library (no `node_modules`, no vendored assets). Model files you add are governed by
their own licences; see each model card.

## Run-time dependencies (not redistributed in this repository)

| Component | Role | Licence | Where its text was read |
|---|---|---|---|
| llama.cpp (ggml-org), revision b11946 | Inference library linked into the Covert Engine binary | MIT — "Copyright (c) 2023-2026 The ggml authors" | `https://raw.githubusercontent.com/ggml-org/llama.cpp/master/LICENSE`, read 2026-12-22 |
| Covert Engine (r7) | Separate local inference runtime the daemon calls over loopback (127.0.0.1:8788). Its source and binary are maintained outside this repository and are not distributed here | Apache-2.0 (Cipher Platform licence; the engine is a separate product artefact) | n/a — not in this repo |
| Microsoft .NET 10 (WinForms) | Builds and runs `desktop-app/CipherDesktop` | Microsoft .NET Library License (MIT-style terms) + bundled third-party notices | `C:\Program Files\dotnet\LICENSE.txt` and `ThirdPartyNotices.txt` on the build machine, read 2026-12-22 |
| Microsoft.Web.WebView2 1.0.4402.50 | NuGet package referenced by `desktop-app/CipherDesktop.csproj`; embeds the WebView2 runtime (Edge) | BSD-3-Clause-style Microsoft licence (the package's `LICENSE.txt`) + `NOTICE.txt` listing third-party components | `E:\nuget-packages\microsoft.web.webview2\1.0.4402.50\{LICENSE,NOTICE}.txt`, read 2026-12-22 |

`package.json` declares **no npm dependencies**: `src/` is plain Node.js ESM. The desktop face uses
no external stylesheet, font, script or icon URL.

## Model weights (never in this repository)

Model files on the operator's disk are not redistributed. Several were licence-read on 2026-12-21
(evidence in the planning repository, `licence-texts-read-20261221.md`):

- NVIDIA Nemotron-3.5-Bolt-E4B GGUF — OpenMDW-1.1 (permissive; a copy of the agreement and notices
  of origin are required only if the weights themselves are redistributed).
- Gemma 4 licence link (heretic / uncensored GGUFs) — resolves to the Apache License 2.0 text;
  the Gemma Terms of Use page was read on 2026-12-24 and states it does not apply to Gemma 4
  (see "Default model" below).

### Default model (portable first-run bootstrap): Gemma 4 E4B heretic GGUF

The portable artifact's first-run bootstrap points the user's own machine at Hugging Face
`llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` to download
`gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`. **Cipher redistributes no weights** —
nothing is copied into the repository, the portable ZIP, or served by Cipher.

Terms read 2026-12-24 (full reading: `E:\cipher-platform\evidence\licence-gate-20261224.md`):

- Model card metadata declares `license: apache-2.0` and
  `license_link: https://ai.google.dev/gemma/docs/gemma_4_license`
  (`https://huggingface.co/api/models/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF`).
- That link resolves to the "Gemma 4 license" page, which is the unmodified Apache License 2.0
  with no extra Gemma clauses (`https://gemma.ai/resources/apache-2.md.txt`); the official Gemma 4
  model card also states "License: Apache 2.0" (`https://gemma.ai/models/gemma-4/model-card.md.txt`).
- Google's "Gemma Terms of Use" (last modified 2026-04-01) state they apply to the models in
  their Appendix, which does not list Gemma 4, and say "For Gemma 4 terms, see the Gemma 4
  license" (`https://gemma.ai/resources/terms.md.txt`). The older Gemma use restrictions and
  redistribution notice therefore are not the terms stated for Gemma 4.
- Apache-2.0 imposes nothing on downloading and running the model; if the weights were
  redistributed it would require the licence copy, retained notices, a change notice for modified
  files (the GGUF is an abliterated derivative of `google/gemma-4-E4B-it`) and no endorsement
  claim. The Hugging Face repository carries no `LICENSE` file; Cipher's notice is this card
  reference only.

Not verified: whether Google's separate Prohibited Use Policy is asserted for Gemma 4 (not
opened), and uploader-side compliance with change-notice requirements.

When you add a model, check its own model card; this repository grants no rights to any weights.


---

## The portable artifact: the Covert Engine runtime is shipped there

The portable ZIP (`cipher-portable-<version>.zip`) is built by `scripts/portable/build-portable.mjs`
from the tracked tree plus the certified Covert Engine runtime directory, placed at
`runtime/covert-engine/` inside the archive. This repository still tracks no binaries and no
weights; the artifact carries them.

| Component | Shipped files | Licence |
|---|---|---|
| Covert Engine runtime (first-party) | `covert-engine.exe` | MIT — `crates/covert-engine-runtime/Cargo.toml` declares `license = "MIT"` |
| llama.cpp / ggml, build b12969 | `llama.dll`, `llama-common.dll`, `llama-server-impl.dll`, `mtmd.dll`, `ggml.dll`, `ggml-base.dll`, `ggml-rpc.dll`, `ggml-vulkan.dll`, and 14 `ggml-cpu-*.dll` | MIT — "Copyright (c) 2023-2026 The ggml authors" |
| nlohmann/json | compiled into the llama.cpp libraries | MIT — "Copyright (c) 2013-2025 Niels Lohmann" |
| cpp-httplib | compiled into `llama-server-impl.dll` | MIT — "Copyright (c) 2017 yhirose" |
| LLVM OpenMP runtime | `libomp.dll` | Apache-2.0 WITH LLVM-exception, plus legacy dual NCSA/MIT (Intel OpenMP Runtime Team) and Intel grant — read 2026-12-24, see below |

**Not shipped in the artifact:** the Vulkan loader (`vulkan-1.dll`) is provided by the GPU driver
or Vulkan runtime installed on the machine; no Vulkan SDK file is redistributed. No CUDA,
onnxruntime or sherpa binaries are shipped.

### MIT permission text (applies to each MIT component above with its own copyright line)

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

### LLVM OpenMP runtime — licence established (read 2026-12-24); build-date detail NOT VERIFIED

`E:\covert-engine-r8\libomp.dll` (the file copied to `runtime/covert-engine/libomp.dll`) is
856,064 bytes and identifies itself in its own version resource as ProductName "LLVM* OpenMP*
Runtime Library", CompanyName "LLVM", FileVersion 20140926, ProductVersion 5.0, Comments
"LLVM* OpenMP* Performance Library version 5.0.20140926 for Intel(R) 64 architecture built on
No_Timestamp".

**Now established:**

- Our `libomp.dll` is byte-identical (SHA-256
  `1e4222f195d84e7355109d778e751dfe3c085e42c947f7fe3d7853181329dd40`) to the `libomp.dll` inside
  the official llama.cpp release `llama-b12969-bin-win-vulkan-x64.zip`
  (`https://github.com/ggml-org/llama.cpp/releases/download/b12969/llama-b12969-bin-win-vulkan-x64.zip`,
  38,595,017 bytes), the same b12969 release named in `E:\covert-engine-r8\CERTIFICATION.json`.
- That release zip also ships `LICENSE-LLVM-OpenMP` (SHA-256
  `fdad1758a9e1f9d5a81e18879b3406772115edc92c24bfa36b70c654f325e8e4`). In `ggml-org/llama.cpp`
  (`https://raw.githubusercontent.com/ggml-org/llama.cpp/master/ggml/src/CMakeLists.txt`, lines
  227–337), `GGML_OPENMP_FETCH` pins LLVM 22.1.8, downloads
  `https://raw.githubusercontent.com/llvm/llvm-project/llvmorg-22.1.8/openmp/LICENSE.TXT` with
  that exact SHA-256, and installs it beside `libomp.dll` as `LICENSE-LLVM-OpenMP`. That URL's
  text was read in full: "The LLVM Project is under the Apache License v2.0 with LLVM
  Exceptions", plus the legacy dual University of Illinois/NCSA or MIT license (Copyright
  (c) 1997-2019 Intel Corporation, OpenMP Runtime Team) and the Intel Corporation Software Grant.
  Exact text and sources: `E:\cipher-platform\evidence\licence-gate-20261224.md`.
- **Packaging:** the portable build (`scripts/portable/build-portable.mjs`) copies
  `licenses/LICENSE-LLVM-OpenMP` (the file whose SHA-256 is `fdad1758…5e8e4`) into
  `runtime/covert-engine/` beside `libomp.dll`, and refuses to build without it
  (`LIBOMP_LICENCE_MISSING`). Apache-2.0 Section 4(a) and the legacy binary-form notice clause
  require the copy to travel with the redistributed binary; it now does.

**Still NOT VERIFIED:**

- Why an LLVM 22.1.8-built `libomp.dll` reports build date 20140926 in its version resource (the
  source defining `LIBOMP_VERSION_BUILD` was not opened). The licence identification rests on the
  identical SHA-256 with the official release and the pinned licence hash, not on that date.

### Licence conflict recorded, not resolved

The row above for the Covert Engine (r7) says Apache-2.0; the r8 runtime crate manifest declares
MIT. The manifest is quoted here because it is the declaration that travels with the source. The
operator should confirm which licence applies to the shipped binary.

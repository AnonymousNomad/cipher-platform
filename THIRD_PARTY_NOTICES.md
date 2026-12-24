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
- Gemma 4 licence link (heretic / uncensored GGUFs) — resolves to the Apache License 2.0 text; the
  separate Gemma "Terms of use" page has not been opened and should be read before redistributing
  any Gemma weights.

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
| LLVM OpenMP runtime | `libomp.dll` | **NOT VERIFIED** — see below |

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

### LLVM OpenMP runtime — NOT VERIFIED

`runtime/covert-engine/libomp.dll` identifies itself in its own version resource as ProductName
"LLVM* OpenMP* Runtime Library", CompanyName "LLVM", FileVersion 20140926, ProductVersion 5.0,
Comments "LLVM* OpenMP* Performance Library version 5.0.20140926 for Intel(R) 64 architecture".

No licence text for this file exists in the engine runtime directory or in the engine source tree.
The LLVM project's OpenMP runtime is published under the LLVM Project licence; a build dated 2014
predates the project's 2019 move to Apache-2.0 WITH LLVM-exception, so the terms for this vintage
would be the University of Illinois/NCSA Open Source License — but that is **NOT VERIFIED** from
any file on disk. Before public redistribution: confirm the licence text for this binary and add
it here, or replace `libomp.dll` with a build whose licence is known.

### Licence conflict recorded, not resolved

The row above for the Covert Engine (r7) says Apache-2.0; the r8 runtime crate manifest declares
MIT. The manifest is quoted here because it is the declaration that travels with the source. The
operator should confirm which licence applies to the shipped binary.

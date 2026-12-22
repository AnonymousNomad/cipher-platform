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

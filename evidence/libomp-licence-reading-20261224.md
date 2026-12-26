# libomp.dll — licence reading, 2026-12-24

Scope: the `libomp.dll` that ships inside the Covert Engine r8 runtime directory, and therefore
inside the portable artifact. This is the LICENCE GATE item named in the master goal
("read the licence texts for what actually ships and what is called, and record the reading").
Every claim is MEASURED (read this session, with the source) or NOT_VERIFIED.

## 1. What the binary itself says (MEASURED 2026-12-24, from E:\covert-engine-r8\libomp.dll)

    FileDescription : LLVM* OpenMP* Runtime Library
    ProductName     : LLVM* OpenMP* Runtime Library
    OriginalFilename: libomp.dll
    CompanyName     : LLVM
    FileVersion     : 20140926
    ProductVersion  : 5.0
    Comments        : LLVM* OpenMP* Performance Library version 5.0.20140926
                      for Intel(R) 64 architecture built on No_Timestamp.
    LegalCopyright  : (empty)

The version resource carries no licence statement and does not name an LLVM release.

## 2. What the upstream build does with this file (MEASURED, read today)

ggml-org/llama.cpp `docs/build.md` (master), the Windows OpenMP section:

> `GGML_OPENMP_FETCH` downloads the official LLVM OpenMP runtime and requires Clang, 7-Zip and
> network access during configuration. ... The extracted header, import library, DLL and OpenMP
> license are placed under `build/_deps`. **The build copies `libomp.dll` and
> `LICENSE-LLVM-OpenMP` to the runtime output directory and installs them together.**

Source: https://raw.githubusercontent.com/ggml-org/llama.cpp/master/docs/build.md (the option itself
is declared in `ggml/CMakeLists.txt` as `option(GGML_OPENMP_FETCH "ggml: fetch LLVM OpenMP" OFF)`).

## 3. What we ship (MEASURED 2026-12-24)

`E:\covert-engine-r8` contains **no licence, notice or readme file of any kind**
(25 files, all binaries plus `CERTIFICATION.json`). The portable artifact therefore ships
`libomp.dll` **without the `LICENSE-LLVM-OpenMP` file that the upstream build deliberately
installs beside it.**

## 4. The LLVM project licence today (MEASURED, read today)

https://raw.githubusercontent.com/llvm/llvm-project/main/LICENSE.TXT — "The LLVM Project is under
the Apache License v2.0 with LLVM Exceptions".

## 5. What is still NOT VERIFIED

- Which licence applies to **this specific binary**. The 2014 build date in its version resource
  predates LLVM's 2019 move to Apache-2.0 WITH LLVM-exception, so a 2014 build would have been
  published under the University of Illinois/NCSA licence; the fetch described in section 2 would
  instead produce a modern Apache-2.0-with-exceptions runtime. The two cannot be told apart from
  the file on disk, and the historical LLVM licence text was not fetched today
  (`llvm-project` tag `llvmorg-3.5.0` LICENSE.TXT returned 404 at the root path tried).
- The provenance of this DLL inside the r8 runtime: whether it came from a ggml/llama.cpp
  `GGML_OPENMP_FETCH` build (in which case `LICENSE-LLVM-OpenMP` existed next to it and was
  dropped), or from another toolchain.

## 6. What closes it (concrete, and it does not need a new download of the model or the engine)

1. When the engine runtime directory is assembled, keep the `LICENSE-LLVM-OpenMP` that the
   ggml/llama.cpp OpenMP fetch places beside `libomp.dll`, and ship it in
   `runtime/covert-engine/`.
2. If that file cannot be recovered for this exact DLL, re-fetch the OpenMP runtime through
   `GGML_OPENMP_FETCH` so the DLL and its licence travel together — but note that swapping
   `libomp.dll` changes the certified r8 runtime directory, so it would need the owner's word
   and a fresh acceptance run.
3. Either way the notices file (`THIRD_PARTY_NOTICES.md`, section 5) must stop saying
   "NOT VERIFIED" only when the text is actually in the artifact.

**Status: unchanged as a release blocker — still NOT VERIFIED — but the missing piece is now named:
the licence file upstream installs beside this DLL is absent from what we ship.**

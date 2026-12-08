# PLATFORM RESEARCH — ROUND 8, 2026-12-07

> **WITHDRAWN 2026-12-07 — the premise was rejected by the owner. Do not act on this document.**
>
> The owner stated that the Covert engine is his own engine and that llama.cpp is not the subject of
> this programme. This round researched an upgrade path for the engine's ggml/llama **backend**, on the
> assumption that the backend was in scope. It was not, and the assumption was never checked with him.
>
> The findings below are retained as evidence of what was looked at. **They are not a plan, and no
> work in this repository depends on them.** Deleting the file is the owner's call; it has not been
> deleted.

Scope: **how the engine gets extended or replaced**, given that r7 cannot be patched. This was the
largest unresearched area and it turns out to be smaller than feared.

---

## 1. The headline: the pin is about two weeks behind the first stable release

**llama.cpp v1.0.0 was released on 13 November 2026**, with ggml v1.0.0, ending a 3.5-year rolling
release era. From a vendor write-up citing ggml-org's own release notes and Hugging Face's post
(SEARCH-SNIPPET):

> Moving forward, both llama.cpp and ggml will reflect API and ABI incompatibilities with
> major-version bumps.

| version change | when it happens, in ggml-org's words |
|---|---|
| major, such as 2.0.0 | "Breaking change to the public C API in `./include`" |
| minor, such as 1.1.0 | "Backward-compatible feature, backend updates, model support, or API addition" |
| patch, such as 1.0.1 | "Bug fix with no API change" |

**The build-number mapping is the decisive fact.** The same write-up states:

> Version 1.0.0 is the same code as nightly build **b12359**.

And a separate community post records that on **29 October 2026** a Linux engine index already offered
llama.cpp **b11946** (SECONDARY).

| build | date |
|---|---|
| b11946 | **~29 October 2026** — the certified pin |
| b11960 | early November 2026 — the multimodal threshold recorded in `AGENT_NOTES.md` |
| b12359 = v1.0.0 | **13 November 2026** |

**So the certified engine is roughly two weeks behind the first stable release, and the multimodal
gap is a matter of days in build terms.** That reframes the whole question: this is not a migration
from an ancient engine, it is a small version step across a stability boundary.

---

## 2. What v1.0.0 actually adds — and one of them is a round-3 hypothesis

From the same write-up (SEARCH-SNIPPET):

- **FP8 KV caches**
- **a GPU cache for MoE experts**
- unbuffered model loading on Windows
- `clip.h` folded into `mtmd` for multimodal, to reduce memory via compute-buffer sharing
- streaming audio support and an OpenAI-compatible `/v1/audio/speech` endpoint
- new text models (Kimi K3.1 Pro, Ripple-65B Preview) and new vision and voice models
- more than 150 architecture variants supported

**The MoE expert cache is the direct hit.** Round 3 reframed the resident-model question as: *the real
lever is moving the engine off pinned b11946 so an MoE with expert caching becomes viable.* That is
now a named, dated feature in v1.0.0. It is no longer a hypothesis about the future.

**The FP8 KV cache is probably useless on this card, and that must be said.** Q7 records that the
GTX 1060 has no tensor cores and runs FP16 at 1/64 of its FP32 rate. FP8 is a tensor-core format;
on Pascal it would be emulated and is likely slower, not faster. Do not adopt it because it is new.

---

## 3. What breaks — and there is no migration guide

From two independent write-ups (SEARCH-SNIPPET), both citing the same pull request:

- **PR #30565 removed `llama_set_warmup` and all 35 other functions marked `DEPRECATED` in
  `llama.h`** — 36 functions gone.
- the `defrag_thold` field was removed and `llama_set_embd_state_src` renamed to
  `llama_set_ctx_state_src`.
- **`clip.h` is gone**, folded into `mtmd`.
- llama-server drops `-dt` / `--defrag-thold`.
- llama-server **will not start with tools on a network address and no API key** — add `--api-key`,
  or `--allow-unauthenticated-tools` if the network is trusted.
- front ends on other ports must be listed in `--cors-origins`.
- **"There is no migration guide."**

**What this means for r7 specifically.** The certified engine is a wrapper that links `llama.dll`. If
it calls any of the 36 removed functions, it will not build against v1.0.0. That is a concrete,
checkable question: **grep r7 for the removed symbols.** It is one command and it decides whether the
migration is a rebuild or a rewrite.

**The security change is an improvement Cipher should want.** Requiring an API key for tools on a
network address is exactly the authority discipline Q4 demands. The engine binds to 127.0.0.1 today,
so it is not urgent — but it is the right default.

---

## 4. The three routes, with their real costs

| route | what it is | cost |
|---|---|---|
| **A — rebuild r7 against v1.0.0** | keep the wrapper, relink the new `llama.dll` | unknown until the removed-symbol grep runs; could be a one-line fix or a rewrite |
| **B — drop the wrapper, run `llama-server` directly** | the platform owns the process and the six registries sit above it | loses the wrapper's architecture gate and its placement planner; Q1 says two planners already exist, so that is a real loss |
| **C — build llama.cpp from source and vendor it** | the platform ships its own build, pinned by tag | needs VS2022 with the C++ desktop workload, CMake, Git and the LLVM toolset; gives full control and a reproducible artifact |

**Route C is the one that matches the platform's own rules.** The build is documented and short:

```
git clone --branch v1.0.0 --depth 1 https://github.com/ggml-org/llama.cpp
cd llama.cpp
cmake -B build -DLLAMA_BUILD_IS_DEV=OFF
cmake --build build --config Release
```

The `LLAMA_BUILD_IS_DEV=OFF` flag matters: it is on by default and appends `-dev` to the version,
which would make a vendored build look like a nightly.

**And a vendored build is an artifact with a digest** — which is what Q8's dossier substrate already
expects. The engine becomes a qualified input rather than a mystery.

---

## 5. What this changes for Cipher

1. **The engine gap is two weeks, not two years.** The migration is a version step across a
   stability boundary, and it should be scoped as such.
2. **Run the removed-symbol grep on r7 before anything else.** It is one command and it decides
   whether this is a rebuild or a rewrite.
3. **The MoE expert cache is now a named v1.0.0 feature**, which makes round 3's reframing of the
   resident-model question concrete rather than speculative.
4. **Do not adopt FP8 KV on Pascal.** No tensor cores, FP16 at 1/64 rate. New is not better here.
5. **A vendored build pinned by tag, with a digest, is the route that fits the dossier model.**
6. **The API-key requirement for networked tools is a change to want, not to resist.**

---

## 6. Still open after this round

- **Whether r7 calls any of the 36 removed functions.** One grep. This is the blocking unknown.
- **Which flags b11946 actually exposes** — still unread, and it needs his word because it touches the
  engine.
- **Whether the architecture gate (`lfm3 | lfm2 | qwen2 | qwen35 | gemma4`) lives in the wrapper or in
  the wrapper's config.** If it is config, route C keeps it.
- **The b11946 date is inferred** from a community post about a third-party engine index, not from
  llama.cpp's own build log. The two-week figure depends on it.

---

## 7. Sources

| # | source | label |
|---|---|---|
| 1 | [llama.cpp 1.0 — what is new, what breaks](https://enjoy.dev/blog/llama-cpp-1-0/) — cites ggml-org release notes and Hugging Face | SEARCH-SNIPPET |
| 2 | [llama.cpp 1.0: what breaks and how to upgrade](https://shipworthy.net/blog/llama-cpp-1-0-what-breaks-how-to-upgrade) — PR #30565 detail | SEARCH-SNIPPET |
| 3 | [Running the newest llama.cpp on Linux](https://dev.to/alichherawalla/how-to-always-run-the-newest-llamacpp-on-linux-in-2026-engines-update-without-reinstalling-1j3j) — the b11946 date | SECONDARY |
| 4 | [llama.cpp build documentation](https://android.googlesource.com/platform/external/ggml-org/llama.cpp/+/refs/tags/studio-2026.1.1/docs/build.md) — Windows toolchain requirements | SEARCH-SNIPPET |

**Local research this round builds on:** q01-offload-planner.md (placement), q06-cuda-pin.md (the
certified build ships Vulkan), q07-pascal-quantization.md (no tensor cores, FP16 at 1/64, K-quants),
q08-harness-sync-gaps.md (the dossier substrate and the CPU pins), round 3 (the b11946 pin, the
libmtmd b11960 threshold, and the MoE reframing).

# IMAGE AND 3D RUNTIME — what runs on this host, and what it costs (2026-12-25)

**Lane:** Cipher Platform. Research and acquisition only; no product source changed by this file.
**Operator's requirement (parking lot, 2026-12-24):** local asset-generation and graphics models are a must —
3D assets, textures, images.

## 1. What was measured on this host tonight

| fact | measurement |
|---|---|
| CUDA toolkit | NOT installed: `nvcc` is not on PATH, `cl` is not on PATH. The text engine runs Vulkan on the GTX 1060. |
| Vulkan | `vulkaninfo.exe` is present (system32); the engine and both new runtimes use it. |
| link speed | GitHub 0.75 MB/s for a 31 MB asset; Hugging Face 0.5-0.95 MB/s for model weights. Parallel range downloads measured no faster on 2026-12-24. |
| free space | E: 180.8 GB, L: 13.2 GB, C: 6.9 GB (C: is never a model target). |

## 2. Text-to-image: stable-diffusion.cpp + Z-Image-Turbo

**Runtime.** `leejet/stable-diffusion.cpp`, release `master-1307-0a45f1e` (published 2026-12-24),
prebuilt `sd-master-0a45f1e-bin-win-vulkan-x64.zip` (31 MB), unpacked at `E:\CipherTools\sd-cpp`.
Licence MIT (read from the bundled `stable-diffusion.cpp.txt`); the bundle also carries ggml (MIT),
BoringSSL (Apache-2.0), libwebp and libwebm (BSD-3-Clause). A CUDA 12 build exists (429 MB + a 448 MB
cudart bundle) and was NOT taken: there is no CUDA toolkit on this host.

**Model files** (the runtime's own `docs/models/z_image.md`, plus the Hugging Face tree API for sizes and oids):

| role | repository / file | size | licence | CLI option |
|---|---|---|---|---|
| diffusion | `leejet/Z-Image-Turbo-GGUF` / `z_image_turbo-Q4_K.gguf` | 3,685 MB | apache-2.0 | `--diffusion-model` |
| text encoder | `unsloth/Qwen3-4B-Instruct-2507-GGUF` / `Qwen3-4B-Instruct-2507-Q4_K_M.gguf` | 2,382 MB | apache-2.0 (card links Qwen's LICENSE) | `--llm` |
| VAE | `Comfy-Org/z_image_turbo` / `split_files/vae/ae.safetensors` | 320 MB | apache-2.0 | `--vae` |

The VAE is the FLUX VAE. Its upstream copy (`black-forest-labs/FLUX.1-schnell/resolve/main/ae.safetensors`)
is gated and returned **HTTP 401** anonymously; the Comfy-Org repository redistributes the same file and its
card reads apache-2.0. The upstream card also reads apache-2.0 (`gated: auto`).

**Settings the runtime's own example uses for Turbo:** `--cfg-scale 1.0 --steps 8 --offload-to-cpu`.
The build also offers `--backend` (per-module: `clip=cpu,vae=cuda0,diffusion=vulkan0`), `--max-vram`,
`--max-ram`, `--params-backend`, `--auto-fit` (default on) and `--vae-tiling`; `--circular` makes a
tileable texture. The publisher's claim is "4 GB of VRAM or less".

**Not measured yet:** a real generation. The weights are downloading; the first measurement decides the
memory defaults in the runtime record (beside the resident first, then alone).

## 3. Image-to-3D: Lux3D

**Runtime.** `FerrisMind/Lux3D` (the `oxide-lab/Lux3d` name redirects there), release `b245`
(2026-12-20), prebuilt `lux3d-b245-bin-win-vulkan-x64.zip` (79 MB), unpacked at `E:\CipherTools\lux3d`.
Apache-2.0. A Rust workspace on Candle; `--device` accepts cpu, cuda, wgpu, vulkan (default cuda, so
**vulkan must be named**). No build is needed: the Windows binaries ship. The CLI has `inspect`,
`weights`, `run`, `ovox`; `run` takes `--source`, `--output`, `--model-path`,
`--rmbg-model-path`, `--cache-dir`, `--dtype`, `--steps`, `--seed`, `--mc-resolution`, `--texture`.

**Families:** pi3, pi3x, triposr, vggt, triposg, trellis2.

**Order of work (decided here):** TripoSR first — small, MIT, the classic 6 GB-class route, and it proves the
whole runtime (Vulkan on sm_61, mesh export) before 6.5 GiB of TRELLIS.2 weights are spent on this link.
TRELLIS.2 q4_k (`oxide-lab/TRELLIS.2-4B-GGUF/trellis2-q4_k.gguf`, 6,679 MB, MIT) is the quality path; the
publisher measured 7.8 GiB of VRAM on an RTX 3060, so on this 6 GB card it spills and the probe is the gate.

**Licence facts that constrain the 3D path:**
- TRELLIS.2 needs `--rmbg-model-path` for RGB inputs. RMBG-2.0 is non-commercial, so the pipeline must be
  given an **RGBA** image instead (alpha already present).
- DINOv3 is gated.
- `tencent/Hunyuan3D-2mini` is a Tencent community licence that is not valid in the EU, UK or South Korea;
  it is not adopted on that basis, and the decision is the operator's if he ever wants it.

## 4. What this costs in time on this link

| step | bytes | at 0.85 MB/s |
|---|---|---|
| LFM2.5-8B-A1B (CIRA candidate) | 4,917 MB | done about 03:31 |
| Z-Image VAE + diffusion + encoder | 6,387 MB | about 2.1 h |
| TripoSR canonical package | about 1-2 GB | about 0.5 h |
| TRELLIS.2 q4_k | 6,679 MB | about 2.2 h |

Nothing runs beside the LFM download while it moves; the image set is chained behind it.

## 5. Sources opened

- https://github.com/leejet/stable-diffusion.cpp/releases/latest (asset list) and
  https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/master/docs/models/z_image.md and
  docs/models/README.md; the bundled licence texts in the unpacked release; `sd-cli.exe --help` (saved as
  evidence/sd-cli-help-20261225.txt).
- Hugging Face API: `/api/models/leejet/Z-Image-Turbo-GGUF`, `/api/models/unsloth/Qwen3-4B-Instruct-2507-GGUF`,
  `/api/models/Comfy-Org/z_image_turbo`, `/api/models/black-forest-labs/FLUX.1-schnell` (card data; the
  file itself is gated), and the `/tree/main` listings for sizes and LFS oids.
- https://api.github.com/repos/FerrisMind/Lux3D/releases/latest and the repository README;
  `/api/models/oxide-lab/TRELLIS.2-4B-GGUF/tree/main`; `lux3d-cli.exe run --help` (saved as
  evidence/lux3d-run-help-20261225.txt).
- The 3D comparison figures in section 3 that are not from an opened page (Hunyuan3D VRAM, TripoSG, SF3D)
  are search snippets and are marked as such; the TRELLIS.2 and TripoSR figures come from this project's
  own opened research of 2026-12-24 (research/UNIQUE_MODEL_SEARCH_20261224.md).

*Written 2026-12-25. No model was loaded for this file; no process was left running.*

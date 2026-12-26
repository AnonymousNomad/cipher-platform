# MODEL LINEUP — MEDIA: image generation, 3D assets, audio

**Date:** 2026-12-23 (session 2026-12-23 evening). **Lane:** one bounded research sweep for the Cipher Platform media lineup; research only — nothing downloaded, no model loaded, no runtime installed, no product code changed.
**Owner principle applied:** the fewest models, each the strongest for one purpose (video game development locally). If something is not worth wiring, it is listed as SKIP with the reason.
**Evidence law:** every size below was read from the Hugging Face API (`/api/models/<repo>` and `/api/models/<repo>/tree/main?recursive=true`) or the publisher's README opened in this session; licences were read from the HF metadata, the repo licence file or the GitHub licence field. Local facts were read by command. Anything not measured on this host is marked ESTIMATE or UNVERIFIED. No claim here was taken from memory.

---

## 0. Host and current state (verified this session)

| Fact | Value | Source |
|---|---|---|
| Free disk | C: **5.02 GB** (critical), E: **23.96 GB**, L: **11.63 GB** | `Get-PSDrive` run 2026-12-23 |
| z-image-turbo on disk | `E:\models\z-image-turbo\z-image-turbo-Q4_K_M.gguf`, **3,850,130,496 B** = 3671.8 MiB | `Get-ChildItem`; matches `unsloth/Z-Image-Turbo-GGUF/z-image-turbo-Q4_K_M.gguf` (3671.8 MB) from the HF tree API |
| TripoSR venv | `E:\asset3d\venv` python 3.11.9, torch **2.8.0+cu126**, CUDA 12.6 available, **NVIDIA GeForce GTX 1060** | `python -c import torch ...` run |
| sherpa-onnx on disk | 2.0.4 Windows x64 shared build (Apache-2.0), keyword-spotter model, `keywords-cipher.txt`; the extracted folder is **`no-tts`** (no TTS binary) | `E:\CipherModels\sherpa` listing |
| Whisper / Piper | **absent** at the product's probed roots (`C:\CipherModels\whisper-cli`, `C:\CipherModels\whisper`, `C:/CipherModels/tts/piper`) | `src/capabilities/audio.mjs:37-53`, `src/capabilities/voice.mjs:19-24`; directory listing |
| Product probes | whisper CLI/model and Piper are **env-overridable** (`CIPHER_WHISPER_CLI`, `CIPHER_WHISPER_MODEL`, `CIPHER_TTS_PIPER`, `CIPHER_TTS_PIPER_MODEL`) but default to C: | code read |
| asset3d bridge | `src/assets3d/routes.mjs` — ASSET_MODELS (triposr only), GET state probe, POST generate: validate → clamp → spawn `run.py` on cuda:0 → timeout/kill → receipt via `evidence.record()` → typed refusals (`PYTHON_MISSING`, `REPO_MISSING`, `WEIGHTS_MISSING`, `SPAWN_FAILED`, `RUN_FAILED`, `TIMEOUT`, `OUTPUT_MISSING`) | audit `audit-20261223/cloud-voice-plugins-assets.md` + code |

---

## 1. Image generation — textures, sprites, concept art

### 1.1 Recommendation: Z-Image-Turbo (Q4_K_M GGUF already on disk) on stable-diffusion.cpp

| Field | Value | Source |
|---|---|---|
| Model | `Tongyi-MAI/Z-Image-Turbo` — 6B, distilled, **8 NFEs**; official card says "fits comfortably within 16G VRAM consumer devices" | HF API + model card |
| Licence | **Apache-2.0** | HF API `cardData.license` |
| Already on disk | diffusion GGUF `E:/models/z-image-turbo/z-image-turbo-Q4_K_M.gguf` 3.85 GB (3671.8 MiB) = `unsloth/Z-Image-Turbo-GGUF/z-image-turbo-Q4_K_M.gguf`; the publisher repo is Apache-2.0, ungated | HF tree + local listing |
| Still needed (2 files + runtime) | (a) text encoder `unsloth/Qwen3-4B-Instruct-2507-GGUF/Qwen3-4B-Instruct-2507-Q4_K_M.gguf` **2381.59 MB**, Apache-2.0, ungated; (b) VAE `Comfy-Org/Z-Image-Turbo/split_files/vae/ae.safetensors` **319.8 MB**, Apache-2.0, ungated; (c) `stable-diffusion.cpp` Windows **Vulkan** binary `sd-master-...-bin-win-vulkan-x64.zip` **31.4 MB** (CUDA12 build 429.5 MB also exists) | HF tree API; GitHub releases API (master-1300-43c763e, 2026-12-23); `docs/models/z_image.md` opened |
| Runtime | **stable-diffusion.cpp** (leejet) — **MIT**, 8.4k stars, active 2026-12-23. Added **Z-Image support 2025-12-01**; GGUF weights; **CUDA + Vulkan** backends; Windows prebuilt binaries. The Z-Image doc: "You can run Z-Image with stable-diffusion.cpp on GPUs with **4GB of VRAM** — or even less." CLI: `sd-cli.exe --diffusion-model ... --llm ... --vae ... -p ... --cfg-scale 1.0 --steps 8 -H 1024 -W 1024 --offload-to-cpu` | README + `docs/models/z_image.md` opened |
| Also supports it | ComfyUI (GPL-3.0) has native Z-Image nodes (Comfy-Org repack exists); not chosen — a large GPL node stack, Python, heavier than a 31 MB CLI for a headless bridge | GitHub + `Comfy-Org/Z-Image-Turbo` |
| Cost per image on GTX 1060 | **ESTIMATE 1–3 min per 1024×1024 at 8 steps with Q4_K_M via sd.cpp** (not measured here). Community report on a GTX 1060 6GB (HF Forums, May 2026, ComfyUI): Z-Image Turbo FP16 ~3–4 min/image, FP8 ~3 min, ~131 s sequential with --disable-smart-memory; the 4-bit GGUF should be no slower. 512×512 should be well under 1 min. **Marked UNVERIFIED until measured.** | web_search result opened via snippet; not an official benchmark |
| Disk | new ≈ **2.74 GB** (Qwen3 2.38 + VAE 0.32 + sd.cpp 0.03); E: 23.96 → ≈ 21.2 GB free | chosen sizes against measured E: |
| z-image runnable by an existing open-source runtime? | **YES — stable-diffusion.cpp (MIT)**; no Python, no torch needed. It is a separate runtime from the Covert Engine (text-only) — the engine cannot run diffusion | README + `docs/models/z_image.md` |

**Why it is the pick.** The strongest model for 2D on this host is already 3.85 GB on disk and Apache-2.0, and the runtime is a 31 MB MIT Windows executable with a documented 4 GB VRAM path. Total new download 2.74 GB against 23.96 GB free. No gradient training, no cloud, no Python dependency for the image path.

**Fallback if sd.cpp cannot run Z-Image on Pascal/Vulkan (decision recorded, not expected):**
- **SD 1.5** `stable-diffusion-v1-5/stable-diffusion-v1-5/v1-5-pruned-emaonly.safetensors` **4067.6 MB** (CreativeML OpenRAIL-M), same sd.cpp runtime — ~30 s per 512² image on a GTX 1060 (community report). Weakest quality, fastest.
- **SDXL-Turbo fp16** `stabilityai/sdxl-turbo/sd_xl_turbo_1.0_fp16.safetensors` **6616.7 MB** (HF licence `other` — read before use), or SDXL base fp16 4897.3 + text encoders — ~2–3 min/image on a 6 GB 1060, needs offload.
- Trigger for fallback: sd.cpp Z-Image fails to start, OOMs past `--offload-to-cpu`, or produces broken output on the GTX 1060. Try Q3_K_M (2571.4 MB, unsloth) first if VRAM is the limit.

**SKIP for image generation**
- `black-forest-labs/FLUX.1-schnell` (Apache-2.0 but **gated=auto**, fp16 single file 22.68 GB / transformer shards ~22.7 GB, T5 text encoder ~9 GB) — too large for 16 GB RAM + 6 GB VRAM, needs a gated token, and is not stronger than Z-Image-Turbo at 4 bits.
- `stabilityai/sdxl-turbo` / SDXL base as primary — "other"/OpenRAIL licence reading needed, 6.6 GB download, worse quality than Z-Image for game textures.
- ComfyUI as the production runtime — GPL-3.0 Python stack; useful for manual experiments only, not needed for a headless bridge.

---

## 2. 3D assets — image-to-3D and text-to-3D

### 2.1 What a game pipeline actually needs, and what local models deliver

| Stage | Needed | TripoSR (wired) | TRELLIS.2 (trellis.cpp) | Hunyuan3D-2mini / TripoSG / InstantMesh | Local rigging model |
|---|---|---|---|---|---|
| Mesh | topology/decimated | YES (marching cubes, mc-res 128) | YES (sparse voxel → textured mesh) | YES | — |
| UV + texture | UV unwrap, base colour | vertex colour only (no UV/PBR) | **UV-textured GLB + PBR** (base colour, roughness, metallic, opacity) | Yes in Python pipelines | — |
| Rig / skinning | skeleton + weights | **NO** | **NO** | NO | **NONE verified** — rigging is Blender (GPL) manual/scripted work |

**Honest answer:** a local model here gives mesh + (with TRELLIS.2) UV texture/PBR. **Rigging is not delivered by any model in this sweep**; it stays in Blender. Text-to-3D is a chain, not a separate model: Z-Image-Turbo (image) → image-to-3D. Do not add a dedicated text-to-3D model.

### 2.2 Recommendation: keep TripoSR as the wired default; TRELLIS.2 via trellis.cpp is the stronger option to trial

| Field | TripoSR (wired) | TRELLIS.2 via trellis.cpp (candidate) |
|---|---|---|
| Artefact | `stabilityai/TripoSR` `model.ckpt` **1599.5 MB** (on disk under `E:\asset3d\weights\TripoSR`) | `microsoft/TRELLIS.2-4B` (4B, MIT) converted GGUF: `ilintar/trellis2-gguf` **q4 pack 6243.0 MB** (10 files: 5 flow DiTs × 696.7 MB, shape_dec/tex_dec 806.3/806.2 MB, birefnet 841.9 MB, dinov3 164.7 MB, ss_dec 140.6 MB) — optional `shape_enc.gguf` 676.2 MB for `--refine-mesh`/`--texture-mesh`; q8 pack ≈ 9.53 GB |
| Licence | **MIT** (HF API) | TRELLIS.2-4B **MIT** (HF API + GitHub); trellis.cpp runtime **MIT** (GitHub API); **note:** bundled DINOv3 ViT-L encoder is under **Meta's DINOv3 Licence** (not MIT — read before redistribution; the GGUF card states both upstream licences permit commercial use, including game assets), and BiRefNet has its own model licence (not opened here → UNVERIFIED licence text) |
| Runtime | already wired (`E:\asset3d\venv`, torch 2.8.0+cu126, CUDA) | **trellis.cpp** (pwilkin/trellis.cpp, MIT, 452 stars, pushed 2026-12-14) — C++/GGML, no Python at runtime; prebuilt **Windows Vulkan** zip **13.5 MB** (v0.8.1), CUDA 12 Windows 612.3 MB (cuda12 variant supports Pascal/Volta per README); also provides a resident HTTP `trellis-server`; can chain from Z-Image-Turbo for text→3D; exports UV-textured PBR GLB; optional quad retopology only in a self-built binary (prebuilt omits retopo) |
| Official Python pipeline | — | `microsoft/TRELLIS.2` README requires **"an NVIDIA GPU with at least 24GB of memory"** → **does not fit this host**; use the C++ runtime instead |
| Measured cost on this host | **40.7 s per mesh at mc-res 128** (measured 2026-12-23, existing record); 256 OOMs on 6 GB | **NOT MEASURED — UNVERIFIED.** Reference points from the trellis.cpp README: res-1024 image→GLB (includes model load, 12-step flows) = **6:09 light / 12:39 heavy on a Strix Halo iGPU (Vulkan)**; **3:16 / 7:23 on an RTX 5060 Ti (CUDA)**; Apple M5 res-512 = 9:21 with 5.6 GB peak RSS; "the 1024 cascade runs on a 16 GB card". On a GTX 1060 6 GB expect **res-512 only, tens of minutes per asset** (rough ESTIMATE 10–40 min), with real OOM risk at 6 GB — trial before wiring as default |
| Disk | already on disk (1.6 GB) | new ≈ **6.92 GB** (q4 pack 6.24 + shape_enc 0.68) + 0.01 GB binary; E: 23.96 → ≈ 17.0 GB free (after image 2.74 GB → ≈ 13.7 GB free) |

**Recommendation.** Keep **TripoSR** as the wired, measured 3D default (40.7 s, MIT, 6 GB-safe). Trial **trellis.cpp + ilintar q4** only after the owner's storage go (6.92 GB); it is the only route to a real UV-textured PBR GLB on a 6 GB Vulkan card, and it reuses the same Z-Image-Turbo image front end. If res-512 OOMs or runs past ~30 min, **do not wire it** — record the measured verdict and stay on TripoSR.

**SKIP for 3D**
- `microsoft/TRELLIS.2` Python pipeline — 24 GB NVIDIA requirement, Linux-tested, PyTorch CUDA extension build; wrong runtime for this host.
- `microsoft/TRELLIS-image-large` (v1, MIT, 3.07 GB) — README: **≥16 GB VRAM**, Linux-tested; superseded by TRELLIS.2 via trellis.cpp.
- `tencent/Hunyuan3D-2mini` (HF licence `other` = Tencent Hunyuan 3D Community Licence; fp16 DiT 3645.9 MB + VAE 408.7 MB per variant; Python CUDA custom ops, no C++ runtime verified) — Python-only, licence terms to read, no Vulkan route. SKIP.
- `VAST-AI/TripoSG` (MIT, 7.4 GB: 5491.5 + 1161.1 + 925.7 MB) — PyTorch/CUDA pipeline, similar size/weight to TRELLIS.2 Python without a C++ runtime. SKIP.
- `TencentARC/InstantMesh` (Apache-2.0; base ckpt 1195.5 MB + diffusion 1651.8 MB; CUDA extensions) — older, Python-only. SKIP.
- `stabilityai/stable-fast-3d` (3.84 GB, licence `other`/Stability AI Community Licence, gated=auto, CUDA extensions) — SKIP.
- `openai/shap-e` (MIT, 4.56 GB) — weak text-to-3D quality, 2024-era; the Z-Image → image-to-3D chain replaces it. SKIP.

---

## 3. Audio — TTS and ASR on top of the existing wake-word stack

Existing and kept: **sherpa-onnx 2.0.4** (Apache-2.0, on disk) + zipformer 3M KWS model — the wake word; nothing to change there. The installed build is `no-tts`, so it cannot synthesise speech.

### 3.1 ASR (speech input): whisper.cpp + ggml-small.en.bin

| Field | Value | Source |
|---|---|---|
| Runtime | **whisper.cpp** (`ggml-org/whisper.cpp`, MIT, 56.4k stars) — Windows x64 prebuilt `whisper-bin-x64.zip` **8.7 MB** (CPU; release b5907; `whisper-blas-bin-x64.zip` 20.9 MB), CUDA 12.4 build 701.5 MB exists | GitHub API + releases |
| Model | `ggerganov/whisper.cpp/ggml-small.en.bin` **465.03 MB** (MIT repo), English; alternatives: `ggml-base.en.bin` 141.11 MB, `ggml-large-v3-turbo-q5_0.bin` 547.45 MB (multilingual, strongest) | HF tree API |
| Product wiring | **already coded**: `src/capabilities/audio.mjs:37-53` probes `C:\CipherModels\whisper-cli\whisper-cli.exe` + `C:\CipherModels\whisper\ggml-base.en.bin`, with env overrides `CIPHER_WHISPER_CLI`, `CIPHER_WHISPER_MODEL` first. Voice qualification requires `stt_runnable`; refusals `WHISPER_MODEL_NOT_FOUND`, `STT_BACKEND_NOT_FOUND` exist | code read |
| Cost on this host | CPU on i7-8750H: **ESTIMATE 1–4 s** for a 5–10 s utterance with small.en (base.en faster, large-v3-turbo 5–15 s); UNVERIFIED until measured | — |
| Disk | 0.474 GB (zip 8.7 MB + model 465 MB); install to **E:** and point the env vars at E: (never C:, 5.0 GB free) | measured sizes |

**Why whisper.cpp and not the sherpa-onnx ASR binary that is already on disk:** sherpa-onnx-offline.exe can run ASR (Apache-2.0) and would avoid a second runtime, but `audio.mjs` is hard-wired to the `whisper-cli` CLI shape; using sherpa would require new probe/parse code. whisper.cpp is 8.7 MB and matches the existing bridge. Pick **one** model: `ggml-small.en.bin` for English; swap to `ggml-large-v3-turbo-q5_0.bin` only if bilingual speech is needed.

### 3.2 TTS (CIRA voice, NPC lines): Piper, with a licence-clean voice

| Field | Value | Source |
|---|---|---|
| Runtime | **Piper** (`rhasspy/piper`, MIT, archived 2025-08-26 — stable, not dead for local use); Windows `piper_windows_amd64.zip` **21.4 MB** (release 2023.11.14-2) | GitHub API + releases |
| Product wiring | **already coded**: `src/capabilities/voice.mjs:19-24` — `PIPER_DIR` (env `CIPHER_TTS_PIPER`, default `C:/CipherModels/tts/piper`), `piper.exe`, model (env `CIPHER_TTS_PIPER_MODEL`, default `en_US-amy-medium.onnx`); backend policy piper-neural → Windows SAPI fallback; `piperHealth()` typed status | code read |
| Voices | Piper voices repo is **MIT** at repo level, but **each voice's MODEL_CARD states its dataset licence**: `en_US-kristin-medium` **60.59 MB** — dataset public domain (LibriVox), single female speaker → **recommended default for CIRA**; `en_US-libritts_r-medium` **74.94 MB** — **CC BY 4.0**, 904 speakers in one model → best single model for NPC voice variety; `en_US-amy-medium` 60.29 MB — card says "License: See URL" (mimic3-voices) → **read before redistributing**; `en_US-hfc_female-medium` / `en_US-hfc_male-medium` / `en_US-ryan-high` — **CC BY-NC-SA 4.0 (non-commercial)** → avoid for shipped NPC lines; `en_US-lessac-medium` — Blizzard 2013 licence → read | HF tree + MODEL_CARDs opened |
| Cost on this host | CPU, faster than realtime: **ESTIMATE 0.1–0.5 s** per short sentence (medium voices) on i7-8750H; UNVERIFIED | — |
| Disk | 0.02 GB runtime + 0.06–0.15 GB voice(s) | measured |
| Optional upgrade | **Kokoro-82M** (`hexgrad/Kokoro-82M`, Apache-2.0, 82M params, 312.1 MB pth; ONNX community build `onnx-community/Kokoro-82M-v1.0-ONNX` exists) — higher naturalness, but needs a TTS-capable sherpa-onnx build or Python onnxruntime and a new code path in `voice.mjs`; fewer voices for NPC variety. **SKIP for now** — Piper is already wired and has hundreds of voices | HF API |

**Voice licence note (binding for shipping):** repository-level MIT on `rhasspy/piper-voices` is not the voice licence. Ship **kristin** (public domain) or **libritts_r** (CC BY 4.0 with attribution) unless the owner has read the mimic3-voices / Blizzard texts. Change the default away from `en_US-amy-medium` for anything shipped.

---

## 4. What wiring each recommendation takes (asset3d bridge shape)

Bridge shape to copy: `E:\pc-manager\src\assets3d\routes.mjs` (ASSET_MODELS entry, state probe, generate validate → clamp → spawn → timeout/kill → receipt via `evidence.record()` → typed refusals). A new route must map refusals to real HTTP statuses per WS-1 (not 200-with-ok:false).

1. **Image — stable-diffusion.cpp + Z-Image-Turbo** (new module e.g. `src/assets2d/routes.mjs`, or an `asset2d` kind beside asset3d)
   - Route table: `GET /api/assets2d/state`, `POST /api/assets2d/generate` (`{prompt, width, height, steps, seed, name}`).
   - Runtime path: `E:\CipherModels\sd.cpp\sd-cli.exe` (from `...-bin-win-vulkan-x64.zip`, 31.4 MB). No venv. No Python.
   - Weights: diffusion `E:/models/z-image-turbo/z-image-turbo-Q4_K_M.gguf`; LLM `E:/models/z-image-turbo/Qwen3-4B-Instruct-2507-Q4_K_M.gguf`; VAE `E:/models/z-image-turbo/ae.safetensors`. Download the 2 new files to E: (`hf download` or curl to E:).
   - Spawn: `sd-cli.exe --diffusion-model ... --llm ... --vae ... -p <prompt> --cfg-scale 1.0 --steps 8 -W 512 -H 512 --seed <n> --offload-to-cpu --output <E:\\...png>` with `TMP/TEMP/XDG_CACHE` redirected to E:, `cwd` on E:, timeout 5–15 min with kill.
   - State probe: check exe + 3 files exist (no torch needed); report VRAM/RAM from existing probe if available.
   - Receipt: `evidence.record()` `asset2d.generate` with elapsed_ms, output path/bytes, steps, seed, model ids.
   - Typed refusals: `SD_BINARY_MISSING`, `DIFFUSION_MISSING`, `LLM_MISSING`, `VAE_MISSING`, `SPAWN_FAILED`, `RUN_FAILED`, `TIMEOUT`, `OUTPUT_MISSING`.
   - Verify before claiming: one real run at 512×512 and one at 1024×1024 on this host; record wall ms.

2. **3D — trellis.cpp + TRELLIS.2 q4** (if trialled; new model id in `ASSET_MODELS`, e.g. `trellis2-cpp`)
   - Runtime: `E:\CipherModels\trellis\trellis-cli.exe` (from `trellis-vulkan-windows-x64.zip`, 13.5 MB; or the cuda12 build 612.3 MB for Pascal). Prefer `trellis-server` resident only if the operator asked for it to stay up; otherwise CLI per call (process hygiene: stop in the same turn).
   - Weights: `E:\models\trellis2\q4\` (6243.0 MB) + `shape_enc.gguf` (676.2 MB) in the same folder.
   - Spawn: `trellis-cli.exe <input.png> <out.glb> --models E:\models\trellis2\q4 --res 512 --seed 42 --backend Vulkan`, timeout 15–60 min with kill, TEMP on E:.
   - Receipt: `asset3d.generate` with model `trellis2-cpp`, elapsed_ms, glb bytes, res, backend.
   - Typed refusals: reuse `REPO_MISSING/WEIGHTS_MISSING/SPAWN_FAILED/RUN_FAILED/TIMEOUT/OUTPUT_MISSING` + new `VRAM_INSUFFICIENT` if the Vulkan init fails.
   - Also fix the existing asset3d weights-predicate mismatch (`routes.mjs:117` vs `:154`) and the 256 clamp note in the same pass when touching the module.

3. **ASR — whisper.cpp** (no new route; launcher/env + two candidate entries)
   - Install `whisper-cli.exe` + DLLs to `E:\CipherModels\whisper-cli\`, model to `E:\models\whisper\ggml-small.en.bin`.
   - Set `CIPHER_WHISPER_CLI=E:\CipherModels\whisper-cli\whisper-cli.exe`, `CIPHER_WHISPER_MODEL=E:\models\whisper\ggml-small.en.bin` in `cipher-service.cmd` (or add the E: paths to `audio.mjs` candidates). Never download to C:.
   - Receipt/refusal already in place (voice turn stage STT; `WHISPER_MODEL_NOT_FOUND`, `STT_BACKEND_NOT_FOUND`). Verify by a real `listen_once`/transcribe run.

4. **TTS — Piper** (no new route; launcher/env)
   - Extract `piper_windows_amd64.zip` to `E:\CipherModels\tts\piper\` (piper.exe, DLLs, espeak-ng-data).
   - Put `en_US-kristin-medium.onnx` + `.onnx.json` there; set `CIPHER_TTS_PIPER=E:\CipherModels\tts\piper`, `CIPHER_TTS_PIPER_MODEL=en_US-kristin-medium.onnx` (optional second: `en_US-libritts_r-medium.onnx` for NPC variety).
   - `voice.mjs` already synthesises via piper and falls back to SAPI with `fallback:true` reason; verify one real speak turn and check the returned `backend === 'piper-neural'`.

---

## 5. Ranked recommendation — the smallest media stack

| Rank | Purpose | Artifact | New disk | Licence | Runtime (licence) | Cost on this host |
|---|---|---|---|---|---|---|
| 1 | **Image generation** | Z-Image-Turbo Q4_K_M (on disk) + Qwen3-4B-Instruct-2507 Q4_K_M (2381.6 MB) + Z-Image VAE ae.safetensors (319.8 MB) | **2.74 GB** | Apache-2.0 (all three) | stable-diffusion.cpp, MIT, Windows Vulkan 31.4 MB | EST 1–3 min / 1024², 8 steps (UNVERIFIED) |
| 2 | **ASR** | whisper `ggml-small.en.bin` (465.0 MB) | **0.47 GB** | MIT | whisper.cpp, MIT, win-x64 zip 8.7 MB (CPU) | EST 1–4 s / utterance (UNVERIFIED) |
| 3 | **TTS** | Piper + `en_US-kristin-medium.onnx` (60.6 MB, public domain) or `en_US-libritts_r-medium.onnx` (74.9 MB, CC BY 4.0, 904 speakers) | **0.08–0.10 GB** | Piper MIT; voice per MODEL_CARD | Piper, MIT, win zip 21.4 MB (CPU) | EST 0.1–0.5 s / sentence (UNVERIFIED) |
| 4 | **3D (trial)** | TRELLIS.2-4B q4 GGUF pack (`ilintar/trellis2-gguf` 6243.0 MB + `shape_enc.gguf` 676.2 MB) | **6.92 GB** | MIT (TRELLIS.2/trellis.cpp) + Meta DINOv3 licence for encoder + BiRefNet licence to read | trellis.cpp, MIT, Vulkan win zip 13.5 MB (+CUDA12 612 MB for Pascal) | UNVERIFIED; EST 10–40 min at res-512, OOM risk |
| — | **3D (keep)** | TripoSR `model.ckpt` 1599.5 MB (already wired, on disk) | 0 | MIT | existing `E:\asset3d\venv` torch 2.8.0+cu126 | **40.7 s measured** at mc-res 128 |
| — | **Wake word (keep)** | sherpa-onnx 2.0.4 + zipformer 3M KWS (on disk) | 0 | Apache-2.0 | sherpa-onnx binary (no-tts build) | already working; untouched |

**Totals.** Ranks 1–3 add **≈ 3.3 GB** → E: 23.96 → ≈ 20.6 GB free. Adding rank 4 → ≈ **10.2 GB** total → E: ≈ 13.7 GB free. Nothing goes to C: (5.02 GB free, critical).

**What to skip (and why)**
- FLUX.1-schnell (gated, 12B/22.7 GB, T5 9 GB) — too heavy, not stronger here.
- SDXL/SD1.5 as primary — only the fallback if sd.cpp Z-Image fails on Pascal (SD 1.5 emaonly 4.07 GB, ~30 s; SDXL-Turbo fp16 6.62 GB).
- Microsoft TRELLIS.2 Python pipeline (24 GB NVIDIA, Linux), TRELLIS v1 (16 GB VRAM Linux), Hunyuan3D-2mini (Tencent community licence, Python CUDA ops), TripoSG (PyTorch, no C++ runtime), InstantMesh, Stable Fast 3D (licence/gates, Python), Shap-E (weak).
- Any dedicated text-to-3D model — the Z-Image → image-to-3D chain covers it.
- Kokoro TTS for now — better voice but not wired and fewer NPC voices; revisit only if Piper voice quality is rejected by ear.
- ComfyUI — GPL Python stack, not needed for a headless bridge.
- A local rigging model — none verified; rigging stays in Blender.

**Open questions for the owner**
1. **Storage go for the 3D trial:** 6.92 GB for TRELLIS.2 q4 on E: (leaves ≈ 13.7 GB after all four ranks). Say yes to the trial or stay on TripoSR only (then total new ≈ 3.3 GB, E: ≈ 20.6 GB free).
2. **Voice licence choice:** CIRA voice = `en_US-kristin-medium` (public domain) or `en_US-libritts_r-medium` (CC BY 4.0, also usable for NPC lines with 904 speakers)? Confirm replacing the default `en_US-amy-medium` (mimic3 licence unclear).
3. **ASR language:** English-only `ggml-small.en.bin` (incl. faster) or multilingual `ggml-large-v3-turbo-q5_0.bin` (547 MB, slower)?
4. **Confirm the image target resolution/timing expectation** (512² for textures/sprites vs 1024² for concept art) before the first benchmark so "acceptable" is defined.
5. **3D output format:** is a UV-textured PBR GLB (TRELLIS.2) needed for the Unity pipeline, or is TripoSR vertex-colour mesh enough — this decides whether the 6.92 GB trial is worth it at all.

**Unverified / could not open**
- Actual timing of Z-Image-Turbo Q4_K_M via sd.cpp on the GTX 1060 (only community ComfyUI numbers for FP16/FP8 found; no measured run here).
- Whether trellis.cpp Vulkan res-512 actually fits/terminates in reasonable time on a 6 GB Pascal GTX 1060 (no measurement; logs only on Strix Halo iGPU / RTX 5060 Ti / Apple M5).
- Licences not opened as full text: BiRefNet (listed in trellis.cpp models table), Meta DINOv3 Licence, mimic3-voices licence URL (amy), Blizzard 2013 licence (lessac), Stability AI Community Licence (SF3D), SDXL-Turbo `other` licence — texts must be read before redistribution.
- Whisper.cpp and Piper timing on the i7-8750H — ESTIMATE only.
- The piper-voices full tree filter over en_US returned only specific folders queried directly; sizes for kristin/libritts_r/amy read from their folder endpoints.
- `microsoft/TRELLIS.2` repo API returns 401 (the model repo is `microsoft/TRELLIS.2-4B`, MIT, public; GitHub repo MIT public).

---

## 6. Evidence index (all opened this session)

- Hugging Face API: `/api/models/<repo>` and `/api/models/<repo>/tree/main?recursive=true` for Tongyi-MAI/Z-Image-Turbo, unsloth/Z-Image-Turbo-GGUF, jayn7/Z-Image-Turbo-GGUF, Comfy-Org/Z-Image-Turbo, unsloth/Qwen3-4B-Instruct-2507-GGUF, stabilityai/stable-diffusion-xl-base-1.0, stabilityai/sdxl-turbo, stable-diffusion-v1-5/stable-diffusion-v1-5, black-forest-labs/FLUX.1-schnell, stabilityai/TripoSR, tencent/Hunyuan3D-2mini, microsoft/TRELLIS.2-4B, microsoft/TRELLIS-image-large, Comfy-Org/TRELLIS.2, ilintar/trellis2-gguf, Aero-Ex/Trellis2-GGUF, VAST-AI/TripoSG, TencentARC/InstantMesh, stabilityai/stable-fast-3d, openai/shap-e, ggerganov/whisper.cpp, rhasspy/piper-voices (+ en_US voice folders + MODEL_CARDs), hexgrad/Kokoro-82M, nvidia/parakeet-tdt-0.6b-v2, Comfy-Org/Z-Image-Turbo, unsloth/Qwen3-4B-Instruct-2507-GGUF.
- GitHub API/repos opened: leejet/stable-diffusion.cpp (MIT, releases master-1300), comfyanonymous/ComfyUI (GPL-3.0), ggml-org/whisper.cpp (MIT, release b5907), rhasspy/piper (MIT, archived, release 2023.11.14-2), k2-fsa/sherpa-onnx (Apache-2.0), pwilkin/trellis.cpp (MIT, v0.8.1), microsoft/TRELLIS (MIT), microsoft/TRELLIS.2 (MIT), Tencent-Hunyuan/Hunyuan3D-2 (NOASSERTION), VAST-AI-Research/TripoSG (MIT), TencentARC/InstantMesh (Apache-2.0), Stability-AI/stable-fast-3d (NOASSERTION), openai/shap-e (MIT).
- READMEs opened: unsloth/Z-Image-Turbo-GGUF, stable-diffusion.cpp README + `docs/models/z_image.md`, microsoft/TRELLIS.2, microsoft/TRELLIS, Tencent-Hunyuan/Hunyuan3D-2, Aero-Ex/Trellis2-GGUF, ilintar/trellis2-gguf, Comfy-Org/TRELLIS.2, pwilkin/trellis.cpp README + `docs/getting-started.md`.
- Local commands run: `Get-PSDrive`; directory listings of `E:\models`, `E:\CipherModels\sherpa`, `E:\asset3d`; `E:\asset3d\venv\Scripts\python.exe -c "import torch ..."`; grep over `E:\pc-manager\src` for z-image/trellis/whisper/piper/sherpa; reads of `src/capabilities/audio.mjs`, `src/capabilities/voice.mjs`.
- Web search (secondary, marked ESTIMATE): Hugging Face Forums "Running Modern AI Image Models on a GTX 1060 6GB — A Practical Guide" (May 2026) for community timings.

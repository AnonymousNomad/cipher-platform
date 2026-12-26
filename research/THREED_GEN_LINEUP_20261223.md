# 3D ART GENERATION — MODEL LINEUP RESEARCH (2026-12-23)

Question from nomad: strongest open model for 3D art generation for his games on a GTX 1060 6 GB (Pascal), Windows, 16 GB RAM, with CPU offloading; e.g. the new TRELLIS.

All sources opened 2026-12-23. Status: RESEARCH ONLY — nothing downloaded, nothing installed.

## Verdict
1. **TRELLIS.2 (Microsoft, 4B, MIT)** — the strongest open image-to-3D model available today. Official README asks for 24 GB VRAM on Linux (tested A100/H100) and flash-attention; community forks bring it down to 6–8 GB with quantization / staging. Runs on a GTX 10-series only with care: Pascal has no bf16, no flash-attn, no xformers; needs PyTorch CUDA 12.6 wheels and SDPA/fp32 attention.
2. **Hunyuan3D 2.1 / 2mini (Tencent)** — the open-weight fallback designed around 6 GB cards (low_vram_mode + FlashVDM). 2.5 / 3.0 / 3.1 / 3.6 are hosted-only, no downloadable weights. Licence: Tencent Hunyuan community licence, excludes EU/UK/South Korea (not open source).
3. **Stable Fast 3D (Stability AI)** — ~6 GB default, ~0.5 s per asset, low-poly textured GLB. Fast prop fallback. Windows experimental.
4. **TripoSR (MIT)** — 6 GB, sub-second, vertex colour only; lower quality.
5. Not for this box: TripoSG 1.5B (>8 GB), SPAR3D (10.5 GB, ~7 GB low-VRAM mode), Direct3D-S2 (24 GB), Step1X-3D (32 GB), SAM 3D Objects (32 GB), Idol (7.2 GB peak; staged GGUF mode ~2–2.75 GB reported in community card — 3D Gaussian splats, not a game mesh).
6. **TRELLIS 3 is not released** (verified 2026-12-07 article; TRELLIS.2 is current).

## TRELLIS.2 facts
- microsoft/TRELLIS.2 — 4B O-Voxel, image-to-3D, PBR (base colour, metallic, roughness, opacity), 512³–1536³, MIT code+weights.
- Official: Linux only, 24 GB VRAM min, flash-attn, CUDA 12.4 recommended, tested A100/H100.
- Aero-Ex/Trellis2-GGUF + Aero-Ex/ComfyUI-Trellis2-GGUF: GGUF quantized shape/texture/refiner; guide reports 6 GB VRAM minimum with Q4_K_M (peak ~6 GB, ~8 min per generation on RTX 3090), Python 3.11 strictly. DINOv3 vision encoder is under Meta's DINOv3 licence (not MIT); RMBG-2.0 not bundled (non-commercial).
- IgorAherne/TRELLIS.2-stableprojectorz: one-click Windows installer (Python 3.11, CUDA 12.8, Torch 2.8), optimised for 8 GB GPUs; but Torch cu128 wheels have no kernels below sm_70 (Pascal fails) per the Velalith README; and a fork note says at rest ~24 GB RAM private before a lean-RAM fork (peak 11.7 GB at 512³) — 16 GB RAM is the tighter wall.
- Velalith-foundation/trellis2-linux-8gb: Linux + Pascal route (GTX 10-series): PyTorch 2.8 CUDA 12.6 wheels (sm_50..sm_90), SDPA attention, bf16->fp16 conversion, fp32 attention on Pascal; verified GTX 1070 Ti 8 GB: 512³ 12 steps 4.8 min, peak GPU 2.7 GB; ~35 GB disk, 32 GB RAM recommended.
- visualbruno/ComfyUI-Trellis2: active ComfyUI wrapper (sdpa backend available since 2026-02-26).

## Fit on his box (GTX 1060 6 GB Pascal · 16 GB RAM · Windows · E: 37.69 GB free · C: 6.34 GB free, driver 582.28)
- Compute: sm_61 OK with PyTorch cu126 wheels; no bf16, no flash-attn, no xformers -> SDPA/fp32 attention path only.
- VRAM: 6 GB is enough for 512³ GGUF Q4_K_M (or the Pascal fork at 2.7 GB peak); 1024³ is NOT realistic on 6 GB at Pascal speed.
- RAM: 16 GB is the binding constraint for TRELLIS.2 — the model stages keep weights in host RAM. Needs the daemon stopped and a clean RAM window; 11.7–15 GB peak reported for low-RAM forks.
- Disk: installed as its own PyTorch runtime (not llama.cpp/GGUF chat): ComfyUI + cu126 torch + node wheels + weights ≈ 10–15 GB if HF cache/venv kept on E:. Avoid the Igor installer's cu128 torch (no Pascal kernels).
- Time: expect several minutes per asset at 512³ on the 1060; not interactive speed.

## Honest conclusion for the platform
Cipher's Covert Engine is a llama.cpp/GGUF text engine; 3D/image diffusion is a separate Python/PyTorch runtime and must be a second bridge (like the planned z-image-turbo bridge), not a fifth roster tier.
Suggested order when he says go: (a) Stable Fast 3D or TripoSR for instant props while testing, (b) TRELLIS.2 GGUF Q4_K_M via ComfyUI + PyTorch cu126 on E: for the real quality path at 512³. Licence read before shipping any generated asset commercially.

## Sources
- https://github.com/microsoft/TRELLIS.2 (README, 2026-12-23)
- https://huggingface.co/Aero-Ex/Trellis2-GGUF (model card)
- https://github.com/LsM97/comfyui-trellis2-gguf-guide
- https://github.com/Velalith-foundation/trellis2-linux-8gb
- https://github.com/IgorAherne/TRELLIS.2-stableprojectorz
- https://github.com/andrakis/TRELLIS.2-stableprojectorz (low-RAM fork notes)
- https://github.com/visualbruno/ComfyUI-Trellis2
- https://huggingface.co/tencent/Hunyuan3D-2 (model card, licence header)
- https://github.com/deepbeepmeep/Hunyuan3D-2GP
- https://github.com/Stability-AI/stable-point-aware-3d (SPAR3D low-VRAM note)
- https://huggingface.co/TimeLordRaps/Idol-GGUF
- https://trellis3.app/blog/trellis-3-vs-trellis-2-benchmark (TRELLIS 3 not released)
- https://vi3w.in/guides/is-hunyuan-3d-3-1-open-source (3.x hosted only)

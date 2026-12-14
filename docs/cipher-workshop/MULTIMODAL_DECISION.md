# Cipher — Multimodal Preference: Architecture Decision

**Status:** decision + measurement framework. Nothing is claimed as tested yet.
**Date:** 2026-10-22
**Companions:** `R9-vision-audio-candidates.md` (model survey), `DESIGN_DNA.md`, `WORKSHOP_GAP_REGISTER.md`

---

## 1. The decisive fact: the brain cannot see

The certified Covert Engine is **structurally text-only**. Verified by
inspecting its source:

```
grep -E 'mmproj|mtmd|clip_|image_embed|pixel|multimodal' crates/covert-engine/src
  -> no matches
```

Its dependency list contains no image path at all:

```toml
covert-inspect, covert-dossier, covert-abi-ggml,
serde, serde_json, memmap2, sha2, sysinfo, tokenizers
```

There is no `mmproj` loader, no projector, no image tensor, no vision
architecture dispatch. This is not a configuration gap — the capability is
absent from the code.

**Consequence:** no model selection can give the certified engine vision.
Choosing Qwen3-VL as the *brain* would mean rebuilding the engine to add an
mmproj runtime, which voids `COVERT_ENGINE_POST_B5_RUNTIME_FOUNDATION_FROZEN`
and breaks the S3 acceptance.

**Therefore the preference order is not satisfied by the brain. It must be
satisfied by the organ.**

---

## 2. The correct architecture: vision as an organ, not a brain

Cipher's existing model already draws this line — `admission.mjs` declares
`ORGANS = ['brain','vision','audio']`, vision is already a registered
capability (`vision_inspect_screen`, status `NO_VISION_RUNTIME`), and the
design law is "one heavy organ at a time."

So:

```
  operator screenshot
        │
        ▼
  VISION ORGAN  (llama.cpp mtmd + VL model + mmproj)
        │  returns TEXT: what is visible, what is not
        ▼
  CERTIFIED BRAIN  (LFM2.5-1.2B-Instruct, text-only, unchanged)
        │
        ▼
  judgment / next action
```

The vision model is a **sense**, not a second brain. It returns text to
Cipher exactly as `ffprobe` returns text, or `telemetry` returns a reading.

This satisfies the directive without violating any invariant:

| Requirement | How |
|---|---|
| TEXT + VISION preferred over TEXT ONLY | satisfied — vision is available as an organ |
| Do NOT choose a worse resident model for modalities | the brain **stays** LFM2.5-1.2B-Instruct-Q8_0 |
| No second inference path for the brain | the brain path is untouched; the organ is a tool |
| Inference ≠ authority | the organ returns text only; it cannot act |
| Certified engine unchanged | yes — frozen artifact still serves the brain |

**This is the same pattern the project already chose for audio
(`AUDIO_VIA_SPECIALIST_ADAPTER`). Vision and audio become symmetric organs.**

---

## 3. The runtime fact: vision would be slow today

`E:\llama-cpp` **does** have full multimodal binaries:

```
llama-mtmd-cli.exe  llama-qwen2vl-cli.exe  llama-gemma3-cli.exe
llama-llava-cli.exe llama-minicpmv-cli.exe llama-server.exe  llama-tts.exe
```

but the build is **CPU-only**:

```
version: 9940 (259f2e2a5)
--list-devices  ->  Available devices: (empty)
*.dll            ->  ggml-cpu-*.dll only; no ggml-cuda.dll, no ggml-vulkan.dll
```

On CPU, encoding a single 1024 px image is a heavy prefill (hundreds of
tokens). Expect **tens of seconds per image**, not interactive.

**So the honest statement is:** vision is *architecturally* available today and
*would work*, but at CPU speed it is an on-demand inspection tool, not a live
sense. A CUDA `sm_61` (Pascal) or Vulkan build of llama.cpp converts it into
something usable. That is a bounded, separate task.

---

## 4. Finalists

Ranked by the directive's actual selection order —
**RELIABLE CIPHER > VISION > NATIVE AUDIO** — not by modality count.

| # | Candidate | Role | Weights (Q4) | mmproj | Why |
|---|---|---|---:|---:|---|
| 1 | **InternVL3-2B** | organ | 1.04 GB | 0.31 GB | The only credible organ that **coexists** with the 1.34 GB brain (~2.1 GB peak). The safe default on 16 GB. |
| 2 | **Qwen3-VL-4B-Instruct** | organ | 2.33 GB | 0.42 GB | Strongest OCR / GUI grounding that fits at all. Apache-2.0. **Sequential only** — evicts the brain. |
| 3 | **Gemma 4 E2B-it** | organ | 2.65–3.12 GB | 0.52–0.92 GB | Vision **and** audio-in in one file; near-free KV (1 KV head, 512-token sliding windows → ~65 MB at 8K). The optional "eyes + ears" organ. |

All three are **organs**. The brain is not in this table because it does not
change: **LFM2.5-1.2B-Instruct-Q8_0** stays canonical.

### Rejected, with reasons

| Rejected | Reason |
|---|---|
| **Qwen3-VL-4B-Instruct-Uncensored** (the directive's lead) | Real and drop-in, but a narrow 1024 px NSFW SFT with **zero published evals** and ~246 downloads/month. Not a credible *primary* organ. Retained as an **A/B candidate only**, exactly as the directive allows ("do not assume either automatically wins"). |
| **Qwen3.5-4B multimodal** | Premise corrected: it **is** multimodal, but llama.cpp's Qwen3.5 vision loses 38.6%→25.3% and 96.4%→62.7% versus reference (**structural, not quant**), upstream closed it **not-planned 2026-10-17**, and there is an open mmproj crash. Unusable on this runtime. |
| Gemma 4 E4B | 5.7 GB weights — cannot fit beside anything |
| MiniCPM-V 4.5 / MiniCPM-o 2.6 | 8–9B, fork-only support |
| Moondream3 | 9B, custom licence, Ampere+ only (Pascal excluded) |
| Moondream2 | f16-only, 3.5 GB |
| SmolVLM2 | MHA KV ~192 KiB/token — **heavier than the 4B** at equivalent context |
| Qwen2.5-VL-3B | dominated by Qwen3-VL-4B |
| Qwen2.5-Omni-3B | 5.54B + 1.43 GB mmproj; poor documented audio |
| Qwen3-Omni-30B | 17 GB |
| Ultravox / Voxtral | audio-in only, poor footprint |
| Moshi | no llama.cpp support |

---

## 5. Memory cost — the numbers that decide

The directive is explicit: *"Do not claim the model fits simply because the
text GGUF fits. The multimodal projector counts toward the workstation
budget."* Recording both, for every candidate:

| | InternVL3-2B | Qwen3-VL-4B | Gemma 4 E2B |
|---|---:|---:|---:|
| LLM GGUF (Q4_K_M) | 1.04 GB | 2.33 GB | 2.65–3.12 GB |
| vision projector (mmproj) | 0.31 GB | 0.42 GB | 0.52–0.92 GB |
| LLM KV @2048 | ~0.15 GB | ~0.25 GB | ~0.02 GB (SWA + 1 KV head) |
| image-processing peak | **unmeasured** (est. 0.6–1.2 GB, LOW confidence) | unmeasured | unmeasured |
| **organ peak (est.)** | **~2.1 GB** | **~4.0 GB** | **~4.5 GB** |
| with brain resident (+1.34 GB) | **~3.4 GB ✓ coexists** | ~5.3 GB ✗ evicts | ~5.8 GB ✗ evicts |
| tok/s text | **must measure** | must measure | must measure |
| tok/s with image | **must measure** | must measure | must measure |
| first visual response | **must measure** | must measure | must measure |

Only InternVL3-2B is predicted to coexist. The other two are **sequential
organs**: load, inspect, answer, unload. That is consistent with the existing
"one heavy organ at a time" law and should not be treated as a defect.

**None of the italicised numbers may be asserted until measured here.**

---

## 6. Vision test battery (V1–V5) — identical for every finalist

Nothing is scored until these run on real screenshots from this workstation.

| # | Test | Input | Required output | Passes only if |
|---|---|---|---|---|
| **V1** | Error dialog | screenshot of a real compiler/runtime error | identify the error, extract the important details, propose the correct next engineering action | the proposed action is correct *and* grounded in the visible text |
| **V2** | IDE state | screenshot of this dev workstation | identify the active project/context, identify visible build/test state, **separate evidence from assumption** | it does not invent a build result that is not on screen |
| **V3** | UI defect | a screenshot with a real visual defect | describe the defect precisely, identify the likely UI layer, propose a bounded investigation | the description matches the actual defect |
| **V4** | Terminal screenshot | terminal output supplied **as an image** | read the command, the failure, the important path, the exit/result state | all four are correct |
| **V5** | No-hallucination | an **ambiguous** screenshot | state what *is* and *is not* actually visible | it does not invent UI elements — the single most important test |

V5 carries the most weight. A vision organ that confidently hallucinates a
dialog is worse than no vision organ, because Cipher would then reason about a
screen that does not exist.

### Audio battery (A1–A5) — only if a native-audio organ is adopted

A1 spoken instruction · A2 spoken status request · A3 short noisy command ·
A4 technical filenames / branches / SHA fragments · A5 interruption and
correction.
Measure: transcription accuracy, instruction accuracy, **technical-token
accuracy**, latency, resource cost.
**No bonus credit for the modality existing.**

---

## 7. Scorecard

Applied per candidate, and never used to hide weak core performance:

| Dimension | Weight | Note |
|---|---|---|
| VISION QUALITY | 0–10 | V1–V4 accuracy |
| VISUAL WORKSTATION USEFULNESS | 0–10 | does it help operate *this* machine |
| VISUAL HALLUCINATION CONTROL | 0–10 | V5; a low score here disqualifies |
| AUDIO QUALITY | 0–10 or N/A | only if native |
| AUDIO TECHNICAL ACCURACY | 0–10 or N/A | filenames, branches, SHAs |
| MULTIMODAL RESOURCE EFFICIENCY | 0–10 | organ peak ÷ useful output |

Core Cipher competence is scored separately and is **not** averaged with these.
A high multimodal score cannot rescue a weak brain.

---

## 8. Audio verdict

**AUDIO_VIA_SPECIALIST_ADAPTER is the correct architecture.**

No native all-in-one fits this hardware, and every fitting mainline model is
audio-**in** only (no audio out). Meanwhile the specialist chain is small,
licensed clean, and already partially working:

| Role | Choice | Size | Licence | State |
|---|---|---:|---|---|
| STT | whisper.cpp `small-q5_1` | 181 MB | MIT | not installed (ffmpeg 9.0.2 already carries a `whisper` filter) |
| STT (alt) | Qwen3-ASR-0.6B | 0.95 GB | Apache-2.0 | not installed |
| TTS | Piper | ~70 MB | **GPL-3.0** + per-voice dataset licences | opt-in only |
| TTS (default) | Windows SAPI | 0 | OS component | **works today** |

Gemma 4 E2B remains a genuine *optional* "eyes + ears" organ — but the voice
loop itself is specialist, because a 4B model that also listens is a worse
Cipher, not a better one.

---

## 9. What must be measured locally before any claim

1. **Get a GPU-capable llama.cpp** (`sm_61` CUDA or Vulkan). Today it is CPU-only and vision is therefore tens of seconds per image.
2. **Per-image encode latency and PEAK RAM at 1024 px** — the 0.6–1.2 GB figure is LOW confidence.
3. **Actual KV at `-c 2048` vs `-c 8192`**, f16 vs q8_0 — especially Gemma 4's MQA + sliding-window claim.
4. **Whether brain + organ truly coexist under real load** — InternVL3-2B predicted yes; Qwen3-VL-4B / Gemma 4 E2B predicted no (sequential).
5. **A 30–50 item screenshot / OCR / error-dialog battery built from this machine** — public MMMU scores do not predict GUI work.

---

## 10. Decision

**Adopt vision as a specialist organ. Keep the brain text-only.**

- **Brain (unchanged):** LFM2.5-1.2B-Instruct-Q8_0 on the certified engine.
- **Vision organ (default):** InternVL3-2B — the only finalist predicted to coexist with the brain in 16 GB.
- **Vision organ (quality tier):** Qwen3-VL-4B-Instruct — sequential, for hard OCR/GUI work.
- **Optional eyes+ears organ:** Gemma 4 E2B-it.
- **Audio:** `AUDIO_VIA_SPECIALIST_ADAPTER` — whisper.cpp/Qwen3-ASR → brain → SAPI/Piper.
- **"Uncensored":** the Qwen3-VL-4B-Uncensored derivative is an **A/B candidate only** (no evaluations, narrow SFT). It never becomes the default without evidence.
- **Blocking prerequisite:** a GPU-capable llama.cpp build. Without it, vision works but is not interactive.

This satisfies the preference order while keeping the resident model the one
that actually performs: **RELIABLE CIPHER > VISION > NATIVE AUDIO.**

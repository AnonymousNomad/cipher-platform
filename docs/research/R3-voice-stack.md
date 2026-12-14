# R3 — The Local Voice Stack for Cipher

**Research date:** 2026-10-21
**Author:** opencode (research only — no production code written)
**Scope:** VAD, wake word, STT, TTS, mic-capture integration, honest state model, cloud-vs-local comparison.
**Target machine (probed live — HIGH confidence):** Windows 11, GTX 1060 6GB, 16GB RAM, Node v26.4.0, npm 11.17.0, ffmpeg 9.0.2 (full build, `--enable-whisper`, `--enable-cuda-llvm`), CMake present, **no SoX**, Python 3.10/3.11/3.13 present, dshow audio devices present: `Microphone (Realtek High Definition Audio)` and `Stereo Mix (Realtek High Definition Audio)`.

**Confidence legend**
- **HIGH** — verified against a primary source (official repo, official docs, model card, licence file) or by direct execution on this machine.
- **MEDIUM** — verified against a secondary source, or an official statement that is ambiguous, or a benchmark on materially different hardware.
- **LOW** — inference from partial evidence; must be measured on this machine before it is relied upon.

---

## Table of Contents

1. [Executive summary](#1-executive-summary)
2. [Constraints this research was given](#2-constraints-this-research-was-given)
3. [VAD — voice activity detection](#3-vad--voice-activity-detection)
4. [Wake word](#4-wake-word)
5. [STT — speech to text](#5-stt--speech-to-text)
6. [TTS — text to speech](#6-tts--text-to-speech)
7. [Integration reality — the Node.js always-listening loop](#7-integration-reality--the-nodejs-always-listening-loop)
8. [Honest state model](#8-honest-state-model)
9. [Always-stream-to-cloud vs. local stack](#9-always-stream-to-cloud-vs-local-stack)
10. [Recommended stack](#10-recommended-stack)
11. [Licence red flags](#11-licence-red-flags)
12. [Measurement plan / open questions](#12-measurement-plan--open-questions)
13. [Sources](#13-sources)

---

## 1. Executive summary

The voice-first, always-ready, local-first goal is achievable on this machine **without any commercial licence and without any cloud account**. The decisive finding is that **sherpa-onnx open-vocabulary keyword spotting** solves the "Hey Cipher" problem with a plain text keywords file and no model training, under Apache-2.0 code. The two obvious commercial-grade alternatives are both disqualified:

- **Picovoice Porcupine** — the SDK is Apache-2.0, but Picovoice discontinued the Free Tier on **2026-06-30** and states plainly that *"There is no non-commercial tier planned."* The AccessKey is validated at engine initialisation, so the SDK does not run without a paid key. **Porcupine is unusable for Cipher as it stands.** (HIGH)
- **openWakeWord** — code is Apache-2.0 but the **pre-trained models are CC BY-NC-SA 4.0** (non-commercial), and there is no "Hey Cipher" model anyway; one would have to be trained. (HIGH)

Two further licence traps that would otherwise have been adopted silently:

- **Piper's engine is now GPL-3.0**, not MIT. The MIT `rhasspy/piper` repo is read-only and points to `OHF-Voice/piper1-gpl`. Each **voice** carries its own separate dataset licence on top of that. (HIGH)
- **The sherpa-onnx KWS model weights themselves** (as distinct from the Apache-2.0 framework) have an unresolved licence question that upstream has been asked to answer since 2026-07-24 and has not fully closed. Acceptable for Cipher's current private/local use; a gate before any public distribution. (HIGH that the gap exists)

The CPU cost of an always-on listener is genuinely small: the wake-word engine measures **RTF ≈ 0.036** (≈3.6% of one core) and Silero VAD is **<1 ms per 32 ms frame on one thread**. An always-on wake + VAD listener costs single-digit percent of one core. The expensive part is *transcription*, and that only happens on detected speech.

For mic capture with **no native npm modules**, the installed **ffmpeg 9.0.2 with dshow** is the strongest option: it already exposes both a real microphone and Stereo Mix, and this particular build already contains a `whisper` filter with built-in VAD options — meaning ffmpeg alone can do capture → VAD → STT in one process. (HIGH)

---

## 2. Constraints this research was given

| Constraint | Source | Status |
|---|---|---|
| Permissive licence only (MIT/Apache/BSD) | task brief | Hard gate |
| CPU-only must work on Windows | task brief | Hard gate |
| No native npm modules for **mic capture** | task brief | Hard gate (scoped to capture; see note) |
| GTX 1060 6GB **and** CPU-only fallback both viable | task brief | Hard gate |
| No continuous cloud audio streaming | task brief | Hard gate |
| No hidden recording behaviour | task brief | Hard gate (§8) |

**Note on the scope of "no native npm modules."** The constraint as written applies to *microphone capture*, and it is satisfiable with a spawned helper process. It cannot reasonably be extended to inference: every credible local VAD/wake/STT engine is either a native addon or a subprocess. This research therefore keeps *capture* strictly native-free and treats *inference* as "prefer a subprocess over an in-process addon." (MEDIUM — interpretation, flagged explicitly rather than assumed.)

---

## 3. VAD — voice activity detection

### 3.1 Silero VAD

**What it is.** A small recurrent (LSTM) speech-probability model. At 16 kHz it consumes 512-sample frames (32 ms) and outputs a speech probability per frame. The model carries its own LSTM hidden state, which must be threaded through the stream and reset between independent streams. (HIGH — [Silero ONNX model mirror README](https://huggingface.co/bitsydarel/silero-vad-onnx/blob/main/README.md))

| Property | Value | Confidence |
|---|---|---|
| Licence | **MIT** — repo `LICENSE` is MIT; sherpa-onnx's VAD doc independently states "silero-vad uses MIT license" | HIGH |
| Model size | v5 ONNX **2.22 MB**; k2-fsa re-export **629 KB**; k2-fsa int8 **208 KB**; whisper.cpp ggml port `ggml-silero-v6.2.0.bin` **864 KB** | HIGH |
| Per-frame CPU | "One audio chunk (30+ ms) takes **less than 1ms** to be processed on a single CPU thread… Under certain conditions ONNX may even run up to 4-5x faster" | HIGH (upstream README) |
| Continuous cost | 1 ms per 32 ms frame ⇒ **≈1–3% of one core** (faster with int8) | MEDIUM (arithmetic over HIGH inputs) |
| Sample rates | 8 kHz and 16 kHz native | HIGH |
| I/O contract | `input` float32[1,512]; `state` float32[2,1,128]; `sr` int64 16000; `output` float32[1,1]; `stateN` out | HIGH |
| RAM | Single-digit MB model + ONNX Runtime arena (tens of MB) | MEDIUM |

**Licence caveat (MEDIUM).** The Silero README still carries a stale `License: CC BY-NC 4.0` badge in its header/bibtex, while the repository `LICENSE` file is unambiguously MIT, the PyPI classifier says "MIT License", and the HuggingFace mirror carries a verbatim MIT copy. The NC badge is a vestige from Silero's earlier CC-licensed model line. **Action:** pin an exact release and verify the `LICENSE` shipped in that tag before shipping. (HIGH that badge and LICENSE disagree; MEDIUM on which governs the v5/v6 weights.)

**How to invoke from Node:**

1. `onnxruntime-node` + the ONNX file, driven manually (~50 lines: build session, feed `input`/`state`, read `output`/`stateN`). Straightforward and fully under Cipher's control. (HIGH)
2. **`@ricky0123/vad-node`** — the canonical Node wrapper (`npm i @ricky0123 onnxruntime-node`; `require("@ricky0123/vad/dist/index.node")`). Licence ISC, but **last published ~2 years ago** and the author has stated that support for the Node build was dropped in Oct 2024 in favour of the web build. Maintenance risk. (HIGH on facts, MEDIUM on fitness)
3. **`realtime-vad`** (npm) — "realtime voice activity detection library for Node.js… utilizes the Silero VAD and onnxruntime-node". Newer than the above. Licence not verified. (LOW)
4. **`@fluidinference/fluidvad`** (MIT) — Silero v6 compiled to **pure WASM**, 1.3 MB model inside a 5.3 MB `.wasm`; "no native modules… nothing to electron-rebuild, no per-arch prebuilds, no onnxruntime peer dependency"; works in Node on Windows; exposes `createVad().push(samples)` with `SpeechStart`/`SpeechEnd` events; "~150× real-time; a 32 ms frame costs well under a millisecond". **Cleanest fit for Cipher's no-native-modules posture** — but a young package with a thin track record. (MEDIUM)
5. **sherpa-onnx's bundled VAD** — `silero_vad.onnx` (629 KB) and `silero_vad.int8.onnx` (208 KB), with the VAD API exposed through the JS/Node bindings. Free ride if sherpa-onnx is already adopted for KWS. (HIGH)
6. **whisper.cpp's built-in VAD** — `--vad` + `--vad-model` with the ggml Silero port. Zero extra runtime, applied automatically at transcription time. (HIGH)

### 3.2 WebRTC VAD

The Google WebRTC VAD is a GMM-based classifier with 4 aggressiveness modes (0–4). Fast and battle-tested in telephony. In Node:

- **`node-webrtcvad`** (MIT) — **DEPRECATED** ("stop maintaine as a public package"), requires `node-gyp` native compilation (`binding.gyp`), last published 7 years ago, ~10 weekly downloads. (HIGH)
- **`node-vad`** (MIT) — a stripped-down pure-JS port of the Chromium WebRTC VAD; supports 8/16/32/48 kHz; ~1.5k weekly downloads; last published 7 years ago. Works, but unmaintained. (HIGH)

WebRTC VAD's weakness for a desktop always-on listener is that it is a **voiced/unvoiced** classifier, not a speech classifier: it is tuned for narrowband telephony and degrades on wideband 16 kHz desktop audio with fan noise and room reverb. A reasonable *fallback*, not the right primary. (MEDIUM — derived from the algorithm's documented design and the availability of better alternatives; no head-to-head benchmark was run here.)

### 3.3 Plain energy-based VAD

RMS/peak energy over a 20–30 ms window against an adaptive noise floor. Zero model, zero licence, ~0% CPU, trivially implementable in pure JS over the raw PCM. Known weaknesses: it cannot distinguish speech from a keyboard, a fan, or music; it needs an adaptive noise-floor tracker to survive a changing room; it will not fire on quiet speech in a noisy room.

**Verdict:** use as a **cheap first-tier gate** (skip the wake/STT models entirely when the room is silent) but never as the only gate. (MEDIUM)

### 3.4 VAD recommendation

**Silero VAD is the most reliable option for a desktop always-on listener on CPU.** Two-tier design:

- **Tier 0 (continuous, ~0% CPU):** energy gate on 32 ms frames. If RMS is below the adaptive noise floor, do not run any model.
- **Tier 1 (continuous, ~1–3% of one core):** Silero VAD, used (a) online to detect speech onset/end for endpointing, and (b) at transcription time.

Engineering rule: **if the same Silero model is already in-process for endpointing, use it there rather than relying on whisper.cpp's internal VAD**, so one model drives both decisions and the segment boundaries are consistent. (MEDIUM — engineering recommendation.)

---

## 4. Wake word

### 4.1 sherpa-onnx open-vocabulary keyword spotting — **the recommended option**

**What it is.** sherpa-onnx (by Xiaomi, `k2-fsa`) is a next-gen-Kaldi inference stack covering ASR, TTS, VAD, **keyword spotting**, speaker ID and more, on ONNX Runtime, fully offline. Framework licence **Apache-2.0**. Node bindings are published as `sherpa-onnx` (WebAssembly) and `sherpa-onnx-node` (node-addon-api, native, multithreaded). Node ≥ 18 required; this machine has Node 26. (HIGH)

The critical capability is **open-vocabulary keyword spotting**: "an open vocabulary (or customized) keyword spotting system allows people using one system to detect different keywords, even if the keyword might not be in the training data." You supply a plain text file of keyword-token lines with a boosting score and a trigger threshold; **no retraining is required**. This is exactly what "Hey Cipher" needs. (HIGH)

**English model:** `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01` (trained on GigaSpeech XL, 10,000 h, BPE modelling units). (HIGH)

| Property | Value | Confidence |
|---|---|---|
| Framework licence | Apache-2.0 | HIGH |
| Model weights licence | Apache-2.0 (per the model's own in-tarball `README.md`) | MEDIUM-HIGH (third-party inspection quoted in upstream issue #3802; not confirmed by a maintainer statement) |
| Int8 encoder size | 4.6 MB (fp32: 12 MB) | HIGH |
| Int8 decoder / joiner size | 272 KB / 160 KB (fp32: 1.1 MB / 628 KB) | HIGH |
| BPE model / tokens | 240 KB / 4.9 KB | HIGH |
| **Total int8 footprint** | **≈5.3 MB on disk** | HIGH |
| Decode latency | chunk-8 model = **160 ms**; chunk-16 model = **320 ms** | HIGH |
| CPU cost | Official JS example: 3.456 s of audio decoded in 0.123 s ⇒ **RTF 0.036 (≈3.6% of one core)**, `numThreads: 1`, `provider: 'cpu'` | HIGH |
| "Hey Cipher" support | Yes — via `keywords.txt`, e.g. `▁HE Y ▁CIP HER :1.5 #0.35` | HIGH |
| Windows support | Explicitly documented ("use `sherpa-onnx-keyword-spotter.exe` for Windows"), plus Node addons | HIGH |
| Keyword generation | `sherpa-onnx-cli text2token --tokens ... --tokens-type bpe --bpe-model ... keywords_raw.txt keywords.txt` | HIGH |

**Example Node usage** (from the official `nodejs-addon-examples/test_keyword_spotter_transducer.js`): construct `new sherpa_onnx.KeywordSpotter(config)`, `kws.createStream()`, `stream.acceptWaveform({sampleRate, samples})`, then loop `while (kws.isReady(stream)) { kws.decode(stream); kws.getResult(stream).keyword }`. (HIGH)

**Unresolved licence detail — must be tracked.** Upstream issue #3802 ("License clarification requested for KWS pretrained models (gigaspeech-3.3M and zh-en-3M)") was opened 2026-07-24 and **remains open**, with the last substantive comment on 2026-10-19 still asking for a model card. Findings in-thread: the 2024 GigaSpeech tarball *does* contain a `README.md` stating Apache-2.0; the 2025 zh-en 3M tarball contains **no** `LICENSE`/`NOTICE` member at all (verified by SHA-256 against the GitHub asset digest); and the maintainer has only "updated the license in modelscope repo (Apache 2.0)". GigaSpeech's own terms restrict the *dataset* to non-commercial research while stating that models trained on it may carry independent licences. (HIGH on the facts; MEDIUM on the commercial conclusion.) **Action:** acceptable for Cipher's current private/local use; before any public distribution, either obtain written confirmation or select a model whose licence is unambiguous. (HIGH)

### 4.2 openWakeWord

**What it is.** An open-source wake-word framework: melspectrogram front-end → shared Google TFHub `speech_embedding` backbone (Apache-2.0) → a small per-keyword classifier. Models process 80 ms frames and return a 0–1 confidence score. (HIGH)

| Property | Value | Confidence |
|---|---|---|
| Code licence | Apache-2.0 | HIGH |
| **Pre-trained model licence** | **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 (CC BY-NC-SA 4.0)** — "due to the inclusion of datasets with unknown or restrictive licensing as part of the training data" | HIGH (direct quote from the README) |
| Pre-trained wake words | alexa, hey mycroft, hey jarvis, hey rhasspy, "what's the weather", "set a 10 minute timer" — **no "hey cipher"** | HIGH |
| Target performance | <0.5 false-accepts/hour, <5% false-rejects at threshold 0.5 | HIGH (upstream's own stated target) |
| CPU | "a single core of a Raspberry Pi 3 can run 15-20 openWakeWord models simultaneously in real-time" | HIGH |
| Bundled VAD | Silero VAD (MIT) — `vad_threshold` gates predictions on speech, "can significantly reduce false-positive activations in the presence of non-speech noise" | HIGH |
| Windows | "On Windows, only onnxruntime is installed due to a lack of support for modern versions of tflite" | HIGH |
| JS support | "not currently on the roadmap"; the official workaround is browser capture → WebSocket → Python backend | HIGH |
| Custom models | Trainable in <1 h via Colab on 100% synthetic speech; the shared backbone is frozen Apache-2.0 | HIGH |

**Verdict: licence red flag.** The *code* is fine; the *shipped weights* are non-commercial, and there is no "Hey Cipher" model. If Cipher wants its own wake word it would have to **train** one — and if it did so using the openWakeWord pipeline (Apache-2.0 backbone + a permissive synthetic-speech source), the resulting classifier would plausibly be permissively licensed. That is a real path, but it is a project, not a dependency. (MEDIUM on the licensing conclusion of a self-trained model; HIGH on the facts above.)

### 4.3 Picovoice Porcupine — **disqualified for Cipher**

The SDK code is Apache-2.0 and the engine runs fully on-device. The disqualifier is account/licence policy:

> "The AccessKey is validated when the engine is initialized, before offline data processing, and is also used to enforce usage limits. **The SDK does not run without a valid key.** After Free Tier AccessKeys are disabled on June 30, 2026, features using those keys will stop working. Going forward, we'll be focusing on our core business, enterprise deployments. **There is no non-commercial tier planned.**"
> — Picovoice employee (`dilekarasoy`), [Picovoice/porcupine#1574](https://github.com/Picovoice/porcupine/issues/1574), 2026-05-25 (HIGH)

Additional terms-of-use friction: custom wake words are trained in **Picovoice Console** (a cloud service); the Terms state that "If and when the device is connected to the Internet, the usage data will be pushed to a Picovoice server"; and the Terms prohibit sublicensing/transferring the Services to third parties and prohibit using the Services to train or develop ML models without written consent. (HIGH)

**Verdict: cannot be used.** It is the accuracy reference — openWakeWord's own FPR/FRR comparison plots Porcupine as the commercial benchmark — but it requires a paid, account-bound, usage-metered licence, which is exactly the dependency Cipher's local-first, no-account posture forbids. If Cipher ever ships commercially, the next paid tier was reported at **USD 899/month** for 1,000 monthly active users. (MEDIUM on pricing — third-party aggregator; Picovoice's own pricing page did not render during this research.)

### 4.4 Energy + keyword-phrase approach

Energy-gate the room, then run a tiny ASR on the gated audio and string-match "hey cipher". This is **not** a wake word: it cannot run continuously without either a full ASR model in the always-on path (far too expensive) or a full STT pass on every utterance — which means the assistant transcribes everything the operator says, including half-hearsed mutterings. Bad for privacy, bad for cost, and it defeats the point of a wake word. Useful only as a *secondary* confirmation after a cheap trigger. (MEDIUM)

### 4.5 Wake-word recommendation

**sherpa-onnx open-vocabulary KWS with the GigaSpeech English model and a `keywords.txt` containing `HEY CIPHER`.**

- No commercial dependency, no account, no cloud call, no training.
- ~5.3 MB int8 model, ~3.6% of one core, 160–320 ms detection latency.
- Runs in-process via `sherpa-onnx-node` (native addon), or via the WASM build (`sherpa-onnx`) if a native-free inference path is also wanted.
- **Caveat to record:** the model-weight licence question (issue #3802) is still open upstream.

**Does the wake engine need to run continuously?** Yes — a wake word is by definition a continuous detector, and Cipher's product direction is "always-ready". Unlike cloud streaming this costs ~3.6% of one core and **zero network bandwidth**; the mic PCM never leaves the process. (HIGH on cost; HIGH on the design consequence.)

**Idle CPU cost of the always-on path:** Silero VAD (~1–3% of a core) + sherpa-onnx KWS (~3.6% of a core) + PCM ingest/resampling (~1–2%, estimate) ⇒ **roughly 5–9% of one core** when idle. On a 6-core i7 that is well under 2% of total CPU. (MEDIUM — derived from HIGH component figures; must be measured.)

---

## 5. STT — speech to text

### 5.1 whisper.cpp

**What it is.** A plain C/C++ reimplementation of OpenAI's Whisper with no external dependencies. Licence **MIT**. Supported platforms include **Windows (MSVC and MinGW)**. It ships several executables: `whisper-cli` (transcribe a file), **`whisper-server`** (HTTP `/inference` endpoint), `whisper-stream` (real-time, requires SDL2), and `whisper-bench`. (HIGH)

**Model sizes and memory (from the official README):** (HIGH)

| Model | Disk | RAM |
|---|---|---|
| tiny | 75 MiB | ~273 MB |
| base | 142 MiB | ~388 MB |
| small | 466 MiB | ~852 MB |
| medium | 1.5 GiB | ~2.1 GB |
| large | 2.9 GiB | ~3.9 GB |

**Built-in VAD — a major operational win.** `whisper-cli --vad --vad-model <silero.ggml>` performs VAD first, extracts only speech segments, and passes them to Whisper: "This reduces the amount of audio data that needs to be processed by whisper and can **significantly speed up the transcription process**." Tunable via `--vad-threshold`, `--vad-min-speech-duration-ms`, `--vad-min-silence-duration-ms`, `--vad-max-speech-duration-s`, `--vad-speech-pad-ms`, `--vad-samples-overlap`. Model: `ggml-silero-v6.2.0.bin` (864 KB), downloadable on Windows via `models\download-vad-model.cmd silero-v6.2.0`. (HIGH)

**Acceleration:** CUDA (`-DGGML_CUDA=1`), Vulkan, OpenBLAS (`-DGGML_BLAS=1`), OpenVINO, and integer quantisation (`q5_0` etc. via the `quantize` tool). (HIGH)

**Node invocation options:**

- (a) **Subprocess `whisper-cli`** — write a 16-bit WAV, run the exe, parse stdout. Simplest, no native module, but pays process-start + model-load cost per utterance.
- (b) **Subprocess `whisper-server`** — long-lived HTTP server; Node POSTs WAVs to `/inference`. Keeps the model warm (avoids the load cost per utterance) and gives a clean process boundary. (HIGH)
- (c) **In-process node addon** — whisper.cpp ships `bindings/javascript` (node-addon-api). Requires a native build. (HIGH)
- (d) **The npm package `whisper.cpp`** — **do not use.** Version 1.0.3, last published 4 years ago, is an Emscripten/WASM build requiring `node --experimental-wasm-threads --experimental-wasm-simd`, and its own README calls the API "very rudimentary". Its published timing (encode 8.58 s for 11 s of audio) is far slower than a native build. (HIGH)
- (e) **ffmpeg's `whisper` filter** — *this machine's* ffmpeg 9.0.2 already contains it. Verified locally: `ffmpeg -h filter=whisper` exposes `model`, `language`, `translate`, `queue`, `use_gpu`, `gpu_device`, `destination`, `format` (text|srt|json), `max_len`, **`vad_model`**, **`vad_threshold`**, **`vad_min_speech_duration`**, **`vad_min_silence_duration`**. One process can do capture → VAD → STT → JSON out. (HIGH)

### 5.2 Model-size fit for GTX 1060 6GB *and* CPU-only fallback

**WER data — two independent measurements. Read the context of each.** (MEDIUM-HIGH)

| Model | ESB-average WER | Reverb-benchmark clean WER |
|---|---|---|
| whisper-tiny | 22.01% | 54.88% |
| whisper-base | 17.67% | 46.50% |
| whisper-small | 15.89% | 35.88% |
| whisper-medium | 15.12% | 30.06% |
| whisper-large-v3 | — | 29.00% |

The first column is average WER on the ESB datasets reported by the Lite-Whisper model card. The second is the Whisper-RIR-Mega paired clean/reverberant benchmark (arXiv 2603.02252; 1600 samples, beam 5, CPU, FP16 disabled, English). The reverb column is deliberately hostile — it represents a far-field desktop room capture with room impulse response, which is exactly Cipher's environment. The ordering is consistent across both: **small is ~10 points better than base; base ~8 points better than tiny**; and the reverb penalty is *largest* for tiny (15.5 pp) — tiny degrades worst exactly where Cipher lives. (MEDIUM-HIGH)

**Fit analysis for this machine:**

- **GTX 1060 6GB:** `ggml-small.en` (~852 MB RAM, 466 MiB disk) fits comfortably. `medium` (~2.1 GB) also fits but is slow to start and unnecessary. The GTX 1060 is **Pascal** — compute capability 6.1, **no tensor cores** — so fp16 tensor-core paths are unavailable and fp16 arithmetic is emulated. Prefer **fp32 or int8 on GPU**, or **CPU fp32** for base/small. (MEDIUM — Pascal capability is well established; the specific fp16 penalty is inference.)
- **CPU-only fallback:** `ggml-base.en` (142 MiB disk, ~388 MB RAM) is the correct default. `small.en` on this i7-class CPU is workable for short utterances but visibly slower.
- **Recommendation:** **`ggml-base.en` as the always-available CPU default; `ggml-small.en` as an opt-in "accurate" model** for dictation-length input; `ggml-tiny.en` only as a latency escape hatch. (MEDIUM-HIGH)

### 5.3 Is VAD-gating materially better than transcribing fixed windows?

**Yes — materially, on every axis.** (HIGH)

1. **Accuracy.** Whisper is trained on 30-second windows. Feeding a fixed short window that is mostly silence is out-of-distribution and is the classic trigger for Whisper's hallucination behaviour (repeating the prompt, or emitting unrelated text). A VAD-delimited segment with padding is in-distribution.
2. **Latency.** whisper.cpp's own docs: VAD "significantly speed[s] up the transcription process" by removing non-speech audio before the encoder runs. (HIGH)
3. **Cost.** You pay for speech, not for room tone.
4. **Hallucination suppression.** Silero VAD with `min_silence_duration_ms` / `min_speech_duration_ms` rejects non-speech bursts and short clicks — the main cause of spurious "speech" segments.

**Conclusion: VAD-gate first, always. Never transcribe a fixed window.** (HIGH)

### 5.4 faster-whisper

CTranslate2-based reimplementation of Whisper, **MIT**. No FFmpeg install needed (PyAV bundles the libraries). Requires Python ≥ 3.9. Official benchmarks (13 min of audio): on GPU with large-v2, `int8` = 59 s / 2926 MB VRAM; on CPU with **small** (i7-12700K, 8 threads), fp32 = 2m37s / 2257 MB, **int8 = 1m42s / 1477 MB**, int8 with batch 8 = 51 s / 3608 MB. (HIGH)

**Assessment for Cipher:** an excellent engine, but it drags a **Python + CTranslate2 runtime into the always-on voice path**, in a product that is currently pure Node with zero runtime dependencies. The box has Python 3.10/3.11/3.13, so it *could* run — but venv management, a second model registry, and a Python subprocess in the hot path are real operational cost for an engine whisper.cpp already covers in one static binary. **Rejected for the always-on path; acceptable as an offline batch-transcription engine** for long recordings where accuracy beats latency. (MEDIUM-HIGH)

### 5.5 Newer small models worth considering

| Model | Params / size | Licence | Accuracy | Fit for Cipher | Confidence |
|---|---|---|---|---|---|
| **Moonshine tiny** | 27M params; sherpa-onnx int8 bundle **125 MB** (preprocess 6.8 MB + encoder 18.2 MB + cached decoder 45.2 MB); q8_0 build **32.8 MB**; peak memory 292 MB; **37.2× real-time** | **MIT** (upstream `usefulsensors/moonshine`; a verbatim MIT LICENSE is bundled inside the sherpa-onnx model directory) | "reports greater accuracy than existing ASR systems of comparable scale on standard benchmarks"; below Whisper base in absolute terms | **Strong candidate for an ultra-light CPU-only tier.** 32.8 MB q8_0 at 37× realtime is dramatically lighter than whisper-base.en. English-only in v1; v2 adds 8 languages. Caveat: "can occasionally hallucinate or repeat on very short or clipped segments" | MEDIUM-HIGH |
| **Parakeet TDT 0.6B** (int8) | ~0.66 GB download; "Peak RAM noticeably higher than download size" | NeMo models are typically CC-BY-4.0, but one HF card for the *Unified* variant states **"License: NVIDIA Proprietary"** — **treat as a licence red flag** | Highest accuracy of this set on English | Too heavy for the always-on path on a 16 GB box; optional "accurate" tier only, and only after the licence is cleared | MEDIUM (size), MEDIUM-LOW (licence) |
| **Qwen3-ASR 0.6B int8** | 0.6B params, int8 encoder + decoder | **Apache-2.0** (base `Qwen/Qwen3-ASR-0.6B`) | Multilingual, 30+ languages | Redundant for an English-first assistant and too heavy for the always-on path; interesting only if multilingual becomes a requirement | MEDIUM-HIGH (licence), MEDIUM (fit) |
| **Lite-Whisper** | Compressed Whisper via LiteASR (tiny 7.63M encoder, small 87M encoder) | MIT-ish (model card present) | tiny 23.95% vs Whisper-tiny 22.01% ESB WER — essentially parity | Marginal gain over plain Whisper; adds a second toolchain | LOW-MEDIUM |

**Verdict:** keep **whisper.cpp** as the STT engine. Add **Moonshine tiny** only if a genuinely ultra-light CPU tier is needed. Defer Parakeet and Qwen3-ASR until a specific requirement justifies them, and clear their licences first. (MEDIUM-HIGH)

---

## 6. TTS — text to speech

### 6.1 The status quo: Windows SAPI

Cipher already speaks via `powershell.exe -File speak.ps1` (`src/capabilities/voice.mjs:39-45`), using `System.Speech.Synthesis.SpeechSynthesizer`. This path is **already working**, has **no licence risk** (Windows OS component), requires **no new dependency**, and already supports rate/volume/voice selection and interruption via `child.kill()`. (HIGH — verified by reading `src/capabilities/voice.mjs` and `src/capabilities/ps/speak.ps1`.)

Quality: SAPI's built-in voices are legacy formant synthesis — intelligible and reliable, and famously "robotic". Many Windows 11 installs also carry the higher-quality **Microsoft OneCore / Neural** voices that are *not* exposed through `System.Speech`. Worth probing on this machine: upgrading the *existing* path may deliver most of Piper's quality gain at zero licence cost. (MEDIUM — needs a local probe.)

### 6.2 Piper

**What it is.** A fast, local neural TTS system (VITS + embedded espeak-ng phonemiser), ONNX-based, CPU-only, optimised for Raspberry Pi-class hardware. (HIGH)

| Property | Value | Confidence |
|---|---|---|
| **Engine licence (current)** | **GPL-3.0** — `OHF-Voice/piper1-gpl` | HIGH |
| Engine licence (archived) | MIT — `rhasspy/piper`, now read-only; its README states "Development has moved: https://github.com/OHF-Voice/piper1-gpl" | HIGH |
| Voices repo licence | `rhasspy/piper-voices` repo metadata says MIT, **but each voice has its own `MODEL_CARD` carrying the dataset's licence** — "Piper is intended for text to speech research, and does not impose any additional restrictions on voice models. Some voices may have restrictive licenses" | HIGH |
| Example voice licence | `en_US-lessac-medium` MODEL_CARD points to the **Blizzard 2013 lessac dataset licence** (a research-corpus licence), *not* to a permissive commercial licence | HIGH (that the MODEL_CARD points there); LOW (whether that licence permits commercial use — the licence page did not load during this research) |
| Model size example | `en_US-libritts-high.onnx` = **137 MB** (+ 20.2 KB config); `en_US-lessac-medium` is materially smaller | HIGH |
| Quality tiers | low = 16 kHz; medium = 22,050 Hz; high = 22,050 Hz, larger model | HIGH |
| CPU speed | RTF ≈ **0.2 on x86 desktop** (5× faster than real-time); ≈1.0 on Pi 4 | MEDIUM (third-party documentation, not an upstream benchmark) |
| VRAM | 0 — CPU only | MEDIUM |
| Node invocation | `pip install piper-tts` → CLI `piper --model X.onnx --output_file out.wav` with text on stdin; also an HTTP web-server mode and a C/C++ `libpiper` | HIGH |
| Windows | The Python package is cross-platform; `piper-tts` is pip-installable on Windows | MEDIUM-HIGH |

**Verdict: Piper is a quality upgrade with a licence tax.**

- As an **optional, user-selected, off-by-default voice**, running the GPL-3.0 engine as a **separate process** (the CLI), the coupling to Cipher's own code is weak. Defensible for a personal tool. (MEDIUM — not legal advice.)
- As a **linked library inside a distributed Cipher product**, GPL-3.0 is a hard no. (HIGH)
- The **per-voice licence is a separate and unresolved question** and must be checked per voice, not per repo. (HIGH)

### 6.3 TTS recommendation

**Keep Windows SAPI as the default and the fallback. Add Piper only as an explicitly opt-in "neural voice" with its licence shown to the user.**

1. SAPI already works, has zero licence risk, and needs no new runtime.
2. Piper's engine licence changed MIT → GPL-3.0; a material regression for a product with commercial ambitions.
3. Piper's per-voice licences are a second, separate risk.
4. The realistic quality gap can first be attacked by **probing for better Windows voices** (OneCore/Neural) — free, no licence, no dependency.

**Is SAPI good enough as a fallback?** Yes — comfortably. For an assistant whose TTS is a delivery mechanism rather than a product feature, SAPI's intelligibility and reliability outweigh Piper's naturalness. Piper is worth adding later if (a) the licence question is settled for a specific voice, and (b) the product genuinely needs a brand voice. (MEDIUM-HIGH)

---

## 7. Integration reality — the Node.js always-listening loop

### 7.1 The shape of the loop

```
              ┌───────────────────────────────────────────────────┐
              │  ALWAYS-ON  (mode = WAKE)                         │
              │                                                   │
 mic device ─▶│  capture process ──▶ PCM s16le 16 kHz mono      │
              │      (ffmpeg -f dshow)             │              │
              │                                   ▼              │
              │                        ┌───────────────────────┐  │
              │                        │ Tier 0: energy gate  │  │
              │                        │ (32 ms, RMS vs floor) │  │
              │                        └───────────┬───────────┘  │
              │                                    │ (speech?)     │
              │                                    ▼               │
              │                        ┌───────────────────────┐  │
              │                        │ Tier 1: Silero VAD    │  │
              │                        │ + sherpa-onnx KWS     │  │
              │                        │   → "HEY CIPHER"?     │  │
              │                        └───────────┬───────────┘  │
              └─────────────────────────────────────┼──────────────┘
                                                    │ wake
                              mode = LISTENING  (mic hot, visible)
                                                    │
                            ┌───────────────────────┴────────────────┐
                            ▼                                        │
                  ┌──────────────────┐                                │
                  │ endpoint on      │  silence > N ms                │
                  │ speech end      │                                │
                  └────────┬─────────┘                                │
                           ▼                                          │
                  ┌──────────────────┐                                │
                  │ whisper-server / │  (VAD-gated segment)           │
                  │ whisper-cli      │                                │
                  └────────┬─────────┘                                │
                           ▼                                          │
             TRANSCRIBING ──▶ THINKING ──▶ SPEAKING ─────────────────┘
                                                    (back to ALWAYS-ON)
```

**Key state transitions.** `MUTED` short-circuits everything — the capture process is not even spawned. `WAKE_READY` means the capture process is running and the KWS model is loaded, but **nothing is written to disk and nothing is transcribed**. `LISTENING` means the capture is hot *and* the utterance is being buffered for STT. (HIGH — this is the direct consequence of the state model in §8.)

### 7.2 Mic capture options on Windows, compared

| # | Option | No native npm module? | CPU cost | Latency | Reliability | Licence | Verdict |
|---|---|---|---|---|---|---|---|
| **1** | **ffmpeg `-f dshow`** → raw PCM on stdout | **Yes** (spawn a binary; no addon) | Low — one resampler pass | Very low (streaming) | **High on this machine** — ffmpeg 9.0.2 already installed; dshow enumerates both `Microphone (Realtek High Definition Audio)` and `Stereo Mix (Realtek High Definition Audio)`; verified by direct probe | This ffmpeg build is **GPL** (`--enable-gpl`); spawning it as a separate process is a weak coupling, but it is still a GPL binary | **RECOMMENDED** |
| **2** | **PowerShell + NAudio** (WASAPI) helper process | Yes (PowerShell is a subprocess; NAudio is a MIT .NET library) | Low–medium | Very low | Medium — requires NAudio.dll present (NuGet or vendored); `WasapiCapture` / `WasapiRecorder` are the documented WASAPI entry points | **MIT** — "you can use it in whatever project you like including commercial projects" | **Recommended fallback** when a zero-external-binary capture is required |
| **3** | **PowerShell + WinRT `Windows.Media.Audio.AudioGraph`** | Yes | Low | Very low | Medium — WinRT projection from PowerShell 5.1 is awkward (`IAsyncOperation` marshalling); `AudioGraph.CreateDeviceInputNodeAsync` is the documented API | Windows OS component | **Viable third option** — lowest external dependency, highest implementation friction |
| **4** | **`node-record-lpcm16`** / `node-audiorecorder`** | Yes | Low | Low | **Low on this machine** — both require **SoX** on PATH, and SoX is **not installed**; upstream notes Windows SoX 14.4.2+ has a "continues recording" problem and 14.4.1 is the known-good version | ISC / MIT | **Rejected** (missing SoX; and `node-audiorecorder` is marked unmaintained) |
| **5** | **Native npm mic modules** (`mic`, `node-cpal`, `decibri`) | **No** — native addons | Low | Low | Medium — prebuild/ABI churn on Windows, `node-gyp` toolchain requirement | varies | **Rejected by the brief** for capture (note: sherpa-onnx's own mic example uses `node-cpal`) |

### 7.3 Recommendation and its interface

**Recommended capture mechanism: a spawned `ffmpeg` process emitting raw PCM on stdout.**

Rationale: it is already installed; it is the only one of the four options with **zero new dependencies**; it is verified working on this machine's exact devices; and this particular ffmpeg build already contains the `whisper` filter with VAD options, so a second ffmpeg invocation can do capture → VAD → STT → JSON in one process if a simpler path is wanted later.

**Proposed Node interface** (shape only — this is research, not implementation):

```
capture.start(deviceName)  → spawns: ffmpeg -hide_banner -loglevel error \
                                  -f dshow -i audio="<device>" \
                                  -ac 1 -ar 16000 -f s16le -
capture.stream            → Readable of raw Int16LE PCM @ 16 kHz mono
capture.stop()            → child.kill(); resolves when stdout ends
```

Framing rules on the Node side:
- Accumulate bytes into a **512-sample (1024-byte) frame buffer** = exactly one Silero VAD frame at 16 kHz.
- Feed each complete frame to the VAD model, threading LSTM state.
- Feed **the same frames** to the sherpa-onnx KWS stream (`acceptWaveform`).
- Maintain a **rolling PCM ring buffer** (e.g. 30 s) so that when a wake phrase is detected, the utterance that triggered it is not lost. This is the single most commonly missed detail in voice-assistant implementations: **the wake word is part of the utterance**, and the operator's actual command usually begins *during* or immediately after the wake phrase.
- Endpoint the utterance on `min_silence` (e.g. 700 ms of VAD-negative frames) or a hard cap (e.g. 30 s), then extract the speech-only span, write a 16-bit mono 16 kHz WAV, and hand it to the STT process.

**Alternative capture interface** if ffmpeg must not be a dependency: a PowerShell helper that loads NAudio and streams PCM to stdout, with the identical Node-side interface. The only change on the Node side is the command line and a WAV-header skip. (MEDIUM-HIGH)

### 7.4 What "no native npm modules" should mean in practice

- **Capture:** must be a subprocess (ffmpeg / PowerShell+NAudio / PowerShell+WinRT). No npm addon. ✔ satisfiable.
- **Inference:** prefer subprocesses. `whisper-server` and `whisper-cli` are subprocesses. `sherpa-onnx-node` is a native addon, but sherpa-onnx also ships a **WebAssembly** build (`sherpa-onnx` on npm) with the identical API surface, so a strictly-native-free inference path exists too. (HIGH — the WASM build is documented and published, though the addon build is the one with multithreading.)
- **Verdict:** a fully native-free voice stack is technically achievable (ffmpeg + WASM sherpa-onnx + whisper.cpp subprocess). The recommendation is nonetheless the native addon for sherpa-onnx, because the WASM build "does not support multiple threads" and the KWS decode is the one part where threading matters. (MEDIUM)

---

## 8. Honest state model

### 8.1 The states Cipher should expose

The existing `src/capabilities/audio.mjs` already has a `MODES = ['OFF', 'PUSH_TO_TALK', 'CONVERSATION']` axis and a `hot` flag, and `src/capabilities/voice.mjs` publishes `{type:'voice', speaking:true|false}` events plus `bus.state('speaking'|'idle')`. The voice stack needs a **finer, truthful state machine**. Recommended:

| # | State | Mic open? | Audio buffered? | Audio persisted? | On the wire? | Truthful UI copy |
|---|---|---|---|---|---|---|
| 0 | **`MUTED`** | **No** | No | No | No | "Microphone off" — hard stop, capture process not running |
| 1 | **`OFF`** | No | No | No | No | "Voice input disabled" (mode = OFF) |
| 2 | **`WAKE_READY`** | **Yes** | Ring buffer in RAM only | **No** | No (local only) | "Listening for 'Hey Cipher' — microphone is open" |
| 3 | **`LISTENING`** | **Yes** | Yes, utterance buffer | **No** (RAM only) | No | "Recording your request — speak now" + elapsed timer |
| 4 | **`TRANSCRIBING`** | Yes (still hot, but VAD-endpointed) | Segment extracted | **No** | No | "Transcribing…" |
| 5 | **`THINKING`** | Yes (idle capture resumes) | No | No | No | "Thinking…" |
| 6 | **`SPEAKING`** | Yes (capture continues; **echo must be suppressed** — see below) | No | No | No | "Speaking…" |
| 7 | **`ERROR_MIC`** | Attempted | — | — | — | "Microphone unavailable: <reason>" — honest, actionable |
| 8 | **`ERROR_MODEL`** | Maybe | — | — | — | "Voice model not loaded: <reason>" |

Two additional sub-states worth exposing because they are the truth about *what the mic is doing*: `WAKE_READY_NO_WAKEWORD` (mic open but the wake model is unavailable, so the mic is open but nothing can trigger it — this must be surfaced, because an open mic with no wake word is the worst privacy posture) and `PUSH_TO_TALK_ARMED` (mic closed until the operator presses the key).

### 8.2 What the UI must show — the no-hidden-recording rules

1. **A persistent, always-visible microphone indicator** whenever the mic is open — i.e. visible in `WAKE_READY` and `LISTENING`, not only while recording a file. The existing `audio.mjs` comment says "the microphone is NOT permanently hot" and "never silent, badge is shown"; that promise only holds if the badge appears in `WAKE_READY` too. (HIGH — this is the single most important UI change the voice stack forces.)
2. **The exact state**, not a generic "on". `WAKE_READY` and `LISTENING` must be visually distinct. A user must never be able to confuse "the mic is open and I might be heard" with "the mic is closed".
3. **A one-click MUTE that is always reachable**, and that takes effect immediately (kill the capture process, not just a flag). Mute must survive a restart in the muted state.
4. **A visible transcript** of what was heard, as it is transcribed, with an obvious "that is what I heard" affordance.
5. **A visible retention policy.** State in the UI: "audio is buffered in memory only and discarded after transcription" — because that is the truth if implemented that way. If any audio *is* written to disk (for debugging, say), say so and say where.
6. **No hidden recording during `THINKING` or `SPEAKING`.** These states still have the mic open (for barge-in), and the UI must say so — otherwise "always-on" becomes "secretly on".
7. **A visible log of every transcription and every outbound network call**, so the "local-first" claim is auditable by the operator rather than asserted.

### 8.3 The echo problem (a real trap)

If the mic is open while Cipher speaks, the wake-word engine can hear Cipher's own TTS and either (a) trigger itself, or (b) transcribe Cipher's voice as the operator's command. Two standard mitigations:

- **Half-duplex gating (simplest, recommended):** while `SPEAKING`, pause the wake-word decoder and the STT trigger; resume on barge-in detection or on speech end. The mic stays *open* (so the "microphone is on" indicator stays honest) but the decoder is gated. (MEDIUM-HIGH — this is standard practice; the exact barge-in strategy is a design decision.)
- **Echo cancellation:** capture system audio as well as mic via Stereo Mix (this machine **has** Stereo Mix) and subtract it, or use the `Stereo Mix` device for reference capture. (MEDIUM — the device exists, verified by probe.)

Note that `src/capabilities/voice.mjs` already supports `stop()`/`interrupt()` (kill the utterance) — the barge-in half of this is already in the codebase's vocabulary. (HIGH — verified by reading the file.)

---

## 9. Always-stream-to-cloud vs. local stack

### 9.1 Side-by-side

| Dimension | Always streaming raw mic to cloud STT | Local wake + local VAD + local STT | Verdict for Cipher |
|---|---|---|---|
| **Privacy** | Raw audio leaves the device continuously, including everything said when the assistant is not addressed. Google separately prices STT "with data logging" vs "without data logging" — the existence of that split is itself evidence that the default path retains audio. (HIGH) | Audio never leaves the process. Only VAD-delimited speech segments are transcribed, and they never leave the machine at all. | **Local wins, decisively.** This is Cipher's stated product direction and it is also the correct default for an always-on device. |
| **Latency** | Round-trip: capture → encode → upload → server queue → model → download → render. Every wake word pays it. Typically 300 ms–1 s+ for the wake detection alone. (MEDIUM) | Wake detection: 160–320 ms of *model* latency, no network. Transcription: local CPU/GPU. End-to-end is bounded by local compute only. | **Local wins.** An always-on assistant that needs the network to hear you is an assistant that stops working when the network does. |
| **Cost** | Priced per minute of audio processed. Google Cloud STT v2 Standard is **$0.016/minute** for the first 500,000 minutes/month; Dynamic Batch is **$0.003/minute**; the V1 "with data logging" tier is $0.016/minute after 60 free minutes. An always-on mic running 8 hours/day processes ~17,280 minutes/month ≈ **US$276/month**, and *always-on means you pay for silence too*. (HIGH for the prices; MEDIUM for the volume arithmetic) | Zero per-minute cost. One-time disk: ~5.3 MB wake model + 142–466 MiB STT model + ~1–2 MB VAD model. | **Local wins.** The cloud bill scales with the operator's silence. |
| **CPU (client)** | Low client CPU (just capture + encode). The CPU cost is paid by the vendor. | Always-on path ≈ **5–9% of one core** (energy gate + Silero VAD + sherpa-onnx KWS + PCM ingest). Transcription is bursty and only on speech. | **Local costs CPU, cloud costs money and privacy.** On a 6-core i7 the local cost is well under 2% of total CPU. (MEDIUM — derived from HIGH component figures; must be measured on this box.) |
| **Bandwidth** | Constant upload of the mic stream. (MEDIUM) | Zero. | **Local wins.** |
| **Accuracy** | Generally best-in-class, especially for accents, noise and rare vocabulary. | whisper-base.en ≈ 17.67% WER (ESB avg) / 46.50% (hostile reverb bench); whisper-small.en ≈ 15.89% / 35.88%. | **Cloud wins on raw accuracy** — this is the honest trade. But the gap is what §10's model ladder is for. |
| **Availability** | Requires network. | Works offline, always. | **Local wins.** |
| **Wake word** | Requires either a cloud KWS or streaming to a cloud ASR just to detect the wake phrase — meaning audio is *always* being sent. | Local KWS on a 3.3M-parameter model. | **Local wins decisively.** |
| **Vendor dependency** | API keys, quotas, regional endpoints, data-residency terms, price changes. | None. | **Local wins.** |

### 9.2 The honest counter-argument

The strongest case for cloud is **accuracy on hard audio**: far-field mics, heavy accents, overlapping speakers, and domain vocabulary. whisper-base.en at 46.50% WER on the hostile reverb benchmark is not good enough to hide behind, and a personal assistant that mishears commands is worse than one that is slow. Two mitigations that keep the local posture:

- **Model ladder:** base.en by default, small.en on demand or when confidence is low, and escalate to cloud only on explicit request. (MEDIUM-HIGH)
- **Explicit cloud routing:** a single, visible, user-initiated action ("transcribe this last take with cloud") that (1) is visible in the UI, (2) shows exactly what will be sent, (3) is logged, and (4) requires a fresh confirmation each time. Not an automatic fallback. (HIGH — this is the design that keeps "local-first" a property rather than a slogan.)

### 9.3 Recommendation

**Local, always.** Wake locally, VAD locally, transcribe locally. Cloud is reachable only through an explicit, visible, logged, per-request route — never as an automatic fallback, never as a continuous stream. If Cipher ever adds a cloud path, it must be a **user-initiated action on a specific captured segment**, not a background behaviour.

---

## 10. Recommended stack

| Role | Technology | Why | Licence | Footprint | Confidence |
|---|---|---|---|---|---|
| **Mic capture** | **ffmpeg 9.0.2 `-f dshow`** (spawned subprocess, raw s16le 16 kHz mono on stdout) | Already installed and verified on this machine; exposes the real mic and Stereo Mix; no npm addon; zero new dependencies; stops/starts cleanly via `child.kill()` | ffmpeg build here is **GPL** (`--enable-gpl`); spawning as a separate process is a weak coupling | ~20–40 MB RSS; <1% of one core | HIGH |
| **Mic capture (fallback)** | **PowerShell + NAudio (WASAPI)** helper process | Zero external binary beyond Windows itself; MIT; native WASAPI path | **MIT** (NAudio) | ~30–60 MB RSS | MEDIUM-HIGH |
| **Tier-0 gate** | **Energy/RMS vs adaptive noise floor**, pure JS | Near-zero cost; keeps the models idle in a silent room | n/a (own code) | negligible | MEDIUM |
| **VAD (online)** | **Silero VAD v5 ONNX** via `onnxruntime-node` (or sherpa-onnx's bundled `silero_vad.int8.onnx`, 208 KB) | Best accuracy/latency on CPU for speech (not just voicing); <1 ms per 32 ms frame; MIT; 8/16 kHz; LSTM state is cheap to thread | **MIT** | 0.2–2.2 MB model; tens of MB ONNX arena | HIGH |
| **VAD (transcription-time)** | **whisper.cpp `--vad`** with `ggml-silero-v6.2.0.bin` | Zero extra runtime; applies VAD before the encoder; "significantly speeds up" transcription; avoids Whisper's out-of-distribution-window hallucinations | **MIT** (model) | 864 KB model | HIGH |
| **Wake word** | **sherpa-onnx open-vocabulary KWS**, `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01` (int8), keywords file = `HEY CIPHER` | "Hey Cipher" needs **no training** — just a text file; Apache-2.0 framework; runs offline with no account; RTF 0.036; 160–320 ms latency | **Apache-2.0** (framework, HIGH) / **Apache-2.0 per the model's in-tarball README** (MEDIUM-HIGH) — upstream clarification issue #3802 still open | ≈5.3 MB int8 on disk; ~3.6% of one core | HIGH on capability; MEDIUM-HIGH on model-weight licence |
| **Wake word (rejected)** | openWakeWord | No "Hey Cipher" model; pre-trained weights are **CC BY-NC-SA 4.0** | Apache-2.0 code / **CC BY-NC-SA 4.0 models** | small | HIGH (that it is disqualified) |
| **Wake word (rejected)** | Picovoice Porcupine | Free Tier discontinued 2026-06-30; "**no non-commercial tier planned**"; AccessKey validated at init so it will not run without a paid key | Apache-2.0 SDK, but **requires a paid commercial licence** | tiny | HIGH |
| **STT (default)** | **whisper.cpp `whisper-cli` / `whisper-server`** with `ggml-base.en` | MIT; Windows builds (MSVC/MinGW); one static binary; base.en is the right CPU-only point (17.67% WER ESB avg) | **MIT** | 142 MiB disk, ~388 MB RAM | HIGH |
| **STT (accurate tier)** | same, `ggml-small.en` (opt-in / on GPU) | ~10 WER points better than base; fits 6 GB VRAM | **MIT** | 466 MiB disk, ~852 MB RAM | HIGH |
| **STT (ultra-light tier)** | **Moonshine tiny** via sherpa-onnx (MIT), q8_0 32.8 MB | 27M params, 37× realtime, MIT — the fallback when even base.en is too heavy | **MIT** | 32.8 MB (q8_0); 125 MB int8 bundle; 292 MB peak RAM | MEDIUM-HIGH |
| **STT (rejected for hot path)** | faster-whisper (CTranslate2) | Excellent engine, but adds a Python runtime + second model registry to an always-on path that is otherwise pure Node | **MIT** | int8 small: 1477 MB RAM | HIGH (on facts), MEDIUM-HIGH (on rejection) |
| **TTS (default)** | **Windows SAPI** — the existing `speak.ps1` path | Already works; no licence risk; no new dependency; interruptible today | Windows OS component | negligible | HIGH |
| **TTS (optional)** | **Piper** (`piper-tts` CLI, separate process), off by default | Neural quality; CPU-only; easy to add | **GPL-3.0 engine** (HIGH) + **per-voice dataset licence** (unresolved for `lessac`; LOW) | ~60–140 MB per voice model | MEDIUM-HIGH |
| **STT orchestration** | **ffmpeg `whisper` filter** (already in this build) — optional fast path | One process does capture → VAD → STT → JSON; `vad_model`, `vad_threshold`, `vad_min_speech_duration`, `vad_min_silence_duration` all exposed | follows ffmpeg (GPL build here) | same model | HIGH (filter present, verified locally) |

**Total always-on disk footprint (recommended path):** ~5.3 MB (wake) + ~1 MB (VAD, two copies of a small model) + 142 MiB (base.en) + runtime binaries ≈ **~160 MB**. RAM at idle: capture process (~40 MB) + ONNX Runtime (~50 MB) + sherpa-onnx (~50 MB) ≈ **~150 MB**, rising to ~600 MB during a transcription. (MEDIUM — derived; must be measured.)

---

## 11. Licence red flags

Ordered by how likely they are to bite.

### 11.1 CRITICAL — Picovoice Porcupine: no non-commercial path exists

- **What:** The SDK is Apache-2.0 and runs fully on-device, but the AccessKey is **validated at engine initialisation** and the SDK "does not run without a valid key."
- **The change:** Picovoice discontinued the Free Tier on **2026-06-30**; existing Free Tier AccessKeys were disabled. Their own statement: *"Going forward, we'll be focusing on our core business, enterprise deployments. **There is no non-commercial tier planned.**"*
- **Impact:** Porcupine is now a **paid commercial product**. Cipher — a personal, local, no-account assistant — cannot use it without a paid enterprise licence.
- **Source:** [Picovoice/porcupine#1574](https://github.com/Picovoice/porcupine/issues/1574) (HIGH)

### 11.2 CRITICAL — openWakeWord pre-trained models are non-commercial

- **What:** Code is Apache-2.0; the **pre-trained model files are CC BY-NC-SA 4.0** ("due to the inclusion of datasets with unknown or restrictive licensing as part of the training data").
- **Impact:** Using the shipped models (alexa, hey jarvis, hey mycroft, …) in anything commercial is a licence violation. Using them personally is permitted but **ShareAlike** applies to derivative distributions.
- **Mitigation:** If Cipher wants an openWakeWord-style model, **train its own** using the Apache-2.0 backbone and a permissively-licensed synthetic-speech source, and ship only the trained classifier.
- **Source:** [dscripka/openWakeWord README — License section](https://github.com/dscripka/openWakeWord) (HIGH)

### 11.3 HIGH — Piper's engine licence changed MIT → GPL-3.0

- **What:** The maintained upstream is `OHF-Voice/piper1-gpl` (GPL-3.0). The MIT `rhasspy/piper` is read-only and unmaintained.
- **Impact:** Linking Piper into a distributed Cipher product would be a GPL-3.0 obligation. Running it as a separate CLI process keeps the coupling weak but is not a guarantee.
- **Source:** [github.com/OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) and [github.com/rhasspy/piper](https://github.com/rhasspy/piper) (HIGH)

### 11.4 HIGH — Piper voices carry independent dataset licences

- **What:** The voices repo is MIT-labelled, but "Some voices may have restrictive licenses, however, so please review them carefully!" Each voice's `MODEL_CARD` names its source dataset. `en_US-lessac-medium` points at the **Blizzard 2013 lessac** dataset licence, which is a research-corpus licence rather than a permissive commercial one (commercial-use status **not verified** — the licence page failed to load during this research).
- **Impact:** A voice can be unusable commercially even if the engine were fine.
- **Mitigation:** Per-voice licence audit before shipping any Piper voice. Prefer voices whose MODEL_CARD names a permissive dataset.
- **Source:** [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) + the `MODEL_CARD` for `en_US-lessac-medium` (HIGH on the facts; LOW on the lessac commercial-use question)

### 11.5 HIGH — sherpa-onnx KWS model weights: licence question still open upstream

- **What:** The **framework** is Apache-2.0 (unambiguous). The **pre-trained KWS weights** are a separate question: the 2024 GigaSpeech model's tarball contains a README stating Apache-2.0; the 2025 zh-en 3M tarball contains **no licence file at all**; upstream issue #3802 has been open since 2026-07-24 with the last request for a model card on 2026-10-19.
- **Impact:** Acceptable for Cipher's private/local use; **not cleared for public distribution**.
- **Mitigation:** (a) get written confirmation from the maintainer, or (b) ship only a **self-trained** wake model, or (c) hold distribution until the model card lands.
- **Source:** [k2-fsa/sherpa-onnx#3802](https://github.com/k2-fsa/sherpa-onnx/issues/3802) (HIGH that the gap exists)

### 11.6 MEDIUM — Silero VAD's stale NC badge in the README

- **What:** The repo `LICENSE` is MIT (and sherpa-onnx's docs say MIT), but the README header/bibtex still shows "License: CC BY-NC 4.0".
- **Impact:** If a reviewer reads only the README, Silero looks non-commercial. It is not.
- **Mitigation:** Pin an exact Silero release and record the `LICENSE` hash alongside the model file.
- **Source:** [snakers4/silero-vad](https://github.com/snakers4/silero-vad) (HIGH that they disagree; MEDIUM on which governs)

### 11.7 MEDIUM — NVIDIA Parakeet "Unified" model is marked NVIDIA Proprietary

- **What:** A HuggingFace card for the ONNX export of NVIDIA Parakeet-Unified-EN-0.6B states `License: NVIDIA Proprietic` (sic) / "NVIDIA Proprietary" and instructs the reader to "refer to the original model license for terms of use."
- **Impact:** Not usable in a permissively-licensed product without clearing NVIDIA's terms. Older NeMo Parakeet variants are typically CC-BY-4.0 — verify per model, not per family.
- **Source:** [cybicle/parakeet-unified-en-0.6b-onnx-INT8-for-Turing](https://huggingface.co/cybicle/parakeet-unified-en-0.6b-onnx-INT8-for-Turing) (MEDIUM-LOW)

### 11.8 MEDIUM — ffmpeg on this machine is a GPL build

- **What:** The installed build reports `--enable-gpl` (and `--enable-version3`). The GPL components are the codecs (x264/x265, etc.), not the core dshow/whisper plumbing — but the binary as distributed is GPL.
- **Impact:** Spawning it as a separate process is a weak coupling and is the normal arrangement, but a *redistributed* Cipher that bundles this ffmpeg binary would have GPL obligations.
- **Mitigation:** Do not bundle this ffmpeg in a distributed product; require the user to have their own, or use the PowerShell+NAudio capture path (MIT) instead.
- **Source:** local `ffmpeg -version` probe (HIGH)

### 11.9 LOW — Picovoice Terms-of-Use data-sharing and ML-training clauses

- **What:** Even if a commercial key were obtained, the Terms state that "If and when the device is connected to the Internet, the usage data will be pushed to a Picovoice server", prohibit sublicensing/transferring the Services to third parties, and prohibit using the Services to train or develop ML models without written consent.
- **Impact:** Relevant to any future evaluation of Picovoice products (Leopard/Cheetah STT, Koala noise suppression), and a reminder that "on-device" vendor SDKs are not automatically local-first.
- **Source:** [picovoice.ai/docs/terms-of-use](https://picovoice.ai/docs/terms-of-use/) (HIGH)

### 11.10 LOW — faster-whisper / whisper.cpp: model weight licences

- **What:** whisper.cpp (MIT) and faster-whisper (MIT) are permissively licensed as *code*, but they load **OpenAI Whisper weights**, whose licence is MIT as well — while other Whisper derivatives (Lite-Whisper, KB-Whisper, and community fine-tunes) carry their own terms. The same trap applies to any third-party Whisper fine-tune: **the code licence and the weights licence are separate.**
- **Source:** [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp), [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) (HIGH on the code licences; MEDIUM on the weights)

---

## 12. Measurement plan / open questions

Before any of this becomes code, the following must be measured **on this machine** (all currently MEDIUM or LOW):

| # | Question | How to answer | Target |
|---|---|---|---|
| 1 | What is the real idle CPU cost of the always-on path? | Run capture + VAD + KWS for 10 minutes; sample `Get-Counter '\\Process(*)\\% Processor Time'` per process | < 10% of one core |
| 2 | What is the wake-word false-accept rate in this actual room? | Play 8 hours of realistic audio (music, TV, keyboard) through the mic and count triggers | < 1/hour |
| 3 | What is the wake-word false-reject rate for the operator's real voice? | 50 spoken "Hey Cipher" utterances at 1 m, 2 m, and across the room | > 95% detected |
| 4 | Actual WER for the operator's voice in this room | 30 dictated sentences through the full capture→VAD→STT path, scored by hand | base.en ≥ 90% word accuracy |
| 5 | End-to-end latency (wake → first spoken word of the reply) | Instrument the state machine timestamps | < 1.5 s |
| 6 | Does the `lessac`/selected Piper voice permit commercial use? | Fetch and read the dataset licence page | decisive |
| 7 | Are better Windows voices (OneCore/Neural) reachable from `System.Speech`? | Enumerate `SpeechSynthesizer.GetInstalledVoices()` | quality gain without a licence |
| 8 | Does the sherpa-onnx KWS model licence permit commercial distribution? | Track upstream issue #3802; ask the maintainer | decisive before any release |
| 9 | Does ffmpeg's `whisper` filter match whisper.cpp's output quality and latency? | Same WAV through both paths | parity |
| 10 | Peak RAM during a long transcription on this 16 GB box | Sample RSS across capture + VAD + KWS + whisper | < 1.5 GB |

**Known open implementation traps for whoever builds this:**
- **The wake phrase is part of the utterance.** Keep a rolling PCM buffer; do not start recording at the wake-detection timestamp.
- **Reset the Silero LSTM state between independent streams**, or speech probability leaks across turns (documented by the model mirror: "Reset between independent streams to avoid leaking hidden state across turns").
- **Whisper hallucination on short/silent windows.** Always VAD-gate and always pad segments.
- **Echo:** Cipher's own TTS can trigger the wake word. Gate the decoder during `SPEAKING`.
- **PowerShell startup cost.** `powershell.exe -NoProfile -File speak.ps1` costs ~100–300 ms of process start per utterance — acceptable, but do not put a PowerShell spawn in the *always-on* path (it would be a new, permanent CPU cost). (MEDIUM — unmeasured on this box; measure it.)
- **Windows SAPI is not thread-safe for concurrent speech**; Cipher's `voice.mjs` already enforces one utterance at a time (`stop()` before `speak()`), and that must be preserved. (HIGH — verified in `src/capabilities/voice.mjs`.)

---

## 13. Sources

All URLs below were visited on 2026-10-21. Confidence labels in the body refer to these sources.

### VAD
1. Silero VAD repository — https://github.com/snakers4/silero-vad
2. Silero VAD `LICENSE` (MIT) — https://raw.githubusercontent.com/snakers4/silero-vad/HEAD/LICENSE
3. Silero VAD on PyPI (metadata, classifier "MIT License") — https://pypi.org/project/silero-vad/6.2.1
4. Silero VAD ONNX mirror + model I/O spec — https://huggingface.co/bitsydarel/silero-vad-onnx/blob/main/README.md
5. sherpa-onnx VAD documentation (MIT confirmation) — https://k2-fsa.github.io/sherpa/onnx/vad/index.html
6. sherpa-onnx Silero VAD models (sizes, download URLs) — https://k2-fsa.github.io/sherpa/onnx/vad/silero-vad.html
7. `@ricky0123/vad` npm (Node usage) — https://www.npmjs.com/package/%40ricky0123/vad
8. `@ricky0123/vad-node` npm — https://www.npmjs.com/package/@ricky0123/vad-node
9. `realtime-vad` npm — https://npm.io/package/realtime-vad
10. `@fluidinference/fluidvad` npm (pure-WASM Silero) — https://socket.dev/npm/package/@fluidinference/fluidvad/overview/0.2.0
11. `node-webrtcvad` npm (deprecated) — https://www.npmjs.com/package/node-webrtcvad?activeTab=code
12. `node-vad` npm (pure-JS WebRTC VAD) — https://www.npmjs.com/package/node-vad

### Wake word
13. sherpa-onnx repository (Apache-2.0) — https://github.com/k2-fsa/sherpa-onnx
14. sherpa-onnx keyword spotting (open vocabulary) — https://k2-fsa.github.io/sherpa/onnx/kws/index.html
15. sherpa-onnx KWS pre-trained models (sizes, latency, licence files) — https://k2-fsa.github.io/sherpa/onnx/kws/pretrained_models/index.html
16. sherpa-onnx Node KWS example (RTF 0.036) — https://github.com/k2-fsa/sherpa/blob/master/docs/source/onnx/javascript-api/examples/keyword_spotter.rst
17. sherpa-onnx Node addon KWS source — https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/master/nodejs-addon-examples/test_keyword_spotter_transducer.js
18. sherpa-onnx Node addon examples README — https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/master/nodejs-addon-examples/README.md
19. `sherpa-onnx` npm (WASM build) — https://www.npmjs.com/package/sherpa-onnx?activeTab=readme
20. **sherpa-onnx issue #3802 — KWS model licence clarification (OPEN)** — https://github.com/k2-fsa/sherpa-onnx/issues/3802
21. openWakeWord repository (licence of code vs. models) — https://github.com/dscripka/openWakeWord
22. Picovoice Porcupine docs — https://picovoice.ai/docs/porcupine/
23. **Picovoice/porcupine issue #1574 — "no non-commercial tier planned"** — https://github.com/Picovoice/porcupine/issues/1574
24. Picovoice Terms of Use — https://picovoice.ai/docs/terms-of-use/
25. Picovoice Porcupine LICENSE (Apache-2.0 SDK) — https://github.com/Picovoice/porcupine/blob/master/LICENSE
26. Picovoice "Alexa, Google, and Siri wake words are now free" (Apache-2.0 models) — https://picovoice.ai/blog/picovoice-alexa-google-and-siri-wake-words-are-now-free/
27. Picovoice wake-word product page — https://picovoice.ai/products/voice/wake-word/

### STT
28. whisper.cpp repository (MIT, Windows, models, memory, VAD, acceleration) — https://github.com/ggml-org/whisper.cpp
29. whisper.cpp `whisper.cpp` npm package (stale — do not use) — https://www.npmjs.com/package/whisper.cpp
30. faster-whisper repository (MIT, benchmarks) — https://github.com/SYSTRAN/faster-whisper
31. faster-whisper on PyPI — https://pypi.org/project/faster-whisper/
32. Lite-Whisper / ESB WER table — https://huggingface.co/efficient-speech/lite-whisper-tiny
33. Whisper-RIR-Mega (reverberant WER benchmark, arXiv 2603.02252) — https://arxiv.org/html/2603.02252
34. Moonshine model card (MIT, 27M params) — https://huggingface.co/moonshine-ai/moonshine-tiny-ar
35. OpenASR model facts — Moonshine Tiny (size, speed, licence, peak memory) — https://openasr.org/models/moonshine-tiny
36. sherpa-onnx Moonshine models (int8 file sizes, MIT LICENSE inside the model dir) — https://k2-fsa.github.io/sherpa/onnx/moonshine/models.html
37. sherpa-onnx Moonshine int8 model commit (per-file sizes + MIT LICENSE) — https://huggingface.co/csukuangfj/sherpa-onnx-moonshine-tiny-en-int8/commit/bf2b762c076d8ea61e2af0b3851c9564fb77552e
38. sherpa-onnx Qwen3-ASR int8 (Apache-2.0) — https://huggingface.co/thieunv-asilla/sherpa-onnx-qwen3-asr-0.6B-int8
39. sherpa-onnx Parakeet TDT int8 (Apache-2.0 marking) — https://huggingface.co/Nordln/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/commit/9feb5598d055956861fd49b39c35b7b350ce3d30
40. **NVIDIA Parakeet-Unified ONNX card — "NVIDIA Proprietary"** — https://huggingface.co/cybicle/parakeet-unified-en-0.6b-onnx-INT8-for-Turing/blob/main/README.md
41. sherpa-onnx ASR engine comparison (model sizes) — https://github.com/gskfilmmaker/voicestudio/blob/main/docs/engines/sherpa-onnx-asr.md

### TTS
42. rhasspy/piper (archived MIT) — https://github.com/rhasspy/piper
43. **OHF-Voice/piper1-gpl (GPL-3.0, current)** — https://github.com/OHF-Voice/piper1-gpl
44. piper voices repository — https://huggingface.co/rhasspy/piper-voices
45. `en_US-lessac-medium` MODEL_CARD (dataset licence pointer) — https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/lessac/medium/MODEL_CARD
46. piper TRAINING.md (quality tiers, sample rates) — https://github.com/rhasspy/piper/blob/master/TRAINING.md
47. Piper RTF on desktop x86 (third-party) — https://github.com/CarbonRaven/tele-ai/blob/main/documentation/raspberry-pi-5-piper-tts.md

### Mic capture / integration
48. NAudio repository (MIT, WASAPI capture) — https://github.com/naudio/NAudio
49. NAudio `WasapiCapture` source — https://raw.githubusercontent.com/naudio/NAudio/master/NAudio.Wasapi/WasapiCapture.cs
50. NAudio `WasapiRecorder` source — https://github.com/naudio/NAudio/blob/main/src/NAudio.Wasapi/WasapiRecorder.cs
51. Windows `AudioGraph` class (WinRT) — https://learn.microsoft.com/en-us/uwp/api/windows.media.audio.audiograph
52. Windows `AudioGraph.CreateDeviceInputNodeAsync` — https://learn.microsoft.com/en-us/uwp/api/windows.media.audio.audiograph.createdeviceinputnodeasync
53. Windows `MediaCapture` namespace — https://learn.microsoft.com/en-us/uwp/api/windows.media.capture
54. `node-record-lpcm16` npm (requires SoX) — https://www.npmjs.com/package/node-record-lpcm16
55. `node-record-lpcm16` README (SoX Windows note) — https://github.com/gillesdemey/node-record-lpcm16/blob/master/README.md
56. `node-audiorecorder` npm (unmaintained, SoX) — https://www.npmjs.com/package/node-audiorecorder
57. Microsoft DirectShow audio capture — https://github.com/MicrosoftDocs/win32/blob/126f2c30a40ac3d965aa81cf5a6a8687c7f2d108/desktop-src/DirectShow/audio-capture.md

### Cloud comparison
58. Google Cloud Speech-to-Text pricing ($0.016/min standard, $0.003/min dynamic batch, V1 data-logging tier) — https://cloud.google.com/speech-to-text/pricing

### Local machine (Cipher)
59. `src/capabilities/voice.mjs` (existing SAPI TTS path) — `E:\pc-manager\src\capabilities\voice.mjs`
60. `src/capabilities/audio.mjs` (existing audio state model) — `E:\pc-manager\src\capabilities\audio.mjs`
61. `src/capabilities/ps/speak.ps1` (SAPI script) — `E:\pc-manager\src\capabilities\ps\speak.ps1`

---

*End of R3 research document. No production code was written as part of this research.*


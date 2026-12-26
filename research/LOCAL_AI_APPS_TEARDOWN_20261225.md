# Local AI apps teardown: Liquid Apollo, Pocket Pal, ToolNeuron
_2026-12-25, Cipher Platform lane. Operator request: reverse engineer the tablet apps for ideas for the edge tablet app and Cipher Platform; learn, then stop and discuss._

## Provenance
- Device: Samsung SM-X528U (gta10fe), serial R52Y60D5LBX, Android, adb authorized. Apollo was installed 2026-12-25 07:16; foreground app at check time was Max (com.wbd.stream), Apollo was running in the background (PID 30699).
- Apollo `ai.liquid.chatapp` versionCode 30004145, versionName 1.9.1-30004145, minSdk 32, targetSdk 37, arm64-v8a only.
- ToolNeuron `com.dark.tool_neuron` versionCode 31 (source: Siddhesh2377/ToolNeuron, default branch `re-write`).
- Pocket Pal `com.pocketpalai` versionCode 163 (source: a-ghorbani/pocketpal-ai `main`, package.json version 1.25.1).
- REA (reverse-engineer-anything plugin) used: `pull_adb_package` -> `ev_214451596138e591f33c20b5ab705644ffe83e90d9a5bb3552509038a980ff28`; `open_binary` + `inspect_artifact` base.apk `ev_f73ae788eef33e2219d7e4cb62cf65a4010e4f7476e3fbbd901909122a6c0e70` (477 nodes), arm64 split `ev_80731904672b24dc4614da738157136144eb0153643d976d9321091a5b9c8996`. Native session closed.
- REA limits hit: no JADX MCP JAR on this host (`REA_JADX_MCP_JAR` unset; none under plugin cache or E:\CipherTools), so `inspect_android_package` and Android method decompilation were unavailable. App API surface was recovered from the DEX tables themselves (class_defs / method_ids / field_ids / string_ids) with our own extractor, plus `resources.arsc` string pool, ELF dynamic symbols/strings, and the app's own logcat. Method bodies were not read.
- APK set (pulled complete, SHA-256 verified by REA): base.apk 25,592,321 B `5fb7024ac511fb38148e5271893578c0ac4ddf5d312ab5963d252f91fe700f17`; split_config.arm64_v8a.apk 31,705,171 B `827f2dcefbc891d61e54e68def07426bb286bfceba87fc7ef18d9c31748095c9`; en `aef650ad...`; es `8fee4056...`; xhdpi `d0546fa8...`.
- Evidence on disk: `E:\cipher-platform\evidence\apollo-20261225\` (ai.liquid.chatapp/*.apk, extracted/{base,arm64}, analysis/*.txt, rea-inventory-*.json, web\md-*.md, web\gh-tree-*.json, src\pocketpal, src\toolneuron).

---
## 1. Liquid Apollo 1.9.1 (ai.liquid.chatapp)
### What ships inside (arm64 native libs, 29 .so)
- **CERA**: `libcera_ffi.so` 22,912,864 B. Rust engine exposed through UniFFI (`uniffi_cera_ffi_fn_*`, 999 exports, needs only libandroid/libdl/libm/libc - it vendors its own compute). Kotlin bindings in `com.hyeonslab.cera` (37 classes, package `uniffi.cera_ffi`). Matches the public `cera` / `cera-ffi` Rust crate (hyeons-lab/cera, crates.io): 'Rust-native LLM inference engine. Load a GGUF, generate text'. Strings in the binary: `CERA_GPU_PROFILE`, `CERA_HEXAGON_HMX`, `CERA_DECODE_WIDE`, `CERA_VIT_PROFILE`, `cera-gpu`, `cera::d1`, `Hexagon: `. API: `CeraEngine` (from_bundle_id/from_path/from_bytes/from_parts/from_files), `Session` (generate_streaming, send_message_and_generate, hidden_states_for_tokens_with_adapters, set_lora_adapters, attach_lora, load/import_checkpoint, reset, capabilities, recovery_status), `ChatSession`, `BundleRepo` (download_bundle, cache_size, with_progress), `DecisionEngine` (d1, backend_name), `FfAudioPipeline` (transcribe_pcm, Nemotron3 diarizer), `FfWhisperModel`, `FfSilerovad`, `FfHotwordDetector`, `PiiClassifier` (detect_pii), `ModalitySink`. Docs in strings: 'multiple files in one logical bundle (manifest + GGUF + ...)', `from_bundle_id("LFM2-1.2B-GGUF", "Q4_0", config)`, 'Load a model GGUF and an optional multimodal projector (mmproj)'.
- **llama.cpp**: `libllama.so` 3,889,104 B (5,181 exports), `libllama-common.so` 4,527,712 B, `libmtmd.so` 1,618,104 B (multimodal: vision/audio), `libinference_engine_jni.so` 935,864 B. JNI class `ai.liquid.inference_engine.Engine`: fromOptions, generate, generateForPrompt, getBackend, getState, decide, getDecisionType, getHiddenStates, getModelId, getBundleCompatibilityIdsNative, validate, getPromptTokensSize(WithTools), stop, destroy, setLoraAdapters, ImageDecoder.decodeToRgb8Native.
- **ggml**: `libggml.so`, `libggml-base.so`, **CPU variants for 7 ARM microarchitectures** (`libggml-cpu-android_armv8.0_1`, `armv8.2_1`, `armv8.2_2`, `armv8.6_1`, `armv9.0_1`, `armv9.2_1`, `armv9.2_2` - one binary, runtime dispatch by CPU features), **`libggml-vulkan.so` 33,611,496 B** (GPU), **`libggml-hexagon.so` 1,022,120 B** (Qualcomm Hexagon NPU, links liblog).
- Support: `libjnidispatch.so` (JNA), `libbarhopper_v3.so` (ML Kit barcode), Sentry, CameraX/AndroidX.
- **This is the operator's three backends, confirmed by enum in the app's own code**: `ai.liquid.inference_engine.EngineBackendKind { CPU, GPU, NPU }`, plus `EngineBackend(kind, name, description)` and `parseEngineBackendKind(String)`.

### Engine settings (`ai.liquid.inference_engine.EngineOptions` field-for-field from DEX field_ids)
`bundlePath`, `rngSeed` (Long), `cacheOptions` (`CacheOptions { path, maxEntries, enabled, maxEntriesMemory, maxBytesMemory, maxEntriesDisk, diskDisabled }` - a two-tier memory+disk prompt/session cache), `contextSize`, `embeddingsContextSize`, `chatTemplate`, `mmprojPath`, `audioTokenizerPath`, `modelAudioDecoderPath`, `imageMaxTokens`, `imageMinTokens`, `audioDecoderUseGpu`, `useMmap` (Boolean), `loraAdapters` (List), `extras`, `backendPreference` (Integer), `cpuThreads` (Integer), `nGpuLayers` (Integer), `cpuPriority` (Integer).
Related: `ExceedContextLengthException`, error code string `CONTEXT_LENGTH_EXCEEDED`, `GenerationStats`, `SamplerParams`, `GenerationStopReason`, `GbnfConstraint` / `JsonSchemaConstraint` / `RegexConstraint` / `TwoStepDslConstraint` (constrained generation), `EngineState`, `LoraAdapterConfig`, `HiddenStates`.

### Context management in the app layer
- UI strings (resources.arsc): 'Context limit', 'Context window', 'Context budget', 'Compute backend', 'Inference engine', 'Engine: %1$s', 'Engine: %1$s (%2$s)', 'Cera', 'Leap', 'NPU', 'GGUF files', 'Select quantization', 'Select tokenizer file', 'Import a GGUF file to make it available for tests', 'Powered by LEAP, Liquid AI.', 'View on LEAP', 'Leap model download', 'The chat exceeded the model's context window.', '%1$d tokens · %2$d ms · %3$s', 'Responding… %1$d tokens · %2$s t/s', 'Custom backends', 'Add your own backend or API to use custom models.', 'OpenRouter backend'.
- DEX strings: 'tokens, more than this chat's context budget of ', 'under cera (context=', 'Cera context limit -> ', property names `contextBudget`, `contextBudgetTokens`, `contextLength`, `contextSize`, `contextWindow`, `onSelectContextBudget`, `embeddingsContextSize`; Room table `model_details` and `leap_models` with column `contextLength INTEGER NOT NULL`.
- Help text: 'The maximum amount of text the model can consider at once. If your prompt is longer than this limit, the earliest parts may be forgotten…'
- So: the engine takes `contextSize` explicitly; the chat layer enforces a per-chat context *budget* against it and shows tokens·ms·t/s per message; per-model `contextLength` is stored in the model DB.

### Model sources and download integrity
- Catalog: `https://leap.liquid.ai/api/models` (LEAP Model Library).
- Manifest: `https://huggingface.co/LiquidAI/LeapBundles/resolve/main/%s-GGUF/%s.json` (per-model bundle manifest), plus generic `https://huggingface.co/` and `/resolve/main/`.
- Kotlin: `Lai/liquid/leap/downloader/HuggingFaceDownloadableModel(ownerName, repoName, filename, modelName, quantizationType)`, `LeapDownloadableModel.resolve(model, quant, ...)`, `LeapModelDownloader` (states DownloadInProgress/Downloaded/Failed/NotOnLocal; requestDownloadModel, requestStopDownload, observeDownloadStatus, queryStatus, awaitWorkStopped, loadModel), `DownloadProgressManager` (per-model progress flows), exceptions `LeapModelDownloadSha256MismatchException`, `LeapModelDownloadSizeMismatchException`; strings 'Sha256 mismatch on resumed download for ', 'Model download failed. Sha256 does not match. Expected: ', 'Not a .gguf file: ', `Sha256Sink`/`Sha256Source`, `validateSha256`.
- Runtime (logcat, Apollo PID 30699, 07:28): `LeapModelDownloadWorker: Progress for LFM3-1.7B:Q8_0: 523,574,389/1,846,238,496 (28.36%)`; `LeapDownloader: Checking for parent folder: /data/user/0/ai.liquid.chatapp/files/leap_models/LFM3-1.7B-Q8_0`; `…/LFM3-1.7B-Q8_0/LFM3-1.7B-Q8_0.json`; `ef2: Emitting status update: LFM3-1.7B-Q8_0 -> InProgress(progress=…, downloadedBytes=…, totalBytes=…)`. Model store is internal app storage (not /sdcard/Android/data); app is not debuggable; no external files dir.
- CPU/thermal: `CpuThreadAdvisor`, `CpuAffinity { AllCores, PerformanceCores, Custom, None }`, `CpuThermalAdvisor`, `LeapMemory`.

### Liquid's own docs (opened, markdown)
- `docs.liquid.ai/deployment/on-device/sdk/overview.md`: **the LEAP SDK is deprecated** ('no longer receives new releases… was a Kotlin Multiplatform wrapper around llama.cpp, and everything it provided is available from llama.cpp directly'). Artifacts frozen on Maven Central `ai.liquid.leap:*` and GitHub Liquid4All/leap-sdk.
- `…/llama-cpp/migrating-from-leap-sdk.md`: concept map - `LeapModelDownloader.loadModel` + LEAP bundles -> download GGUF from `LiquidAI/<model>-GGUF` on HF; `ModelRunner` -> `llama_model` + `llama_context`; `GenerationOptions(temperature, topK, minP, repetitionPenalty, maxTokens)` -> sampler params; `ModelLoadingOptions(nCtx, nThreads, nGpuLayers, useMmap)` -> `llama_context_params`; `CacheOptions`/KV reuse -> `cache_prompt` / `--cache-reuse`; `ChatMessageContent.Image` -> `mtmd` + `mmproj-*.gguf`.
- Apollo 1.9.1 still ships LEAP classes (541) **and** CERA (37 classes) **and** the inference_engine layer (56), i.e. it is mid-migration.
- The Apollo app source itself is **not** in Liquid4All's public repo list (66 repos checked; leap-sdk, leap-ios, LeapSDK-Examples, liquid_llama.cpp, pipette-* are there).

---
## 2. Pocket Pal 1.25.1 (a-ghorbani/pocketpal-ai, React Native + native modules)
### Hugging Face connection (src/api/hf.ts, src/config/urls.ts)
- `HF_DOMAIN=https://huggingface.co`, `HF_API_BASE=https://huggingface.co/api/models`.
- `fetchModels({search, author, filter, sort, direction, limit, full, config, nextPageUrl, authToken})` -> GET `/api/models` with those query params; **pagination via the `Link` header** (`rel=next`); optional `Authorization: Bearer <token>` for gated/private repos; custom `User-Agent` from `hfUserAgent()`.
- `fetchModelFilesDetails(modelId)` -> `/api/models/<id>/tree/main?recursive=true` (per-file sizes).
- `fetchGGUFSpecs(modelId)` -> `/api/models/<id>?expand[]=gguf` (GGUF specs: total, architecture, …).
- `fetchModelInfo({repoId, revision, full, authToken})` -> `/api/models/<id>[/revision/<rev>]`; strips `spaces`, `cardData`, `config` by default; normalises the HF `gguf` field into `specs.gguf`.
- Download URL: `https://huggingface.co/<id>/resolve/main/<filename>`. Benchmark submit and feedback go to a Firebase Functions endpoint.
- **Native Android download engine** (Kotlin): DownloadEngine.kt (18 KB), DownloadController, DownloadScheduler, DownloadModule, DownloadForegroundService, DownloadJobService, DownloadWorker, DownloadRuns, DownloadDatabase (Room) + Dao + Entity, ForegroundRunBook, DownloadNotifications - a persisted, schedulable download subsystem, not just fetch().

### Context/settings model (ModelStore.ts, 140 KB)
- `contextInitParams` (one object, persisted in ModelStore via makePersistable with `version`, `threadDefaultVersion`=2, `deviceTier`, `rulesVersion`): `n_ctx`, `n_batch`, `n_gpu_layers` (default 99 when loading), `no_gpu_devices` (set true + n_gpu_layers 0 when `checkGpuSupport()` says unsupported), `devices` (device list), `use_mmap: 'true' | 'false' | 'smart'` (`resolveUseMmap('smart', filePath)`), `flash_attn_type: 'auto' | 'on' | 'off'` (default from `defaultFlashAttnType(mode)`; turning it off resets `cache_type_k/v` to F16), `cache_type_k` / `cache_type_v` (default F16), `kv_unified`, `spec_draft_n_gpu_layers` (default 99), `spec_draft_cache_type_k/v` (speculative decoding draft; forced F16 when flash-attn is off), `image_max_tokens` (clamped to `n_ctx`).
- Setters: setNThreads, setNBatch, setNContext, setNGPULayers, setCacheTypeK/V, setUseMmap, setFlashAttnType, setKvUnified, setDevices, setNoGpuDevices, setSpecDraft*. Settings schemas are versioned with migration tests (`contextInitParamsVersions.test.ts`, `completionSettingsVersions.test.ts`).
- **Memory model**: `src/services/memory/{budget,check,deps,need,policy,residentSet,types}.ts`; `useMemoryCheck` calls `checkNow(withAdded(residentNow(), {chat: proposeChat(model, {projector})}), 'badge')` and yields `fitStatus: 'fits' | 'tight' | 'low' | 'unavailable'`; warnings carry needed vs available bytes. **Calibration persisted from reality**: `availableMemoryCeiling` (updated at startup and after model release), `largestSuccessfulLoad` (updated after a successful load using the GGUF estimator), `loadedModelBytes` (estimated memory of the loaded context), `pendingProjectionCleanupIds`. `deviceTier` / `isHighEndDevice()` gates multimodal warning.
- Per-quant card (ModelFileCard): file size (with vision size breakdown incl. projector), `canFitInStorage` (storage check, not RAM), memory warning badge, `isLegacyQuantization(rfilename)` warning; legacy test fixtures `gguf-memory` (103 files).
- Per-model settings sheet (ModelSettings): model name, chat template (ChatTemplatePicker), stop words. Generation settings sheet: temperature/top_p/… with `settingsSource: 'pal' | session`, reset-to-system-defaults, reset-to-preset, `validateCompletionSettings`.
- Other: one-at-a-time generation lease (`generationSlot`, `isGenerationBusy`), local API server store, llama-server detection/props/router (`src/api/llamaServer/*`, `src/api/servers/*`), OpenAI-compatible client, web-search providers with a `searchBudget`, benchmark runner screen (49 KB) + BenchmarkStore, Pals (personas) with PalsHub.

---
## 3. ToolNeuron (Siddhesh2377/ToolNeuron, branch `re-write`)
### Hugging Face connection (repo/HuggingFaceApi.kt, repo/hf/HfClient.kt)
- `GET /api/models/<repo>` (info), `/api/models/<repo>/tree/main?recursive=true`, `/<repo>/resolve/main/<file>`, `/<repo>/raw/<branch>/<file>`.
- Search: `/api/models?search=&author=&filter=<library>…&gated=true|false&num_parameters=min:X,max:Y&sort=<key>&limit=N` (**num_parameters range filter** + gated filter + repeated library filters).
- `/api/quicksearch?q=&type=model&limit=` (typeahead), `/api/trending?type=model&limit=`, `/api/models-tags-by-type` (tags catalogue cached with a timestamp in prefs). `HfApiError.fromResponse` maps HTTP errors.
- ModelCatalog (18 KB): cached `cache/model_catalog.json`; rows carry repoId, sizeBytes, approximateSize, quant extracted from filename, mmproj -> 'Projector' entries paired with the base model, embedding rows, image-gen rows (`image-gen-npu`, `image-gen-cpu`, `image-gen-sdxl` 4.5 GB, `image-upscaler`).

### Inference + context management (service/inference/*, data/AppPreferences.kt)
- Foreground/bound service on a separate `:inference` process (`InferenceClient.bind`, AIDL `IModelLoadCallback`); `GGMLEngine` native (JNI) with `generateFlow`, `generateMultiTurnFlow`, `resetKvCache`, `updateSamplerParams`, `getContextUsage`, `vlmKvCacheStatsJson`.
- Defaults from the service: `contextSize = config.optInt("contextSize", 4096)`, `flashAttn = config.optBoolean("flashAttn", true)`, `numThreads = cfg.optInt("numThreads", 2)`; sampler: temperature 0.7, topK 40, topP 0.9, mirostat 0, mirostatTau 5.0, mirostatEta 0.1, seed -1.
- **Context management**: `getContextUsage(): Float` (live fraction of the window, exposed as `StateFlow` to the UI), **`compactConversation(messagesJson, maxTokens)`** - 'Drives GGMLEngine.compact … the normal multi-turn generate, then wipe the KV cache'; caller replaces the persisted chat history with the summary after `Done`. Per-message `tokenCount` persisted (Room message tags); metrics stored per reply: tps, ttft, prompt/gen token counts, `contextSizeMB`.
- **ModelMemoryCheck**: refuses a load only when model size > *total* RAM ('MemAvailable under-reports on Android (lmkd reclaims cached apps and the GGUF is a file-backed mmap)'); `isTight` when available < model × 1.2. Message: 'Pick a smaller quant.'
- **RAG stack**: RagManager.kt (32 KB), RagRaptor (hierarchical summary tree), RagReranker, RagQueryRewriter, RagChunker, RagDocSummarizer, RagKeywordIndex, RagCitationMatcher, RagAugmentation; prefs: `ragSmartRerank`, `ragMultiQuery`, `ragDeepResearch`, default embedding model id. Documents: chunk/embed/retrieve with citations.
- **Local server**: ServerInferenceBridge, ServerEngineRegistry + ServerEngine/EmbeddingEngine/ImageEngine/SttEngine/TtsEngine/VlmEngine, RemoteServerService, ServerController, ServerCatalog, BindResolver; `serverToken` auth, `serverPort` clamped 1024-65535, `serverBindMode`, `serverAutoStart`.
- **Storage/security**: AppPreferences encrypted through HexStorage + HxsEncryptor + AppKeyStore (wrapped DEK, signer hash, derived user key); NativeIntegrity, RootGuard, AppLockObserver, AccessibilityGuard, PinStrength. `SocBucket.kt` classifies the device SoC; `threadMode`, `vlmImageQuality`, `pluginOnnxEp` settings. Plugins: plugin-api, plugin-exc, plugins/{counter,notes}, web-search plugin + WebPluginSettings.

---
## 4. Side-by-side
| | Apollo | Pocket Pal | ToolNeuron |
|---|---|---|---|
| Engine | CERA (Rust/UniFFI) + llama.cpp (LEAP KMP) + ggml | llama.rn (llama.cpp), local API server support | native GGMLEngine (llama.cpp) + native-server module |
| Backends exposed | CPU / GPU (Vulkan) / NPU (Hexagon) enum, backendPreference | n_gpu_layers, devices[], no_gpu_devices, GPU support probe | threads, flashAttn, contextSize; NPU rows for image gen |
| HF usage | leap.liquid.ai API + HF LiquidAI/LeapBundles manifests + HF files | full Hub API: search/sort/filter/full/config + Link pagination + tree + expand[]=gguf + Bearer token | Hub API: search + num_parameters + gated + quicksearch + trending + tags + tree |
| Context controls | contextSize, context budget per chat, per-model contextLength in DB, imageMin/MaxTokens | n_ctx, n_batch, cache_type_k/v, flash_attn, kv_unified, image_max_tokens clamp, spec_draft_* | contextSize (4096 default), live contextUsage fraction, compaction (summarize + KV reset) |
| Memory check | (not read - method bodies not decompiled) | full estimator + device calibration (ceiling, largestSuccessfulLoad) + fits/tight/low | refuse only if > total RAM; tight at 1.2× |
| Download | SHA-256 + size check incl. on resume; progress flows; 404/invalid GGUF checks | native download engine, Room DB, scheduler, foreground service | DownloadManager module (HxdService/HxdManager), catalog cache |
| Settings storage | Room DB + DataStore-like props | MobX makePersistable with schema versions | encrypted HexStorage with key hierarchy |

---
## 5. What I would take into Cipher Platform (ranked) and what to park
### Take
1. **Context-length-aware fit preflight with device calibration.** Need = resident models + (weights + KV(n_ctx, cache types, flash-attn) + projector); compare with a calibrated ceiling; status fits/tight/low; learn `largestSuccessfulLoad` and `availableMemoryCeiling` from real loads. ToolNeuron's 1.2× tight rule is the cheap floor. Serves 'dependable local models' directly.
2. **Hub metadata before download**: `?expand[]=gguf` (context_length, architecture, total params) + `tree/main?recursive=true` (file sizes) + `/resolve/main/`; `num_parameters` / `gated` / library filters for a browser later. Feeds the registry (UNCERTIFIED -> CERTIFIED) and blocks architecture mismatch before a download.
3. **Context telemetry + compaction**: expose a contextUsage fraction for the resident/CIRA, per-message token counts, and a compaction routine (summarise -> replace history -> reset KV cache); make over-limit a clean typed error.
4. **Resume + integrity**: verify size and SHA-256 after a resumed download; reject non-GGUF files early (Apollo's exact checks).
5. **Versioned settings blobs with migrations** (Pocket Pal `contextInitParamsVersions` / `completionSettingsVersions`): cheap insurance when engine options change.
6. **Engine option defaults and compatibility rules to mirror**: n_gpu_layers default 99; flash_attn auto/on/off with 'off forces F16 KV'; clamp image tokens to n_ctx; GPU-unsupported -> n_gpu_layers 0.
7. **Leads, not adopted yet**: (a) speculative decoding draft settings (`spec_draft_*`) + the Liquid docs' DSpark/DFlash2 draft models for LFM3/LFM2.5 in llama.cpp - a throughput play for the 1060; (b) Apollo's CpuAffinity (PerformanceCores/AllCores/Custom) + CpuThermalAdvisor for placement; (c) CERA's DecisionEngine/d1 for classification.
### Park
- ToolNeuron RAG stack (RAPTOR, reranker, rewriter, citations), voice/TTS/STT, image generation, the local multi-engine server, HexStorage/RootGuard, plugin system, PalsHub, web-search providers, telemetry dashboards. None is in Cipher's lane today.

## 6. Not verified / open
- Apollo method bodies (no JADX provider); the value of `contextSize` defaults and the backend-selection algorithm live in code we did not decompile.
- The app's exact choice of 'Leap' vs 'Cera' per model and the meaning of the two context flavours (limit vs budget vs window) are labels + field names, not observed behaviour.
- Apollo's model download was in progress (LFM3-1.7B:Q8_0, ~28% at 07:28) - no load/generation runtime evidence captured yet; a prompt in the app once downloaded would give the load-time logcat (backend picked, context size, tok/s).
- Pocket Pal memory estimator formula and calibration constants were not read line-by-line; ToolNeuron's GGMLEngine.compact is native (not read).

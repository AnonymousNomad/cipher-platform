# Covert Engine R1 — Vision Foundation (first slice)

**Status:** PARTIAL. Contracts + GPU backend established; adapter and battery not
yet built. Nothing here claims the end-to-end path works.

---

## R0 baseline (frozen, untouched)

| | |
|---|---|
| repo | `E:\covert-engine-first-inference` |
| branch | `post-b5-first-inference` |
| SHA | `3d42bfa122dfee20366f61c835dcd1dd1f87ef4b` |
| working tree | clean except untracked `certified/` and `out/` evidence |
| certified build id | `ea8080b575aafeb110bd99badad12a51147cdaac` |
| certified binary sha256 | `afc9898d86ce45ba05c7666b4d24b4bd0ab50edc73752c330da3a361a2634caf` |
| token | `COVERT_ENGINE_POST_B5_RUNTIME_FOUNDATION_FROZEN` |

**Not modified.** R0 remains the immutable known-good text/runtime baseline.

## R1 checkpoint

| | |
|---|---|
| worktree | `E:\covert-engine-r1-vision` |
| branch | `r1-multimodal` |
| starting SHA | `3d42bfa122dfee20366f61c835dcd1dd1f87ef4b` (= R0) |
| rollback | delete the worktree; R0 is untouched (`git worktree remove`) |

Build prerequisites are local and gitignored, so R1 received its **own copy** of
`third_party/llama.cpp` (headers) and `build/llama-cpu/ggml/src/Release`
(libs). R0's copies were not touched.

---

## Architecture decision

**C — hybrid.** The engine owns the canonical multimodal contracts, resource
admission, lifecycle and routing; the backend-specific llama.cpp/mtmd logic
stays behind a `VisionAdapter` boundary.

Evidence for C over the alternatives:

- **Against A (engine just shells out to llama.cpp):** the engine would leak
  backend detail into Cipher, and there would be no canonical observation shape
  to validate. The directive requires the engine to understand the *capability*.
- **Against B (native multimodal dispatch inside the engine):** the engine
  links only `ggml`, `ggml-base`, `ggml-cpu` (see `covert-abi-ggml/build.rs`).
  Adding an mmproj runtime inside the engine means linking `mtmd` and a vision
  encoder into the frozen inference boundary — a far larger change than R1
  needs, and it puts image preprocessing inside the code path that R0 certified.
- **For C:** the observation contract is engine-owned and validated; the
  backend is replaceable by configuration; the certified text path is not
  touched at all.

**Consequence recorded honestly:** the engine's own text inference stays
CPU-bound in R1 (it links `ggml-cpu` only). The *vision organ* gets GPU
acceleration by running the Vulkan llama.cpp as an external specialist. Those
are different processes and different concerns.

---

## GPU backend established

| | |
|---|---|
| build | llama.cpp **b11829** (`184f65360`) |
| variant | `llama-b11829-bin-win-vulkan-x64` (35.2 MB) |
| location | `L:\llama-cpp-vulkan` |
| device proof | `--list-devices` → `Vulkan0: NVIDIA GeForce GTX 1060 (6245 MiB, 5476 MiB free)` |
| CPU fallback | preserved (`-ngl 0`, and `E:\llama-cpp` untouched) |

**Why Vulkan and not CUDA:** the installed CUDA toolkit is **13.2**, which
dropped Pascal (sm_61) support. Vulkan supports Pascal, the runtime is already
present (`C:\Windows\System32\vulkan-1.dll` 1.51), and no toolchain compile is
needed.

### Measured acceleration — same model, same machine

`LFM2.5-1.2B-Instruct-Q8_0` via `llama-bench -p 128 -n 32`:

| | CPU (`-ngl 0`) | Vulkan (`-ngl 99`) | speedup |
|---|---:|---:|---:|
| prefill pp128 | 327.38 tok/s | **818.20 tok/s** | 2.5x |
| generate tg32 | 11.47 tok/s | **93.72 tok/s** | **8.2x** |

This also explains the certified engine's felt slowness: it is CPU-only
(~10 tok/s), which matches the `-ngl 0` figure exactly.

---

## Vision contract (implemented)

`crates/covert-engine/src/vision.rs` — registered in `lib.rs` as `pub mod vision`.

Types:

| Type | Purpose |
|---|---|
| `BackendIdentity` | adapter family, build, device, device name, cpu fallback |
| `ArtifactIdentity` | path, file name, bytes, sha256, quantization |
| `VisionCapability` | backend + model + **projector** + tasks + declared weights/projector/image-peak bytes + max edge |
| `VisionTask` | `ErrorDialog` · `AppState` · `UiDefect` · `TechnicalText` · `DescribeOnly` |
| `Region` | optional crop |
| `PrivacyClass` | `Work` · `Sensitive` · `Restricted` |
| `VisionRequest` | request_id, image_ref, task, region, **bounded aperture**, timeout, privacy, optional backend preference |
| `VisionObservation` | summary, visible_elements, recognized_text, possible_errors, uncertainties, confidence, **model/projector/backend identity**, encode_ms, generate_ms, token counts, timestamp |
| `VisionError` | `NoBackendRegistered` · `BackendUnavailable` · `NotAdmitted` · `ImageUnreadable` · `ImageTooLarge` · `Timeout` · `Cancelled` · `MalformedObservation` · `TaskNotSupported` |
| `VisionAdapter` trait | `capability()` · `load() -> bytes` · `unload()` · `observe()` — **no execute, no apply, no authorize** |
| `validate_observation()` | the gate that stops unstructured backend output becoming engine truth |

Deliberate design choices:

- **The projector is mandatory** in `VisionCapability` and in every
  `VisionObservation`. A VL model without a projector cannot see, and an
  observation that omits the projector identity cannot be audited.
- **No advice field.** The observation says what is visible; what to *do* about
  it is Cipher's judgment, not the organ's.
- **`uncertainties` is a first-class field.** An organ that cannot say what it
  is unsure about is not trustworthy.
- **The image is not carried inline.** `image_ref` is a handle; the engine does
  not want megabytes of pixels in a struct that may be logged.
- **`prefer_backend` is a hint, not an order.** Admission decides; the engine
  reports what was actually used.

### Tests — 6/6

```
vision::tests::a_well_formed_observation_validates          ok
vision::tests::request_id_mismatch_is_rejected              ok
vision::tests::missing_projector_identity_is_rejected       ok
vision::tests::empty_summary_is_rejected                    ok
vision::tests::confidence_out_of_range_is_rejected          ok
vision::tests::the_contract_names_no_model_family           ok
```

The last test is the interesting one: it fails if the contract source ever
names a model family. It caught its own doc comment on the first run — which is
exactly the behaviour wanted from a guard.

---

## R0 regression

`cargo test -p covert-engine --offline --lib` → **21 passed, 0 failed**
(15 pre-existing engine tests + 6 new vision tests).

No R0 behaviour was modified. `git diff` against `3d42bfa` is additive only:
one new module, one line in `lib.rs`.

---

## Not done (the remaining R1 work)

| Item | State |
|---|---|
| `llama.cpp-mtmd` `VisionAdapter` implementation | **NOT BUILT** |
| InternVL3-2B + projector acquisition and hashing | **NOT DOWNLOADED** |
| Resource Admission integration with measured numbers | **NOT WIRED** (needs the adapter) |
| V1–V5 vision battery | **NOT RUN** |
| End-to-end `Cipher → Covert → Vision → Covert → Cipher` | **NOT PROVEN** |
| Audio adapters (`AudioInputAdapter` whisper.cpp, `AudioOutputAdapter` SAPI) | **NOT STARTED** |
| Context-aperture integration for vision | **CONTRACT ONLY** (`aperture: Vec<String>` on the request) |

**Blocker for the next slice is not architectural** — the contracts exist, the
GPU backend works, and the engine builds. What is missing is the concrete
adapter plus the model artifacts, then measurement.

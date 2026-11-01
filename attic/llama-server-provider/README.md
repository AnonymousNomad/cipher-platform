# Retired llama-server provider (archive)

These modules implemented the separately certified llama.cpp `llama-server`
provider that was Cipher's interim LFM3 path on 2026-10-28. They are preserved
for evidence only.

They are **not imported by the production runtime**. Covert Engine's in-process
LFM3 runtime (`E:\covert-engine-lfm3-runtime`) is now Cipher's only inference
path. There is no supported `CIPHER_RESIDENT_PROVIDER=llama` mode; setting it
logs a retirement notice and the provider remains Covert Engine.

Archived files:

- `llama-client.mjs`
- `llama-gate.mjs`
- `llama-identity.mjs`
- `llama-supervisor.mjs`
- `llama-admission.mjs`
- `scripts/lfm3-production-certification.mjs`
- `scripts/router-llama-runtime-test.mjs`

The corresponding historical evidence remains under `artifacts/` and `docs/`.

## Why these files are back in the archive (R3n -> R3o)

- **Before R3n (2026-10-31):** these modules were archived because Cipher's
  inference path is the certified Covert Engine and only the Covert Engine.
  `llama-identity.mjs` is the identity of the runtime as it was when it was
  live.
- **R3n (2026-10-31):** the Resident's model moved from the certified Covert
  Engine's LFM3 to Qwen3.5-4B. The Covert Engine's family set is
  `(lfm3, lfm2, qwen2)` and cannot host architecture `qwen35`, so the runtime
  was moved back out of this archive into `src/engine/llama/` and re-pinned.
  That was the **standalone llama.cpp cutover**.
- **R3o (2026-10-31, operator directive):** that cutover was **cancelled**.
  Qwen3.5-4B Q4_K_M stays the locked Resident model and the **Covert Engine
  stays the required production inference runtime**. The target architecture is
  `Cipher -> governed Covert Engine -> Qwen3.5-4B -> Vulkan`, never a
  standalone `llama-server`. The modules returned here to the archive and
  `src/engine/llama/` no longer exists.

The measured identity of the cancelled R3n runtime is preserved as evidence at
`artifacts/r3n-cancelled-llama-cutover/llama-identity.r3n-measured.mjs`
(regenerate it with `scripts/generate-llama-identity.mjs`). It is the source of
the 31.9 tok/s reference measurement and is **not** selectable.

Automatic model fallback to the certified LFM3 model is **disabled**. The LFM3
assets stay intact and remain selectable BY HAND as a recovery artifact; a
model failure is reported, never silently replaced.

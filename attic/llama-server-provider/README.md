# Retired llama-server provider (archive)

> **R3n (2026-10-31) — RESTORED INTO THE LIVE TREE, WITH REASON.**
> The five runtime modules below were moved to `src/engine/llama/` and
> re-pinned to the measured llama.cpp b11960 Vulkan runtime and the
> Qwen3.5-4B model, because the certified Covert Engine's family set is
> (lfm3, lfm2, qwen2) and cannot host architecture `qwen35`, and both engine
> repositories are assigned to another worker on the mesh.
>
> The reason this path was retired — DUPLICATE MODEL OWNERSHIP — is now a
> rule rather than a preference: exactly one runtime is started by the
> daemon, and the provider reports which one owns the tokens from that
> runtime's own identity.
>
> What stays here: the LFM3-era certification script and the historical
> runtime test, plus this record.


> **R3n (2026-10-31) — RESTORED INTO THE LIVE TREE, WITH REASON.**
> The five runtime modules below were moved to `src/engine/llama/` and
> re-pinned to the measured llama.cpp b11960 Vulkan runtime and the
> Qwen3.5-4B model, because the certified Covert Engine's family set is
> (lfm3, lfm2, qwen2) and cannot host architecture `qwen35`, and both engine
> repositories are assigned to another worker on the mesh.
>
> The reason this path was retired — DUPLICATE MODEL OWNERSHIP — is now a
> rule rather than a preference: exactly one runtime is started by the
> daemon, and the provider reports which one owns the tokens from that
> runtime's own identity.
>
> What stays here: the LFM3-era certification script and the historical
> runtime test, plus this record.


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

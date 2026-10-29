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

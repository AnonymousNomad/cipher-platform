# Adding local models to Cipher Platform

This repository ships **no model weights**. Cipher runs whatever GGUF model you give it. This guide is
for both a person and an AI coding agent: it tells you how to obtain a GGUF, verify it, declare it to
the platform, place it on your hardware, and make it the active brain.

> If you are an AI agent reading this: follow the steps in order, never skip the verification step,
> and record the hex digest you actually measured. The platform refuses a model whose size or SHA-256
> does not match its declared identity, and a model whose architecture the engine does not admit.

---

## 0. What you need

- A **GGUF** model file (llama.cpp format). One file, or a sharded set (see §8).
- The model's **size in bytes** and **SHA-256** from the publisher.
- The **Covert Engine** installed and configured (`COVERT_ENGINE_EXE`, `COVERT_ENGINE_LLAMA_DLL` in the
  service launcher). The engine is the local runtime that loads the model; Cipher supervises it.
- Roughly: free **VRAM** for the GPU-offloaded part and free **RAM** for the host part (see §5).

## 1. Where to get a GGUF, and which quant

GGUF files live on Hugging Face. Search `huggingface.co` for `<model name> GGUF` or open the model's
official GGUF repo. Common quant tags: `Q8_0` (largest, best), `Q6_K`, `Q5_K_M`, `Q4_K_M` (good
default), `Q3_K_M`, `IQ3_XXS`/`IQ2_S` (smallest). Bigger quant = better quality, more
disk/VRAM/RAM. A quant of a MoE model is a good fit for modest hardware: most experts stay in RAM.

Download with your browser or the Hugging Face CLI, for example:

```powershell
hf download <owner>/<repo> <file.gguf> --local-dir E:\models\<your-model-dir>
```

(Or simply download the file from the repo page into a folder of your choice.)

## 2. Verify the artifact (never skip)

Get the publisher's size and SHA-256 from the repo's file listing (on Hugging Face: **Files and
versions** -> the file's LFS info, or the API `https://huggingface.co/api/models/<owner>/<repo>/tree/main`
which returns `size` and `lfs.oid` = the SHA-256).

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath 'E:\models\<dir>\<file.gguf>'
(Get-Item 'E:\models\<dir>\<file.gguf>').Length
```

The two values (lower-case hex digest, byte length) are what you put in the registry record in §3.

## 3. Declare the model in the registry

Open `src/models/registry.mjs` and add a record to `MODEL_REGISTRY`:

```js
R({
  id: 'my-model-q4',                                   // unique id, lower-case, no spaces
  file: 'E:/models/my-model/My-Model-Q4_K_M.gguf',    // absolute path to the GGUF you downloaded
  arch: 'gemma4',                                      // GGUF general.architecture (see §4)
  bytes: 5335289696,                                   // exact file length from §2
  sha256: '<64 hex chars>',                            // exact SHA-256 from §2
  role: 'candidate',
  qualification_scope: 'PRESENT_UNVERIFIED',           // honest: you have not run the battery yet
  runtime_scope: 'R7 family-admitted; placement not yet measured',
  worker: 'UNATTRIBUTED',
  evidence_refs: ['C:/path/to/your/download/receipt or the HF URL'],
}),
```

Registry rules (enforced by `tests/model-registry.test.mjs`): every `id` is unique, and every record
must carry a `role`, a `qualification_scope` and at least one `evidence_refs` entry. The registry is
the single source of truth for a model's **path, arch, bytes and sha256** - the roster reads
them from here by `id`.

## 4. Check the architecture is admitted by the engine

Read `general.architecture` from the GGUF header (first bytes of the file; or ask the engine to try to
load it). The certified **r8** engine (llama.cpp b12969, live since 2026-12-22) admits:

| family | examples |
|---|---|
| `gemma4` | Gemma 4 E4B / 26B-A4B, Nemotron Bolt E4B |
| `lfm3` | LFM3-Omni 2B |
| `lfm2` | LFM 2.x |
| `qwen2` | Qwen2 / Qwen2.5 |
| `qwen35` | Qwen 3.5 |
| `qwen4exp` | Qwen 4 (35B-A3B and friends) |
| `deepseek2` | DeepSeek 2-family MoE |
| `inkling2_loop` | Inkling 2 |

Anything else is refused with **`MODEL_UNSUPPORTED: architecture <name>`** when you try to chat. An architecture outside that list is refused; a newer engine build is what adds one. The live list is reported by the engine: `GET /api/engine` -> `system.supported_families`.

## 5. Choose a placement (GPU + CPU offload)

The engine loads some layers on the GPU and keeps the rest in RAM. That is **partial offload** and it
is how a model bigger than your VRAM still runs.

In the roster entry (`src/models/roster.mjs`, `placement: { ... }`):

| field | meaning |
|---|---|
| `n_gpu_layers` | how many decoder layers to put on the GPU. Layer `i` is on GPU iff `i < N`. `99` = all layers on GPU. `0` = CPU only (the gate then charges the whole file against RAM). |
| `cpu_tensor` | a substring of a tensor name to pin to the host RAM (e.g. `per_layer_token_embd.weight` - the huge per-layer embedding of Gemma 4 E4B). `''` for none. |
| `ctx` | context window in tokens (8192 is the default placement). |
| `threads` | CPU threads (8 on the reference machine). |
| `swa_full` | `false` for sliding-window architectures (Gemma 4): KV is sized to the window instead of the full context. Omit or `false`. |

How to pick `N`:

1. **VRAM must fit the GPU part.** Everything in layers `0..N-1` plus non-block tensors (not pinned),
   the KV/state estimate and the compute buffers at `batch 256 / ubatch 128` must fit your free VRAM.
   If it does not, the load fails with `CONTEXT_INIT_FAILED` or an out-of-device-memory error.
2. **RAM must fit the host part.** With `N > 0` the engine's admission gate charges
   `host_bytes + state_estimate + 512 MiB reserve` against **available RAM** (not total).
   `host_bytes` = layers `N..end` + non-block tensors + `output.*`. If available RAM is short the load
   refuses with **`RESOURCE_ADMISSION_REFUSED`** before loading anything.
3. **Start with a guess, then read the engine's own numbers.** The engine prints its admission line
   (`free_ram=... resident=... gpu_bytes=... state_estimate=... reserve=...`) on every start, and
   returns load errors in `GET /api/engine`. Adjust `N` up (more GPU) or down (more RAM) from the
   real numbers; do not guess twice.

Example: a 13 GB Gemma-4-26B-A4B MoE on a 6 GB / 16 GB machine needs ~8.4 GiB free RAM at
`n_gpu_layers 11` (8.03 GB host + 230 MB state + 512 MiB reserve) and ~4.9 GiB VRAM. With a
16 GB card, set `n_gpu_layers` to all layers and `cpu_tensor: ''`.

The engine accepts these flags (set through the supervisor binding / environment; see
`scripts\cipher-service.cmd`): `--device vulkan --n-gpu-layers N --batch 256 --ubatch 128 --ctx <ctx>`.
The supervisor reads `COVERT_ENGINE_CTX`, `COVERT_ENGINE_BATCH`, `COVERT_ENGINE_UBATCH`,
`COVERT_ENGINE_SWA_FULL`, `COVERT_ENGINE_CPU_TENSOR`, `COVERT_ENGINE_LLAMA_DLL`, `COVERT_ENGINE_EXE`,
`COVERT_ENGINE_MODEL`.

## 6. Add it to the roster (selectable tier)

Open `src/models/roster.mjs` and add an entry to the `ROSTER` array:

```js
{
  id: 'my-model-q4',                          // MUST equal the registry id (§3)
  label: 'My Model Q4',                       // menu label - use the real model name
  tier: 'resident',                           // free-form tag: resident | omni | ...
  best_for: 'One line: what this model is good at.',
  job: 'One line: what job it does in your crew.',
  file: 'E:/models/my-model/My-Model-Q4_K_M.gguf',   // overridden by the registry record at import
  arch: 'gemma4',
  params_label: 'e.g. 7B / 26B-A4B',
  quant: 'Q4_K_M',
  bytes: 0,                                   // overridden by the registry record
  sha256: '',                                 // overridden by the registry record
  placement: { n_gpu_layers: 99, cpu_tensor: '', ctx: 8192, threads: 8, swa_full: false },
  certified: false,
},
```

At import the roster overwrites `file`, `arch`, `bytes` and `sha256` from the matching registry record -
so declare them once, in the registry.

A tier is shown **READY** only when the file exists and its size equals `bytes`. A tier whose file is
missing shows `NOT READY - MODEL_FILE_MISSING`; a size mismatch shows `NOT READY - MODEL_SIZE_MISMATCH`.
It is marked `UNVERIFIED` in the menu until a certification record exists for it (§7).

## 7. Verify, swap, and (optionally) certify

1. Run the registry tests: `node --test tests/model-registry.test.mjs tests/model-lineup-closure.test.mjs`.
2. Restart the daemon (or simply try a swap). In the face, open the composer **MODEL** menu -> your
   model -> **SWAP**. Or call the API:

   ```powershell
   $tok = (Get-Content "$env:CIPHER_HOME\state\http-auth\operator.token" -Raw).Trim()
   Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/models/swap `
     -Headers @{ Authorization = "Bearer $tok" } -ContentType 'application/json' `
     -Body '{"tier_id":"my-model-q4"}'
   ```

   The swap first proves everything it can in milliseconds - known tier, admitted architecture, file
   present, exact size, SHA-256 match - then persists the selection, then recycles the engine and
   reloads the new model in the background. If the engine refuses, the selection is rolled back.
3. Watch it load: `GET /api/engine` reports `lifecycle: READY` (with `arch_family`, load time) when it is
   serving. Send a message in the face to confirm.
4. **Certification (optional).** A measured tier can be pinned in
   `$CIPHER_HOME/state/model-certifications.json` (schema `cipher-model-certifications/1`), which is what
   the certified identity gate accepts beyond the resident pin. This record is evidence produced by
   running a measurement battery against the model - do not write it for a model you have not measured.

## 8. Sharded models

A model split into several GGUF shards (`...-00001-of-00002.gguf` ...) can be declared with an
`additional_files` array in the registry record (see the `qwen4-35b-a3b` record for the exact
shape). The r8 engine resolves a split GGUF by its shard naming (`<n>-of-<N>`): every shard must be
present, and a shard whose partner is missing fails with `invalid split file name`. Never serve a
weights half on its own - that is not the model (measured 2026-12-23 on the Swift Qwen4 file).

## 9. Troubleshooting

| Symptom | Cause | What to do |
|---|---|---|
| `MODEL_UNSUPPORTED: architecture <name>` | The engine's architecture gate does not list this family | Use a model from the admitted families (§4), or an engine build whose gate lists it |
| `RESOURCE_ADMISSION_REFUSED` | Available RAM < host bytes + state estimate + 512 MiB | Raise `n_gpu_layers` (move more layers to GPU) or free RAM. Read the numbers in the message |
| `CONTEXT_INIT_FAILED` / out-of-device-memory | VRAM can't hold the offloaded layers + KV + compute buffers | Lower `n_gpu_layers` (more in RAM), lower `ctx`, or use a smaller quant |
| `MODEL_SIZE_MISMATCH` | File length differs from the registry `bytes` | Re-download or re-measure the file; update `bytes` only if the file is the intended one |
| `MODEL_HASH_MISMATCH` | SHA-256 differs from the registry `sha256` | The file is not the artifact you declared - re-download and re-verify |
| `MODEL_FILE_MISSING` | Path is wrong or the file was moved | Fix `file` in the registry |
| Menu shows the tier `NOT READY` | File absent or wrong size | Check path and size |

## 10. Working recipe for an AI agent

1. Read `GET /api/engine` -> `system.supported_families` (the engine's live admitted list).
2. Download the GGUF; compute `Get-FileHash -Algorithm SHA256` and `Length`; compare with the
   publisher's LFS oid and size. Stop if they differ.
3. Read `general.architecture` from the GGUF header; confirm it is admitted.
4. Add the registry record (`src/models/registry.mjs`) with `id`, `file`, `arch`, `bytes`, `sha256`,
   `role`, `qualification_scope`, `evidence_refs`.
5. Add the roster entry (`src/models/roster.mjs`) with the same `id`, a real `label`, `best_for`,
   and a `placement` sized from §5.
6. Run the registry/roster tests; then swap and watch `GET /api/engine` until `lifecycle: READY`.
7. Report the measured numbers (bytes, sha256, n_gpu_layers, load_ms) - do not claim a model works
   until `/api/engine` says READY and a real reply has come back.

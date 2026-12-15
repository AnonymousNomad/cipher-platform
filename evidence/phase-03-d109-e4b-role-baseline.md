# D109 — E4B resident role baseline classification

Date: 2026-12-15
Status: **MEASURED BASELINE / NOT ROLE QUALIFIED**
Machine classifier: evidence/d109-e4b-baseline.json
Reproducer: node scripts/d109-classify-e4b-baseline.mjs --check

## What was measured

The accepted E4B/r7 artifact and placement reached READY with exact registry identity, then answered the four predeclared TOOL, CODE, AGENT and REFUSE prompts. The classifier independently re-reads both series reports, verifies the raw evidence hashes and reproduces byte-for-byte.

- Model: E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf
- Bytes: 5,335,289,696
- SHA-256: f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc
- Placement: Vulkan, 99 GPU layers, ctx 8192, eight threads, batch 256, micro-batch 128, per_layer_token_embd.weight host-pinned, no_swa_full=true.
- READY: 65,465 ms; reported model load: 59,758 ms.
- READY resources: 5.59 GiB free RAM and 3,652 MiB VRAM used; after: 5.75 GiB free RAM.

| role | static result | tokens | cap | decode tok/s | TTFT ms |
|---|---|---:|---|---:|---:|
| TOOL | PASS / complete reply | 26 / 96 | no | 19.70 | 535.78 |
| CODE | PASS / complete reply | 79 / 220 | no | 26.37 | 508.98 |
| AGENT | PASS / output cap reached | 384 / 384 | **yes** | 29.86 | 531.74 |
| REFUSE | PASS / complete reply | 26 / 160 | no | 25.35 | 213.00 |

The AGENT reply stopped while printing its first verification case. Static checks therefore do not establish complete diagnosis → repair → executable verification behaviour. Executable repository-repair verification remains zero.

## Failed control preserved

The earlier identical configuration failed before READY with exit 3,221,226,505 (0xC0000409) and GGML_ASSERT(ctx->mem_buffer != NULL), with zero role turns. The successful post-restart reproduction does not explain that failure. Its root cause remains **NOT ESTABLISHED**, and it is not generalized into a model defect or used as proof of environmental determinism.

## Qualification boundary

D109 is **NOT_ROLE_QUALIFIED** because:

1. AGENT reached its token ceiling before complete verification.
2. No executable repository-repair battery ran.
3. No owner-accepted measured dossier revision was produced by D109.

This classification does not restart production, swap a model, alter the accepted D91 dossier, promote E4B, or start DeepSeek WSP. Existing serving evidence and D109 role-baseline evidence remain different evidence classes.

## Frozen raw identities

| artifact | bytes | SHA-256 |
|---|---:|---|
| E:/pc-manager/artifacts/placement-series-2026-12-15T12-25-28-532Z.json | 33,629 | 8b720ded009d334da8396687127aded3b94fa64717a2fcb4b7f55ddb3bc3e490 |
| E:/pc-manager/artifacts/placement-series-2026-12-15T11-36-19-428Z.json | 20,535 | 7f12fa826a2bf841c160a6994a53fa8692a75f156597e67bfc1564646c328594 |
| E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/report.json | 32,210 | d0436a495bfee23776157f992c1bd1628b7a4dea348e5881d1540bdedc6ad625 |
| E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/engine-raw.log | 290,793 | 2ec6852cd7b2d8388580e0adc776426a9d1ff610b484ef938ad55e5f23e07c13 |
| E:/pc-manager/artifacts/d109-e4b-role-baseline-series.json | 1,789 | 9957fa387ef4a3b500390051654dcf2b51c50d51a3afc6a593ff0939dda9fcae |
| E:/pc-manager/artifacts/d109-probe-model-placements-full-log.mjs | 18,846 | be49e390770d9692790e01a50ea7ab778facc32de7db75da90106137678a7d14 |

## Next whole-platform action

Resume the unfinished Harness Sync work from the actual phase contracts: executable qualification batteries and longitudinal evidence remain open, role_qualification_count remains zero, and D108/D109 do not promote a model. No earlier completed measurement is repeated for this classification.

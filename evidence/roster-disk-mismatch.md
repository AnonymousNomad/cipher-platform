# The model roster does not match the disk

**Date:** 2026-12-08 · **Status: MEASURED, and a gate this agent built was wrong** ·
**Script:** `scripts/check-roster-against-disk.mjs` (read-only; it stats files and never loads a model)

## What was measured

Every entry in `src/models/registry.mjs` was checked against the filesystem:

| state | count |
|---|---|
| present, size matches the claim | **7** |
| present, **size does not match** | **2** |
| **missing on disk** | **19** |
| no file named | 8 |

The two size mismatches are not rounding: `lfm25-recovery` claims 1,246,253,888 bytes and holds
453,693,440; `gemma4-12b-hauhaucs` claims 4,441,902,742 and holds 7,381,381,760.

Among the missing are `cipher-forge` — the operator-approved builder candidate — and
`gemma4-e4b-stock`, whose directory still holds its `.log` but not the model.

## A claim of mine that this disproves

Earlier in this session I said a second model artifact that fits this card already existed, naming
`gemma-4-E4B-it-Q4_K_M.gguf`. **That came from the roster, not the disk, and it is wrong** — the file
is gone. The roster is not evidence that an artifact exists.

## A gate this agent built was wrong, and is fixed

`rosterKnowsModel` accepted a model because the roster named it. That would pass a binding pointing at
a file that is not there and fail later at load — the silent failure the gate exists to prevent. It now
requires the file itself:

> a roster entry is known **exactly when its file exists**

The test asserts this against the roster's own entries and requires that some are missing, so the check
cannot be satisfied by trusting the name. **4 of 4 pass.**

## What this means for the two-model gate

The engine's architecture gate admits `lfm3 | lfm2 | qwen2 | qwen35 | gemma4`. Two artifacts on disk are in
those families and small enough for this card:

| id | file | bytes |
|---|---|---|
| `cipher-omni` | `E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf` | 1,099,630,080 |
| `cipher-forge-distill` | `E:/models/lfm2-2.6b-distill/…i1-Q4_K_M.gguf` | 1,563,669,920 |

**So phase 5's exit gate — two different models holding one identity, shown in a transcript — is
reachable on this machine without a download or a credential.** It is not yet run: it needs the binding
swapped and the engine restarted per model, which is the next step.

## What this does not do

The roster itself is **not corrected here** — that is the product's model evidence, and changing it
without his word would be editing the record of what was run. The finding is recorded; the roster is his
to correct.

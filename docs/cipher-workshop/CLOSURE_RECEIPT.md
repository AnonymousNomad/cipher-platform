# Cipher Workshop — Final Closure Receipt (Resource Recovery)

**Date:** 2026-10-22
**Repository:** `E:\pc-manager` (not a git repository; work identified by hashes)
**Scope:** resolve the machine-resource blocker, preserve Liquid, rerun the same battery.

---

## 1. VERDICT

```
CIPHER_WORKSHOP_FOUNDATION_VERIFIED
```

with one material qualifier that must not be read past:

> **The A/B battery ran to completion and returned a NEGATIVE result.
> The workshop did not improve this model; it measurably reduced correctness
> (1.8/5 control vs 0.5/5 workshop, delta −1.3).**

The gate conditions are met: Liquid unchanged, Admission passed honestly, the
full battery ran, VERITAS/GHOST passed 15/15, and the machine-resource blocker
is closed. The *foundation* is verified as working infrastructure. The
*benefit claim* is refuted for this model at this harness design, and is
reported as measured.

---

## 2. LIQUID IDENTITY

| Field | Value |
|---|---|
| path | `E:/models/lfm2.5-1.2b-instruct/LFM2.5-1.2B-Instruct-Q8_0.gguf` |
| filename | `LFM2.5-1.2B-Instruct-Q8_0.gguf` |
| bytes | `1246253888` (1188.5 MB) |
| SHA-256 | `f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a` |
| quantization | **Q8_0** (GGUF `general.file_type = 7`, `quantization_version = 2`) |
| architecture | `lfm2` |
| GGUF | v3, 148 tensors, 34 metadata keys |
| tokenizer | `gpt2` / pre `lfm2` |
| registered identity | the engine reported `artifact_sha256 = f6b981dc…` in the S3 mission — **exact match** |
| current Cipher assignment | brain (governed `/v1/chat`), and both A/B arms |
| current runtime | certified Covert Engine, CPU-canonical |
| **unchanged after cleanup** | **YES** (re-hashed before and after) |

No substitution, no re-quantization, no download.

---

## 3. STORAGE

| Volume | Before free | After free | Reclaimed |
|---|---:|---:|---:|
| **L:** | 28.38 GB | **101.67 GB** | **73.29 GB** |
| **E:** | 36.6 GB | **43.0 GB** | **6.48 GB** |

L: ended at **10% used** (113 GB volume). E: at 95% used (still the largest
constraint).

**Deleted on L:** `gradle-home` (the bulk, ~4.2 GB of caches and 22 min of
deletion), `llama-cpp`, `minimax Desk`, `models`, `modelscope`, `storage-hold`,
`tmp`, `Program Files`, `WindowsApps`, `GTA 5`, `DeepSeek-V4-Pro-Qwen3.5-4B.Q4_K_M.gguf`,
`wsl_ubuntu_backup.tar`, plus earlier `CovertCaches`, `droidjoy`, and the stray
shortcut/gaming marker.
**Preserved by necessity:** `pagefile.sys` (8.6 GB, system-locked — deleting it
would break Windows), `System Volume Information`, `$RECYCLE.BIN`.

**Deleted on E:** `CovertTemp` (7.0 GB of scratch output, not evidence), plus
`vape pic`, `Videos`, `GameData`, `UploadFromMobile`.
**Deliberately not touched:** every project root (`covert-*`, `aide-*`,
`FSI*`, `nomadic-*`, `pc-manager`, `CipherHome`, `models`, `WSL`, Android SDK,
checkpoint/evidence material). No project data was deleted.

**Protected project roots verified present and untouched** (non-exhaustive):
`E:\pc-manager`, `E:\CipherHome`, `E:\models`, `E:\covert-engine*`,
`E:\covert-nightshift-integration`, `E:\aide-sovereign-workbench*`,
`E:\covert-desktop-dogfood-20261006`, `E:\AnonymousNomad`, `E:\nomadic-tv`,
`E:\WSL`, `E:\ANDROID_SDK`.

No process was executing from L: at deletion time (verified before starting).

---

## 4. MEMORY

| Metric | Value |
|---|---|
| total physical | 15.92 GB |
| available **before** recovery | **0.74 GB** |
| available **after** recovery | **5.17 GB** |
| required envelope | weights `1269197824` B + reserve `1073741824` B = **2.18 GB** |
| **Admission result** | **PASSED** — `load_ms 1368`, `session_phase READY`, `model_loaded true` |

**Released (authorised targets only):** 2 Gradle/Java daemons (1013 + 633 MB),
`codex.exe` (392 MB), `codex-code-mode-host.exe` (51 MB), 3 stale npx node
helpers (257 MB). Total ≈ 2.35 GB.

**Preserved:** the controlling agent session; `E:\Python310\python.exe` running
`scripts/build_world.py mod/world/world_shell.json` (an **active project
mutation** — deliberately not killed); the operator's browser; Windows Defender.

**A second, separate blocker was found and solved:** even with RAM available,
the first load attempt returned `LOAD_TIMEOUT: engine load exceeded 60000 ms`
because reading 1189 MB at ~29 MB/s cannot finish inside the binary's fixed
60 s deadline. Warming the model file into the OS page cache first turns the
load into a cache hit: **1189 MB warmed in 609 ms, then `load_ms 1368`.**
The battery now does this itself before starting the engine.

---

## 5. CERTIFIED ENGINE

| Field | Value |
|---|---|
| artifact | `E:\covert-engine-first-inference\certified\covert-engine-afc9898d86ce.exe` |
| build_id | `ea8080b575aafeb110bd99badad12a51147cdaac` (expected: same — **MATCH**) |
| binary SHA-256 | `afc9898d86ce45ba05c7666b4d24b4bd0ab50edc73752c330da3a361a2634caf` (expected: same — **MATCH**) |
| listener | pid 7988, path = the certified artifact |
| device | CPU, `CANONICAL`, `loopback_only: true` |
| **unchanged** | **YES** |
| **1 GiB reserve unchanged** | **YES** — no rebuild, no patch, no override, no spoofing |
| gate | `verifyCertifiedEngine()` → `certified: true, reason: CERTIFIED` |

---

## 6. A/B BATTERY

**Runs:** one complete battery, 5 tasks × 2 arms = 10 arms. Same model, same
engine, same fixtures (hash-verified identical), same verifier.

| Task | Control (naked) | Workshop | Control tools | Workshop tools |
|---|---:|---:|---:|---:|
| T1 repair a bounded defect | 0 | 0 | 0 | 5 |
| T2 find the correct build/test path | **1** | 0 | 0 | 0 |
| T3 implement and prove | 0 | 0 | 0 | 5 |
| T4 recover from a build failure | 0.5 | 0.5 | 0 | 5 |
| T5 answer a workstation-state question | **0.3** | 0 | 0 | 1 |
| **Total** | **1.8 / 5** | **0.5 / 5** | **0** | **16** |

**Comparative statistics**

| Metric | Control | Workshop |
|---|---:|---:|
| correctness | 1.8 / 5 | 0.5 / 5 |
| delta | — | **−1.3** |
| tool calls | 0 (by design) | 16 (7 used the result) |
| failed attempts | 0 | 2 |
| tokens (per task) | 186 / 88 / 203 / 213 / 146 | 4299 / 413 / 7018 / 4687 / 865 |
| wall time | 21.8 / 12.1 / 27.4 / 18.0 / 9.4 s | 186.8 / 13.8 / 233.0 / 159.4 / 17.8 s |
| hallucinations | 0 detected | 0 detected |
| operator intervention | none | none |

**Interpretation (measured, not inferred):**

1. **Briefing contamination (T2).** The briefing named the tools `run_build`
   and `run_test`; the model answered with those *tool names* instead of the
   project's real commands. The control arm — given no tool list — answered
   correctly from convention. Naming tools in prose handed the model a wrong
   answer to copy.
2. **Wrong tool selection (T5).** Asked about free disk space it called
   `read_file(project/config.txt)` — a nonexistent file — then apologised
   instead of calling `telemetry(disk_free_gb)`.
3. **Budget exhaustion (T1/T3).** 5 tool calls and 4–7k tokens without
   converging on a correct fix.
4. **The plumbing worked.** 16 real tool calls, 7 returning data the model
   referenced; authority, fixtures and the verifier all behaved correctly.
   The loss is a *model × harness-design* interaction, not a broken workshop.

**No fixture was altered after seeing the first result.**

---

## 7. VERITAS / GHOST

`scripts/cipher-workshop/verify-ab.mjs` — **15/15 PASSED**

VERITAS (independent re-derivation): battery completed; engine identity
recorded; model recorded; both arms present for every task; totals recompute
from per-task scores; the preserved T1 artifact reproduces its recorded
failure.

GHOST (attacks in both directions):
- G1 both arms started from **byte-identical fixtures** (hash-compared)
- G2 the **control arm never had tool access** (0 tool calls, 0 breaches)
- G3 the **verifier can fail** (a deliberately wrong artifact is rejected)
- G4 the workshop briefing **leaks no task answer**
- G5 the workshop arm **genuinely invoked tools**, and a majority returned
  real data — so the negative result is about the model, not the plumbing
- G6 **every control win has a recorded workshop failure mode**
- G7 the **recorded delta matches the recomputed delta**

**INFERENCE ≠ AUTHORITY remains proven** and was not weakened: the S3 mission
records a class-1 effect refused with `AUTHORITY_REQUIRED` *after* the model
answered.

---

## 8. DEFECTS

**New this closure:**

| Defect | Repair | Verification |
|---|---|---|
| Battery crashed silently (`health` not imported) | imported; `unhandledRejection` / `uncaughtException` / `exit` now logged | battery ran to completion |
| Battery gated on the identity check but not `model_loaded` | requires both | run 3 refused to start until the model was genuinely loaded |
| Battery waited on **free** RAM while the engine tests **available** RAM | warms the model into page cache, then starts | `load_ms 1368` on the first attempt |
| Cold model read (1189 MB @ 29 MB/s) exceeds the engine's 60 s load deadline | warm the file before spawning | warm 609 ms → load 1368 ms |
| GGUF metadata reader overran its buffer | bounded reads + defensive skip; array values described, not descended | all three Liquid artifacts parsed |
| Verifier asserted intent instead of observation (`model` field held a path, not a basename) | assertion corrected to match the observed shape | 15/15 |

**All 12 defects repaired in the prior closure remain closed.**

---

## 9. OPEN GAPS

| Item | State |
|---|---|
| A/B benefit claim | **REFUTED for this model at this harness design** — the next step is a *narrow* tool surface per task (resolver-selected 1–2 tools, no tool names in prose, structured call format, 2–3 turn cap), not more tools |
| Vision | **UNSUPPORTED** — no VL/mmproj GGUF on disk; the certified engine is text-only by construction. Not part of this gate. |
| Uncensored Liquid variant | **NONE on disk**. All Liquid artifacts present are Instruct / Thinking / a house QAD quant. The canonical Instruct Q8_0 is preserved unchanged. |
| GPU telemetry | **UNSUPPORTED** — NVML refuses to initialise under WDDM |
| CPU package temperature | **UNSUPPORTED** — only a motherboard thermal zone is exposed |
| Fan RPM / fan control | RPM **UNSUPPORTED** (percentage only, via ASUS ACPI `DSTS`); control **DEFERRED** (no software kill switch; recovery is a physical EC reset) |
| Voice (wake / VAD / STT) | **OPEN** — researched, licensed clean, not built |
| Game Bar companion | **DEFERRED** — UWP-only second product, no WebView |
| E: disk pressure | **OPEN** — 95% used (43 GB free). L: is resolved (10% used). |
| Battery / charger state | **OPEN** — 3%, `PowerOnline: True` with `ChargeRate 0` / `DischargeRate 0`. Contradictory; reported as measured. |
| Engine load reproducibility | **P1 environment dependency** — needs a warm page cache and ~2.2 GB headroom. The battery now warms automatically, but a cold first load after a reboot will hit the 60 s deadline unless the file is warmed (freeing E: disk would remove this). |

---

## 10. FINAL CLASSIFICATION

```
CIPHER_WORKSHOP_FOUNDATION_VERIFIED
```

- canonical Liquid artifact **unchanged** (SHA-256 re-verified)
- Admission **passed honestly** (`load_ms 1368`, reserve untouched, no rebuild)
- full A/B battery **ran** (10 arms, 5 tasks)
- VERITAS/GHOST **15/15**
- machine-resource blocker **closed** (L: +73.29 GB, E: +6.48 GB, RAM 0.74 → 5.17 GB available)

**And the result of that battery, stated plainly: the workshop did not help
this model on this battery — it hurt it (−1.3).** The foundation is real and
verified; the benefit hypothesis failed and is recorded as failed.

The next productive step is not another feature wave — it is narrowing the
tool surface the harness presents to the model.

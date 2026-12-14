# Workshop Gap Register

**Status of every capability, honestly classified.**
Generated from measured state, not intention.

Legend: **CLOSED** (verified working) · **PARTIAL** (works with a stated limit) ·
**OPEN** (not built) · **BLOCKED** (cannot proceed on this machine) ·
**UNSUPPORTED** (the hardware or runtime genuinely cannot do it) ·
**DEFERRED** (possible, deliberately not done).

---

## 1. Workshop foundation waves

| Wave | Item | State | Evidence |
|---|---|---|---|
| W1 | Tool inventory (measured) | **CLOSED** | `docs/cipher-workshop/CURRENT_TOOL_INVENTORY.md`, `artifacts/cipher-workshop/tool-inventory.json` — 30 READY tools measured by real version probes |
| W2 | Capability registry | **CLOSED** | `src/workshop/registry.mjs` — 115 entries, live health probes, 7 truth states |
| W3 | Tool resolver | **CLOSED** | `src/workshop/resolver.mjs` — task + repo markers → ranked plan with reasons |
| W4 | Tool manuals | **CLOSED** | 7 manuals in `skills/cipher-workshop/` (git, npm, powershell, playwright, adb, ffmpeg, telemetry) |
| W5 | Recipes | **CLOSED** | `src/workshop/recipes.mjs` — 6 workflows |
| W6 | Workstation profile | **CLOSED** | Cipher's 76 capabilities probed through the real `invoke()` path |
| W7 | Closed loop (Veritas/Ghost) | **CLOSED** | `scripts/cipher-workshop/closed-loop.mjs` — 17/17, real defect, independent judges |
| W8 | Control deck UI | **CLOSED** | 9 sections bound to live data; `scripts/ui-deck-shots.mjs` — **0 console errors** |
| W9 | A/B battery | **CLOSED — result NEGATIVE** | 5 tasks x 2 arms; VERITAS/GHOST 15/15. See §2 |
| W10 | This register + DESIGN_DNA | **CLOSED** | this file; `DESIGN_DNA.md` |

---

## 2. A/B battery — CLOSED (result: NEGATIVE)

**The battery ran to completion on the canonical Liquid model and produced a
negative result. It is reported as measured.**

| Task | Control (naked) | Workshop | Control tools | Workshop tools |
|---|---:|---:|---:|---:|
| T1 repair a bounded defect | 0 | 0 | 0 | 5 |
| T2 find the correct build/test path | **1** | 0 | 0 | 0 |
| T3 implement and prove | 0 | 0 | 0 | 5 |
| T4 recover from a build failure | 0.5 | 0.5 | 0 | 5 |
| T5 answer a workstation-state question | **0.3** | 0 | 0 | 1 |
| **Total** | **1.8 / 5** | **0.5 / 5** | 0 | 16 |

**Delta: -1.3.** The workshop arm was *worse*, at roughly 9x the context cost.

### Why it lost

1. **Briefing contamination (T2).** The briefing listed the tools `run_build` and
   `run_test`. The model answered with those *tool names* instead of the
   project's real commands. The control arm, which had no such list, answered
   correctly from convention.
2. **Wrong tool selection (T5).** Asked about disk space, it called
   `read_file(project/config.txt)` — a nonexistent file — instead of
   `telemetry(disk_free_gb)`, then apologised instead of retrying.
3. **Budget exhaustion (T1, T3).** 5 tool calls and 4-7k tokens without
   converging on a correct fix.

### What this does and does not mean

- The **mechanism works**: the workshop arm made 16 real tool calls, 7 of which
  returned data the model actually used. Plumbing, authority, fixtures and the
  verifier all behaved correctly.
- The **benefit is refuted for this model at this harness design**. Ten tools
  and an open-ended loop exceed what a 1.2B model can coordinate.
- It does **not** mean the model is incompatible. It means the harness gave a
  small model more freedom than it could use.

### The design implication (next work, not this closure)

A small model needs a **narrow** tool surface per task, not a full registry:
resolve the 1-2 tools a task needs, name no tools in prose, force a structured
call format, and cap the loop at 2-3 turns. The resolver already computes the
narrow set; the harness ignores it and presents everything.

### Evidence

`artifacts/cipher-workshop/ab/battery.json` (per-arm results, transcripts,
start/end hashes), `artifacts/cipher-workshop/ab/artifacts/<task>-<arm>/`, and
`artifacts/cipher-workshop/ab/BATTERY_VERDICT.json`.

VERITAS/GHOST: **15/15** (`scripts/cipher-workshop/verify-ab.mjs`).

---

## 3. Voice — OPEN

No voice implementation exists. Only research (`docs/research/R3-voice-stack.md`).

| Part | State | Note |
|---|---|---|
| Wake word ("Hey Cipher") | **OPEN** | Recommended: sherpa-onnx open-vocabulary KWS, Apache-2.0, ~5.3 MB, ~3.6% of one core. Porcupine is **dead for this project** — free tier discontinued 2026-06-30, no non-commercial tier planned. |
| VAD | **OPEN** | Silero VAD (MIT) is the recommendation; whisper.cpp also bundles it. |
| STT | **OPEN** | whisper.cpp (`base.en`, MIT) is the recommendation. Measured locally: ffmpeg 9.0.2 already has a `whisper` filter and exposes the Realtek mic. |
| TTS | **PARTIAL** | Windows SAPI works today (`src/capabilities/voice.mjs`). Piper is **GPL-3.0** with per-voice dataset licences — opt-in only, off by default. |
| Always-listening | **OPEN** | Deliberately not enabled. The mic state is truthful: `muted`. There is no hidden recording. |

**Nothing was implemented here, so nothing is claimed.**

---

## 4. Hardware telemetry

| Signal | State | Detail |
|---|---|---|
| CPU load / clocks | **CLOSED** | PDH counter `\Processor Information(_Total)\% Processor Time` via one long-lived `typeperf` (cold start ~10 s, so never per-request) |
| RAM total / free / pressure | **CLOSED** | `os.totalmem/freemem`; pressure from `\Memory\Pages/sec` |
| Disk free / used | **CLOSED** | `fs.promises.statfs` (`bavail`, not `bfree`) |
| Network throughput | **CLOSED** | per-interface `\Network Interface(*)\Bytes Total/sec`, summed |
| Power plan | **CLOSED** | `powercfg /getactivescheme` |
| Battery % and AC state | **PARTIAL** | reads correctly, but the OS reports `PowerOnline: True` with `Charging: False`, `Discharging: True` at 3% and rate 0 — a contradictory battery/charger state. Reported as measured, not interpreted. |
| Top processes | **CLOSED** | `Win32_PerfFormattedData_PerfProc_Process`, normalised by core count |
| **GPU telemetry** | **UNSUPPORTED** | `nvidia-smi` fails with `Failed to initialize NVML: Unknown Error` on this WDDM system. Reported as UNSUPPORTED, never as 0%. |
| **CPU package temperature** | **UNSUPPORTED** | No read-only package sensor. `MSAcpi_ThermalZoneTemperature` is a **motherboard thermal zone**, not the package. True package temp needs a kernel driver. |
| **Fan RPM** | **UNSUPPORTED** | Only a **percentage** is exposed, via ASUS ACPI `DSTS` (`0x00110013`), and only through `Get-WmiObject` on Windows PowerShell 5.1 (`Get-CimInstance` cannot bind it). RPM is not available. |
| Fan control | **DEFERRED** | see §5 |
| Drive health / SMART | **PARTIAL** | `Get-PhysicalDisk` works but takes ~6.4 s → cached, polled every 5–10 min. `Get-StorageReliabilityCounter` timed out at 60 s. |

---

## 5. ASUS / fan control — DEFERRED (deliberate)

The research gate was applied and **the gate did not pass**.

- ASUS **temperature** endpoints `0x00120094` (CPU) and `0x00120097` (GPU)
  return **`0xFFFFFFFE` (unsupported)** on this GL703GM.
- Fan **percentage** is readable; fan **RPM** is not.
- **Custom fan curves have no software kill switch.** The embedded controller
  owns the fans; the application hands the firmware 16 bytes and the firmware
  may accept, clamp, or silently ignore them. The documented recovery for a
  wedged EC is a **30–40 second power-button reset** — a physical action no
  software can perform.
- Upstream Linux documentation warns that polling the ASUS WMI interface too
  frequently can leave **fans stopped or stuck at maximum**.

**Decision:** no fan write capability is implemented. Tier 4 until model
support is positively verified; Tier 3 at absolute best afterwards. The user
raised a fan concern; the honest answer is that this machine does not expose
safe fan control, and no amount of UI would change that.

---

## 6. Vision — UNSUPPORTED (two independent reasons)

| Reason | Detail |
|---|---|
| No artifact | No LFM-VL / `mmproj` GGUF exists anywhere on this machine (searched). |
| No runtime | The certified Covert Engine is **text-only by construction** — its own admission note states it supports `qwen2`/`lfm2` text with **no VL/mmproj runtime**. |
| Capability status | `vision_inspect_*` are registered but `NO_VISION_RUNTIME`. |

Screen **capture** works. Screen **understanding** does not exist. The UI says
`NOT SUPPORTED` rather than implying otherwise.

---

## 7. Model selection — PARTIAL

| Model on disk | Size | State |
|---|---|---|
| `LFM2.5-1.2B-Instruct-Q8_0.gguf` | 1189 MB | **S3-accepted brain. Cannot be reliably admitted on this machine** (§2). |
| `LFM2.5-1.2B-Thinking-Q4_K_M.gguf` | 731 MB | Loads, but is a **reasoning** model: truncates inside `<think>` at a small token budget and never emits a tool call. Measured 0 tool calls across 5 tasks. |
| `LFM2.5-2.6B-QAD-Q4_0.gguf` | 1594 MB | Needs ~2.6 GB headroom — above what this machine gives while applications are resident. Untested end-to-end. |
| `lfm2.5-230m-hf` | 438 MB | **safetensors**, not GGUF — the engine cannot load it. |

**"Uncensored Liquid model with vision": not satisfiable here.** Liquid (LFM)
is the correct family and `LFM2.5-1.2B-Instruct` is what serves. But:
- no **uncensored** LFM GGUF exists on disk (all present variants are
  Instruct / Thinking / a house QAD quant);
- no **vision** LFM artifact exists, and the certified engine has no VL runtime.

Both are recorded as gaps rather than worked around.

---

## 8. Engine stability — PARTIAL (root-caused)

Every earlier "the engine died" event is now explained by the log:

```
LOAD_ADMISSION_FAILED: INSUFFICIENT_RAM:
  need 1269197824 B + reserve 1073741824 B, available 1735397376 B
```
```
LOAD_TIMEOUT: engine load exceeded 60000 ms
```

Four real defects were found and fixed in the supervisor while investigating:

| Defect | Fix |
|---|---|
| Engine spawned with `stdio: 'ignore'` — its load errors were invisible | stdout/stderr captured to `E:\CipherHome\state\engine.log` |
| `startServer()` had no `'error'` handler — a bind failure hung forever | rejects, so the daemon exits loudly |
| No process-level diagnostics — a silent death looked like a daemon that never started | `unhandledRejection` / `uncaughtException` / `exit` are logged |
| A **listening but unloaded** engine was never recycled — wedged forever | supervisor recycles it after a grace period |
| Daemon died with the launching shell | runs as a scheduled task (`Cipher`), independent of any terminal |

**Remaining:** the load gates themselves are inside the certified binary and
cannot be changed without voiding certification. This is a **hardware/IO
constraint of this machine**, not a code defect.

---

## 9. MCP / connectors — OPEN

No MCP servers configured. No cloud providers configured. Cipher has **no
egress path**. Listed as absence, not capability.

| Connector | State |
|---|---|
| MCP servers | none configured |
| Remote model providers (BYOK) | not configured |
| Cloud transcription | not configured (and would need explicit routing + consent) |
| Live browser tab reading | **UNSUPPORTED** — needs a CDP bridge (`NEEDS_CDP`) |
| Camera capture | **PARTIAL** — consent boundary exists; capture not wired (`CAMERA_BOUNDARY_ONLY`) |

---

## 10. Platform limitations carried forward

| Limitation | State | Impact |
|---|---|---|
| **Disk 96% full** (33 GB free of 818 GB) | **OPEN — operator action** | Reads at ~29 MB/s, which is what breaks the engine's 60 s load deadline. This is the highest-value fix available and it is not mine to perform. |
| **Battery 3%, contradictory charge state** | **OPEN — operator action** | AC adapter present, charge rate 0, discharge rate 0. Cannot be resolved in software. |
| RAM headroom (~1.2–2.2 GB free of 16 GB) | **OPEN — operator action** | Blocks the engine's admission gate (§2). |
| `wmic` removed from Windows 11 24H2+ | **CLOSED** | No recipe uses it; the registry reports it MISSING. |
| `python` on PATH is the Store alias | **CLOSED** | Detected as BROKEN; `py -3` is used instead (`py` 3.13.14 READY). |
| `pwsh` resolves to a WindowsApps alias | **PARTIAL** | Works when invoked by absolute path; the registry records the real interpreter. |
| Android cmdline-tools in `E:\ANDROID_SDK` | **PARTIAL** | `sdkmanager`/`avdmanager`/`apkanalyzer`/`lint` .bat files are **broken** (`ClassNotFoundException`, missing `sdkmanager-classpath.jar`). `adb` works from `%LOCALAPPDATA%\Android\Sdk\platform-tools`. |
| Package-local tooling not globally installed | **BY DESIGN** | `typescript`, `eslint`, `pytest` are reported MISSING globally; the resolver finds them per-repository. |

---

## 11. Deferred by decision

| Item | Why deferred |
|---|---|
| **Fan / cooling control** | No software kill switch; EC polling can wedge the fans (§5). |
| **Xbox Game Bar companion** | Real first-party path, but a UWP-only second product with a Store review cycle, a worse surface, and **no WebView** — so the droid's renderer cannot be reused. Verdict: LATER. |
| **Voice stack** | Researched, not built. Building it was explicitly excluded from this closure. |
| **Droid auto-start** | The overlay is a visible always-on-top window; putting it on the operator's screen without being asked is a surprise. It starts on request (`/api/droid/supervisor`). |
| **Piper TTS** | GPL-3.0 plus per-voice dataset licences. Opt-in only. |
| **Writing a new engine build** | Would void certification. Out of bounds. |

---

## 12. What would move the needle most

In order of value:

1. **Free disk** (96% → below 90%). Removes the 29 MB/s read bottleneck that
   blocks the engine's load deadline. This alone likely unblocks §2.
2. **Free ~2.2 GB RAM** before a battery run. Unblocks the admission gate.
3. **Voice slice**: sherpa-onnx KWS + Silero VAD + whisper.cpp `base.en` —
   researched, licensed clean, ~160 MB on disk.
4. **Resolve the battery**, then the claim in `DESIGN_DNA.md` §9 can be stated
   with numbers instead of a mechanism demonstration.

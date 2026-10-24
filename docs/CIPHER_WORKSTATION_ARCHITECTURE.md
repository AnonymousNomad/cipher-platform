# Cipher Workstation — Architecture

**Status:** contract (design locked; V0 build follows)
**Owner:** `E:\pc-manager` (Cipher app, zero-dependency Node ESM)
**Companion of:** `docs/CIPHER-ARCHITECTURE.md` (the 13-part persistent-companion directive)
**Date:** 2026-10-20
**Grounding:** every claim below was read from code on this machine during this session
(`E:\covert-engine` recon + `E:\pc-manager` recon). Where a piece is absent it is marked
**[GAP]** and given a V0 slot in §9.

---

## 0. The one-paragraph thesis

**Cipher is a persistent operator that lives on the operator's actual Windows laptop.**
His "computer" is not a VM, not a container, not a fictional duplicate workstation — it is a
**governed, machine-readable representation of this same physical machine**. The resident
model may be small; the **workstation, tools, workers, memory, Authority and verification**
make Cipher capable. The goal is therefore *not* "give Liquid every skill in its weights" but
**give Cipher a powerful computer and let the small resident model operate it**.

The canonical machine name for this surface is **Cipher Workstation**; the user-facing
concept is **Cipher's Computer**.

---

## 1. Canonical architecture

```
Cipher (resident model + collaborator contract)
  │
  ├─ inference ───────────────►  Covert Engine  ──►  llama.cpp / backend  ──►  model
  │                              (runtime authority: identity, load, health)      ▲
  │                                                                               │
  │  (separate boundary — inference grants NO execution permission)               │
  │                                                                               │
  └─ effects ─► Workstation Awareness
                 │
                 ▼
              Capability Registry / Tool Bus
                 │
                 ▼
              Authority ─► Resource Admission
                 │
                 ▼
              Execution Adapter
                 │  ├─ Windows Adapter (PowerShell / cmd / native)
                 │  ├─ WSL Adapter (Ubuntu-24.04, WSL2)
                 │  ├─ Browser Adapter (governed)
                 │  ├─ ADB / Device Adapter
                 │  └─ Worker Broker (delegated specialists)
                 ▼
              Verification
                 │
                 ▼
              Mission Receipt
```

Two boundaries are **mandatory and non-overlapping**:

1. **Inference boundary** — `Cipher → Covert Engine → backend → model`. Cipher never wires
   directly to llama-server/llama.cpp/Ollama/OpenCode or any backend API. Covert Engine owns
   model/runtime identity, load, health and readiness. (See `docs/CIPHER-ARCHITECTURE.md` §2
   and the S3 runtime-boundary directive.)
2. **Effects boundary** — `Cipher request → Authority → Admission → Execution Adapter →
   Verification → Mission Receipt`. **A successful inference grants no tool or workstation
   permission.** Intelligence ≠ permission.

The two boundaries share exactly one thing: Cipher's identity and mission continuity, which
live on disk outside both.

---

## 2. Same physical laptop

Cipher's Workstation **is this laptop**. There is **no second OS instance, no VM, no second
desktop shell**. The contract binds to a stable host identity:

### 2.1 `CIPHER_HOST_IDENTITY`

A machine-readable record (`E:\CipherHome\state\host-identity.json`, born-once like
`identity.json`) binding:

| Field | Source (existing) | Note |
|---|---|---|
| `host_id` | derived, born-once | stable id for *this* workstation |
| `hostname` | `os.hostname()` (`caps/device-state.mjs`) | |
| `os` / `os_release` | `os.platform()` / `os.release()` | |
| `cpu_model` / `cpu_cores` | `os.cpus()` | |
| `ram_total_bytes` | `os.totalmem()` | |
| `gpu` | **[GAP — no GPU probe exists in `src/`]** | V0: via `nvidia-smi`/CIM adapter |
| `volumes` | `fs.statfsSync` per drive (`caps/device-state.mjs`) | |
| `covert_install` | presence of Covert Engine token file + engine identity | |
| `operator_relationship` | `identity.json` operator prefs | |
| `first_seen_ms` | born-once | |

**Hardware change is an explicit event.** If `host_id`-derived characteristics change
(GPU added/removed, volume appeared/disappeared, OS build changed), the workstation raises a
`WORKSTATION_CHANGED` event and re-snapshots — it must never silently present a changed
machine as "the same computer."

`NEURO-MIRROR` (current machine): ASUS ROG Strix GL703GM, Win11, i7-8750H (6C/12T), 16 GB RAM,
GTX 1060 6 GB (Pascal, FP32-only, ~5 GB effective). Volumes C:, D:, E:, L: (E:/L: on a
**degraded** Disk 0).

---

## 3. What exists today vs what is built

The recon verdict is decisive and must not be softened:

**`E:\covert-engine` does NOT contain a workstation tool bus.** It contains inference
(`covert-engine`), a loopback control plane (`covert-daemon`), a device-manifest CLI
(`covert-probe`), evidence/receipt/ledger machinery (`covert-dossier`), and an Android JNI
library (`covert-jni`). Missing there: filesystem API, shell/terminal exec, WSL, Git, process
management, build/test runners, browser control, ADB automation, network provider, vault,
Authority-as-subsystem, Veritas-as-implementation, Ghost Code, mission receipts.

**`E:\pc-manager` already owns most of the actual hands** — the 53-capability registry,
ADB (13 caps), browser (6 caps), PowerShell-backed vision/voice/audio/camera, `device_state`,
documents/workspace/scratchpad, six-form memory, class 0/1/2 Authority, event bus,
evidence/journal/tasks.

Therefore the correct foundation is: **Cipher owns the workstation tool bus; Covert owns
inference.** V0 is built in `E:\pc-manager`; we do **not** re-implement in Rust what Rust
does not have, and we do **not** duplicate a capability merely because it lives under a
different subsystem. Where an existing tool already implements an operation, we write an
**adapter**, not a reimplementation.

---

## 4. Repository / ownership matrix

See `docs/CIPHER_CAPABILITY_REGISTRY.md` for the full capability matrix. Summary of owners:

| Concern | Owner (this design) | Why |
|---|---|---|
| Inference / model-runtime authority | `E:\covert-engine` (`covert-daemon` HTTP) | already the canonical runtime |
| Workstation awareness | `E:\pc-manager` (`src/workstation/awareness.mjs` **[GAP]**) | Cipher-specific, aggregation of local probes |
| Capability registry / tool bus | `E:\pc-manager` (`src/workstation/index.mjs` + `caps/`) | exists; extend |
| Authority | `E:\pc-manager` (`src/authority.mjs`) | exists; extend tiers |
| Admission | `E:\pc-manager` (`src/engine/admission.mjs`) — *local organ/VRAM gate* + Covert's in-engine admission for inference | two distinct admissions; do not conflate |
| Windows / WSL / browser / ADB adapters | `E:\pc-manager` (`caps/`) | existing + WSL **[GAP]** |
| Worker broker | `E:\pc-manager` (`src/workstation/workers.mjs` **[GAP]**) | delegation is Cipher-owned |
| Verification / mission receipt | `E:\pc-manager` (`src/evidence.mjs` + `src/workstation/receipts.mjs` **[GAP]**) | continuity is Cipher-owned |

---

## 5. Execution environments (parity of "hands")

Cipher's hands are **both**:

- **Windows Adapter** — PowerShell 5.1, `cmd`, and native executables (existing caps already
  use `execFile`-style bounded spawns; see `caps/adb.mjs`, `caps/vision.mjs`).
- **WSL Adapter** — **Ubuntu-24.04 on WSL2 is a first-class execution environment**, verified
  present on this machine (`wsl -l -v` → `Ubuntu-24.04` Running/Stopped, default version 2).
  Commands are executed as **argument vectors**, never interpolated shell strings.

Both adapters feed the **same tool-bus envelope** (`§7`) so the model reasons about "run a
build" identically whether the build runs under `cmd`, PowerShell, or `bash` in WSL.

**WSL caveats (measured reality):** the distro is cold on first use (first exec after boot
pays a multi-second WSL2 start); `wsl.exe` output can carry a UTF-16/BOM seam in some hosts;
path translation (`C:\x` ↔ `/mnt/c/x`) must be explicit. None of this may be hidden — a slow
or failed WSL start is reported truthfully (`WSL_UNAVAILABLE` / `WSL_COLD_START`).

---

## 6. Resident Presence & Continuity (summary — see companion contract)

Cipher is a **resident service**, not a chat window. Full detail in the resident-presence
section of `docs/CIPHER_WORKSTATION_AWARENESS_CONTRACT.md` §Resident. Lifecycle:

```
Windows start
  → Covert platform services
  → Covert Engine
  → Cipher Resident
  → restore mission/context
  → discover workstation
  → AVAILABLE
```

Resident states (real runtime states, **not personality text**): `STARTING`, `AVAILABLE`,
`WORKING`, `WAITING`, `OBSERVING`, `SLEEPING`, `ATTENTION_REQUIRED`, `DEGRADED`, `OFFLINE`.

Cipher boots **and** restores continuity **without requiring the chat UI to be open**.

---

## 7. The tool-bus envelope (one shape for every adapter)

Every adapter returns the same envelope so the model never learns adapter-specific quirks:

```
{
  ok: boolean,
  capability: "terminal.execute",        // registry name
  adapter: "windows" | "wsl" | "browser" | "adb" | "engine" | "worker",
  result: { ... },                        // adapter-defined, documented per capability
  authority: { class: 0|1|2, via: "policy"|"operator"|"standing" },
  verification: { state: "OVERDUE"|"MEASURED"|"VERIFIED", ref: string|null },
  receipt_id: string|null,
  error: { code: string, message: string, detail?: any } | null,
  timing_ms: number
}
```

**No silent capability assumptions.** If a capability is unavailable, the envelope says so
with a truthful `error.code` (e.g. `WSL_UNAVAILABLE`, `NO_VISION_RUNTIME`, `ENGINE_OFFLINE`),
never a fabricated success and never a silent fallback to a different backend.

---

## 8. Delegation is first class

Cipher is not required to personally write all code. The contract:

```
Cipher → determine task
       → select worker/model
       → construct bounded work packet
       → delegate
       → receive patch/result
       → inspect
       → compile/build himself
       → test
       → send through Veritas/Ghost Code where appropriate   [Veritas = refusal-only today]
       → accept/reject
       → Mission Receipt
```

Workers (DeepSeek, Luna, future local coders, provider models) are **replaceable**. Cipher
owns mission continuity. Delegating does **not** grant the worker any tool permission — a
returned patch is *data* until Cipher runs it through Authority + Verification.

---

## 9. V0 acceptance scope

V0 is accepted when Cipher has a **verified interface** for all of:

1. workstation snapshot  2. capability discovery  3. filesystem read/write (governed)
4. terminal execution (Windows **and** WSL)  5. Git status/diff/commit path
6. build execution  7. test execution  8. process inspection  9. ADB/device discovery
10. Covert Engine/runtime inspection  11. Authority/Admission projection
12. verification / result receipt

Plus the **first acceptance mission** (§ `CIPHER_WORKSTATION_ACCEPTANCE.md`): a harmless real
repo task (inspect → HEAD/status → build system → build → focused tests → evidence receipt;
no mutation), then one Authority-gated benign mutation in a disposable fixture (request →
modify one file → build/test → verify diff → rollback → prove clean).

Tokens: `CIPHER_WORKSTATION_CONTRACT_LOCKED` · `CIPHER_WORKSTATION_V0_VERIFIED` ·
`CIPHER_WORKSTATION_FIRST_MISSION_VERIFIED`.

---

## 10. Explicitly out of scope for this slice

Not built now (attach later): Eyes (VL), Ears (STT), avatar, proactive autonomous execution,
arbitrary plugin marketplace, hundreds of MCPs, a new Authority system, a new memory system,
a new runtime, a second desktop shell, the Cipher Continuity Node server.

**After** the workstation contract + V0 are proven: **return to Covert Engine governed-chat /
B5**, then Cipher S3 brain, then connect the brain to the already-built workstation, then the
first complete governed engineering mission, then Eyes/Ears/Voice.

---

## 11. Optional Continuity Node (architected, not built)

A future **Cipher Continuity Node** on a small always-on server may provide persistent memory,
schedules, background worker monitoring, event consolidation, notifications, and continuity
while the laptop sleeps. Rules:

- It **must never replace the physical laptop** as Cipher's primary workstation identity.
- When the laptop is online, latency-sensitive conversation and workstation operation stay
  **local whenever practical**.
- Sync between node and laptop must be **authenticated and encrypted**.

[GAP — no code. V0 does not implement it.]

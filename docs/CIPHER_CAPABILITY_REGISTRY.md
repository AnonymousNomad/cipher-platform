# Cipher Capability Registry

**Status:** contract (V0 build follows) · **Owner:** `E:\pc-manager`
**Companion:** `docs/CIPHER_WORKSTATION_ARCHITECTURE.md`

This is the **live registry** — not a giant system prompt. It is a contract of what Cipher
*can* do, what implements it, and what governs it.

**Recon verdict (do not soften):** `E:\covert-engine` contains **inference + evidence
machinery only** — no filesystem API, shell exec, WSL, Git, process management, build/test
runners, browser control, ADB automation, network provider, or vault. `E:\pc-manager`
already owns most hands. Therefore **Cipher owns the tool bus; Covert owns inference.**

---

## 1. Capability record shape

Each registry entry declares:

```
{
  name,                       // e.g. "terminal.execute"
  owner,                      // "pc-manager" | "covert-engine"
  adapter,                    // "windows" | "wsl" | "browser" | "adb" | "engine" | "worker" | "core"
  availability,               // AVAILABLE | UNAVAILABLE | UNKNOWN
  health,                     // OK | DEGRADED | DOWN | UNKNOWN
  permission_class,           // 0 (low friction) | 1 (governed) | 2 (high authority)
  authority_required,         // boolean
  admission_required,         // boolean (resource gate)
  grant_state,                // granted | denied | standing | none
  failure_reason              // code or null
}
```

**No silent capability assumptions.** Unavailable ⇒ truthful `failure_reason`.

---

## 2. Matrix (CAPABILITY | EXISTING_IMPLEMENTATION | OWNER | CURRENT_INTERFACE | CIPHER_USABLE_NOW | GAP)

### Filesystem
| Capability | Existing implementation | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| filesystem.read | `caps/workspace.mjs`, `caps/documents.mjs` | pc-manager | `workspace_read`, `doc_read` caps | YES | none |
| filesystem.write | `caps/workspace.mjs`, `caps/documents.mjs`, `caps/scratchpad.mjs` | pc-manager | `workspace_write`, `doc_create`, `scratchpad_write` | YES | none |
| filesystem.search | `caps/documents.mjs#find` (name search) | pc-manager | `doc_find` | YES (name only) | content/walk search — **[GAP V0]** |
| filesystem.hash | `covert-engine/src/engine.rs:159 fs_identity`, `session.rs:34 sha256_file` | covert-engine | Rust-internal | NO (not exposed) | **[GAP — expose or use pc-manager crypto]** |
| filesystem.move/copy | — | — | — | NO | **[GAP V0]** |

### Terminal
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| terminal.execute (Windows) | bounded spawns inside `caps/adb.mjs`/`vision.mjs` (ad hoc) | pc-manager | none generic | NO | **[GAP V0 — generic Windows exec cap]** |
| terminal.execute (WSL) | — (WSL present: Ubuntu-24.04 WSL2) | pc-manager | none | NO | **[GAP V0 — WSL adapter]** |

### Git
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| git.read (status/diff/log) | — | — | — | NO | **[GAP V0]** |
| git.commit/push | — | — | — | NO | **[GAP V0, class 1/2]** |

### Process
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| process.inspect | — | — | — | NO | **[GAP V0]** |
| process.start/stop (owned) | ad hoc spawn/kill in caps | pc-manager | none generic | NO | **[GAP V0]** |
| port ownership | — | — | — | NO | **[GAP V0]** |

### Build / Test
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| build.execute | — | — | — | NO | **[GAP V0 — generic envelope over terminal]** |
| test.execute | — | — | — | NO | **[GAP V0]** |
| package.build (APK) | `L:\gradle-home` present; no runner | — | — | NO | **[GAP]** |

### Device / ADB
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| device.inspect/adb (discover, package, logcat, storage, screenshot) | `caps/adb.mjs` (13 caps) | pc-manager | `adb_status`, `adb_devices`, `adb_shell`, `adb_package_info`, `adb_logcat`, `adb_storage`, `adb_screenshot` | YES | none |
| device.mutate (install, uninstall, push, pull, open activity, reboot) | `caps/adb.mjs` | pc-manager | `adb_install_apk`, `adb_uninstall`, `adb_pull`, `adb_push`, `adb_open_activity`, `adb_reboot` | YES (class 1) | none |

### Browser
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| browser.control (governed) | `caps/browser.mjs` (6 caps) | pc-manager | `browser_open`, `browser_search`, `browser_fetch`, `browser_links`, `browser_summarize_current` | YES | live-control adapter hardened in V0 |

### Senses (partial)
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| screen capture | `caps/vision.mjs` | pc-manager | `vision_capture_screen/window` | YES | none |
| vision inference (VL) | — | — | — | NO | **[GAP post-S3]** |
| TTS | `caps/voice.mjs` + SAPI (David/Zira) | pc-manager | `voice_speak`, `voice_stop` | YES | none |
| STT / microphone | `caps/audio.mjs` (status only) | pc-manager | `audio_status` | NO runtime | **[GAP post-S3]** |
| camera | `caps/camera.mjs` (consent) | pc-manager | `camera_status/enable/disable` | consent only | **[GAP]** |

### Runtime / Model (Covert Engine — inference only)
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| runtime.inspect | `covert-daemon` `/v1/system`,`/v1/models`,`/v1/sessions`,`/v1/events`,`/v1/telemetry/history` | covert-engine | `src/engine/covert-client.mjs` | YES (read) | truthful health states — **[V0/S3]** |
| model.inspect | `/v1/system.models`, `/v1/models` | covert-engine | covert-client | YES | none |
| model.start/load | `covert-daemon` `/v1/admin/shutdown` only | covert-engine | covert-client | NO (no load route) | **[GAP]** |
| provider.inference (chat) | `covert-daemon` `POST /v1/chat` (S3 slice, unverified) | covert-engine | covert-client `chat()` **stub** | NO | **[S3 — resume]** |

### Worker broker
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| delegate to specialist worker | — | — | — | NO | **[GAP V0]** |

### Governance / Verification
| Capability | Existing | Owner | Interface | Usable now | Gap |
|---|---|---|---|---|---|
| authority.classify/grant/revoke/decide | `src/authority.mjs` (**12/12 verified**) | pc-manager | `invoke()` gate + `/api/authority*` | YES | tier extension (0/1/2 already) |
| admission (local organ gate) | `src/engine/admission.mjs` | pc-manager | `organs()`, `tts()` | YES | none |
| memory (six forms) | `src/memory.mjs` (**25/25 verified**) | pc-manager | `retrieve`,`addMemory` | YES | classification wiring — V0 |
| event bus | `src/events.mjs` | pc-manager | `bus.publish/state/notify` | YES | event-source wiring — V0 |
| mission receipt | `src/evidence.mjs` (`record()`) | pc-manager | ledger JSONL | YES (generic) | workstation receipt shape — **[GAP V0]** |
| workstation awareness snapshot | `caps/device-state.mjs` (partial) | pc-manager | `device_state` cap | PARTIAL | full snapshot — **[GAP V0]** |
| `CIPHER_HOST_IDENTITY` | — | pc-manager | — | NO | **[GAP V0]** |

---

## 2b. V0 reconciliation classification (measured 2026-10-20)

Every V0 interface was classified **before** implementation as
`EXISTING_AND_REUSABLE | PARTIAL | MISSING | DUPLICATE_RISK`. Rule: reuse what exists, extend
what is partial, build only what is missing, and **never** introduce a duplicate execution
architecture. No capability below is a second implementation of something already owned.

| # | V0 interface | Classification | Decision taken | Registry caps (live) |
|---|---|---|---|---|
| 1 | workstation snapshot | **PARTIAL** (only `device_state` existed) | extend → fixed-shape aggregator over existing probes | `workstation_snapshot` |
| 2 | capability discovery | **EXISTING_AND_REUSABLE** (`invoke`/registry) | reuse; added `workstation_capabilities` view | `workstation_capabilities` |
| 3 | governed fs read/write | **PARTIAL** (contained to scratchpad/docs/workspace) | extend → root-scoped `fs.read/write/hash` with PATH_ESCAPE | `fs_read`, `fs_write`, `fs_hash` |
| 4 | terminal (Windows + WSL) | **MISSING** (ad-hoc spawns only) | build → one bounded shell-free proc adapter, Windows **and** WSL | `terminal_execute`, `terminal_environments` |
| 5 | Git status/diff/log/commit | **MISSING** | build → git CLI adapter (`execFile`, `-C`, no shell) | `git_status`, `git_diff`, `git_log`, `git_commit` |
| 6 | build execution | **MISSING** | build over the terminal adapter (cargo/npm/generic, parsed summary) | `build_execute` |
| 7 | test execution | **MISSING** | build over the terminal adapter (parsed pass/fail) | `test_execute` |
| 8 | process inspection | **MISSING** | build → PowerShell CIM probe | `process_inspect` |
| 9 | ADB/device discovery | **EXISTING_AND_REUSABLE** (`caps/adb.mjs`, 13 caps) | reuse — **no** second ADB path | `adb_*` (unchanged) |
| 10 | Covert Engine/runtime inspection | **EXISTING_AND_REUSABLE** (`covert-client.mjs`) | reuse read client; inferred processes/ports probes | `engine_inspect`, `port_inspect` |
| 11 | Authority/Admission projection | **EXISTING_AND_REUSABLE** (`src/authority.mjs` 12/12) | reuse gate; projected via `authority_state` | `authority_state` |
| 12 | verification / Mission Receipt | **PARTIAL** (`evidence.record`) | extend → workstation receipt shape + mission receipt | `mission_receipt` |

**DUPLICATE_RISK entries resolved:** none introduced. The workstation tool bus lives **only**
in `E:\pc-manager`. `E:\covert-engine` is not given a competing tool bus, Authority, or memory
subsystem. The only Covert-side touch is the (parked) governed `/v1/chat` route per the locked
B5 contract.

**Measured tool availability (2026-10-20, `devEnvironment`):** AVAILABLE — `git` 2.54.0.windows.1,
`powershell` 5.1.26100, `cmd` 10.0.26220, `wsl` (Ubuntu-24.04 WSL2), `python` (py → 3.13/3.11/3.10),
`node`/`npm` v26.4.0, `java` 17.0.20, `cmake`, `rg`, `adb` 1.0.41. UNAVAILABLE (reported honestly) —
`gradle`, `ffmpeg`, `docker`, `cl` (MSVC). GPU: NVML init fails ⇒ WMI fallback reports GTX 1060
truthfully (`availability: AVAILABLE`, VRAM null).

**V0 acceptance missions (measured):**
- First harmless mission (`E:\covert-engine-s1-verify`, `5faa33a`, `post-s1-runtime`):
  snapshot 5/5 sections · project=cargo · git HEAD unchanged · **build ok (exit 0)** ·
  **tests 15/15 cargo `-p covert-engine --lib`** · `pristine:true` · receipt
  `c8318a6f-f310-4e96-bb28-febe4e9722b9`.
- Disposable mutation + rollback (`E:\CipherHome\sandbox` fixture, disposed):
  governed write (class-1) → hash `66c2b5…` → `9f06b1…` → `git restore` → hash `66c2b5…`
  (**byte-identical**) → `dirty:false` · `verified:true` · receipt
  `cec3bcfc-505e-4c20-9868-4e115ec0d998`.
- Non-regression: **auth 12/12 · mem 25/25 · spin5 14/14 · ui 13/13** (all PASS).

### Envelope shape law (learned, enforced)
`invoke()` returns `result` **only on success**; on failure it returns `error` and **no**
`result` key. This preserves the router/UI `unwrap()` contract and the spin5 acceptance suite.
(An earlier revision that always emitted `result:null` broke two spin5 cases — fixed at root.)

---

## 3. What we will NOT build here

Per the directive: no Eyes/Ears/avatar, no proactive autonomous execution, no plugin
marketplace, no MCP sprawl, no new Authority system, no new memory system, no new runtime,
no second desktop shell. Covert Engine's missing subsystems (Veritas as implementation, Ghost
Code, Authority-as-subsystem, mission receipts) are **not** re-implemented by Cipher — Cipher
supplies its own Authority/evidence and treats Veritas as refusal-only where it appears.

## 4. Rule of construction

> Where an existing tool already implements an operation, **write an adapter — do not
> reimplement.**

Corollary: do not duplicate a capability merely because it lives under a different subsystem.

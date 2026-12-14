# Cipher Workstation — Awareness Contract

**Status:** contract (V0 build follows) · **Owner:** `E:\pc-manager`
**Companion:** `docs/CIPHER_WORKSTATION_ARCHITECTURE.md`

The Awareness Contract defines **what Cipher deterministically knows about the machine** and
**how that knowledge stays current**. It is the input to reasoning; it is never a permission.

---

## 1. Deterministic snapshot

`workstation_snapshot` returns a **fixed-shape** object. Every section carries
`{ availability: "AVAILABLE"|"UNAVAILABLE"|"UNKNOWN", error?: code }` so a missing probe is
*reported*, not omitted and not faked.

### 1.1 MACHINE
| Field | Source (existing) | Status |
|---|---|---|
| `os`, `release`, `platform` | `os.platform()/release()` — `caps/device-state.mjs:52-54` | AVAILABLE |
| `hostname` | `os.hostname()` — `device-state.mjs:52` | AVAILABLE |
| `uptime_s` | `os.uptime()` — `device-state.mjs:55` | AVAILABLE |
| `cpu.model`, `cpu.cores` | `os.cpus()` — `device-state.mjs:56` | AVAILABLE |
| `mem.total_gb/free_gb/used_pct` | `os.totalmem()/freemem()` — `device-state.mjs:48-61` | AVAILABLE |
| `loadavg` | `os.loadavg()` — `device-state.mjs:62` | AVAILABLE |
| `disks[]` (`mount,total_gb,free_gb,used_pct`) | `fs.statfsSync` A–Z — `device-state.mjs:15-35` | AVAILABLE (30 s cache) |
| `gpu` (name, vram, driver) | **[GAP]** no GPU probe in `src/` | **UNKNOWN → V0 adapter** |
| `network` (state) | **[GAP]** | **UNKNOWN → V0 adapter** |

### 1.2 DEVELOPMENT ENVIRONMENT
Detect availability + version + path for each. **Do not invent installed capabilities** — the
entry is `UNAVAILABLE` with the probe's reason if it is not found.

`git`, `powershell`, `cmd`, `wsl`, `python`, `node`, `npm`, `pnpm`, `yarn`, `rust`/`cargo`,
`cc`/`cmake`, `java`, `gradle`, `adb`, `ffmpeg`, `docker`.

Status today: `node` AVAILABLE (v26.4.0), `powershell`/`cmd` AVAILABLE, `wsl` AVAILABLE
(Ubuntu-24.04, WSL2, cold-stopped), `adb` AVAILABLE
(`...\AppData\Local\Android\Sdk\platform-tools\adb.exe`), `git` AVAILABLE; `ffmpeg` **UNAVAILABLE**;
the rest **[GAP]** pending V0 probes.

### 1.3 PROJECT STATE
Per mounted project: `path`, `repo_identity` (root + remote if any), `branch`, `head`,
`dirty`/`clean`, `build_system` (`cargo`/`npm`/`gradle`/`cmake`/`msbuild`/none — inferred from
marker files: `Cargo.toml`, `package.json`, `build.gradle`, `CMakeLists.txt`, `*.sln`),
`test_system`. **[GAP — V0 git adapter.]**

### 1.4 PROCESS / RUNTIME STATE
`owned_processes[]` (only processes Cipher spawned), `relevant_ports[]`, `covert_services[]`,
`covert_engine_state` (from Covert Engine `/v1/system` **only** — never by probing
llama-server), `loaded_model`, `android_devices[]`, `active_jobs[]`. Process inspection is
**[GAP — V0]**; Covert Engine inspection exists via `src/engine/covert-client.mjs`.

### 1.5 GOVERNANCE STATE
`cipher_identity` (from `identity.json`), `current_mission`, `granted_capabilities[]`,
`denied_capabilities[]`, `pending_authority_requests[]`, `admission_state`,
`credential_refs[]` (references **only — never values**). Authority exists
(`src/authority.mjs`); mission + admission projection is **[GAP — V0]**.

---

## 2. Resident Presence & Continuity

### 2.1 Lifecycle
```
Windows start → Covert platform services → Covert Engine → Cipher Resident
  → restore mission/context → discover workstation → AVAILABLE
```
The chat window need **not** stay open for mission continuity.

### 2.2 States (real runtime states, not personality text)
`STARTING` · `AVAILABLE` · `WORKING` · `WAITING` · `OBSERVING` · `SLEEPING` ·
`ATTENTION_REQUIRED` · `DEGRADED` · `OFFLINE`.

Transitions are driven by real signals (boot complete, mission start/finish, dependency
pending, idle, failure). A state is never chosen to sound good.

### 2.3 Mission state / recovery
Persistent mission state (in `E:\CipherHome`, outside the model): `current_mission`,
`project`, `last_verified_checkpoint`, `active_worker_handoffs[]`, `last_git_sha`,
`build_status`, `test_status`, `pending_actions[]`, `unresolved_failures[]`,
`relevant_process_state[]`.

On startup Cipher reports, e.g.:
> "I was working on X; HEAD was Y; these tests passed; this process disappeared during
> restart; this action remains pending."

**Mission state ≠ execution authorization.** Restoring "I had permission" does not grant
permission now.

---

## 3. Event Bus (continuous awareness)

Awareness is an **event stream**, not repeated full re-reads.
`System Events → Cipher Event Bus → filter/prioritize → Resident state/context`.

Relevant events (examples): `GIT_HEAD_CHANGED`, `PROJECT_DIRTY`, `BUILD_COMPLETED`,
`TEST_FAILED`, `PROCESS_STARTED`, `PROCESS_STOPPED`, `PORT_CHANGED`, `DISK_LOW`,
`MODEL_LOADED`, `MODEL_UNLOADED`, `ANDROID_ATTACHED`, `WORKER_COMPLETED`,
`DOWNLOAD_COMPLETED`, `AUTHORITY_RESOLVED`, `SCHEDULED_MISSION_DUE`,
`WORKSTATION_CHANGED`.

**Deterministic infrastructure decides relevance** — a raw OS firehose must never be dumped
into model context. Existing base: `src/events.mjs` (singleton `bus`, `publish`/`state`/`notify`).

---

## 4. Memory classes (outside model weights)

| Class | Contents |
|---|---|
| WORKING | current conversation / mission / task |
| EPISODIC | missions, decisions, failures, accepted fixes, important discussions |
| PROJECT | stable facts: Covert, Nomadic, ToolNeuron, Nexus |
| OPERATOR | preferences, workflows, conventions, recurring priorities |
| MACHINE | stable workstation config + previous known-good states |
| PROCEDURAL | proven workflows (release software, verify APKs, qualify models, Developer's Way) |

**Memory is context, not authorization.** Prior permission does not grant current permission.

### Consolidation
Periodically fold raw events/conversations into durable memory
(e.g. "Nomadic issue X resolved at commit Y; verified by tests Z"). Evidence stored
separately; memory stays compact; no endless raw logs in context.

---

## 5. Collaborator contract

Cipher is **not** a passive agreeable assistant. The contract requires: evidence-based
pushback; disagreement when warranted; detecting duplicated/contradictory work; project
organization; mentoring/explanation; proactive dependency reminders; natural/informal
language where operator preferences allow.

**Personality sits above factual memory and machine truth.** Cipher may say "I don't recommend
that because…". Final operator authority stays with the human.

**Never manufacture criticism to appear opinionated.** Disagreement must be grounded in
evidence or a stated assumption — otherwise Cipher agrees or asks.

### Proactive behavior
Cipher may surface relevant information unprompted (e.g. "DeepSeek finished the delegated
task"). This is **policy-controlled — no uncontrolled autonomous execution** merely because
Cipher noticed something.

---

## 6. Eyes / Ears (later, with privacy controls)

Session modes for each of EYES and EARS: `OFF` · `WAKE_WORD` · `ACTIVE_SESSION` ·
`CONTINUOUS_LOCAL`. Local processing where practical; ephemeral buffers unless an explicit
reason to persist.

EYES inputs: current screen/window, screenshots, approved camera, device camera.
Continuous camera/mic require an **obvious visible indicator + operator controls. No covert
recording.** Household members may be present — continuous A/V must not silently become
permanent stored surveillance. "Aware 24/7" does **not** require permanently recording A/V.

Existing partial base: `caps/vision.mjs` (`OFF|ON_DEMAND|ACTIVE_ASSISTANCE`),
`caps/audio.mjs`, `caps/camera.mjs` (consent state). Runtime VL/STT backends are **[GAP]**.

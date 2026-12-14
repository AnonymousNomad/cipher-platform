# CIPHER — STAGE 2 EVIDENCE RECORD (standalone product closure)

Date: 2026-10-24
Worker: GLM / ZCode (glm-zcode), primary builder for Cipher closure
Operator design contract: `docs/CIPHER_STAGE2_WORKSTATION_CONTRACT.md` (8914f16)
R1 dependency: `E:\covert-engine-r1-vision` @ `6b9106e` (R1 closure `1d72788` + admission wiring)

Status: **VERIFIED with recorded limitations** (see §12). No PARTIAL was converted into a PASS.

---

## 1. Starting repo truth

| | |
|---|---|
| repo | `E:\pc-manager` |
| branch | `main` |
| baseline given | `7760facb1536245b5f708e57ca9276f2cf9c1b2a` |
| found HEAD | `8914f1609df4a4822ddab92be837233b21990ca8` (clean) |
| provenance | `ffaa6e9` = the R1 evidence update committed by the operator; `8914f16` = operator Stage 2 contract |
| inherited dirty state | **none** — the mission's "do not assume clean" resolved to: the only inherited change (R1 evidence doc) had already been checkpointed by the operator |

`\Cipher` task at start: Status Ready, Last Result `-1073741510` (= `0xC000013A`,
STATUS_CONTROL_C_EXIT — the foreground console was closed/logged off; the old
launcher ran node in the task's own console with no restart path and no
duplicate protection). No Cipher daemon was running; port 8741 unbound.

`E:\CipherHome` at start: fully populated (identity/memory/journal/tasks/state/
documents/scratchpad/sandbox, 8/8 dirs present), persistent identity
`97288b21-a1d6-420a-8388-db097cba1846` born 2026-10-19.

Worker Mesh at start: AVAILABLE — 7 workers registered (incl. `cipher`:
BUILD_ACTIVE), 2 assignments (nomadic-tv → saul-codex; covert-engine-r1-vision →
glm-zcode), policy `DENY_UNLESS_ASSIGNED`, 1 handoff dir entry.

## 2. Changed files (this phase)

| File | Change |
|---|---|
| `src/config.mjs` | + `COVERT_VISION_EXE` (R1 organ CLI path) |
| `src/capabilities/vision.mjs` | vision interpret implemented through the gated CLI; bounded question→task map; admission refusals surfaced with the explicit decision |
| `src/engine/admission.mjs` | `organs().vision` now reports the real R1 organ (was hunting nonexistent `lfm2.5-vl`/`omni` models and reporting NO_VISION_MODEL) |
| `src/workstation/v0/mesh.mjs` | NEW — read-only Worker Mesh state + locked-append self-report (worker `cipher`) |
| `src/workstation/v0/awareness.mjs` | NEW — the Workstation Awareness Contract (`cipher-workstation-awareness-contract/1`) |
| `src/workstation/index.mjs` | + `workstation_contract` (c0), `worker_mesh_state` (c0), `worker_mesh_report` (c1); failure envelopes now carry admission decisions (additive; shape law kept) |
| `src/router.mjs` | + `awareness` and `workers` intents; `look` intent now reports real observations and refusals truthfully |
| `src/server.mjs` | + `/api/workstation/contract`, `/api/mesh/state`, `/api/mesh/report`, `/api/shutdown` (operator-originated, graceful) |
| `src/main.mjs` | + PID file at boot, `--stop` (API-first, PID-fallback, never kill-by-name); fixed a double-boot defect introduced and caught during this phase (see §6) |
| `scripts/cipher-service.cmd` | REWRITTEN — idempotent, detached, hidden-window launcher (root-cause repair for `-1073741510`) |

R1 worktree (additive, no architecture change): `covert-vision.rs` now runs
`vision_admission::admit()` before every observation. Commit `6b9106e`.

## 3. Admission wiring proof (mission §2)

The governed path is now: **Cipher → covert-vision → ADMISSION → adapter → backend**.
The gate lives inside the CLI that performs inference, so no caller can bypass
it and there is no skip flag. Evidence (`artifacts/stage2-evidence-vision-gated-success.json`):

- `--admit-only` on a real capture → `ADMITTED` with measured values: RAM
  6,504,878,080 B available, workpeak 32,462,848 B (real PNG dims), VRAM
  `MEASURED` 6,442,450,944 total / 5,438,963,712 free, coexistence
  `ConcurrentSafe`.
- 5000×100 PNG → `NOT_ADMITTED` / `INVALID_IMAGE_ENVELOPE` ("5000px exceeds
  declared max 4096px"), **exit 4, zero inference**.
- Gated success run carries the full admission block beside the observation.
- Refusals through Cipher keep the explicit decision: `envelope.error =
  NOT_ADMITTED`, `envelope.admission.decision = INVALID_IMAGE_ENVELOPE`,
  `detail` intact, 75 ms (instant, no inference).

No fabricated resource values: RAM is a live sysinfo snapshot; VRAM is a live
`nvidia-smi` probe (repaired in R1 to measure instead of assuming WDDM failure);
resident-heavy-organ is reported by the caller that actually knows (the daemon
supervisor), never guessed.

## 4. Vision-as-organ proof (mission §3; journeys E/F)

- **Journey E** (`artifacts/stage2-journey-E-vision.json`): `POST /api/vision/inspect`
  with the V1 battery image → real observation quoting
  `error[E0432]: unresolved import 'std::collections::hashmap'` + `src/main.rs:1:23`
  (matches the R1 battery result exactly), admission `ADMITTED`/`MEASURED`
  embedded. 2B-model description quality limits are recorded, not hidden.
- **Journey F** (`artifacts/stage2-journey-F-refusal.json`): oversized image →
  `NOT_ADMITTED` surfaced through Cipher with the explicit decision and reason.
- **Boundary**: vision capabilities are class 0 (observe); the CLI has no
  actuation surface; the router reports refusals instead of interpreting
  against them. Vision cannot click/type/execute/apply/authorize.

## 5. Service startup/recovery proof (mission §4)

Root cause of `-1073741510`: foreground console ownership (CTRL_CLOSE_EVENT).
Repair: `cipher-service.cmd` is now an idempotent launcher — (1) exit 0 if the
API answers healthy; (2) otherwise start node via `Start-Process -WindowStyle
Hidden` (detached from the task console; CTRL_CLOSE cannot reach it); (3) never
kill by name. Recovery: new scheduled task `\Cipher-Watchdog` re-runs the
launcher every 5 minutes; the logon task `\Cipher` runs the same launcher.

Proven live:

| Proof | Result |
|---|---|
| launch | launcher → pid written to `E:\CipherHome\state\cipher.pid`, `/api/status` 200 |
| healthy running | identity, memory summary, workshop `118 capabilities measured (107 ready)` |
| restart | `main.mjs --stop` (graceful, journal + evidence recorded, PID file cleared) → relaunch → same identity |
| recovery after kill | `taskkill /F` the daemon → dead confirmed → `\Cipher-Watchdog` triggered → healthy again in seconds |
| no runaway duplicates | launcher re-run while healthy → `daemon already healthy; nothing to do`, exit 0; exactly one `src/main.mjs` node process; single 8741 LISTENING |
| shutdown | `--stop` → "stopped gracefully (recorded its own shutdown)"; journal: "Going quiet (operator-requested shutdown)." |
| persistence | `E:\CipherHome` identity/memory/journal survive every restart (same `97288b21…` identity since 2026-10-19) |

During this work a **double-boot defect was introduced and caught**: the
`--stop` refactor left the original trailing `boot()` call, so every daemon
booted twice and self-destructed on EADDRINUSE ~5 s after start. Two boot
records 5 s apart in the evidence ledger exposed it; fixed by removing the
duplicate call; daemon then stayed healthy. Recorded because evidence-only
honesty includes the worker's own mistakes.

## 6. Workstation Awareness Contract (mission §5)

`workstation_contract` (class 0, `/api/workstation/contract`) returns
`cipher-workstation-awareness-contract/1` with sections: machine (hostname/OS/
CPU/RAM/disks/GPU/network), development_environment (measured tool probes),
projects (registered scope only — `E:\CipherHome\state\projects.json` or
built-in defaults: pc-manager, covert-engine-r1-vision; with live branch/HEAD/
dirty), senses (brain supervisor state incl. certified build; eyes with
admission semantics; ears/voice), worker_mesh (live policy/workers/
assignments), persistence (CipherHome 8/8 dirs, identity, memory counts), and
governance (authority grants/denials, class policy, operator FINAL,
`memory_is_not_authorization: true`, credential_refs always empty).

Every section carries explicit `availability`: AVAILABLE / UNAVAILABLE /
UNKNOWN; governance carries DENIED / NOT_AUTHORIZED semantics through the
authority projection (`granted_capabilities`, `denied_capabilities`). Chat
journey D renders the contract deterministically (`summarize()`), e.g.:

> Workstation NEURO-MIRROR (win32, RAM 6.1 GB free of 15.9 GB). Senses: brain
> READY (certified engine); eyes READY (R1 organ, admission-gated). Developer
> tools measured READY: 13. Registered projects: E:\pc-manager [main, dirty];
> E:\covert-engine-r1-vision [r1-multimodal, clean]. Worker mesh: 7 workers,
> 2 assignments (I coordinate and report; I never reassign). Authority: I
> observe and advise freely; actions need your grant; destructive needs
> explicit approval. Memory is not authorization.

Not a system prompt: the same object is served over HTTP for the UI.

## 7. Worker Mesh integration (mission §6)

- Reads: `worker_mesh_state` (c0) returns real `team-state.json` policy
  (DENY_UNLESS_ASSIGNED, humanFinalAuthority), 7 workers with heartbeat
  liveness, 2 assignments with owners, recent activity, handoff list.
  Chat journey G's answer matched team-state.json line-for-line.
- Self-report: `worker_mesh_report` (c1, approval-gated) appended a VERIFIED
  entry as worker `cipher` to the shared `activity.jsonl` using the mesh's own
  locked-append format (`artifacts/stage2-mesh-selfreport.json`).
- Boundaries preserved: Cipher never writes `team-state.json`; reassignment is
  impossible from Cipher by construction; `DENY_UNLESS_ASSIGNED` and
  one-primary-builder-per-repo are reported as-is.

## 8. Authority denial proof (contract §9-N)

Model-originated / unapproved calls (verified in-process):
`worker_mesh_report` → `AUTHORITY_REQUIRED (need: grant)`;
`terminal_execute` → `AUTHORITY_REQUIRED (need: grant)`;
`git_commit` → `AUTHORITY_REQUIRED (need: explicit)`; class-0 reads free.
The UI Authority panel reflects the refusals (Recent refusals: 3).

## 9. UI/runtime (mission §7; journey B)

`scripts/ui-shot.mjs` (playwright-core on the machine's Edge, exits non-zero on
console errors): `stage2-ui-home.png` — status 200, zero console errors, and
the deck renders live truth (Brain: certified engine online; Host/CPU/RAM;
Abilities with class badges; Authority grants/refusals; the day's memory
thread). No UI redesign was made; nothing blocked operation.

## 10. Regressions

- **Text/R0 + envelope + router**: `node scripts/s3-regression.mjs` →
  **72 passed, 0 failed** (Authority 12-class invariants, Memory, Router incl.
  certified-gate fall-through, Server/UI envelope shape law) — run AFTER all
  changes.
- **Vision/R1**: `cargo test -p covert-engine --lib` → **34 passed, 0 failed**
  (post-admission-wiring); gated CLI proofs in §3.
- **Certified brain identity**: journey C — chat free-form → gate
  `{certified: true, build_id: ea8080b575aafeb110bd99badad12a51147cdaac,
  reason: CERTIFIED}` (binary-hash verified), reply served by LFM2.5-1.2B via
  governed /v1/chat. The brain was not modified; no vision model touches text
  conversation.

## 11. Journey ledger

| # | Journey | Result |
|---|---|---|
| A | start from workstation startup | VERIFIED — `\Cipher` logon task fires the idempotent launcher; healthy daemon undisturbed (same instance) |
| B | open local UI | VERIFIED — 200, zero console errors, live truth rendered |
| C | ordinary text question via certified path | VERIFIED — gate CERTIFIED, LFM2.5-1.2B reply |
| D | capabilities from structured awareness | VERIFIED — deterministic contract summary |
| E | image inspection through Admission | VERIFIED — gated observation with embedded decision |
| F | admission refusal reported truthfully | VERIFIED — NOT_ADMITTED + decision + detail, no inference |
| G | Worker Mesh state matches real mesh | VERIFIED — workers/assignments match team-state.json |
| H | restart preserves identity/state | VERIFIED — memory roundtrip + same identity across restarts |
| I | kill → recovery | VERIFIED — taskkill → watchdog recovery, no duplicates |

## 12. Known limitations (recorded, not hidden)

1. **Resident-model selection gate (operator contract §3) is DEFERRED, not
   done.** The mission directive for this phase explicitly ordered no model
   bake-off; the contract's §3 battery (candidates A–D × workloads A–J) is the
   operator's next-phase decision. The incumbent certified brain
   (LFM2.5-1.2B via post-B5 engine) remains authoritative; the contract's
   "LFM2.5-2.6B incumbent" description reflects the config default, not a
   benchmark winner. Acceptance gate A of the contract is therefore NOT claimed.
2. V2 PARTIAL / V3 FAIL / V4 FAIL vision-model quality scores stand as measured
   in R1 (organ works; 2B-Q4 quality is the recorded ceiling). V5 fail-closed
   gate passed.
3. Recovery RTO after a kill is up to the 5-minute watchdog tick (or any
   launcher run); crash-loss of the last in-flight chat turn is possible by
   design (state is file-persisted at write time).
4. `compare_frames` remains NOT_IMPLEMENTED (bounded scope: not ordered).
5. Envelope dimensions are parsed for PNG only (Cipher captures are PNG);
   non-PNG inputs skip the size check and are gated on RAM/VRAM/artifacts.
6. Tool registry freshness: awareness reports live probes (13 READY at
   evidence time); the deeper §6 tool-truth reconciliation (install decisions
   for MISSING items) is operator-gated and intentionally not started.

## 13. Commands (verbatim, evidence-time)

```
cargo build -p covert-engine --bin covert-vision          # r1, OK 6m55s
cargo test -p covert-engine --lib                          # 34 passed, 0 failed
node --check src/*.mjs (edited set)                        # all OK
node scripts/s3-regression.mjs                             # 72 passed, 0 failed
node scripts/ui-shot.mjs http://127.0.0.1:8741/ …          # 200, 0 console errors
schtasks /create /tn "\Cipher-Watchdog" /sc minute /mo 5 … # SUCCESS
schtasks /run /tn "\Cipher" | /tn "\Cipher-Watchdog"       # idempotent / recovery proven
node src/main.mjs --stop                                   # graceful, recorded
```

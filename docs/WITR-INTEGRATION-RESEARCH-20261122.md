# witr (WHY IS THIS RUNNING?) — INTEGRATION RESEARCH + SYSTEM OBSERVABILITY PLUGIN DESIGN

**Status:** READ-ONLY RESEARCH + SPECIFICATION. Nothing forked, copied, installed, or implemented. Implementation only on operator approval.
**Date:** 2026-11-22 · **Author:** glm-zcode · **Upstream:** github.com/pranshuparmar/witr (Apache-2.0, Go, v0.3.x line, ~23.1k stars, 653 commits, actively maintained, packaged across 20+ ecosystems incl. winget/Chocolatey/Scoop)

## 1. Repository and license audit

- **License:** Apache-2.0 — clean for integration into both the operator's private platform and the future open-source crew-mesh release. No copyleft obligations; retain notices.
- **Implementation:** Go, single static binary per platform; `vendor/` directory committed; no runtime dependencies beyond the OS.
- **Windows path:** native Win32 APIs (ToolHelp32 snapshots, PSAPI, Service Control Manager). Explicitly NO PowerShell/WMI — avoids the classic WMI-hang class of failures on this machine.
- **Maturity:** extensive compatibility matrix, security policy, browser demo, official Claude Code plugin/skill upstream. Widely loved for exactly the operator's question: "why is this running?"

## 2. Capability comparison vs the operator's ask

| operator ask | witr provides | gap → our side |
|---|---|---|
| see every process in the IDE | TUI dashboard (Processes/Ports/Containers/Locks) + CLI `--json` | IDE panel = our UI over witr JSON (witr is headless-friendly, no daemon) |
| why is this running (lineage) | full parent-child ancestry, launch cause, exited-parent breaks, env (`--env`), warnings (root/public-listener/zombie/high-CPU/deleted-binary/injection) | none material |
| ports, services, containers | port→owner mapping; SCM service linkage; Docker/Podman/K8s/containerd/etc. | containers moot on this box (no runtime installed) — capability present for free |
| working dirs / cwd | partial on Windows (open-files = count only; no file locks) | acceptable — cwd via Win32 where available; flagged honestly |
| resource utilization | `--verbose`: memory, I/O, fd count, threads | cadence/persistence = our poller (§4) |
| process ownership by Cipher agents | none (upstream is generic) | **our process-ownership table** (§5) — the core integration value |
| safe actions | TUI signal/renice = **Unix only**; Windows read-only | **by design good:** witr observes, OUR governed broker acts (§6-7) |

**Windows specifics:** Administrator needed only for OTHER users' processes (we track ours + visible ones); protected processes hide env; restart counts limited; integrity levels shown for elevated/system processes. None of the gaps touch the operator's use case.

## 3. Integration form: MANAGED CLI DEPENDENCY (not a fork, not a copy)

- Pin an upstream release (winget/Chocolatey/Scoop all available); verify SHA256 per deployment; record version + digest in the RC manifest (new component: `system-observability-cli`).
- Thin adapter `witr-adapter.mjs` (crew-mesh product): shells `witr --json [--verbose] [--short]`, parses, sanitizes (§5), caches last snapshot. Fork only if a Windows blocker emerges upstream that we can't route around; contribute fixes upstream first (Apache-2.0 makes that clean).

## 4. Continuous monitoring (beyond witr's on-demand query)

witr is deliberately daemon-less. Cadence lives on OUR side: a poller in the dispatcher/mesh heartbeat loop (30s default, 5s surge while a build is active) running `witr --json --short` filtered to: our pids (ownership table), our image names (node/python/pythonw/git), plus a top-CPU/top-mem scan. Snapshots append to the mesh activity store → the Context Packet gains a "SYSTEM" section (real process truth in every worker briefing). Overhead ≤ 2 process spawns/min — see §7.

## 5. Process ownership ↔ Cipher agents

- **Ownership table** (dispatcher data dir, JSON): every Cipher-spawned subprocess registers `{pid, workerId, taskId, directive, startedAt, exe}` at spawn (the dispatcher already records pid per dispatch — extend to ALL spawns incl. engine-side children we own).
- **Join at query time:** witr snapshot pids LEFT-JOIN the ownership table → each row labeled: `cipher:big-pickle dsp_… directive-3` or `unowned`. Launch env marker `CIPHER_DISPATCH_ID` as corroboration (Windows env access is partial — table is primary).
- Result: in the IDE panel, every process is either **ours (named, with its task)** or **system/other (advisory only)**. "Why is this running" for OUR processes is answered with a task name, not a guess.

## 6. Sanitized structured results to AI workers

Adapter output contract (bounded ≤ 64 KB): rows of `{pid, name, ownedBy (workerId|task|null), exe, startedAt, cpu%, memMB, ports[], integrityLevel, warnings[]}`. Sanitization: non-owned processes' command lines REDACTED (privacy: browser args etc.); other-user rows excluded (invisible without admin anyway); row cap 200 + summary counts; raw witr provenance attached (`witr v0.3.x --json` exit code). Workers get truth without a privacy hole.

## 7. Permission + authority integration

- **OBSERVE:** existing capability `mesh.status.read` covers witr queries (same class as crew_status). Operator preset READ ONLY already suffices. No new capability for looking.
- **ACT:** new capability `system.action.request` — NOT in any preset; operator grants explicitly. The **Governed Action Broker**: every action = prepare → operator decision → execute → audit (mirrors the covert exact-approval contract + dispatcher token gate). Actions valid ONLY against the ownership table or the allow-list registries below; anything else = structural refusal + audit line.

## 8. Governed Action Broker + Workspace Optimizer (honesty-first)

**Real reclamation (default actions, per-item approve or pre-authorized):**
1. **Unload models via supported runtime APIs** — through the daemon's model manager routes ONLY (never touching the certified engine binary; unload = supported API call). Real VRAM/RAM back. Biggest single win on this box.
2. **Gracefully stop idle Cipher-managed workers** — dispatcher `crew_stop` (exists in v0) + ownership-table PID terminates with exit confirmation.
3. **Stop completed agent subprocesses** — ownership table where task state = done/exited but children linger.
4. **Clear explicitly identified disposable caches** — path-allowlisted registry ONLY (e.g., delivery tmp dirs, test fixtures); each entry operator-registered once; nothing outside the registry is ever touched.
**Cosmetic (labeled, default OFF):** Windows working-set trim (the ROG "clear memory" feel) — explicitly labeled "standby trim: memory returns on first touch; cosmetic". Real reclamation and trimming are NEVER conflated in the UI.
**Structural refusals (never actionable, hardcoded):** unknown/system processes, security software, critical services, other-user processes, anything outside the ownership table + registries.

## 9. Performance overhead (stated assumptions pending measurement)

- `witr --json --short` native-API invocation: ASSUMED 50–200 ms wall, <30 MB transient (static Go binary); measured on acceptance (§10) — target: p95 < 400 ms on this box.
- Poller at 30s: ~2 spawns/min ≈ <0.5% average CPU, negligible disk; surge 5s during active builds bounded to build windows.
- TUI: operator-invoked only. No daemon, no background service from witr itself.

## 10. Functional acceptance criteria

1. `witr --json` runs on this box without elevation for own+visible processes; adapter returns sanitized rows within overhead target (measured, logged).
2. Every Cipher-spawned process appears with workerId+taskId in the IDE panel; a non-Cipher process shows `unowned` honestly.
3. A worker with READ ONLY can query; a worker WITHOUT `system.action.request` is refused any action (audited).
4. Broker stops a real idle worker end-to-end with audit + exit confirmation; refuses a system process structurally.
5. Model unload through the daemon route frees measured VRAM/RAM (before/after numbers logged).
6. Full pc-manager suite stays green; new adapter/broker tests green; RC manifest gains the pinned CLI component.
7. Context Packet "SYSTEM" section appears with live process truth.

## 11. Risks

- Upstream Windows gaps (no file locks, partial env, limited restart counts) — acceptable; tracked upstream.
- Go binary supply chain — pinned releases + SHA256 + digest in manifest.
- Optimizer scope creep (auto-killing) — structurally impossible: allow-list + ownership table + operator approval; cosmetic trim default OFF.
- Admin boundary — we deliberately stay non-admin; other-user processes out of scope by design.
- Single-box assumption (no containers installed) — container capability dormant, free if Docker ever arrives.

## VERDICT: HIGH MERIT — recommended. Awaiting operator approval to implement (spec-only until then).

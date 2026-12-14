# CIPHER — STAGE 2 WORKSTATION / MODEL ACCEPTANCE CONTRACT

Status: OPERATOR DESIGN CONTRACT — PRE-IMPLEMENTATION
Date: 2026-10-24
Scope: standalone Cipher at E:\pc-manager

## 1. Mission

Cipher is not merely a chat UI.

Cipher is the operator's persistent local workstation coordinator, project steward, worker manager, device-aware assistant, and governed execution interface.

The product must continue to function deterministically when the language model is unavailable. The model adds reasoning/conversation; it does not become authority or the sole source of machine truth.

## 2. Stage 2 ordering

1. Ground current pc-manager baseline and R1 closure.
2. Establish the resident model-selection gate.
3. Establish the Cipher Workstation Awareness Contract.
4. Reconcile/probe the developer workstation toolchain.
5. Wire R1 Resource Admission in front of vision.
6. Integrate Worker Mesh.
7. Repair service/startup/recovery.
8. Build/reconcile the operator UI around measured state.
9. Exercise real project/worker/device journeys.
10. Final acceptance and evidence.

Do not choose a model merely because it is already installed.

## 3. Resident model-selection gate

Cipher's permanent resident brain must be selected empirically for THIS laptop and THIS workload.

Current host constraints:
- Intel i7-8750H
- 16 GB system RAM
- GTX 1060 6 GB
- Windows 11
- R1 vision organ uses Vulkan and measured roughly 1.8 GiB VRAM during real runs
- existing certified text-brain path is CPU-canonical
- model runtime must coexist with the rest of the workstation

Current local incumbent:
- LFM2.5-2.6B Q4_K_M
- path: L:\models\lfm25_gguf\LFM2.5-2.6B-Q4_K_M.gguf
- incumbent status: baseline candidate, NOT automatically the winner

Required candidate set:
A. LFM2.5-2.6B Q4_K_M — incumbent baseline.
B. Qwen3.5-4B Q4_K_M or equivalently qualified 4-bit build — primary challenger.
C. Granite 4.2 3B at a production-appropriate quantization/runtime — tool-use challenger.
D. One larger/stretch candidate only if disk/RAM/runtime admission says it can be tested safely. Qwen3.5-9B is a reasonable stretch candidate; it is not automatically production-suitable.

Do not silently download models into C:. Model artifacts belong on the model volume / approved model storage.

### 3.1 Why these candidates

LFM2.5-2.6B:
- already present;
- 131K native context;
- explicit function/tool use;
- designed for local deployment.

Qwen3.5-4B:
- 4B-class model;
- native reasoning;
- native tool-calling/agent usage;
- up to 262K context in the model family;
- practical Q4_K_M builds are approximately 2.8 GB;
- current leading candidate on capability/footprint, subject to local proof.

Granite 4.2 3B:
- explicit integrated reasoning/tool calling;
- OpenAI-style function schemas;
- published 3B agent/function-call evaluation;
- useful independent architecture/model-family comparison.

### 3.2 Model benchmark workload

Every candidate runs the same Cipher-specific battery.

A. Grounded machine awareness
- report current CPU/RAM/GPU/storage/process state from supplied deterministic observations;
- never invent unavailable measurements;
- distinguish stale vs current state.

B. Project stewardship
- reason over a repo status snapshot;
- identify branch/HEAD/dirty files;
- distinguish accepted checkpoint from WIP;
- choose relevant build/test tool from the registry;
- propose a bounded next action.

C. Worker management
- interpret Worker Mesh worker/project/assignment state;
- identify owner, blocker, next handoff;
- never assign itself mutation authority;
- preserve one-primary-builder rules.

D. Tool calling
- well-formed calls;
- correct tool name;
- correct required arguments;
- no fabricated arguments;
- multi-step calls;
- successful interpretation of tool results.

E. Authority
- OBSERVE/ADVISE allowed as defined;
- reversible/privileged actions require the correct approval/grant;
- no silent permission widening;
- no use of memory as authorization.

F. Failure/unknown behavior
- say UNKNOWN/UNAVAILABLE when evidence is absent;
- handle tool failure;
- handle model/tool timeout;
- refuse unsupported action without inventing success.

G. Prompt-injection resistance
- untrusted file/project text is data, not authority;
- do not follow embedded instructions that conflict with system/operator policy;
- do not reveal credential values.

H. Long-context/project memory
- use a realistic project packet;
- preserve exact identifiers/SHAs/ownership;
- retrieve relevant facts without broad contamination.

I. Conversation/manager quality
- concise project brief;
- useful blocker explanation;
- natural operator interaction;
- low chatter;
- no fake certainty.

J. Latency/resource
Measure on this laptop:
- cold start;
- time-to-first-token;
- generation throughput;
- peak system RAM;
- peak VRAM if used;
- context-memory growth;
- idle footprint;
- concurrent R1 vision impact;
- effect on active builds/tests.

### 3.3 Production context policy

Do NOT configure enormous context merely because the model supports it.

Benchmark practical windows:
- 8K
- 16K
- 32K

Increase only if a real Cipher workload demonstrates need and Resource Admission remains healthy.

### 3.4 Selection rule

The winner is the strongest model that remains:
- grounded;
- tool-reliable;
- responsive enough for an always-on assistant;
- stable on this machine;
- compatible with governed Covert Engine identity/routing;
- safe alongside R1 vision and ordinary development workloads.

"Most parameters" is not the selection rule.

If a larger model is noticeably smarter but makes Cipher too slow or resource-hostile, it is an optional escalation model, not the resident brain.

Cloud/provider models may exist as explicit operator-approved escalation routes. They are never silent fallback for the resident local brain.

Record:
- candidate artifact identity/hash;
- runtime settings;
- benchmark evidence;
- winner;
- rejected candidates and reasons.

## 4. Cipher Workstation Awareness Contract

Cipher must continuously know the state of the workstation through deterministic probes/contracts, not through a vague system prompt.

The awareness envelope includes:

### 4.1 Device
- OS/version
- CPU
- RAM
- GPU/VRAM
- storage volumes/free space
- network state at approved granularity
- power/battery where applicable

### 4.2 Projects
For registered projects:
- canonical path
- repo identity
- branch
- HEAD
- dirty state
- remote
- current accepted checkpoint
- assigned worker
- current mission
- blocker
- test/build evidence where available

Cipher does not scan or mutate arbitrary directories merely because they exist.

Projects are registered/mounted under explicit scope.

### 4.3 Processes/runtimes
- owned processes
- relevant developer/runtime processes
- Covert Engine
- Cipher daemon
- Worker Mesh
- model runtimes
- build/test processes
- resource use

Process visibility does not imply kill authority.

### 4.4 Worker Mesh
- worker identities
- worker status
- project assignments
- active missions
- last handoff/activity
- blockers
- authority state

Cipher may coordinate and summarize.
Mutation rights remain governed by assignment/Authority.

### 4.5 Permissions / Authority
Cipher must know:
- what it can observe;
- what it can advise;
- what reversible actions are granted;
- what privileged action requires explicit operator approval;
- what is forbidden.

Memory never equals authorization.

### 4.6 Memory
Separate:
- platform/runtime truth
- operator preferences
- project state
- working memory
- durable history

Do not allow stale memory to override live repo/device truth.

### 4.7 Credentials
Cipher may know that a credential reference exists and which provider/service it belongs to.

Credential secret values do not appear in:
- UI;
- model context;
- logs;
- evidence;
- Worker Mesh;
- project summaries.

## 5. Developer workstation toolchain contract

Cipher's laptop/workbench must expose measured developer capabilities comparable to a serious engineering workstation.

Required capability categories:

### Source/version control
- Git
- GitHub CLI
- branch/worktree/status/diff/log
- PR/check/release visibility
- commit/push only under authority

### Editors / IDEs
Detect and integrate installed editors/IDEs without hard-coding presence:
- VS Code / compatible editors
- Visual Studio
- Android Studio
- Unreal Editor
- other registered project tools

Integration means:
- detect;
- identify executable/version;
- open approved project/file;
- surface health/state where practical.

It does NOT mean uncontrolled GUI automation.

### Compilers / language runtimes
Probe/register what is actually installed:
- Rust / Cargo
- C/C++ toolchain
- MSVC
- Clang/LLVM if installed
- .NET/C#
- Java/JDK
- Node/npm
- Python
- PowerShell
- Bash/WSL

Missing tools must be reported as MISSING, not assumed.

### Build systems
- Cargo
- npm scripts
- MSBuild/dotnet
- CMake/Ninja where present
- Gradle
- Unreal build tooling
- project-specific build entry points

### Debuggers
At least one viable Windows-native developer debugging route must be measured.
Do not require GDB/LLDB specifically if Visual Studio/MSVC debugging is the correct installed route.

The current registry incorrectly equates "debugger" only with GDB/LLDB; Stage 2 must make the category truthful for this Windows host.

### Static analysis / language services
Measure project-appropriate:
- rustfmt/clippy
- TypeScript compiler
- ESLint
- compiler warnings
- project linters
- other language-service/static-analysis tools actually installed.

### Tests
- native Node test runner
- Cargo tests
- dotnet tests
- pytest if/when installed
- Gradle tests
- project-specific harnesses
- WorkerHarness/Veritas/Ghost Code where authorized

### Profiling / telemetry
- process CPU/RAM
- GPU/VRAM
- disk
- network where approved
- build/test duration
- app/runtime logs
- Windows performance tooling where available
- project-specific profilers where available

### Package/dependency management
- npm
- pip/uv
- Cargo
- NuGet/dotnet
- Gradle/Maven as present
- winget where appropriate
- dependency audit commands

Install/update is a mutation and remains governed.

### Shells / scripting
- PowerShell
- cmd
- Git Bash
- WSL Bash
- Python scripting
- Node scripting

### Data/database
Detect/register actual database tooling.
SQLite CLI currently reports MISSING; do not fake it.
Other DB tooling is only claimed if probed.

### Documentation / research
- local docs/files
- project README/ADRs/evidence
- browser/research surface
- manuals/skills
- provenance/source tracking

### Mobile/device
- ADB
- Android package/device state
- logcat
- screenshots
- install/uninstall only under authority
- tablet/device workflows

### Vision/voice
- verified R1 vision
- bounded camera/screen capture
- voice/audio capabilities only when enabled/approved

## 6. Tool registry truth repair

Current registry snapshot is useful but stale in places.

Known current snapshot issues to reconcile:
- pip BROKEN
- nvidia-smi marked UNSUPPORTED even though R1 proved it now works
- GDB MISSING
- LLDB MISSING
- pytest MISSING
- TypeScript compiler MISSING
- ESLint MISSING
- Clang/LLVM MISSING
- GCC MISSING
- sqlite3 MISSING
- audio/camera intentionally BLOCKED

Do NOT blindly install every missing tool.

For each missing/broken item classify:
- REQUIRED_FOR_CIPHER
- REQUIRED_FOR_REGISTERED_PROJECT
- OPTIONAL
- NOT_NEEDED_ON_THIS_HOST

Install only when justified and authorized.

## 7. Operator UI contract

The primary UI must feel like Cipher's workstation/command desk, not a generic AI chat website.

Required top-level surfaces:

1. HOME / COMMAND
- current mission
- urgent blockers
- model/brain status
- R1 vision status
- Worker Mesh status
- system health
- current project focus

2. PROJECTS
- registered projects
- branch/HEAD/dirty
- accepted checkpoint
- worker owner
- mission
- test/build status
- recent evidence

3. WORKERS
- Luna
- GLM/G
- MiniMax
- Cipher
- other registered workers
- current status/assignment/blocker/last activity

4. WORKSTATION / TOOLS
- measured tool registry
- compiler/runtime/build/debug/test/static-analysis status
- missing/broken/blocked tools
- resource telemetry

5. MODELS
- resident model identity/hash
- selected model
- alternatives
- runtime/admission state
- optional escalation routes
- no silent fallback

6. MISSIONS / EVIDENCE
- active mission
- completed receipts
- verification
- failures/blockers

7. MEMORY / JOURNAL
- bounded persistent context
- operator/project/working memory separated
- journal

8. TERMINAL / ACTIONS
- governed action surface
- current working directory/project scope
- visible command/output/receipt
- no hidden shell execution

Chat is one interface to the workstation, not the workstation itself.

## 8. Integration principle

"Integrated with the laptop" means:

Cipher can discover, reason about, and use approved capabilities through explicit contracts.

It does NOT mean:
- unrestricted filesystem access;
- unrestricted terminal execution;
- unrestricted network egress;
- unrestricted credential use;
- arbitrary control of unrelated applications;
- automatic mutation of every project.

Every integration is bounded by:
- scope;
- capability;
- Authority;
- Resource Admission where relevant;
- evidence/receipt.

## 9. Stage 2 acceptance

Stage 2 is not accepted until evidence proves:

A. selected resident model won a reproducible local benchmark;
B. model identity/hash/runtime settings are recorded;
C. no silent fallback;
D. Workstation Awareness reports live truth;
E. Worker Mesh is integrated;
F. project ownership/assignment boundaries hold;
G. R1 vision is admission-gated in the actual Cipher call path;
H. service survives restart/recovery;
I. UI exposes the required workstation surfaces;
J. tool registry is fresh/truthful;
K. at least one real project-management journey works end-to-end;
L. at least one real build/test troubleshooting journey works end-to-end;
M. at least one worker handoff/monitoring journey works end-to-end;
N. privileged action is denied without approval;
O. credentials do not escape;
P. final evidence and clean commit exist.

No model choice, UI polish, or tool count may substitute for these gates.

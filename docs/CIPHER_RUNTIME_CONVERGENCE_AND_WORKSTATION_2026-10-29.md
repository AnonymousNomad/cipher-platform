# Cipher Runtime Convergence and Workstation Commissioning

Date: 2026-10-29 (CDT/UTC)
Authorized engineer: DeepSeek through GLM ZCode
Scope: `E:\pc-manager` + `E:\covert-engine` (one integrated Cipher project)

## Verdict

**Runtime convergence is implemented and live.** Cipher's Resident now receives
inference from a Covert Engine-owned process running LFM3 in-process. There is no
standalone llama-server process, listener, automatic fallback, or selectable
llama-server provider in the production path.

**Full product acceptance is not complete.** The LFM3 backend is an
Engine-controlled in-process llama.cpp library, not a from-scratch Covert LFM3
model plan. The delegation broker is implemented but has no verified
independent-session adapter, so child tasks remain PENDING rather than being
falsely dispatched. The previous website/Git/game challenges were not fully
repeated under the new runtime.

## 1. Repository truth

| Repository | Starting state | Ending state |
|---|---|---|
| `E:\pc-manager` | `1f905ab` main; six tracked files modified from the prior acceptance pass; untracked artifacts/docs preserved | `edc9307` main; two local commits: `b45acc6` (runtime convergence), `edc9307` (Godot + delegation workstation) |
| `E:\covert-engine` | `3020b7f` `r0-android-jni`; dirty with another worker's ToolNeuron/Qwen work | Not modified. A clean authorized worktree was created at `E:\covert-engine-lfm3-convergence`, branch `lfm3-engine-convergence`, based on the certified source `3d42bfa`; ending commit `d6f60d3` |

Covert Engine commits on `lfm3-engine-convergence`:

- `dd4084e` — add Engine-owned in-process LFM3 runtime (no llama-server)
- `d456545` — fit Resident projection prompts within batch capacity
- `6b75499` — expose build version for inventory probes
- `d6f60d3` — use accepted `run-` run_id prefix

Cipher commits on `main`:

- `b45acc6` — converge Resident inference on Covert Engine LFM3
- `edc9307` — add Godot execution and scoped delegation broker

The dirty `E:\covert-engine` worktree and the other Engine worktrees were not
edited, reset, cleaned, or committed by this worker. No Worker Mesh ownership
was changed.

## 2. What was wrong with the previous architecture

1. Cipher's production Resident path used `llama-server.exe` as the LFM3
   inference process. Covert Engine was reachable in code but not running.
2. The certified custom Covert Engine supports only `qwen2` and `lfm2`; it has no
   `lfm3` model plan. Calling the llama.cpp runtime "Covert Engine" would have
   been false provenance.
3. Two llama servers were observed at one point: a failed child could not bind
   the port while an orphan served, and the supervisor reported the failed
   child's PID as ready. That produced duplicate model copies and GPU
   contention.
4. Provider selection was environment-driven and could silently select
   `llama-server`; the service script explicitly set it.
5. Godot existed at `E:\Tools\Godot-4.7.2-stable` but the toolchain inventory
   reported `UNAVAILABLE`/`may_execute=false` because the path was not probed.
6. There was no child-mission broker, so the Resident had no governed way to
   hand off work without injecting into an active worker session.

## 3. Covert Engine's actual inference implementation

New crate: `crates/covert-engine-lfm3` in `E:\covert-engine-lfm3-convergence`.

Architecture:

```
Cipher Resident
  -> Cipher provider/gate (pinned Engine binary + model hash)
  -> covert-engine-lfm3.exe (one Engine-owned process, loopback 8788)
     -> llama.dll / ggml Vulkan+CPU (in-process compute library)
     -> LFM3-1.7B-Q4_K_M.gguf
  -> Cipher Tool Bus -> Authority -> Admission -> execution -> receipt
```

What the Engine owns:

- process and model lifecycle; exactly one model instance per process
- GGUF model load through the in-process compute library
- context sizing, batching, generation loop and greedy sampling
- chat template application, BOS token, closed-think prompt boundary
- one-session request serialization (`ENGINE_BUSY` rather than a second load)
- client-disconnect cancellation flag and bounded recovery
- model SHA-256, build id, arch family, quantization, template identity, device
  policy and RSS reporting
- loopback HTTP endpoints: `/v1/system`, `/v1/models`, `/v1/sessions`,
  `/v1/memory`, `/v1/chat`, `/v1/chat/completions`, `/v1/admin/shutdown`,
  `/health`
- graceful shutdown; Cipher's supervisor now stops the exact port owner
  synchronously and verifies no orphan remains

Important truth: this is an **Engine-controlled in-process compute library
backend**, not a from-scratch Covert LFM3 execution plan. The owner explicitly
allowed an in-process compute library as an implementation dependency. No
standalone inference server is introduced.

Runtime identity:

| Field | Value |
|---|---|
| Engine build id | `covert-engine-lfm3-inprocess-b11946-20261028` |
| Engine binary | `E:\covert-engine-lfm3-runtime\covert-engine-lfm3.exe` |
| Binary SHA-256 | `512740adb47320b7b99eb3d23d580309f4ecf240de40672fdffa624dfab12594` |
| Compute library | llama.cpp b11946 (in-process `llama.dll`) |
| Model | `E:\models\lfm3-1.7b\LFM3-1.7B-Q4_K_M.gguf` |
| Model SHA-256 | `3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4` |
| Context / batch | 8192 / 8192 (ubatch 1024) |
| Device | Vulkan requested, 99 GPU layers; GTX 1060 6 GB |
| Listener | `127.0.0.1:8788` only |
| Certification | `E:\covert-engine-lfm3-runtime\CERTIFICATION.json` |

Real observed response: `2 + 2 equals 4.` (25 prompt tokens, 8 completion
tokens, stop). Cipher's Resident returned `2 + 2 = 4.` through the Engine.

## 4. Missing native components built vs still missing

Built:

- Engine-owned process, API, model/context lifecycle and status surfaces
- model artifact hash verification at startup and Cipher's binary/model gate
- resource admission before model allocation (model + context + 512 MiB reserve)
- single-instance port authority; duplicate listener fails closed
- in-process inference path with no llama-server process
- client-disconnect cancellation and post-cancel recovery
- synchronous, identity-checked shutdown that reaps the Engine
- real administrable API compatibility with Cipher's existing Covert client

Still missing:

- a native `lfm3` architecture plan inside the custom Covert Engine
  (`model.rs`/`plan_lfm3.rs`); the frozen custom Engine still supports only
  qwen2/lfm2
- tokenizer hash identity beyond the GGUF-embedded tokenizer marker
- temperature/top-k exposure; current generation is greedy argmax
- KV state persistence/prefix cache; context is cleared per request
- SSE `/v1/events`, flight-recorder run store and full telemetry history in the
  new runtime
- production qualification of qwen2/lfm2 through this new binary (the old
  frozen Engine remains their reference path)

## 5. Standalone llama-server dependencies removed from Cipher

- `src/engine/provider.mjs` is now Covert-only. Setting
  `CIPHER_RESIDENT_PROVIDER=llama` logs a retirement notice and still uses the
  Covert Engine; there is no llama provider branch.
- `src/engine/llama-client.mjs`, `llama-gate.mjs`, `llama-identity.mjs`,
  `llama-supervisor.mjs`, `llama-admission.mjs` and the two llama-specific
  scripts were moved to `attic/llama-server-provider/` and are not imported by
  runtime code.
- `scripts/cipher-service.cmd` sets `CIPHER_RESIDENT_PROVIDER=covert` and the
  LFM3 model SHA.
- The installer defaults to `covert`, detects `covert-engine-lfm3.exe`, and
  writes `EnginePath`/`EnginePort` instead of llama settings. Legacy
  `-LlamaServer`/`-LlamaPort` names are accepted only as migration aliases.
- The desktop host defaults to `covert`, sets `COVERT_PORT`,
  `COVERT_ENGINE_EXE`, `COVERT_ENGINE_MODEL`, `COVERT_ENGINE_TEMPLATE` and
  `CIPHER_MODEL_SHA256`, and no longer sets `CIPHER_LLAMA_*`.
- Cipher's model profile LFM3 route is now `provider: covert`, activation env is
  Covert, and boot selection refuses the retired provider.
- Cipher's toolchain inventory no longer exposes the llama.cpp CLI as a model
  runtime; Covert Engine is the only inference entry.
- Live evidence: no `llama-server.exe` process and no listener on port 8800.

Residual items:

- The old `llama-server.exe` binary remains on `L:`; it was preserved, not
  deleted. It is no longer started or referenced by Cipher.
- `desktop/package` is a stale built package from before convergence and was not
  rebuilt. It must be rebuilt before any install/release; it is not the live
  runtime.
- Historical docs/artifacts that describe the llama qualification remain as
  evidence.

## 6. Before and after process/resource ownership

Before (observed 2026-10-28 22:47 CDT):

- Cipher backend `node.exe` PID 11640, port 8741
- `llama-server.exe` PID 16260, port 8800
- Covert Engine: no process, no listener on 8788
- GPU: 2085 MiB used, 3947 MiB free

After (2026-10-29 05:36 UTC / 00:36 CDT):

- Cipher backend PID 17608, port 8741
- `covert-engine-lfm3.exe` PID 29244, parent 17608, port 8788
- no `llama-server.exe` process
- no listener on 8800
- GPU: 2577 MiB used, 3455 MiB free of 6144 MiB (3% utilization)
- Engine RSS: 1,524,727,808 bytes; model bytes 1,099,627,808; context 8192

Evidence:

- `C:\CipherAutonomy\evidence\runtime-ownership-before.txt`
- `C:\CipherAutonomy\evidence\runtime-ownership-after.txt`
- `C:\CipherAutonomy\evidence\runtime-ownership-final.txt`
- `C:\CipherAutonomy\evidence\engine-lfm3-prod-test2.out.log`

## 7. Resident integration and regression results

Live Cipher results:

- `/api/engine`: `ready=true`, `certified=true`, provider `covert-engine`,
  label `LFM3 · Covert Engine (in-process runtime)`, model SHA `3793e1e6…`,
  supervisor PID = port owner, `backend=covert-engine-lfm3-inprocess`.
- Free-form Resident: `2 + 2 = 4.` (real Engine response).
- Governed read: `process_inspect` executed twice; reply identified ZCode as the
  top working-set process with a real PID and memory value.
- Unauthorized effect: `terminal_execute whoami` was denied with
  `AUTHORITY_REQUIRED`; no process ran. After one denial, the Resident now stops
  retrying and reports the grant requirement instead of looping.
- Godot discovery: `godot_version` returned `4.7.2.stable.official.ed1daf0bf`
  at `E:/Tools/Godot-4.7.2-stable/Godot_v4.7.2-stable_win64_console.exe`.
- Godot execution: `godot_run` on an isolated project returned
  `CIPHER_GODOT_PROBE_OK` (354 ms tool call; real headless process).
- Delegation: `delegate_create` created `child-97ee8b17-…` for MiniMax with
  `PENDING_NO_INDEPENDENT_ADAPTER`; it did not inject work into MiniMax's active
  mission and did not claim delivery.
- Restart continuity: identity `97288b21-a1d6-420a-8388-db097cba1846` preserved;
  memory grew from self 98/working 94 to self 99/working 94; Engine reloaded and
  answered.
- Cancellation: aborted an in-flight 500-token request; Engine returned to
  `READY`; a subsequent request returned `recovered` with `run-lfm3-…`.
- Shutdown: Cipher shutdown removed the Engine process and both listeners; no
  orphan remained.

Tests:

| Suite | Result |
|---|---|
| `cargo test -p covert-engine-lfm3 --release` | 3/3 |
| `resident-loop-tests` | 76/76 |
| `resident-projection-tests` | 15/15 |
| `stage4-grounding-tests` | 12/12 |
| `stage3-assignment-tests` | 35/35 |
| `s3-regression` | 72/72 |
| `s3-client-test` | 21/21 |
| `awareness-extension-tests` | 27/27 |
| `model-profile-tests` | 24/24 |
| `router-self-management-test` | 10/10 |
| Desktop `dotnet build -c Release` | succeeded, 0 warnings/errors |
| PowerShell installer/package parser | both parse clean |

Live evidence: `C:\CipherAutonomy\evidence\covert-lfm3-cipher-regression.json`,
`covert-lfm3-governed-tools.json`, `lfm3-cancellation-recovery-final2.json`,
`restart-before.json`, `restart-after.json`, and the `test-*.txt` files.

## 8. Workstation commissioning and delegation

### Toolchain

The live inventory now reports 42 tools: 30 available, 12 unavailable, 0
unknown. Verified available examples:

- Godot 4.7.2 (`E:/Tools/Godot-4.7.2-stable/...console.exe`), real `--version`
- Node v26.4.0, npm 11.17.0, Git 2.54.0, Python 3.13, Cargo/Rust 1.98.1
- PowerShell 5.1, WSL Ubuntu-24.04, ADB 1.0.41, gh 2.98.0, Edge 156
- Unreal Engine 5.6 salvage (registered, not launched)
- Covert Engine LFM3 runtime (registered, running)

Godot's false-negative discovery defect is fixed: path candidates include
`E:\Tools`, the executable is version-probed, and `may_execute=true`. The
llama.cpp CLI entry was removed from Cipher's inventory because it is not an
authorized Cipher inference runtime.

### Awareness

`/api/workstation/contract` now includes:

- `development_environment.toolchain` with counts and key tools (Godot, Node,
  Git, Python, Cargo, Edge, ADB, Unreal, Covert Engine)
- `current_project` with working directory, observed project roots, and
  **mutation-authorized roots separately** (CipherHome + projects with an ACTIVE
  owner=cipher assignment)
- `delegation` with counts, recent child tasks and adapter state
- `mission_state` with open tasks, latest mission receipt and recent tool
  results/errors
- the existing machine, storage, resources, projects, worker mesh, authority,
  senses and persistence sections

### Delegation broker

`src/delegation/broker.mjs` creates durable child tasks with unique IDs,
isolated CipherHome workspaces, acceptance criteria, constraints, permissions,
attribution and history. It refuses unknown specialists, refuses project roots
outside authorized scope, and never injects into an existing worker session. It
has no verified independent-session provisioning adapter, so it marks tasks
`PENDING_NO_INDEPENDENT_ADAPTER` rather than pretending a specialist received
them. The MiniMax child task above is real evidence of that behavior.

Temporary grants used for Godot and delegation acceptance were revoked;
`E:\CipherHome\state\authority.json` has `"grants": []`.

## 9. Remaining LFM3 limitations

- Code generation and multi-file coherence remain weak. The prior website, Git
  utility and game results are still the relevant evidence; the runtime change
  does not turn a 1.7B model into a code generator.
- The Engine's LFM3 path is a compute-library backend, not a native Covert
  `lfm3` plan. If the owner requires the custom plan, that remains an Engine
  engineering milestone.
- Greedy decoding only; no temperature/top-k and no structured-output grammar.
- Prompt workaround: the model's template enables thinking; the Engine pins a
  closed think block and BOS token to match the working llama-server prompt.
- 8k context; large Resident projections plus histories still require careful
  budgeting.
- No independent specialist session adapter exists, so delegation is a lawful
  queue, not an executed handoff.
- Barry edition, clean-user model/EARS journey, full Cyber Ops workspace, game
  acceptance and the three development challenges were not re-accepted under
  this runtime.

## 10. Exact next engineering checkpoint

1. **Decide the LFM3 runtime basis.** Either formally accept the Engine-owned
   in-process llama.cpp backend as the qualified compute dependency, or assign
   the custom `lfm3` plan work (`model.rs`, `plan_lfm3.rs`, state sizing,
   template/identity, certification). Do not relabel the current backend as a
   native Covert plan.
2. **Provision a real independent-session adapter** for one approved specialist
   and prove a child task is acknowledged and executed without touching the
   active MiniMax/DeepSeek sessions.
3. **Rebuild the desktop package** from `edc9307`, bundle/provision the
   `covert-engine-lfm3-runtime` folder and DLLs, and repeat clean-user
   installation/acceptance with the new Engine.
4. **Rerun the three development challenges** through the toolchain harness
   (web/browser, Git fixture, Godot), with Resident-direct, delegated and
   human-assisted attribution.
5. **Requalify Barry/RC** only after the above; no release or external delivery
   is authorized.

## Evidence index

Under `C:\CipherAutonomy\evidence\`:

- `covert-lfm3-cipher-regression.json`
- `covert-lfm3-governed-tools.json`
- `lfm3-cancellation-recovery-final2.json`
- `restart-before.json`, `restart-after.json`
- `runtime-ownership-before.txt`, `runtime-ownership-after.txt`,
  `runtime-ownership-final.txt`
- `engine-lfm3-prod-test2.out.log`, `engine-lfm3-test9.out.log`
- `test-resident-loop-final.txt`, `test-resident-projection.txt`,
  `test-stage3-final.txt`, `test-stage4-grounding.txt`,
  `test-s3-regression2.txt`, `test-s3-client2.txt`,
  `test-awareness-extension-final.txt`, `test-model-profile2.txt`,
  `test-router-self2.txt`

Runtime artifact and certification:

- `E:\covert-engine-lfm3-runtime\covert-engine-lfm3.exe`
- `E:\covert-engine-lfm3-runtime\CERTIFICATION.json`
- `E:\covert-engine-lfm3-runtime\LICENSE-llama.cpp`
- `E:\covert-engine-lfm3-runtime\LICENSE-LLVM-OpenMP`

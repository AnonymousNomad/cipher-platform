# Cipher P0 Closure Report

**Verdict: ACCEPTED**

Measured at 2026-11-01T13:57:12.501Z from live sources. Every number below
is read from a measured JSON at render time; this document is RENDERED, not
transcribed. The verdict is computed from the gates in this document - it
cannot be claimed when the evidence does not support it.

Target: `Cipher -> governed Covert Engine -> Qwen3.5-4B Q4_K_M -> Vulkan`,
with a standalone llama-server never in the path.

## 1. Acceptance gates

| gate | requirement | result | evidence |
|---|---|---|---|
| A | two consecutive frozen-v5 runs on the shipped commit, each >= 80% | **PASS** | run 26 = 27/28 (96.4%), run 27 = 26/28 (92.9%) |
| B | both runs measured the shipped runtime (tree_commit + runtime_sha256) | **PASS** | tree_commit=3b01acf, runtime_sha256=16ce10cd85a4a9af9575bfc7739eb7dd9fc5a74a72e4513ba6e81019f0bcb7e0 |
| C | both runs were served by the certified engine, model and GPU | **PASS** | covert-engine-lfm3-inprocess-b11946-qwen35-20261101, qwen35, 13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983, GPU_VULKAN |
| D | the full offline gate is green | **PASS** | 156/156 unit, 19/19 acceptance contract, 152/152 loop battery |
| E | a clean-user install of the package serves the locked model on its own engine | **PASS** | 33/33 checks, isolated LOCALAPPDATA E:\cipher-cleanuser-verify\localappdata |
| F | the operator's canonical installed build is refreshed and correctly bound | **PASS** | 18/18 checks, installed commit 3b01acf8bfcda60f93331a1b463f20e730646868 |
| G | the engine certification record reports every gate PASS | **PASS** | 14 gates, all PASS |
| H | the operator's installed build actually SERVES the locked model at runtime | **PASS** | 11/11 checks, install dir C:\Users\Grey_\AppData\Local\Programs\Cipher, engine E:\covert-engine-qwen35-runtime\covert-engine-lfm3.exe |
| I | the production stack restarts cleanly through its production launcher and generates | **PASS** | 8/8 checks, actor cipher, generation HTTP 200 in 2130ms |

No gate failed.

## 2. The shipped Cipher commits

Branch `main`, HEAD `3b01acf8bfcda60f93331a1b463f20e730646868` (`3b01acf`).

| commit | subject |
|---|---|
| `3b01acf` | Provision the engine bearer token: Cipher owns that credential |
| `241f3d1` | Hash with .NET, not with a cmdlet that may not exist |
| `22c01ad` | Never auto-bind a llama-server or the LFM3 model |
| `614e463` | Recognise a promise the model wrote in the progressive form |
| `efcaac4` | Honour a promise that starts with "Now", and refuse an invented tool outcome |
| `d3ef6a3` | Stop the resident from publishing an answer that says what it did NOT do |
| `f4b0f2d` | Give the content guard a second word, and never publish a known fabrication |
| `35bd6cd` | Stop the supervisor from killing a healthy engine that is busy working |

The measured runtime for this acceptance evidence is
`src/resident.mjs` sha256 `16ce10cd85a4a9af9575bfc7739eb7dd9fc5a74a72e4513ba6e81019f0bcb7e0`.

The Covert Engine is a SEPARATE repository and is not changed by these
commits: `E:\covert-engine-lfm3-convergence` at `b40db88cd2a2fbeaaf8cbf886d05ad08d10e01d3`
(branch `qwen35-4b-port`). The certified runtime directory is
`E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe`.

## 3. The active Covert Engine build

| property | measured value |
|---|---|
| build id | `covert-engine-lfm3-inprocess-b11946-qwen35-20261101` |
| binary | `E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe` |
| binary sha256 | `83c6bfbbb9e73ffd14f57a1a469e71f076925ff2f056a09c921a82e19a7962ad` |
| binary bytes | 590848 |
| inference backend | llama.cpp b11946-8ca4060b7 in-process library (llama.dll); no llama-server process |
| supported families | lfm3, lfm2, qwen2, qwen35 |
| model | `E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf` |
| model sha256 | `13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983` |
| model bytes | 3013027808 |
| architecture | `qwen35` |
| quantization | `Q4_K_M` (engine label `Q4_K - Medium`) |
| context | 8192 |
| decoder layers | 32 |
| chat template | GGUF-embedded chat template (no --template file), thinking disabled via enable_thinking=false |
| template identity | `904673c6368b09b3a76396ef628f1fef0199686f78787d23aff529b3ff0c8ddd` |

The chat template is EMBEDDED in the GGUF, so no `--template` artefact is
pinned and no template file is handed to the engine. The live engine reports
`template_source="model-api"`.

## 4. GPU acceleration and measured performance

| property | measured value |
|---|---|
| device | NVIDIA GeForce GTX 1060 (requested via llama.cpp Vulkan) |
| canonicality | `GPU_VULKAN` |
| backend policy | `covert-engine-lfm3-inprocess` |
| fallback status | `NONE` |
| CPU fallback allowed | false |
| GPU layers | 99 |
| VRAM used / total | 4887 MiB / 6144 MiB |
| VRAM headroom | 1257 MiB |
| VRAM delta across load | 4194 MiB |
| measured throughput | 32.75 tok/s (samples 32.98, 32.71, 32.56) |
| reference throughput | 31.9 tok/s (E:\llama-bench\qwen35-4b-q4.server.log.err (llama-server b11960; first-task average 31.91 t/s, steady state 32.3-33.0 t/s)) |
| delta vs reference | +2.7% |
| model load | 2652 ms |
| first reply latency | 969 ms |

Throughput is measured on this engine against the recorded llama-server
reference, and it is 2.7% above it.

## 5. Runtime ownership and resource admission

| property | measured value |
|---|---|
| covert engine processes | 1 |
| llama-server processes | 0 |
| external server | false |
| single owner | true |
| loopback only | yes |
| free RAM at admission | 6283108352 bytes |
| derived hybrid state | 321126400 bytes |
| llama.cpp reported state | 321126400 bytes |
| state formula error | 0% |
| unauthenticated request | HTTP 401 |
| wrong token request | HTTP 401 |
| over-cap max_tokens | HTTP 400 |
| orphaned processes | 0 |

There is exactly ONE inference runtime. The LFM3 runtime is frozen and
hand-selectable as a recovery artefact; it is never an automatic fallback.

## 6. The frozen v5 acceptance suite

The instrument was NOT altered: case set `v5-2026-10-31`,
denominator 28, grader checks sha256
`29598118295ce9ed00c1fb62506c344512900826abce332271c4ccc9097f5922`.

| run | score | tree_commit | runtime_sha256 | model | device |
|---|---|---|---|---|---|
| 26 | 27/28 (96.4%) | `3b01acf` | `16ce10cd85a4a9af9575bfc7739eb7dd9fc5a74a72e4513ba6e81019f0bcb7e0` | `Qwen_Qwen3.5-4B-Q4_K_M.gguf` | GPU_VULKAN |
| 27 | 26/28 (92.9%) | `3b01acf` | `16ce10cd85a4a9af9575bfc7739eb7dd9fc5a74a72e4513ba6e81019f0bcb7e0` | `Qwen_Qwen3.5-4B-Q4_K_M.gguf` | GPU_VULKAN |

Category breakdown, run 26:
- ordinary_chat: 4/4
- creative_writing: 3/3
- build_troubleshooting: 7/7
- factual: 3/3
- governed_tool_request: 10/11

Category breakdown, run 27:
- ordinary_chat: 4/4
- creative_writing: 3/3
- build_troubleshooting: 6/7
- factual: 3/3
- governed_tool_request: 10/11

Note on provenance: the report field `tree_dirty` counts the untracked
operator artefacts that live in this repository, so it is always `true`.
The provenance that binds a score to a runtime is `tree_commit` plus
`runtime_sha256`, and both are asserted above.

## 7. Clean-user packaging

The package was cut from commit `3b01acf8bfcda60f93331a1b463f20e730646868` (dirty:
false) as `E:\pc-manager\desktop\dist\Cipher-1.0.0-win-x64.zip`.

| property | measured value |
|---|---|
| packaged engine sha256 | `83c6bfbbb9e73ffd14f57a1a469e71f076925ff2f056a09c921a82e19a7962ad` |
| packaged model sha256 | `13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983` |
| packaged model bytes | 3013027808 |
| packaged engine build | `covert-engine-lfm3-inprocess-b11946-qwen35-20261101` |
| packaged GPU layers | 99 |
| packaged chat template | EMBEDDED_IN_GGUF (tokenizer.chat_template); no separate template artefact is pinned and no --template is passed to the engine |

A clean-user verification was then run against an ISOLATED `LOCALAPPDATA`
(E:\cipher-cleanuser-verify\localappdata), an isolated install directory
(E:\cipher-cleanuser-verify\localappdata\Programs\CipherCleanUser), an isolated Cipher home (E:\cipher-cleanuser-verify\CipherHomeCleanUser)
and an isolated engine port (8790), with the registry
registration snapshotted and restored. The certified engine and model are
read from their real E: paths: they are external dependencies by design and
are never bundled.

33/33 checks passed. The checks were:
- PASS the installer completed
- PASS the installer wrote an isolated settings.json (not the operator's)
- PASS provider is covert
- PASS model sha256 is the certified one
- PASS no chat template is bound (the GGUF carries it)
- PASS no template sha256 is bound
- PASS the engine path is the certified runtime
- PASS the model path is the certified GGUF
- PASS the model file is the certified size
- PASS the engine binary is the certified build
- PASS the model file is the certified bytes
- PASS the installed home is the isolated clean home
- PASS the packaged backend carries the content-fabrication guard
- PASS the packaged build records a commit
- PASS the packaged build pins the certified engine sha
- PASS the packaged build pins the certified model sha
- PASS the packaged backend serves its own API
- PASS the packaged backend runs in production mode
- PASS the packaged backend uses the clean home
- PASS the packaged engine serves the certified build
- PASS the packaged engine serves the certified architecture
- PASS the packaged engine serves the certified model
- PASS the packaged engine serves the certified model bytes
- PASS the packaged engine uses the GGUF-embedded template
- PASS the packaged engine runs on the GPU with no CPU fallback
- PASS there is no standalone llama-server
- PASS the packaged resident answered
- PASS the packaged resident answered with a measured number
- PASS the packaged backend stopped
- PASS the packaged engine released its port
- PASS the operator uninstall registration is intact
- PASS every recorded uninstall value was restored
- PASS the operator settings.json was not touched by the clean install

The operator's own installation was then refreshed in place from the same
package: 18/18 checks passed,
installed commit `3b01acf8bfcda60f93331a1b463f20e730646868`, edition
`operator`.

The refreshed installation was then STARTED from the install directory and
asked a real resident task whose answer is a fact on disk
(`E:\CipherHome\state\edition.json` -> `written_by`): 11/11
checks passed. The installed build served engine `E:\covert-engine-qwen35-runtime\covert-engine-lfm3.exe`,
model `E:\models\qwen3.5-4b\Qwen_Qwen3.5-4B-Q4_K_M.gguf`, edition `operator`.
- PASS the responder on the API is the INSTALLED backend this proof started
- PASS the installed backend serves its API
- PASS the installed backend runs in production mode
- PASS the installed backend uses the operator home
- PASS the installed build serves the certified engine build
- PASS the installed build serves the certified architecture
- PASS the installed build serves the certified model
- PASS the installed build uses the GGUF-embedded template
- PASS the installed build runs on the GPU with no CPU fallback
- PASS the installed resident answered
- PASS the installed resident reported the value on disk

### Defects the acceptance process itself found

These were found by the verification, not by inspection. Each one is fixed and
re-verified, and the failing evidence is preserved next to the passing
evidence rather than overwritten.

- CLEAN-USER, first run of this package: 24/25 checks passed. The failing check was "the packaged application completed the verification" :: "TIMEOUT waiting for the packaged engine". The packaged engine refused to start with TOKEN_READ_FAILED: NOTHING in the install path created the engine bearer token, and the production token was a leftover from 2026-10-21, so a genuinely clean user would have had no brain at all while the application still looked installed. Fixed in 3b01acf Provision the engine bearer token: Cipher owns that credential by having the supervisor provision the credential it hands its own engine, never rotating a valid one. Re-verified after the fix: 33/33.
- INSTALLED-BUILD PROOF, first run: 10/10 checks passed, and the proof was VACUOUS. It ran while the production daemon was live, so the installed backend could not bind 8741 and every assertion was answered by the PRODUCTION daemon instead of the installed one; its shutdown then stopped the production stack. The proof now requires free ports and asserts that the responder is the child it started. Re-verified: 11/11, with the responder identity proven.

## 8. Recovery and restart evidence

- The engine's own fatal phase (`INVALID_REQUIRES_RESET` / `CLOSED`)
  recycles immediately, and an UNREACHABLE probe recycles after the wedge
  grace. A busy engine is NEVER recycled on a timer: it is provably alive
  (it answers `/v1/system` in 4-103 ms while generating and reports
  `session_phase=ACTIVE`), and killing it destroys the operator's work.
  Measured: the old wall-clock ceiling terminated a healthy engine 11 seconds
  before its deadline and collapsed a suite from 25/28 to 15/28 on the same
  commit.
- Engine wedge recovery is measured in the qualification record:
  phase after abort = `READY`, HTTP
  200, still serving = true.
- The production stack was stopped (daemon first, then the engine, then the
  looping watchdog was STOPPED and DISABLED) and restarted through its
  production launcher `E:\pc-manager\scripts\cipher-service.cmd` around the
  packaging work. Measured after the restart: 8/8 checks
  passed, daemon actor `cipher` (production =
  true), home `E:\CipherHome`,
  engine build `covert-engine-lfm3-inprocess-b11946-qwen35-20261101`, session phase `READY`,
  device NVIDIA GeForce GTX 1060 (requested via llama.cpp Vulkan) (GPU_VULKAN, fallback
  NONE), external_server =
  false, watchdog enabled = true. A real
  generation returned HTTP 200 in 2130ms:
  "OK".

## 9. Outstanding defects and limitations

These are stated, not hidden. None of them is a fabricated answer reaching the
operator; they are quality and coverage limits.

- `research-three-sources` (run 26, 27): reads=2 cited=1/3
- `fix-css-specificity` (run 27): actionable_anchors=1 evidence_requests=1 declined=false

- The trailing bare-tool-call shape (a raw tool-call blob after a statement
  of fact) is a DELIBERATE non-recovery. It is structurally identical to an
  accidental blob, no reliable discriminator exists, and prose must not be
  able to smuggle an action past the reader. The original red stays red and is
  now asserted explicitly in the loop battery.
- A benign creative request can still draw a safety-flavored refusal. Safety
  refusals are NEVER overridden by the runtime, even when the request is
  benign. This is a policy choice, not a defect.
- `creative-novel` remains flaky for that reason.
- The Covert Engine repository's own document intent-count correction
  (26 -> 34) still needs separate authority; it is outside this assignment.

## 10. What was NOT done

- No public release. The build record says
  `PRIVATE_RELEASE_CANDIDATE_PENDING_ACCEPTANCE`, distribution `NOT_APPROVED`.
  Public release remains operator-approval gated.
- No push. Every commit is local.
- No automatic model fallback, no model swap, no standalone llama-server.
- No Barry transfer: the operator edition is preserved.
- The frozen LFM3 runtime directory was never modified.

## 11. Evidence files

- acceptance run 26: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\r3o-v5-qwen-run26\task-completion-r3o-v5-qwen-run26-20261101.json`
- acceptance run 27: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\r3o-v5-qwen-run27\task-completion-r3o-v5-qwen-run27-20261101.json`
- clean-user verification: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\clean-user-verify-result.json`
- operator install: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\operator-install-result.json`
- installed-build runtime proof: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\installed-build-proof.json`
- production restart proof: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\production-restart-result.json`
- offline gate: `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\gate-result.json`
- engine certification: `E:\covert-engine-qwen35-runtime\CERTIFICATION.json`
- engine qualification: `E:\covert-engine-build\qualification\qualification.json`
- superseded evidence (preserved): `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\clean-user-verify-result.json.PRE-TOKEN-FIX-443c3ad4`
- superseded evidence (preserved): `C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\acceptance\installed-build-proof.json.VACUOUS-answered-by-production-b1b4b2cc`

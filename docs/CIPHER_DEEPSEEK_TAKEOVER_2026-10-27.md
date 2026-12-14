# CIPHER — DEEPSEEK TAKEOVER RECORD

Date: 2026-10-27 (local) / 2026-10-28T01:46Z (ledger)
Worker: DeepSeek
Repo: `E:\pc-manager`
Branch: `main`
HEAD: `fc7a0a796cd26a5506cb4edc50e1312597d475a5`
Tracked state at intake: clean. Untracked evidence/docs/scripts preserved, not reset.

## 1. Authority state

- Worker Mesh `pc-manager` assignment: **deepseek / ACTIVE**, source `operator-control-script`.
  The operator recorded the handoff at `2026-10-28T01:45:01Z`; the mission text in the ledger is
  the operator's wording, preserved verbatim through the sanctioned assignment script.
- Backup of the prior ledger:
  `E:\NomadicLabs\WorkerHarness\mesh\team-state.json.pre-deepseek-takeover-20261028T014605Z.bak`.
- `deepseek` worker record still says `UNAVAILABLE_SUBSCRIPTION_EXHAUSTED` / "No active mutation
  authority". That descriptive record is stale relative to the ACTIVE assignment; it was not
  hand-edited. The assignment entry is the controlling record.
- No other worker heartbeat is currently live: `glm-zcode` last seen 2026-10-25,
  `minimax` 2026-10-27T23:36Z, `saul-codex` 2026-10-27T21:27Z.
- Boundary respected: no mutation to Covert Coder, Nomadic TV, Overwatch, or engine worktrees.

## 2. Runtime truth measured at intake

| Fact | Measured value |
|---|---|
| Cipher UI | HTTP 200 on `http://127.0.0.1:8741/` |
| Cipher daemon | single live instance; PID file present; duplicate launcher exits |
| Production actor | `cipher` (`CIPHER_PRODUCTION=1`) |
| Cipher identity | `97288b21-a1d6-420a-8388-db097cba1846`, born 2026-10-19 |
| Scheduled tasks | `Cipher` READY, `Cipher-Watchdog` READY |
| Engine | READY on `127.0.0.1:8788`, certified binary `covert-engine-afc9898d86ce.exe` |
| Engine build id | `ea8080b575aafeb110bd99badad12a51147cdaac` |
| Engine model | `LFM2.5-1.2B-Instruct-Q8_0.gguf`, CPU canonical, ctx 2048 |
| Engine supervisor | running/ready, but `restarts: 52` recorded — resilience needs review |
| Free RAM at check | ~6.2 GB of 15.9 GB |
| Engine log | one prior `LOAD_ADMISSION_FAILED: INSUFFICIENT_RAM`; current load READY (~11.9 s) |

The earlier handoff note's 8788 probe failure was not reproduced with an authenticated request.
The engine is answering and healthy now; the failure was transient or probe-specific.

## 3. What is proven (historical evidence, not current re-verification)

- Persistent identity/memory outside the model (`identity.json`, six-form memory, journal).
- Workstation V0: 42-tool live inventory, Windows/WSL execution, git/build/test adapters,
  Authority classes, assignment gate, receipts.
- Stage 3 assignment gate: mutation requires `actor == single ACTIVE owner` and Authority;
  35/35 check battery recorded.
- Grounding primitives: reconcile/lastKnown/repoPreflight/verifyGitMutation/reconcileWorkerReport;
  12/12 grounding tests recorded.
- S3 governed inference through the certified engine with binary-hash gate; 72/72 regression.
- Voice PTT pipeline: capture → STT → transcript/vocabulary/intent/confidence → no mutation;
  human endurance and wake word still not qualified.
- Service launcher idempotence, single-instance lock, watchdog recovery path.

## 4. Actual open gaps

1. **Resident projection is not wired into production.** `src/resident-projection.mjs` is imported
   only by tests and the qualification battery. The live `/api/chat` free-form path sends a bare
   user message to the engine and never injects live machine/project/capability/authority state.
2. **No model-driven tool loop exists.** The certified `/v1/chat` surface refuses `tools`; Cipher
   has no production loop that lets the model emit a tool intent, normalizes it, invokes it through
   `invoke()` (assignment + Authority + Admission), and feeds the result back. Deterministic
   intents call tools; free-form model turns cannot.
3. **Resident model selection is unresolved.** The Qwen2.5-Coder-3B report at HEAD is withdrawn.
   The incumbent LFM2.5-1.2B is weak at tool JSON/grounding; LFM2.5-2.6B over-thinks; GLM-4/Edge
   rejected; Qwen3.5 is refused by the certified engine and only supported experimentally.
4. **Production actor vs. project ownership.** The daemon acts as `cipher`, while `pc-manager` is
   assigned to `deepseek`. Project-scoped mutations from the production daemon are therefore denied
   by the assignment gate (reads/metadata remain allowed). This blocks production self-test intents
   such as the router's hardcoded `safe_test` on `E:\pc-manager`.
5. **Engine lifecycle.** Supervisor reports 52 restarts; the engine has no model management
   (`model_management: false`) and is fixed at launch. Restart cause has not yet been isolated.
6. **Voice acceptance** remains partial: no operator-present human battery, no continuous
   conversation qualification, no wake-word qualification.
7. **First-run commissioning** (Barry RC requirement) and the collaborator-seed/personal-identity
   contracts are designs, not implemented gates.
8. **Canceled Qwen3-8B artifact** remains at
   `E:\models\qwen3-8b\Qwen_Qwen3-8B-Q4_K_M.gguf` (1,938,846,085 B). No download process was
   observed; removal is authorized but not yet performed.

## 5. Intended first bounded change

Build the missing production Resident turn path before changing any model binding:

- compose the existing observation modules into the Resident Projection;
- inject projection + a bounded tool protocol into the certified chat call;
- parse/validate model tool intents with `normalizeToolIntent` (fail closed on unknown tools);
- execute through `invoke()` so assignment, Authority and Admission remain the only permission
  path; feed bounded results back; cap iterations and time;
- record an honest result, including refusals and unknown states;
- add focused tests for projection injection, normalization, refusal, and no-fabrication.

Only after that loop exists and passes targeted tests will finalist models be compared on **real
tool calls**. The certified LFM2.5 binding remains the rollback until a replacement passes the same
Cipher acceptance.

## 6. Progress update — 2026-10-28

Implemented since intake:

- production Resident tool loop (`src/resident.mjs`) wired into `src/router.mjs`;
- live projection now carries grouped legal tools, argument hints, authority/mesh state;
- 2048 context raised to 8192 for the certified engine (same binary/build);
- supervisor no longer treats `ACTIVE` inference as a 90 s wedge (root cause of 52 restarts);
- 56/56 resident-loop checks, 15/15 projection, 12/12 grounding, 35/35 assignment, 72/72 S3;
- Qwen2.5-Coder-3B qualified on six real Cipher tasks; corrupt E: artifact identified and
  excluded; good bartowski artifact hash-verified;
- canceled Qwen3-8B partial removed as separately authorized (1,938,846,085 B);
- LFM3-1.7B acquired/verifying for the operator-requested comparison.

Still open: LFM3 battery, final model selection/binding, production restart with final code,
acceptance and commission. The certified LFM2.5 binding remains the rollback.

## 7. Explicit non-actions

- No identity or memory reset.
- No production engine binary replaced.
- No Covert Coder / Overwatch / Nomadic TV changes.
- No commit or push during this takeover.
- No model promotion before the LFM3 comparison and final acceptance.

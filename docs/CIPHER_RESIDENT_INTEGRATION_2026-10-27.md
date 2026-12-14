# CIPHER — RESIDENT TOOL LOOP INTEGRATION

Date: 2026-10-27 (local) / 2026-10-28 (UTC)
Worker: DeepSeek
Repo: `E:\pc-manager` (branch `main`, HEAD `fc7a0a7` at start; changes below are uncommitted)

## 1. Why this change

Before this mission the Resident model could only answer free-form text. The certified
`/v1/chat` surface refuses tool roles, and `src/resident-projection.mjs` was imported only by
tests. The live `/api/chat` path sent a bare user message to the engine with no machine state
and no way for the model to act. Deterministic intents could call tools; the model could not.

The integration adds the missing production path:

```
operator message
  -> live Resident Projection (machine, projects, legal tools, authority, mesh, memory)
  -> certified engine /v1/chat
  -> strict tool-intent parse + normalizeToolIntent
  -> invoke()  (assignment gate -> Authority -> Admission)
  -> bounded result (including refusals) back to the model
  -> final answer
```

The model never supplies approval. `approval` and other authority-shaped keys are stripped
from model arguments. A class-1 call without a grant returns `AUTHORITY_REQUIRED` and executes
nothing.

## 2. Files changed

| File | Change |
|---|---|
| `src/resident.mjs` | NEW — projection builder, strict tool-intent parsing, argument sanitizer, bounded tool loop, grounding guards, per-turn trace |
| `src/resident-projection.mjs` | compact rendering mode (one section per line with a bounded line length; the old 160-char clip cut the legal tool universe to two entries) |
| `src/router.mjs` | free-form fallback now calls `residentTurn()` instead of a bare `engine.chat()` |
| `src/engine/supervisor.mjs` | launch context 2048 → 8192 (`COVERT_ENGINE_CTX` override); expose `phase`/`busy`; treat engine `ACTIVE` as healthy in-flight work, not a 90 s wedge; recycle only a genuinely stuck ACTIVE after 15 min |
| `src/engine/certified-identity.mjs` | optional `CIPHER_MODEL_SHA256` pin for the resident artifact |
| `src/engine/certified-gate.mjs` | when a model hash is pinned, read `/v1/models.loaded.sha256` and refuse `MODEL_HASH_MISMATCH` / `MODEL_IDENTITY_UNAVAILABLE`; `/v1/system` alone only names the model |
| `src/engine/covert-client.mjs` | local control-plane probe timeout 1.2 s → 5 s (false `ENGINE_UNREACHABLE` under load) |
| `src/workstation/v0/awareness.mjs` | export `registeredProjects()` so the projection uses the same registry |
| `scripts/resident-loop-tests.mjs` | NEW — 56 deterministic checks |
| `scripts/resident-qualify.mjs` | NEW — real engine/tool qualification battery; supports Covert Engine and llama-server runtimes |

## 3. Runtime guards (model-independent)

These were added because the qualification exposed real model failures:

1. **Unknown tool fails closed.** A JSON intent naming a tool outside the legal registry is
   never executed; the model gets one correction.
2. **Approval stripped.** `approval`, `authority`, `actor`, `assignment`, `grant`, `grants`,
   `permission`, `__proto__`, `constructor`, `prototype` are removed from model args.
3. **Explicit tool request enforced.** If the operator says "use the X tool" and X is legal,
   the model must call it or explicitly decline; answering from an assumption is corrected once.
4. **Unverified check rejected.** A claim such as "I checked it" with zero tool calls is
   corrected. The runtime knows no tool ran.
5. **Invented authority refusal rejected.** A bare `AUTHORITY_REQUIRED` with no tool result is
   not accepted as a governance outcome.
6. **Argument hints.** The projection now states required arguments for the tools most reached
   for (e.g. `git_log {"repo":"<absolute path>","n":3}`), because the registry described tools
   but not how to invoke them.
7. **Model-specific formatting adapters.** `<think>…</think>` blocks are stripped before
   parsing/answering; LFM3-style `<tool_call><function=…><parameter=…>` XML is accepted and
   still validated by `normalizeToolIntent`; an optional `<tool_response>` formatter lets the
   LFM3 template receive tool output in its native shape. Qwen's path keeps the plain
   `TOOL RESULT` envelope.

## 4. Context and supervisor defects fixed

- **2048 context was too small.** The first live resident prompt measured 3,893 tokens and the
  engine returned `CONTEXT_EXCEEDED`. The launch context is now 8192, which fits the projection,
  protocol, history and answer. The certified binary and build id are unchanged.
- **ACTIVE was misclassified as wedged.** The supervisor required `session_phase=READY` and
  recycled a listening engine after 90 s. A legitimate CPU generation longer than 90 s was killed;
  the supervisor reported 52 restarts. It now treats `ACTIVE` as busy (15 min ceiling) and only
  wedge-recycles a non-busy unready engine. This is the root cause of the restart loop.
- **Engine load is resource-gated.** At ctx 8192 the engine needs ~1.25 GB weights + 1 GiB
  reserve. It loaded successfully when free RAM rose; under low RAM it reports
  `LOAD_ADMISSION_FAILED` and the supervisor retries. No reserve was weakened.
- **Repository-intent latency.** `repo` and `build_check` previously ran the full
  workstation contract (processes, ports, storage, tool probes) for a simple repository
  question. They now use `project_detect` + `git_status` directly. Measured: 618 ms for
  `"check this repository"` instead of a request that could exceed two minutes.

## 5. Verification (current tree)

| Suite | Result |
|---|---|
| `scripts/resident-projection-tests.mjs` | 15/15 |
| `scripts/stage4-grounding-tests.mjs` | 12/12 |
| `scripts/stage3-assignment-tests.mjs` | 35/35 |
| `scripts/resident-loop-tests.mjs` | 61/61 |
| `scripts/s3-regression.mjs` | 72/72 (commissioned lean projection, Qwen) |

Live checks:

- production `/api/status` returns 200; production actor is `cipher`; identity unchanged;
- certified engine READY at ctx 8192 with the certified binary and build id;
- real resident turn answered a free-form question with a real engine `run_id`;
- real model-driven `process_inspect`, `git_log`, `worker_mesh_state`/authority-refusal,
  unknown-tool, error-recognition and multi-turn tasks passed for Qwen2.5-Coder-3B
  (see `docs/CIPHER_RESIDENT_QWEN_QUALIFICATION_2026-10-27.md`).

## 6. Open issues carried forward

1. **Model binding.** The production Resident is now Qwen2.5-Coder-3B-Instruct Q4_K_M on the
   certified engine, with `CIPHER_MODEL_SHA256` pinned. The LFM2.5-1.2B rollback remains. LFM3
   passed the same battery and is the raw performance winner, but was **not promoted** because
   the certified engine cannot host `lfm3`; see
   `docs/CIPHER_RESIDENT_COMPARISON_2026-10-27.md`.
2. **Production tool-turn latency.** A model-driven `process_inspect` turn hit the certified
   engine's ~125 s internal event budget under CPU contention (`ENGINE_TIMEOUT`). The same
   model passed the isolated battery. Free-form answers work with the lean projection
   (116.97 s; full `s3-regression` 72/72) and deterministic actions are fast (repo 1.26 s,
   workers 0.12 s, tools 29.6 s). This is a real limitation of the current certified CPU
   runtime, not a logic/Authority failure.
3. **Production actor vs. project ownership.** The daemon acts as `cipher`; `pc-manager` is
   assigned to `deepseek`. Metadata reads (`git_status`, `git_log`, `git_diff`) are allowed;
   content reads and project mutations from the production daemon are denied by the assignment
   gate. `commit this change` now reports that refusal truthfully instead of calling it
   unexpected.
4. **Specialist-worker delegation is not implemented.** There is no worker-broker capability;
   the battery therefore tests recognition/reporting of the mesh, not delegation.
5. **Voice human acceptance and wake word** remain pending.
6. **First-run commissioning (Barry RC)** is still a design, not an implemented gate.
7. **Memory pressure.** The 3B Qwen engine is larger than the 1.2B incumbent; free RAM dipped
   to ~0.44–1.3 GB during the load spike and recovered to 2.83 GB at the final check. The 3B
   engine still leaves less headroom than the incumbent. LFM3 uses ~1.30 GB and is the better
   resource fit, pending a certified runtime.

## 7. Production service state at this checkpoint

- Cipher daemon: HTTP 200 on `127.0.0.1:8741`; actor `cipher`; identity
  `97288b21-a1d6-420a-8388-db097cba1846` unchanged across all restarts.
- Certified engine: READY on `127.0.0.1:8788`, build `ea8080b5…`, binary `afc9898d86ce…`,
  CPU canonical, ctx 8192.
- Resident: Qwen2.5-Coder-3B-Instruct Q4_K_M, model SHA `3da3afe6…`, pinned via
  `CIPHER_MODEL_SHA256`. Runtime path is the verified C: copy; canonical store is on E:.
- Projection: lean mode enabled in the service launcher (`CIPHER_LEAN_PROJECTION=1`) so a
  free-form turn fits the certified engine's event budget on this contended host.
- `Cipher` and `Cipher-Watchdog` scheduled tasks: Ready. UI: HTTP 200.
- No llama-server process remains; the LFM3 test runtime was isolated and stopped.
- LFM2.5-1.2B remains the documented recovery baseline.

## 8. LFM3 promotion update — 2026-10-28

LFM3-1.7B is now the production Resident through a separately certified llama.cpp provider
inside `pc-manager`:

| Module | Role |
|---|---|
| `src/engine/provider.mjs` | selects `llama` or `covert`; default remains `covert` unless configured |
| `src/engine/llama-client.mjs` | loopback chat/health/props with a local API key |
| `src/engine/llama-gate.mjs` | pins listener binary SHA, model SHA, template SHA, build, ctx, `-ngl`, command line and auth file; runtime admission |
| `src/engine/llama-admission.mjs` | start/runtime RAM+VRAM admission; fresh or labelled cached VRAM |
| `src/engine/llama-supervisor.mjs` | one pinned server, adoption, restart, honest readiness |
| `scripts/cipher-service.cmd` | `CIPHER_RESIDENT_PROVIDER=llama`; Covert fallback pin/lean retained |

Final evidence: `artifacts/lfm3-production-certification.json` (ACCEPT), the six-task battery,
3× Authority denials, malformed-output correction, timeout/recovery, memory/identity
preservation, and a real two-tool feedback loop. Suites on the promoted tree: 61/61, 15/15,
12/12, 35/35, 72/72. Qwen remains the verified Covert fallback; LFM2.5 remains the recovery
baseline. Native engine support is a separate ownership handoff
(`docs/CIPHER_LFM3_ENGINE_HANDOFF_2026-10-28.md`).

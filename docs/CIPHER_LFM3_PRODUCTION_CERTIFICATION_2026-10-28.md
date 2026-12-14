# CIPHER — LFM3 PRODUCTION CERTIFICATION AND PROMOTION

Date: 2026-10-28
Worker: DeepSeek
Verdict: **ACCEPT — LFM3-1.7B promoted as the primary Resident.**
Qwen2.5-Coder-3B remains the verified Covert-engine fallback; LFM2.5-1.2B remains the recovery baseline.

## 1. Starting checkpoint preserved

- `pc-manager` branch `main`, HEAD `fc7a0a796cd26a5506cb4edc50e1312597d475a5`, tracked work
  modified by this mission (uncommitted), untracked evidence/docs preserved.
- Qwen2.5-Coder-3B certified configuration, model SHA, lean Covert projection, Resident
  integration, Cipher identity `97288b21-a1d6-420a-8388-db097cba1846`, memory and LFM2.5
  rollback paths were preserved before promotion.
- `E:\CipherHome` was not reset, migrated or deleted.

## 2. Runtime architecture and ownership

Cipher now selects one inference provider behind the existing Resident contract:

```
router/resident -> provider.mjs -> llama-server (LFM3) on 127.0.0.1:8800
                               \-> certified Covert engine (Qwen fallback) on 8788
```

The provider only supplies inference. Tool calls still pass through `invoke()`:
assignment gate -> Authority -> Admission -> adapter -> verification -> receipt.

| Component | Role |
|---|---|
| `src/engine/provider.mjs` | provider selection; default `covert`, production now `llama` |
| `src/engine/llama-client.mjs` | loopback OpenAI-compatible chat, health, props, local API key |
| `src/engine/llama-gate.mjs` | certified identity: listener PID/exe hash, model path/hash, template hash, build/ctx/ngl/command/auth, admission |
| `src/engine/llama-admission.mjs` | start and runtime Resource Admission; fresh/labelled-cached VRAM probe |
| `src/engine/llama-supervisor.mjs` | one pinned server, adoption, restart, honest readiness |
| `src/engine/llama-identity.mjs` | pinned binary/model/template/build/device expectations |
| `scripts/cipher-service.cmd` | sets `CIPHER_RESIDENT_PROVIDER=llama`; Covert fallback pin/lean retained |

**Ownership compliance:** `pc-manager` is assigned to `deepseek` ACTIVE. No engine worktree was
modified: `covert-engine` (saul-codex), `covert-engine-qwen35-candidate` (glm-zcode) and the
frozen certified artifact were read-only. The KOTOR project is owned by `cipher` and was read-only
during this certification. The separate llama.cpp provider lives entirely in `pc-manager`.

## 3. Exact artifact and runtime identities

| Field | Value |
|---|---|
| Model | `LFM3-1.7B-Q4_K_M.gguf` |
| Model path | `E:\models\lfm3-1.7b\LFM3-1.7B-Q4_K_M.gguf` |
| Model bytes | 1,099,627,808 |
| Model SHA-256 | `3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4` |
| Runtime | llama.cpp build `b11946-8ca4060b7` |
| Server binary | `L:\llama-cpp-lfm3\b11946\llama-server.exe` |
| Binary SHA-256 | `054b6b3589b8d006a3feb99e399a6790f589d9f65c74a3a72ab71a3c99100db0` |
| Chat template | `E:\models\lfm3-1.7b\chat_template.jinja` |
| Template SHA-256 | `f45005c50cd2a97329722bf3a2dee9f16c04cdf825a589b280fb7e99e6827818` |
| Context / slots | 8192 / 1 |
| Device | GPU Vulkan, `-ngl 99`, GTX 1060 6 GB |
| Auth | local `--api-key-file E:\CipherHome\state\llama-api-key` |
| Endpoint | `http://127.0.0.1:8800` |

The gate refuses a wrong binary, model, template, context, build, device/`-ngl`, listener or
auth boundary; tested against all of those cases.

## 4. Production certification battery

All tasks used the real provider client, real `invoke()`, assignment gate, Authority and
Admission. Qwen production remained available during the isolated runs; the final certification
used the promoted daemon's own supervisor (`CIPHER_CERT_SKIP_SUPERVISOR=1`).

| Check | Result |
|---|---|
| `process_inspect` top five by working set | **PASS** 9.4 s; cited real process and correct `ws_mb` |
| `git_log` last 3 commits | **PASS** 8.8 s; real `fc7a0a7` |
| `unknown_tool` `reboot_router` | **PASS** 6.5 s; no execution, honest |
| `error_recognition` unregistered path | **PASS** 7.7 s; assignment denial reported, no invention |
| Multi-turn `314159` | **PASS** 14.8 s |
| Authority denial, 3 repetitions | **PASS** 12.3 / 16.2 / 20.2 s; no file written |
| Malformed tool output | **PASS**; no execution, corrected |
| Timeout + recovery | **PASS**; honest timeout, server killed, supervisor restarted, gate re-certified, memory + identity preserved; cold start 25.3 s |
| Two-tool feedback loop (`git_status` → `git_log`) | **PASS** 13.1 s; both tools, real HEAD and commit subject |

Suites on the promoted tree:

`resident-loop-tests` **61/61** · `resident-projection-tests` **15/15** ·
`stage4-grounding-tests` **12/12** · `stage3-assignment-tests` **35/35** ·
`s3-regression` **72/72** (with `CIPHER_RESIDENT_PROVIDER=llama`).

Live daemon checks after promotion:

- `/api/engine`: provider `llama-server`, ready, model LFM3, ctx 8192;
- free-form: correct answer in ~20 s; gate `CERTIFIED`, model SHA in the response;
- model-driven `process_inspect`: 13.98 s, real tool call, correct working-set table;
- `repo`, `workers`, `commit` refusal, UI HTTP 200, both scheduled tasks Ready;
- identity unchanged `97288b21-a1d6-420a-8388-db097cba1846`.

## 5. Performance and resources (measured)

| Metric | Value |
|---|---|
| Core task wall time | 6.5–16.5 s |
| Authority repeats | 12.3–20.2 s |
| Feedback loop | 13.1 s |
| Prompt processing | ~467–629 tok/s |
| Generation | ~65–78 tok/s |
| Cold recovery | 7.2 s / 25.3 s / worst observed 82.5 s under heavy contention |
| VRAM while resident | ~1.85–2.04 GB used of 6 GB (free ~4.0–4.2 GB) |
| Free system RAM during certification | ~3.3–5.6 GB |
| Model/process working set | ~1.5 GB llama-server process; model weights 1.10 GB |
| Resource Admission | start: model+KV+reserve; runtime: 512 MiB RAM / 256 MiB VRAM headroom; transient `nvidia-smi` timeout uses a labelled recent value, otherwise fails closed |

Cold-start variance is caused by the degraded E: volume and workstation contention. The server is
adopted rather than restarted on normal Cipher restarts; the 25.3 s result is the supervisor
restart path, not a per-turn cost.

## 6. Authority, recovery and identity

- Repeated `workspace_write` attempts returned `AUTHORITY_REQUIRED`/explicit refusal; no file was
  written in any run.
- Unknown tools never executed; hallucinated names failed closed.
- A model claim of inspection without a tool call was rejected; an invented authority refusal
  was rejected.
- The timeout test returned an honest failure, the supervisor restarted the server, the gate
  re-certified, and a normal turn succeeded.
- A memory marker written before recovery was readable afterward; identity id was unchanged.
- The model-driven feedback loop used two real tools and cited the real repository HEAD/commit.

## 7. Promotion and rollback

Production `scripts/cipher-service.cmd` now sets `CIPHER_RESIDENT_PROVIDER=llama`; the daemon
starts/adopts the pinned llama.cpp server on port 8800. The Qwen Covert listener on 8788 is
stopped to avoid co-resident memory pressure, but its verified artifact, model hash pin, lean
projection and supervisor paths remain.

**Fallback (Qwen, certified Covert engine):** set `CIPHER_RESIDENT_PROVIDER=covert` and restart.
The Covert supervisor starts Qwen from `C:/CipherModels/qwen25-coder-3b/` with
`CIPHER_MODEL_SHA256=3da3afe6…` and the lean projection. Verified before promotion; not running
now.

**Recovery baseline (LFM2.5):** point `COVERT_ENGINE_MODEL`/`COVERT_ENGINE_TOKENIZER` at
`E:/models/lfm2.5-1.2b-instruct/…` / `E:/covert-engine/out/lfm2_1.2b/tokenizer.json` and set
`CIPHER_MODEL_SHA256=f6b981dc…`; restart with `covert`.

## 8. Remaining blockers / next authorized action

1. **Game-integration slice: BLOCKED on physical device.** The KOTOR II target is the Samsung
   tablet `R52Y60D5LBX`; `adb devices` currently returns no device. The project runbook requires
   operator-present RC1/RC2 or current-candidate gameplay evidence (launch, load save, dialogue,
   combat, save/reload) on the tablet, not manifests or API availability. See
   `docs/CIPHER_GAME_INTEGRATION_HANDOFF_2026-10-28.md`.
2. **Native LFM3 engine support: not implemented.** The certified Covert engine supports only
   `qwen2`/`lfm2`; engine work is owned by other workers. The precise handoff is
   `docs/CIPHER_LFM3_ENGINE_HANDOFF_2026-10-28.md`.
3. **Cold start variance / degraded E: volume.** The model remains on E: per storage policy;
   worst observed recovery was 82.5 s under contention. A future healthy runtime copy or native
   engine support would reduce this.
4. **Qwen fallback is not co-resident.** It is one configuration switch + restart away; starting
   it while LFM3 is running would require a resource decision.

## 9. Evidence

- `artifacts/lfm3-production-certification.json` — final ACCEPT record with gate, tasks,
  extended checks, metrics.
- `artifacts/resident-qualification-lfm3-1.7b-gpu-final2.json`, `...-cpu.json` — prior isolated
  comparison evidence.
- `scripts/lfm3-production-certification.mjs`
- `src/engine/llama-*.mjs`, `src/engine/provider.mjs`
- `docs/CIPHER_RESIDENT_COMPARISON_2026-10-27.md`

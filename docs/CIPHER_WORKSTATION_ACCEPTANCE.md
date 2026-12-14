# Cipher Workstation — Acceptance

**Status:** contract (V0 build follows) · **Owner:** `E:\pc-manager`
**Companion:** `docs/CIPHER_WORKSTATION_ARCHITECTURE.md`

V0 is accepted only when every interface below has a **verified** implementation and the two
acceptance missions pass with evidence. Tokens are emitted only on measured proof — no claim
without a receipt.

---

## 1. V0 interface checklist (12)

| # | Interface | Capability names | Evidence required |
|---|---|---|---|
| 1 | workstation snapshot | `workstation_snapshot` | fixed-shape object; UNAVAILABLE fields explicitly marked |
| 2 | capability discovery | `workstation_capabilities` | live records (§ Capability Registry shape) |
| 3 | filesystem read/write (governed) | `fs.read`, `fs.write` | round-trip + containment (PATH_ESCAPE) |
| 4 | terminal execution (Windows + WSL) | `terminal.execute` | real `echo`/`uname` in both, argv-vector, bounded |
| 5 | Git status/diff/commit | `git.status/diff/log/commit` | real repo HEAD/branch/status |
| 6 | build execution | `build.execute` | one real build (e.g. `cargo build -p covert-daemon` or an npm project) |
| 7 | test execution | `test.execute` | one real test run with parsed pass/fail |
| 8 | process inspection | `process.inspect` | real process list |
| 9 | ADB/device discovery | `adb_devices` (existing) | device listed (tablet if attached) |
| 10 | Covert Engine/runtime inspection | `engine.inspect` | `/v1/system` truthfully reflected |
| 11 | Authority/Admission projection | `authority_state` | grants/denials/pending projected |
| 12 | verification / result receipt | `mission_receipt` | receipt written to evidence ledger |

---

## 2. First acceptance mission — harmless real repo task (no mutation)

Inspect a real repo → report `HEAD`, `status`, branch → identify build system →
invoke build → invoke focused tests → observe → **produce an evidence receipt**
(**no source mutation required**).

Candidate target: `E:\covert-engine` (branch `r0-android-jni`, HEAD `3020b7f`) — build via
`cargo build -p covert-daemon`; tests via `cargo test -p covert-daemon`.

Pass criteria: a Mission Receipt with the real HEAD, build exit code, test summary, and
timestamps; Cipher makes no file change.

---

## 3. Authority-gated benign mutation proof

In a **disposable fixture** (a scratch project under `E:\CipherHome\sandbox`):

1. Cipher requests permission (class-1 grant / explicit approval).
2. Cipher modifies **one controlled file**.
3. Cipher builds/tests.
4. Cipher verifies the diff (`git.diff` / hash).
5. Cipher rolls back (restore the one file).
6. Cipher **proves clean state** (diff empty, hash restored to original).

Pass criteria: the full request→modify→build/test→verify→rollback→clean sequence is recorded
in one Mission Receipt, and the pre/post hashes match. A denied attempt (no approval) must
fail with `AUTHORITY_REQUIRED` and change nothing.

---

## 4. Non-regression

- **S2 suites stay green:** `auth-test.mjs` 12/12, `mem-test.mjs` 25/25, `spin5.mjs` 14/14,
  `ui-test.mjs` 13/13.
- The extended `invoke()` envelope must not break existing callers or the UI unwrap path.

---

## 5. Tokens (emitted only on proof)

| Token | Granted when |
|---|---|
| `CIPHER_WORKSTATION_CONTRACT_LOCKED` | these architecture/contract docs are complete and internally consistent |
| `CIPHER_WORKSTATION_V0_VERIFIED` | all 12 interfaces verified + non-regression green |
| `CIPHER_WORKSTATION_FIRST_MISSION_VERIFIED` | harmless-mission receipt + benign-mutation proof both recorded |

---

## 6. After acceptance

Immediately return to **Covert Engine governed-chat / B5**, then **Cipher S3 brain**, then
connect the brain to the **already-built Workstation**, then the **first complete governed
engineering mission**, then **Eyes / Ears / Voice**.

The workstation is only accepted as "the thing Cipher drives" once the brain can drive it —
so the brain (S3) close on the heels of V0.

---

## 7. V0 result (measured 2026-10-20)

**Interfaces (12):** all verified (see `CIPHER_CAPABILITY_REGISTRY.md` §2b).

| # | Interface | Result |
|---|---|---|
| 1 | `workstation_snapshot` | PASS — 5/5 sections, GPU AVAILABLE, per-section availability |
| 2 | `workstation_capabilities` | PASS — 76 live records |
| 3 | `fs_read`/`fs_write`/`fs_hash` | PASS — round-trip + PATH_ESCAPE rejection |
| 4 | `terminal_execute`/`terminal_environments` | PASS — Windows (`cmd`/`powershell`) **and** WSL (`uname -s`→Linux) |
| 5 | `git_status`/`git_diff`/`git_log`/`git_commit` | PASS — real HEAD/branch; deterministic untracked count |
| 6 | `build_execute` | PASS — `cargo build -p covert-engine` exit 0 |
| 7 | `test_execute` | PASS — 15 passed / 0 failed |
| 8 | `process_inspect` | PASS — real process list (PowerShell CIM) |
| 9 | `adb_devices` (existing) | PASS — reuse, no duplicate path |
| 10 | `engine_inspect` | PASS — Covert read client; truthful when engine offline |
| 11 | `authority_state` | PASS — grants/denials projected |
| 12 | `mission_receipt` | PASS — receipt written to evidence ledger |

**Mission §2 (harmless real repo):** PASS on `E:\covert-engine-s1-verify` (`5faa33a`,
`post-s1-runtime`) — the certified/clean checkout, chosen over the acceptance doc's
`E:\covert-engine` candidate because that lane is dirty with a *competing* uncommitted
implementation (reusing it would have violated the no-duplicate-execution rule). Receipt
`c8318a6f-f310-4e96-bb28-febe4e9722b9`; HEAD unchanged; source untouched.

**Mission §3 (benign mutation + rollback):** PASS in a disposable
`E:\CipherHome\sandbox\v0-mutation-*` fixture (git-init'd, disposed after). Governed class-1
write → hash changed → `git restore` → hash **byte-identical** to original → `dirty:false`.
Receipt `cec3bcfc-505e-4c20-9868-4e115ec0d998`. A no-approval write still returns
`AUTHORITY_REQUIRED` and changes nothing (covered by auth 12/12).

**§4 Non-regression:** auth 12/12 · mem 25/25 · spin5 14/14 · ui 13/13 — all PASS.

**Boundaries preserved:** inference (`Cipher → Covert Engine → backend`) and effects
(`request → Authority → Admission → adapter → Verification → receipt`) remain non-overlapping.
Authority/Admission separation intact. Credentials referenced, never embedded.

**Honest gaps carried forward (not V0 blockers):** `gradle`/`ffmpeg`/`docker`/MSVC `cl`
unavailable; `nvidia-smi` NVML init failure (WMI fallback truthful); ADB `pm list packages`
needs `--user 0`; Qwen GGUF path unconfirmed; Eyes/Ears not built (post-S3).

---

## 8. S3 result — Governed Resident Integration (measured 2026-10-21)

Cipher's brain is now the **certified Covert Engine**. The whole chain was exercised live:

```
Cipher router (free-form, deterministic intents bypassed)
  -> engine.chat()            src/engine/covert-client.mjs
  -> POST 127.0.0.1:8788/v1/chat   (bearer install token)
  -> EngineHost::Chat
  -> Engine::run_conversation_turn
  -> canonical backend / model   (LFM2.5-1.2B-Instruct-Q8_0.gguf, CPU, CANONICAL)
```

**Certified identity gate** (`src/engine/certified-gate.mjs`) — the gate refuses a runtime
that is merely *reachable*. It pins the certified build id **and** re-hashes the live
listener's process image:

| Field | Value |
|---|---|
| certified artifact | `E:\covert-engine-first-inference\certified\covert-engine-afc9898d86ce.exe` |
| binary sha256 | `afc9898d86ce45ba05c7666b4d24b4bd0ab50edc73752c330da3a361a2634caf` (matches certified record) |
| `engine.build_id` | `ea8080b575aafeb110bd99badad12a51147cdaac` (matches certified record) |
| certification token | `COVERT_ENGINE_POST_B5_RUNTIME_FOUNDATION_FROZEN` |

Refusal vocabulary (never a silent degradation): `NO_TOKEN` · `UNAUTHORIZED` ·
`ENGINE_UNREACHABLE` · `BUILD_ID_MISMATCH` · `BINARY_HASH_MISMATCH` · `LISTENER_UNRESOLVED`.

**Mission (harmless, read-only)** — `scripts/s3-mission.mjs`, receipt
`621c6981-5f1f-42e7-b9b1-fb9a189ecef8`. A free-form operator request was answered by the
certified engine, and the answer was cross-checked against the engine's **own Flight Recorder
run store** (`ADMISSION_REQUEST → ADMISSION_ACCEPT → INFERENCE_START → FIRST_TOKEN →
INFERENCE_COMPLETE`, run status `COMPLETE`) — a `run_id` in a response body is a claim; the
run store is the record. 13/13 mission checks VERIFIED.

**Boundary proof — inference is not execution authority.** The inference path created **no**
Authority grant and **no** allowed decision; and a class-1 effect attempted *after* the model
answered was still refused with `AUTHORITY_REQUIRED`, changing nothing on disk. Inference and
effects remain separate paths.

**Batteries**

| Battery | Script | Result |
|---|---|---|
| client contract / failure paths | `scripts/s3-client-test.mjs` | 21/21 |
| certified identity gate | `scripts/s3-gate-test.mjs` | 5/5 |
| non-regression (authority, memory, router, server/UI) | `scripts/s3-regression.mjs` | 72/72 |
| S3 mission | `scripts/s3-mission.mjs` | 13/13 VERIFIED |

**Note on the S2 suites:** the original `auth-test` / `mem-test` / `spin5` / `ui-test` files are
**not present in this checkout** (searched; absent). `scripts/s3-regression.mjs` therefore
re-asserts the invariants those suites guarded, against the same surfaces, in one run. It is a
**replacement**, not the original suites re-run — the original counts (auth 12/12 · mem 25/25 ·
spin5 14/14 · ui 13/13) are carried forward from the 2026-10-20 V0 measurement and are **not**
re-verified by this battery.

**Token**

| Token | Status |
|---|---|
| `CIPHER_S3_GOVERNED_RESIDENT_INFERENCE_VERIFIED` | **EARNED** 2026-10-21 — certified engine answered a real free-form request through the governed path, flight-recorder cross-checked, and the inference→authority boundary proven by refusal. |

**Carried-forward gaps (honest):** state persistence is disabled on the certified runtime
(`state.enabled=false`, `COLD_PATH`, `SKIPPED_DISABLED`) — the governed surface is used in its
non-stateful mode only. The engine is CPU-canonical (GTX 1060 is not used by this runtime).
The brain model is the 1.2B LFM2.5 artifact, not the 2.6B one. Eyes/Ears still unbuilt.

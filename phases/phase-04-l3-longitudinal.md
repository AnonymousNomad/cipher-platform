# Phase 4 — L3 longitudinal mission evidence

> Execution subtask of CIPHER_MASTER_GOAL_20261208.md / phase-04-harness-sync.md work item 8.
> Product root: E:/pc-manager. Planning root: E:/cipher-platform. No DEEP RESIDENT work.

**Goal:** real harness missions append deterministic, durable, tamper-evident longitudinal observations without changing role eligibility or claiming semantic correctness.

**Global constraints:**
- Extend existing code; no new dependency and no engine/model/network execution.
- No gradient training, weight edits, Covert Coder changes, or access to the separate Cipher program weights repository/session.
- Credentials by name only; never read, print, log, hash or store a credential value.
- Do not modify run evidence or mission receipt schemas/hashes. Add a separate optional result field only when an observer is bound.
- Observation completion is NOT semantic correctness: include semantic_correctness='NOT_EVALUATED' and eligibility_effect='NONE'.
- Preserve real failures/refusals. L3 append failure is reported and never silently converted into mission success or hidden.
- No product commit: the implementer leaves a focused uncommitted diff for controller review. Do not touch existing untracked D108/D109 artifacts.
- Run focused tests with node --test --test-reporter=spec from E:/pc-manager and show actual counts.

### Task 1: L3 store, scorer and production mission bindings

**Files:**
- Create: src/harness/longitudinal.mjs
- Create: tests/longitudinal.test.mjs
- Modify: src/harness/index.mjs (export only)
- Modify: src/harness/service.mjs (one optional post-outcome hook)
- Modify: src/harness/local-routes.mjs (production observer binding)
- Modify: src/cloud/routes.mjs (same observer family; hosted identity remains explicitly unbound)

**Required interfaces:**
- export const LONGITUDINAL_SCHEMA = 'cipher-longitudinal-observation/1'
- export function scoreMissionObservation({ run, mission, identity = null }) returns deterministic outcome fields with state based on actual mission/run/call outcomes, run_evidence_sha256, code_sha256, and scorer identity/config digest.
- export function createLongitudinalStore({ file, identity = null, processId = process.pid, isProcessAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } } }) returns { file, append, read, verify, close }.
- append({ run, mission, model, requestedModel, provider }) returns { ok: true, observation, duplicate } or { ok: false, error }.
- read() returns records without hiding malformed JSON; verify() returns { ok: true, count } or { ok: false, error, index }.
- close() releases only the caller's writer lock.

**Store rules:**
1. One writer process per file. Use an adjacent exclusive writer lock with PID. Same-PID local/cloud stores may coexist. A live different PID fails LONGITUDINAL_STORE_WRITER_ACTIVE. A stale lock is reclaimed only after isProcessAlive(pid) is false. append re-checks writer ownership.
2. Records form a previous_observation_id chain. observation_id is SHA-256 of the canonical record without observation_id. verify recomputes every id and previous link. append refuses LONGITUDINAL_CHAIN_INVALID before writing.
3. run_id is idempotent. Replaying the same run/evidence returns duplicate=true and appends nothing. Same run_id with different run evidence returns LONGITUDINAL_RUN_CONFLICT.
4. Durable append uses synchronous file descriptor write and fsync. Preserve malformed/tampered records; never rewrite history.
5. Observation includes schema, observation_id, previous_observation_id, at, run_id, mission state/error, source='real-mission', outcome with deterministic call counts/class, requested/executing model ids, provider/execution/model_result, run_evidence_sha256, code_sha256, identity, scorer, semantic_correctness='NOT_EVALUATED', eligibility_effect='NONE'. Do not copy raw tool arguments or credential-shaped content.
6. Identity binder receives { run, mission, model, requestedModel, provider }. A measured local dossier may provide artifact_profile_id, env_key, dossier_revision_id and artifact_sha256. Absence/refusal stays explicit with nulls and reason; it never becomes a fake identity. Hosted execution records CLOUD_IDENTITY_UNBOUND.

**Service rules:**
- createHarnessService accepts optional longitudinal store.
- After the existing mission receipt is written and before return, call append once for every produced run, including failed/refused runs. Do not call for early validation refusals with no run.
- Do not alter run or mission receipt hashes. Add result.longitudinal only when an observer is bound. Include append errors there and in honesty; mission state itself is not rewritten to hide telemetry failure.
- If no observer is bound, behaviour and return shape remain exactly as before.

**Binding rules:**
- Local and cloud production bind the same file: CIPHER_HOME/state/longitudinal/observations.jsonl.
- Local identity uses readDossier and preserves MEASURED revision identity when available, otherwise explicit NOT_MEASURED/REFUSED details.
- Cloud hosted identity remains CLOUD_IDENTITY_UNBOUND; do not invent artifact/env ids.

**Tests required, RED first:**
1. Pure scoring separates complete from failed/refused and always keeps semantic correctness NOT_EVALUATED / eligibility NONE.
2. Two appended records chain and verify; ids and previous links are exact.
3. Same-run replay is idempotent; conflicting same-run evidence is refused.
4. Editing a prior link or record is detected and later append refuses.
5. A live other writer is refused; stale writer recovery works; same-PID second store works.
6. Identity binder preserves a measured dossier revision and an explicit unbound/refused state.
7. Service integration appends once after successful and failed missions, keeps receipt evidence hashes unchanged, returns observation metadata, and leaves unbound-service return shape unchanged.
8. Append failure is returned explicitly and is not hidden.
9. Local/cloud binding uses the expected shared path without executing a model.

**Implementation order:**
1. Write tests/longitudinal.test.mjs and any focused service integration assertions. Run and capture intended failures.
2. Implement the minimum module/export/hook/bindings to pass.
3. Run node --test tests/longitudinal.test.mjs tests/harness-local-mission-route.test.mjs tests/cloud-real-mission.test.mjs tests/dossier-read-path.test.mjs tests/dossier-qualification.test.mjs.
4. Run related harness contracts: node --test tests/kernel-mission-resume.test.mjs tests/mission-resume.test.mjs tests/dossier-permission-route.test.mjs.
5. Report exact RED/GREEN commands, counts, changed files and any limits. No commit.

**Report contract:** write E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/task-1-report.md containing implementation summary, exact test commands and outputs, changed files, self-review and remaining limitations. Return only status, one-line test summary and concerns.

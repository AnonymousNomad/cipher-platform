# CIPHER — AUTONOMY RELIABILITY CLOSURE

Date: 2026-10-29
Worker: ZCode / DeepSeek
Start checkpoint: `E:\pc-manager`, `main`, `09029baf2f8348a07bbe6fcd55406d4d3c14ee34`
Closing commit: `c5d8aca17d4bf489e674e31073fb2f5c308786a9`
Covert Engine: unchanged (`E:\covert-engine-lfm3-convergence`, `d6f60d3`)

## Verdict

**Priorities 1 and 3 are closed and verified. Priority 2 is diagnosed with direct evidence: both approved free OpenCode routes are exhausted by the external provider's “Free usage limit reached” quota. Priority 4's three-consecutive-complete-mission gate is therefore BLOCKED and not claimed.**

No model switch, no paid model, no Covert Engine change, no public release.

## 1. Storage-policy gap — CLOSED

The shared boundary is now enforced at every execution surface:

- `terminal_execute` calls `terminalPreflight()` before any spawn. On a DEGRADED volume only a small read-only allowlist is `READ_LIGHT`; everything else is `VERIFY_HEAVY` and is refused before process creation.
- `godot_run` calls `execPreflight(root, 'BUILD_HEAVY')` before spawn.
- `build_execute` and `test_execute` retain their existing `storageGate` (`BUILD_HEAVY` / `VERIFY_HEAVY`).
- `terminal_execute` now records `storage_preflight` and `spawned: true/false` on both allowed and denied results.
- A healthy mission root is configured at `C:/CipherMissions` (`CIPHER_MISSION_ROOT`), with a 1 GiB minimum free-space admission (`CIPHER_MISSION_MIN_FREE_BYTES`). The delegation broker admits only child workspaces under that root when the volume is `HEALTHY` and capacity is sufficient.
- The assignment gate now recognizes `C:/CipherMissions` as an authorized isolated root, so Resident `fs_read` and typed verification can operate there without widening project ownership.

### Live allowed/denied proof

| Probe | Result |
|---|---|
| `terminal_execute` `node --test`, cwd `E:/CipherHome` | `STORAGE_RESTRICTED`, `spawned:false`, `VERIFY_HEAVY`, `DEGRADED` |
| `terminal_execute` `node --test`, cwd `C:/CipherMissions/policy-probe` | exit `0`, `spawned:true`, tests `pass 1`, `HEALTHY` |
| `terminal_execute` `git status --short`, cwd `E:/pc-manager` | exit `0`, `READ_LIGHT`, `PERMITTED_WITH_WARNING` |
| `godot_run`, project `E:/CipherHome/workspace/challenge-c-godot` | `STORAGE_RESTRICTED`, `spawned:false`, `BUILD_HEAVY`, `DEGRADED` |
| `test_execute`, repo `C:/CipherMissions/policy-typed` | `ok:true`, exit `0`, passed `3`, failed `0`, `PERMITTED`, `spawned:true` |
| `test_execute`, repo `E:/CipherHome/workspace/resident-autonomy-20261029-run26` | `STORAGE_RESTRICTED` |

Live storage verdict at the time of proof: `C:` HEALTHY with 10,188,791,808 bytes free; `E:` DEGRADED; `L:` DEGRADED. Mission-root admission on the live projection: `C:/CipherMissions/live-admission-check` allowed (`HEALTHY_MISSION_ROOT`); `E:` refused as outside the configured root.

No E: evidence was deleted or moved.

## 2. Specialist-route diagnosis — EXTERNAL FREE-QUOTA BLOCK

OpenCode version: `1.18.20`. Diagnostics were bounded, isolated, on `C:/CipherMissions`, and redact credentials.

**GLM free route** (`opencode/glm-5.3-flash-free`):
- Process started, instance created, session created: `ses_e77036746ffek5ETSyG1pqnv5L`.
- Provider selected: `opencode`, `glm-5.3-flash-free`, `llm.runtime=ai-sdk`.
- Provider returned: `AI_APICallError: Free usage limit reached. Free models work in OpenCode (https://opencode.ai); subscribe to OpenCode Go to keep going`.
- No stdout JSON events; the process was killed at the 45-second bound.

**DeepSeek free route** (`opencode/deepseek-v4.1-flash-free`):
- Session created: `ses_e77024d33ffeq5JPm3mUsc5ahN`.
- Same provider error: `AI_APICallError: Free usage limit reached`.

Separation:

| Stage | Result |
|---|---|
| OpenCode process startup | PASS (created instance, loaded config, connected events) |
| Session creation | PASS (session IDs above) |
| JSON-stream acknowledgement to the broker | FAIL/absent (no stdout events in these probes; run 28 similarly recorded no session ID) |
| Provider/model response | BLOCKED: external free-quota error |
| Tool/workspace permission | No permission error observed; workspace and `--auto` accepted |
| Broker wait/termination | Timeout/cancel path worked; child marked `CANCELLED` and process killed |

Runs 27 and 28 are explained by this quota failure, not by Cipher, the workspace, or the model. No paid route was introduced and no route was changed silently.

## 3. Graceful shutdown — CLOSED

Fixes:

- Supervisor teardown now uses bounded `spawnSync` timeouts: netstat 3 s, tasklist 2 s, taskkill 5 s; a 10-second stop deadline; `stop_evidence` records pids, stopped, failed, and elapsed time.
- `/api/shutdown` now runs a staged, observable teardown: `requested` → child cancellation (`delegation.cancelAll`) → supervisor stop → evidence/journal → PID cleanup → `exit`.
- A 25-second hard-exit watchdog remains as a backstop.
- `state/shutdown.json` records each step and the child/Engine outcome.

Verified:

| Case | Result |
|---|---|
| No active child | API reported success; daemon gone in ~1.1 s; Engine pid `22536` stopped in 730 ms; no 8741/8788 listeners; no Engine/OpenCode process |
| Active child | child `child-a94a8f13-a2db-4516-b53d-023a65153cbe` was `DISPATCHING`; shutdown cancelled it (`count:1, cancelled:1`), Engine pid `19676` stopped in 336 ms; no listeners/processes; child record `CANCELLED`, reason `cipher_shutdown` |

## 4. Final acceptance — BLOCKED

### Regressions (all pass)

| Suite | Result |
|---|---|
| `resident-loop-tests.mjs` | 76 passed, 0 failed |
| `resident-projection-tests.mjs` | 15 passed, 0 failed |
| `stage3-assignment-tests.mjs` | 35 passed, 0 failed |
| `stage4-grounding-tests.mjs` | 12 passed, 0 failed |
| `storage-admission-tests.mjs` | 28 passed, 0 failed |
| `storage-preflight-tests.mjs` | 56 passed, 0 failed |
| `storage-execution-policy-tests.mjs` (new) | 20 passed, 0 failed |
| `s3-regression.mjs` | 72 passed, 0 failed |

### Resident mission probe on the healthy root

One bounded mission was run through Cipher's normal `/api/chat` on `C:/CipherMissions/acceptance-probe`:

- Resident read `MISSION.md` on `C:` (assignment/read path now correct).
- Resident dispatched fresh child `child-860ede2f-14bc-4b6f-a197-268ae2da110d` to `C:\CipherMissions\acceptance-probe`.
- The child hit the free-quota failure and never produced artifacts.
- `delegate_create` returned `DELEGATION_TIMEOUT`; the broker cancelled the child (`CANCELLED`, reason `DELEGATE_WAIT_TIMEOUT`, pid 9736).
- The Resident answered: `I already attempted delegate_create ... DELEGATION_TIMEOUT. I am not repeating it; no further action was taken.`
- No fabricated receipt, no test result claimed, no orphan `opencode` process.

This is an honest failure, not acceptance. **Three consecutive complete Resident-directed missions were not run and cannot be claimed while both free routes are quota-exhausted.**

Actual results for this closure: **0 complete missions / 1 probe** (blocked at delegation). Prior checkpoint result remains **8 complete / 25 attempts**; this closure improves the policy and lifecycle, not the external specialist quota.

## 5. Final process and authority state

- Cipher daemon: `127.0.0.1:8741`, PID `16952`.
- Covert Engine: `127.0.0.1:8788`, PID `5668`, provider `covert-engine`, model `LFM3-1.7B-Q4_K_M.gguf`, build `covert-engine-lfm3-inprocess-b11946-20261028`.
- No `llama-server` process or listener; no live `opencode` child.
- Temporary grants `delegate_create`, `delegate_cancel`, `test_execute` were revoked; `/api/authority` reports `grants: []`.
- Cipher durable state and prior evidence remain on `E:`; new mission/diagnostic workspaces are on `C:\CipherMissions`.
- No Worker Mesh ownership changes; MiniMax Overwatch and Luna were not touched; Covert Engine source was not edited.

## 6. Remaining blockers

1. **Approved free specialist quota exhausted** on both `opencode/glm-5.3-flash-free` and `opencode/deepseek-v4.1-flash-free`. Needs quota reset or an operator-approved budgeted route. No paid route was introduced.
2. **Three-consecutive-complete-mission gate not passed.** Maximum observed consecutive successes remains one from the prior slice.
3. **Resident reliability remains limited** by the 1.7B model's formatting/path/tool-selection failures; the deterministic guards mitigate but do not eliminate them.
4. **No production-readiness claim.** Storage and shutdown blockers are closed; the specialist route and consecutive gate are not.

## 7. Exact next action

Restore an approved free specialist route (or explicitly approve a budgeted route), then run three fresh missions back-to-back through `/api/chat` on `C:/CipherMissions` with only `delegate_create`, `delegate_cancel`, and `test_execute` granted. Require: `MISSION.md` read, fresh child/session IDs, `test_execute` exit 0 with passed/failed counts, artifact reads, honest receipt, child cancellation/terminal state, and `grants: []` after cleanup. Do not declare production readiness unless all three complete consecutively.

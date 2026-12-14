# CIPHER → COVERT CODER — ARCHITECTURE MAP AND FIRST INTEGRATION SLICE

Date: 2026-10-29
Cipher: `E:\pc-manager`, code checkpoint `38909bc1090f97aa1751eed13a7386fdb9891fa5`
Covert Coder worktree: `E:\covert-nightshift-integration`, branch `nightshift/production-convergence-20260926`, HEAD `7f79be9f09afa43283d3548b3b2fd0c98a6dbca7`
Covert repository store: `E:\aide-sovereign-workbench` (bare store; canonical head `b79d2480` on `resident/marathon-h1`)

## Verdict

**One qualified service boundary is now integrated: Covert Veritas evidence adjudication.** Cipher’s governed `test_execute` and `build_execute` results carry a read-only `covert_veritas` verdict imported from Covert’s canonical `harness/veritas.mjs`. It does not grant authority, execute a command, migrate memory, or change Cipher’s Resident/UI/identity.

Full Cipher→Covert Resident convergence is **not** claimed. Covert’s Resident/chat-context/memory surfaces are still marked experimental; its Authority and capability services overlap working Cipher controls and were not replaced in this slice.

## 1. Actual paths

### Cipher current request path

```
src/ui/*
  → src/server.mjs (/api/chat)
  → src/router.mjs
  → src/resident.mjs (projection -> model -> tool parser -> loop)
  → src/resident-projection.mjs / workstation/v0/awareness.mjs
  → src/engine/provider.mjs → certified Covert LFM3 Engine :8788
  → src/workstation/index.mjs invoke()
       assignment gate → src/authority.mjs → Resource Admission
       → capability adapter → receipt/evidence
```

Cipher-owned services: UI, Resident loop, projection/context, Authority grants, Resource Admission, capability registry, memory/session, evidence, delegation broker, supervisor/recovery.

### Covert Coder path

```
browser/src → scripts/facade.mjs :4777 → node/src/server.ts :4778
  → node/src/routes/*.ts → node/src/services/*
  → harness/{scaffold,memory-spine,helix,veritas,orchestrator}
```

Covert-owned services: headless façade/typed backend, workspace/git/terminal/LSP/DAP/tasks, execution authority, resource admission, chat context, agent loop, Memory Spine/Helix, Veritas, workflow/artifacts, model runtime, recovery/checkpoints.

## 2. Component map and actual gaps

| Capability | Cipher actual | Covert actual | Gap / maturity | Decision this slice |
|---|---|---|---|---|
| UI / API | `src/ui`, `src/server.mjs` | `browser/src`, `scripts/facade.mjs`, `node/src/server.ts` | Two complete products; no shared UI contract | Preserve Cipher UI/API; no merge |
| Resident loop | `src/resident.mjs` | `node/src/services/agent-loop.mjs`, `routes/resident.ts` | Independent loops; Covert route is OBSERVE/EXPLAIN/REQUEST and explicitly non-mutating | No switch |
| Context | Cipher projection (`resident-projection`, awareness) | `node/src/services/chat-context.ts` (scaffold, workspace context, memory recall, drift) | Duplicated assembly; Covert memory/context still experimental | No switch |
| Memory / Helix | `src/memory.mjs`, Cipher session/store | `harness/memory-spine.mjs`, `helix-*.mjs`, `routes/memory.ts` | Duplicated; Covert status Experimental; migration would risk user memory | No migration |
| Authority | `src/authority.mjs` | `node/src/services/execution-authority.mjs`, `routes/authority.ts` | Two working authority systems; replacing one would create a second-authority window | Preserve Cipher; no second authority |
| Resource Admission | Cipher admission | `node/src/services/resource-admission.ts` | Duplicated; both enforce local limits | Preserve Cipher |
| Capability registry | `src/workstation/index.mjs` | `node/src/routes/*` + façade map | Different route/capability models | No merge |
| Worker/session orchestration | `src/delegation/broker.mjs` | Covert agent/worker-handoff routes | Independent; external free-route quota remains a blocker | No switch |
| Verification | Cipher receipts/grounding; no independent Veritas gate | `harness/veritas.mjs`, `harness/checks.mjs`, `run-veritas.mjs` | **Absent in Cipher; canonical Covert tooling is tested and pure** | **Integrated read-only** |
| Runtime / model | Certified LFM3 Engine :8788; Qwen4B candidate :8799 | Covert model runtime/model manager | Different lifecycles; certified Cipher runtime must remain | Preserve LFM3 |
| Recovery / checkpoint | Cipher supervisor/graceful shutdown | Covert checkpoints/agent recovery | Duplicated | No switch |

## 3. Integration boundary

`src/covert/veritas-bridge.mjs`:

- loads only `harness/veritas.mjs` from a configured canonical Covert root
  (`COVERT_CODER_ROOT`, default `E:/covert-nightshift-integration`);
- calls the pure `evaluateExecution` function;
- attaches an advisory `covert_veritas` object to `test_execute` and
  `build_execute` results inside Cipher’s existing `invoke()` envelope;
- returns `available:false` with an explicit reason if the Covert tree or
  contract is absent;
- sets `advisory:true` and `grants_authority:false` on every verdict;
- never changes `result.ok`, never executes a command, never writes Covert,
  never creates a grant, and never replaces Authority/Admission.

Rollback: remove the two-line import/call in `src/workstation/index.mjs` and
delete `src/covert/veritas-bridge.mjs`; Cipher returns to its prior envelope.
No memory or state migration occurred.

## 4. Acceptance proof

| Proof | Result |
|---|---|
| Covert canonical test | `node harness/test-veritas.mjs` → `veritas test passed` |
| Cipher bridge unit tests | `node scripts/covert-veritas-bridge-tests.mjs` → 7 passed, 0 failed |
| Passing tool evidence | `test_execute` on `C:/CipherMissions/policy-typed` → exit 0, 3 passed; `covert_veritas.status=verified`, threshold 0.9, `grants_authority=false` |
| Failing evidence | synthetic failing test result → `abstain-needs-evidence`, `failed_checks=['tests']`; no pass claim |
| Missing Covert tree | `available:false`, `COVERT_VERITAS_UNAVAILABLE`; result remains honest |
| Non-verification tool | `fs_read` result unchanged; no spurious Veritas field |
| Cipher regressions | Resident loop 78/78; storage preflight 56/56; S3 regression 72/72 |
| Normal Cipher UI/API path | `/api/chat` → LFM3 → `test_execute {repo:"C:/CipherMissions/policy-typed"}` → exit 0, 3 passed, reply cites `covert_veritas.status=verified` |
| Tool-schema repair | nested `{args:{...}}` flattened and re-sanitized; terminal-shaped `cwd/argv` adapted to `repo` only when an absolute path is present; Authority/Assignment unchanged |

## 5. Why further slices were not taken

- Covert **Resident/context/memory** is documented as experimental; replacing Cipher’s working Resident/context would risk the UI, identity, and user memory without a qualified parity proof.
- Covert **Authority** and **Resource Admission** are working but overlapping. A partial swap would create a window with two authority sources, which the directive forbids. It requires a planned migration with one source of truth and rollback, not a boundary adapter.
- Covert **runtime/model access** overlaps the certified LFM3 Engine; the Qwen candidate is not qualified for production (13/22 vs LFM3 15/22, slower).
- Covert **worker orchestration** depends on external specialist availability; free routes remain quota-blocked.

## 6. Remaining convergence work

1. Prove Covert context/memory parity against Cipher’s projection and migrate one read path with provenance.
2. Design a single-authority migration plan for Covert Execution Authority vs Cipher Authority; do not run both.
3. Compare Covert and Cipher capability registries route-by-route; port only qualified typed contracts.
4. Qualify a production Resident/runtime before replacing LFM3.
5. Add a façade-level health/contract probe so Cipher can verify Covert version and contract compatibility at startup.

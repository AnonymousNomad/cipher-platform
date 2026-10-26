# CIPHER STORAGE ADMISSION EXECUTION PREFLIGHT — EVIDENCE

Date: 2026-10-26
Start SHA: `f03ac86108012b049713056a23b3596a163ad3b2`
Frozen prior: commissioning bf97e50, Qwen35 4038553/352f8ef, doctrine untracked

---

## 1. Implementation

`execPreflight(execPath, workloadClass, { approval, projection })` in
`src/workstation/v0/storage.mjs` — the **shared boundary** consumed by both
`build_execute` and `test_execute` before any spawn:

```
execution request (repo/cwd)
→ execPreflight(repo, workload_class, { approval })
    → path.resolve(execPath) — normalized, no spoof
    → drive letter extraction (regex ^[A-Za-z]:)
    → volume projection lookup (cipher-storage-health/1)
    → physical disk backing identity
    → classification (HEALTHY/DEGRADED/UNKNOWN, stale-aware)
    → storageAdmission(classification, workloadClass, { approval })
→ allowed ?
    true  → build/test proceeds → exec(spec.file, args, { cwd: repo })
    false → return { ok:false, error:STORAGE_RESTRICTED, spawned:false,
                     storage_preflight: pre }  ← exec() never reached
```

## 2. No-spawn proof (live)

```json
{
  "error": "STORAGE_RESTRICTED",
  "spawned": false,
  "storage_preflight": {
    "verdict": "RESTRICTED",
    "classification": "DEGRADED",
    "spawned": false,
    "physical_disks": ["ST1000LX015-1U7172"]
  },
  "exit_code": undefined
}
```

`exit_code: undefined` proves `exec()` was never called. The `return` before
the `exec()` call in build()/test() is the structural guarantee: the spawn is
unreachable when the preflight refuses.

## 3. Focused tests (55/55, 15 requirements)

All 15 directive requirements proven. Key results:

| Requirement | Proof |
|---|---|
| 1 HEALTHY BUILD_HEAVY permits | allowed=true, PERMITTED |
| 2 degraded BUILD_HEAVY refuses | allowed=false, RESTRICTED, spawned=false |
| 3 degraded WRITE_HEAVY refuses | allowed=false, RESTRICTED |
| 4 degraded READ_LIGHT warns | allowed=true, PERMITTED_WITH_WARNING |
| 5 UNKNOWN gates | allowed=false, GATED_UNKNOWN; unresolvable path fails closed |
| 6 stale → GATED_UNKNOWN | 20-min-old evidence refused; not silently HEALTHY |
| 7 E:/L: same-disk aliases | both DEGRADED, same physical_disks |
| 8 cwd determines identity | path.resolve() normalizes; relative→cwd, absolute→as-is |
| 9 no spoof | E: cwd against healthy-C-only projection → gated (no cross-match) |
| 10 no spawn on denial | build() returns STORAGE_RESTRICTED, spawned=false, no target/ dir |
| 11 override preserves evidence | PERMITTED_WITH_WARNING, DEGRADED preserved, physical_disks present |
| 12 receipt exposes reason | all 8 evidence fields present on both verdicts |
| 13 unauthorized refusal intact | terminal_execute without approval → AUTHORITY_REQUIRED |
| 14 preflight doesn't replace Authority | assignment gate + Authority still fire independently |
| 15 no new entitlement | preflight restricts only; no new capabilities or grants |

The inert spawn witness: `build({ repo: <E:-fixture>, system: 'cargo' })`
returns `STORAGE_RESTRICTED` with `spawned: false` and no `target/` directory
proving no build output was created.

## 4. Live machine proof (read-only, no heavy build launched)

- `execPreflight('E:\...', 'BUILD_HEAVY')` → RESTRICTED (Seagate ST1000LX015, DEGRADED)
- `execPreflight('C:\...', 'BUILD_HEAVY')` → PERMITTED (Kingston SSD, HEALTHY)
- The C: preflight decision was proven SEPARATELY from execution (no heavy
  build launched while the Unreal installation is active on C:).

## 5. Regressions (exact totals)

| Suite | Result |
|---|---|
| storage-admission-tests | 28/28 |
| storage-preflight-tests | **55/55** (NEW) |
| stage3-assignment-tests | 35/35 |
| s3-regression | 72/72 |

## 6. Restart / recovery

Daemon recycled on new code: identity `97288b21` preserved, 1 instance,
storage preflight active after restart. Denied execution remains denied.

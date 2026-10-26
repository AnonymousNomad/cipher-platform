# CIPHER STORAGE-AWARENESS — EVIDENCE RECORD

Date: 2026-10-26
Worker: GLM / ZCode
Start SHA: `bf97e50bbe761c6f008dcf536fe6eb6f760bcaa2` (main)
Qwen35 candidate: frozen at `4038553` / `352f8ef` (untouched)
Operator doctrine: preserved untracked (never committed by this lane)

---

## 1. Implemented contract

`cipher-storage-health/1` + `storage_admission` — deterministic storage-truth
projection wired through the existing workstation architecture:

```
live probe (storage-health.ps1, read-only)
→ projectStorage (classifier: HEALTHY / DEGRADED / UNKNOWN)
→ volume→physical mapping (multi-volume inheritance)
→ storageAdmission (workload-class × classification → verdict)
→ Authority / existing gate chain (no parallel permission system)
→ Cipher projection (awareness contract + router intent)
→ evidence
```

No machine values are hard-coded: every classification derives from live
probe output (Win32_DiskDrive, Win32_LogicalDiskToPartition mapping,
Get-PhysicalDisk reliability counters, System event log, Get-Volume).

## 2. Files changed

| File | Change |
|---|---|
| `src/workstation/v0/ps/storage-health.ps1` | NEW — read-only PS probe: physical disks, logical volumes, volume→disk mapping, SMART/reliability counters, 7-day storage-event evidence, dirty states. Failures → probe_errors, never synthetic healthy. |
| `src/workstation/v0/storage.mjs` | NEW — classifier (classifyEvent, classifyDisk, projectStorage), deterministic admission (storageAdmission, admissionForLetter with injectable nowMs), live probe with cache. |
| `src/workstation/index.mjs` | + `storage_health` (c0), `storage_admission` (c0, deterministic evaluation) |
| `src/workstation/v0/awareness.mjs` | machine.storage block: per-disk + per-volume classification in the awareness contract |
| `src/router.mjs` | + `storage` intent (drives-safe-for-heavy-writes / degraded / restricted reasoning) |
| `src/main.mjs` | single-instance lock (liveness-checked, stale-reclaiming) — RECOVERY hardening after 4 concurrent overnight daemons were discovered |
| `scripts/storage-admission-tests.mjs` | NEW — 28 focused tests, synthetic fixtures only |
| `scripts/ubt-fixture.mjs` | NEW — UBT discovery fixture (prepared, not run; honest states) |

## 3. Live machine evidence (discovered by probe, not constants)

| Physical disk | Model | Classification | Evidence |
|---|---|---|---|
| Disk 0 | Seagate ST1000LX015-1U7172 | **DEGRADED** | uncorrected read errors: **5426**; HealthStatus=Warning |
| Disk 1 | Kingston RBUSNS8154P3128GJ | HEALTHY | clean counters, HealthStatus=Healthy |

| Volume | Physical disk | Classification |
|---|---|---|
| C: | Disk 1 (Kingston SSD) | HEALTHY |
| **E:** | **Disk 0 (Seagate)** | **DEGRADED** (inherited) |
| **L:** | **Disk 0 (same Seagate)** | **DEGRADED** (inherited) |

The E:/L: → same-Seagate mapping was **discovered live** through
Win32_LogicalDiskToPartition, not hard-coded. Storage event-log evidence
found: `event 7 disk: The device, \Device\Harddisk0\DR0, has a bad block.`
— attributed to disk 0 via device-path pattern.

## 4. Admission behavior (deterministic, verified)

| Storage | Workload | Verdict |
|---|---|---|
| HEALTHY | any | PERMITTED |
| DEGRADED | WRITE_HEAVY / VERIFY_HEAVY / BUILD_HEAVY | **RESTRICTED** (needs explicit operator approval) |
| DEGRADED | READ_LIGHT / WRITE_LIGHT | PERMITTED_WITH_WARNING |
| UNKNOWN (probe failure / stale / clock skew) | any | GATED_UNKNOWN (never silently HEALTHY) |

Operator approval override: `storageAdmission('DEGRADED','WRITE_HEAVY',{approval:true})` → PERMITTED_WITH_WARNING with the override recorded. Read-light is NOT a blanket denial.

Live examples:
- `E: WRITE_HEAVY → RESTRICTED` (Seagate degraded, 5426 uncorrected reads)
- `E: READ_LIGHT → PERMITTED_WITH_WARNING`
- `C: WRITE_HEAVY → PERMITTED` (Kingston healthy)

## 5. Tests

| Suite | Result |
|---|---|
| `scripts/storage-admission-tests.mjs` (NEW) | **28 passed, 0 failed** |
| `scripts/s3-regression.mjs` | **72 passed, 0 failed** |
| `scripts/stage3-assignment-tests.mjs` | **35 passed, 0 failed** |

Storage test coverage: healthy/degraded classification; SMART uncorrected
errors; multi-volume→single-disk mapping (E:+L: → disk 0); event attribution
(model, serial, Harddisk<index> device path); missing SMART → UNKNOWN;
stale + future-dated evidence → GATED_UNKNOWN; full admission matrix
(3 classifications × 5 workload classes); operator override; read-light not
blanket-denied; probe errors preserved; unprojected drives GATED_UNKNOWN.

## 6. Restart / recovery

Single-instance lock added (fixes 4-concurrent-daemon overnight incident):
- `wx`-flag lock file, liveness-checked (dead holder's lock reclaimed, live holder's respected)
- shutdown paths (graceful + exit handler) release the lock

Live proof: fresh start HTTP 200 → duplicate launcher refused ("daemon already
healthy") → instances stays 1 → storage awareness served after restart.

## 7. PIP diagnosis

Resolved. `py -3 -m pip --version` now returns instantly: **pip 26.1.2** on
`E:\Unsloth-Python-31314-runtime-lab\python.exe` (Python 3.13.14). The
earlier hang was transient system load (Defender + Epic extraction).
Inventory re-probe: `pip AVAILABLE v=pip 26.1`. No state was mutated —
read-only diagnosis.

## 8. UE observation only

`scripts/ubt-fixture.mjs` reports honestly: UE_5.6 at `L:\Program\UE_5.6`,
INSTALL_IN_PROGRESS (editor absent, Build.bat absent). No Epic/UE state was
mutated, no chkdsk/scans/stress tests were run, no broad recursive scans of
E:/L: performed. The overnight Unreal repair controller was not interfered with.

## 9. Qwen35 hold confirmation

Frozen candidate untouched: `4038553` / `352f8ef`. No Qwen35 files, models,
or state were read, probed, or modified this mission.

## 10. Bounded debt / UNKNOWN

1. Defender (MsMpEng) was the top CPU consumer during probes (1247 CPU-s) —
   real-time scanning amplifies probe latency under load. Workstation-load
   context, not a Cipher defect.
2. Toolchain endpoint takes 62s under load (30+ real version probes, some
   time out then retry). Bounded by probe timeouts; acceptable for a
   non-latency-critical awareness surface.
3. Get-StorageReliabilityCounter may require elevation on some hosts —
   returns null → UNKNOWN classification (correct fail-closed behavior,
   verified in tests).

## 11. Acceptance-gate result

| Gate | Met |
|---|---|
| machine truth → deterministic classification | ✓ (28 synthetic + live) |
| governed projection (awareness + router + registry) | ✓ |
| admission consequence (RESTRICTED / PERMITTED_WITH_WARNING / GATED_UNKNOWN) | ✓ |
| regression proof (3 suites, 135 total) | ✓ |
| evidence artifact (this file + fixtures evidence JSON) | ✓ |
| no UE/Epic/Overwatch/Qwen35 mutation | ✓ |
| worktree clean except preserved operator doctrine | ✓ (after commit) |

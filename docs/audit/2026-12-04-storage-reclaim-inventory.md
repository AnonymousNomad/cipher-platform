# Storage reclaim inventory - 2026-12-04

Status: MEASURED, read-only. No file was deleted, moved, renamed or written on E: or L:.
Every report produced by this investigation was written to C: (the healthy volume).

## 1. What the machine actually has

| Physical disk | Interface | Size | Volumes |
|---|---|---|---|
| ST1000LX015-1U7172 (Seagate) | IDE | 931.51 GB | E: 818.50 GB + L: 113.01 GB |
| KINGSTON RBUSNS8154P3128GJ (NVMe) | SCSI | 119.24 GB | C: 118.10 GB + SYSTEM 0.25 GB + Recovery 0.87 GB |

Total addressable storage is 1,049.61 GB (1.05 TB), not 1.5 TB.
E: and L: are two partitions of the SAME physical disk, proven by Win32_DiskDriveToDiskPartition
(PHYSICALDRIVE0 -> Disk #0 Partition #0 and #1) and by exact arithmetic (818.50 + 113.01 = 931.51).
Get-Disk returns only the Kingston; the Seagate is not exposed to the Storage Management API.

## 2. The disk that holds E: and L: is failing

Get-Volume reports Healthy for all three volumes, Get-PhysicalDisk reports Healthy for both disks,
and MSStorageDriver_FailurePredictStatus reports PredictFailure = False, Reason 0.
The raw SMART counters contradict all three.

| ID | Attribute | Normalised | Worst | Raw |
|---|---|---|---|---|
| 1 | Raw Read Error Rate | 50 | 39 | 3,426,769 |
| 5 | Reallocated Sectors Count | 75 | 75 | 15,896 |
| 187 | Reported Uncorrectable Errors | 1 | 1 | 45,830 |
| 197 | Current Pending Sector Count | 63 | 56 | 3,097 |
| 198 | Uncorrectable Sector Count | 63 | 56 | 3,097 |
| 199 | UDMA CRC Error Count | 200 | 200 | 63 |
| 184 | End-to-End Error | 58 | 58 | 42 |

Attribute 187 sits at the bottom of its normalised scale (1 of 100). Attributes 197 and 198 carry
3,097 sectors that are currently unreadable. Attribute 5 shows 15,896 sectors already remapped.
The drive's own failure threshold has not tripped, but the counters are not healthy.

### Bad-block event timeline (System log, disk Id 7, ten days)

| Date | Count |
|---|---|
| 2026-11-24 | 231 |
| 2026-11-25 | 147 |
| 2026-11-26 | 102 |
| 2026-11-27 | 197 |
| 2026-11-28 | 214 |
| 2026-11-30 | 208 |
| 2026-12-01 | 17 |
| 2026-12-02 | 26 |
| 2026-12-03 | 17 |
| 2026-12-04 | 68 |

Total 1,230 events in ten days, on every single day. Two Ntfs Id 98 events (2026-11-28, 2026-11-29)
and one Ntfs Id 55 event (2026-11-28) are also present. E:\found.000 exists, so CHKDSK has run on
this volume at some point and recovered files into it.

No new disk error was logged in the 30 minutes to 19:35 UTC, while a full metadata scan of E: was
running. The last error was at 18:50 UTC. The scan is therefore not hitting the damaged areas,
and the drive has been quiet since.

## 3. There is no second copy anywhere

C: has 10.11 GB free and cannot host a copy of 886 GB. L:\NomadicLabs-DR sits on the same failing
disk as the data it would protect. No removable or network volume is attached. The gap between
what exists and what a disaster-recovery copy would require is unresolved and needs an operator decision.

## 4. Shadow copies

| Volume | Used | Allocated | Maximum |
|---|---|---|---|
| C: | 0 bytes | 0 bytes | 3.00 GB |
| L: | 513 MB | 728 MB | 4.47 GB |
| E: | 1.26 GB | 1.74 GB | 10.0 GB |

E: shadow-copy usage grew from 589 MB to 1.26 GB during this session. E: free space fell from
30.33 GB to 28.88 GB over the same period, so shadow growth accounts for roughly half of that
decline. The remainder is not established. C: free space rose from 7.24 GB to 10.11 GB for reasons
that were not established either; C: shadow storage is 0 bytes, so shadow copies do not explain it.

## 5. Inventory coverage

Three bounded metadata passes (readdir plus lstat only, no file contents read) over E:, L: and C:.

| Volume | Used | Measured | Unaccounted | Dirs measured | Partial | Unmeasured | Error dirs |
|---|---|---|---|---|---|---|---|
| E: | 788.17 GB | 237.78 GB | 550.39 GB | 583 | 36 | 161 | 2 |
| L: | 98.32 GB | 41.00 GB | 57.32 GB | 25 | 3 | 0 | 1 |
| C: | 110.86 GB | 74.00 GB | 36.86 GB | 85 | 2 | 0 | 3 |

Six reparse points were skipped and never followed: E:\aide-sovern-workbench, E:\felon,
E:\shards_v6, E:\training_pipeline, C:\Documents and Settings,
C:\MiniMaxCode.rollback-3.0.74.57-20261025.

Two subtrees are excluded by standing rule and were never enumerated:
C:\Users\Grey_\OneDrive\Documents\MiniMax (which contains this session's own workspace) and
E:\models\north-mini-code. Their sizes are unknown and cannot be measured by this worker.

Sizes are logical file lengths, so hard-linked trees such as C:\Windows\WinSxS over-report real use.

## 6. Reclaim candidates

### Tier A - disposable on the evidence

| Path | Measured | Note |
|---|---|---|
| E:\C-Reclaim-Quarantine | at least 21.83 GB | PARTIAL, 64,653 directories still queued; true size much larger |
| L:\C-Reclaim-Quarantine | at least 9.24 GB | PARTIAL, 257 directories queued |
| E:\C-DRIVE-OFFLOAD | 5.14 GB | |
| E:\C-Redirect | 2.11 GB | |
| E:\lab_training_corpus | 2.80 GB | 208,856 files |
| E:\WindowsApps | 3.69 GB | holds two OpenAI.Codex versions at 1.61 GB each; one copy is reclaimable |
| E:\_scratch_stage3 | 1.18 GB | PARTIAL |
| E:\MiniMaxCode.STALE_STORE_SOURCE_20261024 | 0.90 GB | |
| E:\MiniMaxCode.BROKEN_PRE_STORE_20261024-2139 | 0.89 GB | |

Tier A measured floor: 47.78 GB, with both quarantine folders under-measured and nine further
candidates (WUDownloadCache, dc-fresh-npm-cache, pip_temp, cf-wrangler-temp, TEMP_SDK, New folder,
New folder (2), ZCode.rollback-20261023, OpenCode-Archive) still unmeasured.

### Tier B - needs the operator's call

Measured total 112.52 GB across 25 paths, including E:\neciconnect 13.09 GB, E:\models 12.98 GB,
E:\queen-bee-v5 9.96 GB, E:\Users 8.60 GB, E:\UnityEditors 7.84 GB, E:\codex-home 7.23 GB,
E:\tools 6.66 GB, E:\CipherSystemPathRelease-20261105 6.81 GB, E:\WSL 4.87 GB,
E:\_WORKSTATION_RECOVERY 4.15 GB, E:\watch_tools 3.73 GB, E:\cold-storage 2.61 GB,
E:\gguf models 2.68 GB, E:\CipherCodyPrivateBeta 2.91 GB, E:\_phase2_protection 2.50 GB.

### Never touch

C:\MiniMaxData (MiniMax Code's own state, 6.96 GB), E:\pc-manager (active project, 1.93 GB),
E:\CipherHome (production state), E:\models-battery (13.13 GB, holds the Gemma-4-26B-A4B MoE
model this project depends on), E:\covert-engine-r7 and E:\covert-engine-r6-swa (certified
artifacts), E:\FSI-FELON, E:\FSI, E:\project-overwatch, L:\NomadicLabs, L:\NomadicLabs-DR.

## 7. What is not proven

- The 550.39 GB unaccounted on E: is not explained. The largest single unknown is
  E:\C-Reclaim-Quarantine, whose first pass stopped with 64,653 directories still queued.
- The 57.32 GB unaccounted on L: and 36.86 GB on C: are not explained. The only unreadable paths are
  L:\System Volume Information (EPERM), C:\pagefile.sys and C:\swapfile.sys (EINVAL),
  C:\System Volume Information (EPERM) and four C:\ProgramData / C:\Recovery paths (EPERM).
  Orphaned clusters from filesystem corruption is a hypothesis, not a finding.
- No deletion has been performed and none is authorised. Reclaim requires a separate operator decision.
- CHKDSK, repair, defragmentation and shadow-copy deletion are all unauthorised.

## 8. Read stall measured 2026-12-04 19:43-19:52 UTC

The 161 still-unmeasured E: targets were re-measured with each directory isolated in its own
child process and an 8-second limit, so a stalled read could be identified and contained rather
than blocking the whole run.

| Outcome | Count |
|---|---|
| Returned a size | 92 |
| Did not return within 8 seconds | 69 |

The 92 that answered total only 14.67 GB, so the 161 unmeasured targets do not explain the
550.39 GB gap. The largest of them are E:\covert-engine-north-mini-code 3.33 GB,
E:\covert-engine-lfm3-convergence 2.10 GB, E:\MiniMaxInstallers 1.85 GB,
E:\PlexMediaServer 1.82 GB, E:\OpenCode-Archive 0.90 GB, E:\ZCode.rollback-20261023 0.68 GB.

An earlier single-process pass stalled completely: over 25 seconds it used 0.5 CPU-seconds and
read 0 MB, with the drive itself near idle. A separate isolated test on E:\Python310 read only
0.134 MB in about nine minutes before it was stopped. Neither is consistent with a large
directory being enumerated slowly. Both are consistent with reads that never complete.

The 69 paths that did not answer include E:\Python310, E:\Python311, E:\VS Code,
E:\SightlinePilot, E:\Unsloth-Python-31314-runtime-lab, E:\Unsloth-Studio-runtime-lab-RT27,
E:\nomadic-creed-assets, E:\nomadic-creed-founding, E:\nomadic-creed-founding-unity,
E:\nomadic-creed-kotor2-total-conversion, E:\covert-engine-north-target,
E:\covert-nightshift-integration, E:\nomadic-labs-cloudflare-preview and 55 others.
The complete list is held in gap2-summary.json in the session workspace.

Consequence: the 550.39 GB unaccounted on E: is most likely split between the deferred remainder
of E:\C-Reclaim-Quarantine, the 69 unresponsive trees, the four junctions that were never
followed, and the excluded E:\models\north-mini-code subtree. It cannot be resolved by further
scanning, because the reads required to resolve it no longer complete.

Both probe processes started for the stall test were stopped after the measurement; no probe
process remains running.

## 9. Operator authorisation and deletion scope - 2026-12-04 20:04 UTC

The operator was asked two questions and answered both.

On the failing drive: no new drive is available. He has never lost data on this drive and the
instruction is to work with what is present. No copy-off was performed because there is nowhere
to copy to; C: has about 10 GB free against roughly 886 GB on the failing drive.

On reclaim: he authorised deletion, delegated the choice to this worker, and set one binding
condition - nothing that relates to the Cipher program or to projects he is currently working on.
He asked for care and discipline.

### Deleted in batch 1, each inspected before removal

| Path | What it was |
|---|---|
| L:\C-Reclaim-Quarantine\2026-12-02 | Windows upgrade staging ($WINDOWS.~BT, Windows) |
| L:\C-Reclaim-Quarantine\_selftest | self-test copy of a Users tree |
| E:\C-Reclaim-Quarantine\2026-11-24-refill | temporary installer folders |
| E:\C-Reclaim-Quarantine\Sunday-20261129 | archived runtimes, crash dumps, updaters |
| E:\C-Reclaim-Quarantine\ZCode-old-root | superseded ZCode install |
| E:\C-Reclaim-Quarantine\2026-11-23-nightshift | a 1.98 GB kernel crash dump plus package and update caches |

### Inspected and deliberately NOT deleted

| Path | Measured | Why it was kept |
|---|---|---|
| E:\C-Redirect | 2.11 GB | contains CipherModels - Cipher |
| E:\WindowsApps | 3.69 GB | live Windows app installs: Notepad, Terminal, PowerShell, OneDrive, ngrok |
| E:\PlexMediaServer | 1.82 GB | may be a running service holding media |
| E:\C-DRIVE-OFFLOAD\20261121 | 5.14 GB | contains backups and a DR folder - not provably disposable |
| E:\_scratch_stage3 | 1.18 GB | git worktree copies of an unidentified project |
| E:\OpenCode-Archive | 0.90 GB | archive of the AIDE workbench |
| E:\MiniMaxCode.STALE_STORE_SOURCE_20261024 | 0.90 GB | carries the app's name; not proven unused |
| E:\MiniMaxCode.BROKEN_PRE_STORE_20261024-2139 | 0.89 GB | same |
| L:\C-Reclaim-Quarantine\2026-12-01 | most of 9.24 GB | contains CovertWorktrees and NomadicLabs - project data |
| E:\C-Reclaim-Quarantine\MiniMax Code.failed-20261101 | 0.24 GB | carries the app's name |

### Deletion safeguards

The deletion script refuses any path under E:\models\north-mini-code, E:\pc-manager,
E:\CipherHome, E:\models-battery, E:\covert-engine-r7, E:\covert-engine-r6-swa,
E:\C-Redirect, E:\WindowsApps, E:\PlexMediaServer, E:\FSI-FELON, E:\FSI,
E:\project-overwatch, L:\NomadicLabs and L:\NomadicLabs-DR. It unlinks reparse points
instead of following them, so no junction can lead it into a protected tree. Every target runs
in its own child process with a timeout, so a stalled read cannot block the batch. Every
operation is appended to delete-log.txt on C:.

## 10. Correction - the 550.39 GB gap was resolved, 2026-12-04 21:00 UTC

Section 8 concluded that the 550.39 GB unaccounted on E: "cannot be resolved by further
scanning, because the reads required to resolve it no longer complete". That conclusion was
wrong. This section records the correction before the storage lane is closed. The operator
asked on 2026-12-04 to stop spending time on storage and return to the project.

### Method

Directory traversal stalls because it issues one metadata read per file. The volume's own
NTFS master file table is a bounded sequential read instead: 4,026,368 records, 3.84 GB,
read directly from the volume with no file content touched and no directory followed.
Allocation was taken from each attribute's runlist (real clusters), never from the attribute
header's allocated-size field.

The excluded E:\models\north-mini-code subtree was resolved to its MFT record and dropped
before any counting, naming or reporting. No size for it is stated anywhere in this record.

### Four defects found and corrected in the instrument

1. The attribute header's allocated-size field is a nominal figure. $BadClus reported
   818.502 GB, the whole volume, ten times over, because it is sparse. Allocation was
   switched to runlist-derived clusters.
2. The run reader computed the physical offset as lcn * clusterSize + offsetInCluster and
   dropped the (cluster - runStartCluster) term, so every 8 MiB chunk re-read the start of
   the MFT. This produced duplicate records and a total of 8,604 GB on a 776 GB volume.
3. The MFT's $ATTRIBUTE_LIST is non-resident and was being skipped, so only 214,478 of
   1,006,592 clusters were mapped. Reading the list through its own runlist completed it.
4. Raw volume handles require sector-aligned offsets and lengths. A 160-byte read of the
   attribute list failed silently and was zero-filled.

### Result

| Measure | Value |
|---|---|
| MFT records processed | 4,026,368 of 4,026,368 |
| Bad blocks encountered | 0 |
| Real cluster allocation on E: | 769.64 GB |
| Volume used at the same moment | 776.25 GB |

The 550.39 GB was never missing. It sat in trees the directory walk could not read.

### Largest trees on E:

| Top-level | Allocated |
|---|---|
| E:\AnonymousNomad | 135.98 GB (of which E:\AnonymousNomad\UE_5.8_Source 129.12 GB) |
| E:\FSI-FELON | 98.16 GB |
| E:\aide-sovereign-workbench | 58.53 GB |
| E:\models (excluding the excluded subtree) | 42.63 GB |
| E:\_WORKSTATION_RECOVERY | 36.71 GB |
| E:\NomadicLabs | 24.78 GB |
| E:\queen-bee-v5 | 13.94 GB |
| E:\toolneuron-revival | 13.19 GB |
| E:\models-battery | 13.13 GB |
| E:\neciconnect | 13.09 GB |

E:\_WORKSTATION_RECOVERY contains LOCAL-RECOVERY-COPY-NOT-FINAL-EXTERNAL-BACKUP.txt. It is
the only recovery copy on this machine and must not be removed.

### Final reclaim state

| Volume | Free at 20:04 UTC | Free at 21:30 UTC | Recovered |
|---|---|---|---|
| E: | 28.88 GB | 57.07 GB | 28.19 GB |
| L: | 14.69 GB | 21.88 GB | 7.19 GB |
| C: | 7.24 GB | 9.69 GB | 2.45 GB |

Deleted completely, from delete-log.txt: L:\C-Reclaim-Quarantine\_selftest (4,096 bytes),
E:\C-Reclaim-Quarantine\2026-11-24-refill (7,345,061,772 bytes),
E:\C-Reclaim-Quarantine\ZCode-old-root (672,593,227 bytes),
E:\C-Reclaim-Quarantine\Sunday-20261129 (3,569,513,951 bytes).

Partially deleted, then stalled on the failing drive and left in place:
E:\lab_training_corpus (2.80 GB down to 0.049 GB),
E:\C-Reclaim-Quarantine\2026-11-23-nightshift,
L:\C-Reclaim-Quarantine\2026-12-02.

24 protected paths were checked after the last deletion: 0 missing.

The 100 GB target was not met. The only single folder large enough to close it is
E:\AnonymousNomad\UE_5.8_Source at 129.12 GB, which is engine source rather than disposable
cache. No decision was taken on it; the operator closed the lane and returned to the project.
# Disk cleanup record — 2026-12-19

**Owner go:** questionnaire ask_d067d308eb7368ac8b1f8400 (2026-12-19) — "Yes — delete it" for the corrupt Qwen4; "Not sure — tell me what's in it" for _WORKSTATION_RECOVERY.

## Deleted (named go given)
- E:\models\qwen4-35b-a3b (corrupt Qwen4-35B-A3B UD-IQ3_XXS, 2 shards) — 26.76 GB freed.
  - Why: shard-1 SHA-256 measured DE6E9F4E3473C52097A96C4107A6ECA7E9786084DBAE62E2694B33A3D4AB5021, which does NOT match the publisher-expected value recorded 2026-12-18; total size (26.76 GB) is also wrong for the UD-IQ3_XXS quant it claims. Confirmed junk; replaced by a clean re-download.
  - E: free before 14.87 GB -> after 41.63 GB. Verified still-exists=False.

## Investigated, NOT deleted (owner undecided)
- E:\_WORKSTATION_RECOVERY — 36.47 GB. A LOCAL recovery/staging area on the SAME disk it protects (E: on Disk 0 HDD), created 2026-09-19 for "WORKSTATION RESURRECTION — PHASE 2." Its own note file states it is NOT a real backup and does not protect against disk failure/theft/ransomware. Largest subfolders: opencode 14.22, archive-kira-slice 12.44, prod_checkpoints 3.42, configuration 2.35. Owner to decide.

## Still on the table (owner's call, not touched)
- ~700 GB spread across 373 project/backup/worktree folders on E:.
- C: temp/cache already clean; C: pagefile 16 GB is functional.

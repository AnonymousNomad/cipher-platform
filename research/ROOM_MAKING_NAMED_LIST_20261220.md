# Room-Making - Named List (living doc, 2026-12-20)

Purpose: the owner's go-decisions for freeing room on E:/C:/L:. Everything VERIFIED-SAFE is being reclaimed autonomously with evidence logs (see D177 and E:\cipher-platform\evidence\); this doc holds ONLY what needs his word or is still being measured. Nothing uncertain is deleted.

## A. Already reclaimed (no action needed)
- C: user caches: DONE - +0.13 GB (npm-cache 0.12->0.00 GB; %TEMP% >30d 0.01 GB). C: free 5.21 -> 5.34 GB.
- E: npm-cache / cargo / gradle / pip caches + E:\Temp,E:\tmp files >30d: IN PROGRESS (reclamation-safe-tier-20261220.log).
- CLEAN git worktrees: 4 removed so far, sweep continuing (worktree-cleanup-20261220.log) - nothing unique lost; branch state lives in the main repos.
- E:\$Recycle.Bin: measured 108 KB - not a lever, untouched.

## B. Named for the owner's go (exact numbers as measured)
| Item | Size | Nature | Recommendation |
|---|---|---|---|
| Game libraries: E:\steam, E:\SteamLibrary, E:\XboxGames, E:\Games, E:\Epic, E:\luna game test, E:\AshfallArena, E:\SithPilgrimage, E:\SniperDuel, E:\TheUnboundGame | PENDING audit | Installed games | Owner's call per title; reinstallable via storefronts, but never "junk" to an agent |
| E:\UnityEditors, E:\unity hub | PENDING audit | Unity toolchain | Re-downloadable; keep if multiple versions are in use |
| E:\_WORKSTATION_RECOVERY | 36.5 GiB (39,160,871,412 B; 127,026 files) | Recovery archive | PROTECTED by default. Options: (a) leave; (b) compress to L: only if the result verifies <8 GB and 7-Zip availability is confirmed (measurements pending); (c) owner names subfolders safe to drop |
| E:\_phase2_protection | 2.69 GB (52 files) | Name says protection; backups/{bundles,manifests,patches,snapshots}, dated 2026-10-23 | Leave unless the owner says otherwise |
| E:\_scratch_stage3 | 2.37 GB (16,703 files) | Session scratch copies (trees/trees2/trees3, no .git) | Verify source repos preserved elsewhere, then delete |
| E:\ZCode.rollback-20261023 | 0.68 GB | Old-version rollback; live ZCode confirmed at C:\Users\Grey_\AppData\Local\Programs\ZCode | Delete candidate (small) - owner's word |
| E:\CovertDesktopPhaseA_baseline_20261018_1622 / _162250 / _WIP_162625 | small (162250 is EMPTY) | Oct-18 baseline/WIP snapshots | Owner's word |
| Dirty git worktrees (listed individually in worktree-cleanup-20261220.log) | PENDING | Uncommitted changes / unique untracked files | Review individually; anything with unique artifacts stays |
| C:\hibernfil.sys / C:\pagefile.sys | PENDING measurement | System files | Reversible (powercfg etc.) but affects hibernate/fast startup - owner's word |

## C. Never touched without an explicit name
E:\models (all certified/verified model artifacts), E:\cipher-platform, E:\pc-manager, E:\CipherHome, E:\covert-engine-r7, E:\llama-bench, live main repos, anything named "protection"/"recovery", and MiniMax Code's own state under C:\MiniMaxData.

## D. Measurement queue (pending)
- All remaining E: top-level dirs (audit is incremental; big consumers expected in the Epic/Games/gguf models/model/models-battery/shards_v6/steam/SteamLibrary/UnityEditors/XboxGames/WSL/cold-storage/C-DRIVE-OFFLOAD region).
- L: top-level sizes (reclamation script measures read-only).
- C: hiberfil/pagefile sizes.

# Drive inventory, first pass

Date: 2026-12-03, local offset -06:00. Actor: minimax (MiniMax Code).
Status: FIRST PASS, TOP LEVEL ONLY. Nothing below the top level of any drive was opened.

## Method and its limits

Get-ChildItem was run at the root of each mounted drive with -Force, listing names and modes
only. No directory was entered, no file was read, and no size was measured. This pass therefore
establishes which trees exist and what they are called. It does not establish what is inside any
of them, whether they are duplicates, or whether they are current.

## Mounted volumes

Mounted letters: L: (LOREIN), C:, E:. All three report HealthStatus Healthy.
Free space: E: 21.2 GB of 818.5 GB; C: 11.8 GB of 118.1 GB; L: 16.3 GB of 121.3 GB.

## D: does not exist

Test-Path D:/ returned False. No D: volume is mounted. Evidence that a D: volume once existed on
this machine:

- E:/DATA (D) - Shortcut.lnk, a shortcut at the E: root whose name refers to D:.
- E:/C-DRIVE-OFFLOAD, E:/C-Reclaim-Quarantine, E:/C-Redirect.
- L:/C-Reclaim-Quarantine.
- C:/E-RESCUE-20261124, C:/_HDD_BACKUP_2026-11-04, C:/NomadicEmergencyBackup,
  C:/CipherBackupdrill-1793036225929.

Whether D: failed, was retired, or still holds project material is NOT VERIFIED. This is an open
question for the operator.

## Cipher, Covert and AIDE material at the top level of E:

Cipher family: pc-manager, Cipher, CipherHome, CipherBackups, CipherScratch,
CipherCodyPrivateBeta, CipherV1-LunaCodex, CipherThinkingBuild-20261103,
CipherThinkingQualification-20261103, Cipher-Colony-pilot-inspect-20261107,
cipher-android-companion-20261105, cipher-cleanuser-verify, cipher-release-trace-20261105,
CipherSystemPathRelease-20261105, CPHER PROGRAM (note the spelling).

Covert family: covert-nightshift-integration plus dozens of covert-* trees, including covert-engine
and about twenty covert-engine-* variants, covert-model-* variants, covert-nexus-api,
covert-nexus-outbox, covert-sovereign-workstation-shell, covert-creation-studio,
covert-product-fidelity, covert-tooling, covert-compat-live-workspace,
covert-transfer-audit-20261030.git (a bare repository), COVERT UI,
COVERT_OWNER_UI_REFERENCES_2026-10-01, covert roadmap, covert theme, CovertData,
CovertDemoProject, CovertEvidence, CovertInstalled, three CovertDesktopPhaseA_* baselines and
CovertEngineOptimizationLab-20261107.

AIDE family: about thirty-five aide-* trees by count from the listing, including
aide-sovereign-workbench, aide-sovereign-workbench-ci, aide-sovereign-workbench-model-acquisition,
aide-sovereign-workbench-model-bootstrap, aide-sovereign-workbench-runtime-lab,
aide-sovereign-workbench-ui-fidelity, aide-worktrees, aide-covert-dogfood-v1,
aide-desktop-control-v1, aide-model-manager, aide-v1-public-ops, aide-v1-resource-admission,
aide-v1-themes, aide-source-release-assembly, aide-openapi-head-1188a52,
aide-pr31-verify-ac0eb0a, aide-edge-probe, aide-hardening-onboarding-build-1K263q,
aide-hardening-onboarding-build-zs360Z, aide-hardening-product-walk-20260921,
aide-harness-h3-parent-check, about ten dated aide-model-bootstrap-* variants,
aide-three-model-floor-llama-20260921, aide-three-model-floor-qwen-20260921 and
aide-v1-mission-cancellation.

Two of these names carry environment-variable text and a trailing space:
aide-sovereign-workbench AIDE_ARCH_PORT=4778 and
aide-sovereign-workbench AIDE_DAEMON_PORT=4779 AIDE_LEGACY_PORT=4779.
That pattern is what an unquoted copy command produces, and it is evidence of the scattering the
operator described. aide-sovern-workbench (note the spelling) is a symlink, not a directory.

Other relevant E: trees: DEEPSEEK HARNESS, dsh 2, DSH-Repair-Tooling, DSH-REPAIR-WORK,
sovereign_coder, sovereign-engineer, workstation-operations, _WORKSTATION_RECOVERY,
resident-integrity-recovery-2026-09-25, NomadicHarness-Phase0-20261119, NomadicRecovery,
tool.neuron, toolneuron-cloud-snapshot, toolneuron-revival, FSI, FSI_FELON, felon,
felon_workspace, felongen, ferrell-coder, gguf models, models, model, models-battery,
llama-cpp, llama-cpp-cuda12 and the Unsloth-* runtime labs.

MiniMax Code install evidence on E:: MiniMaxCode, MiniMaxCode.BROKEN_PRE_STORE_20261024-2139,
MiniMaxCode.STALE_STORE_SOURCE_20261024, MiniMaxCode-remnant-20261023-213231,
MiniMaxCode-arm64-bad-20261023-210821, ZCode.rollback-20261023, MiniMaxData, MiniMaxCLI,
minimax, MINIMAX OC and MiniMaxInstallers. C:/MiniMaxData is the active runtime data directory
and must never be written to.

## L: top level

CipherCandidateBuild, CipherScratch, gemma-wsp, llama-cpp-lfm3, llama-cpp-vulkan, models,
NomadicArchive, NomadicCreedUnityFanRPG, NomadicLabs, NomadicLabs-Archive, NomadicLabs-DR,
NomadicLabsArchive, NomadicTV-Move-20261128, OverwatchLab, Program, Program Files,
C-Reclaim-Quarantine, WindowsApps. Note four near-duplicate Nomadic archive names.

## C: top level

CipherAutonomy, CipherBackup, CipherBackupdrill-1793036225929, CipherBuild,
CipherCheckpoint-20261124, CipherMigrations, CipherMissions, CipherModels, CipherProtect,
CovertBuild, CovertCloudPrep, CovertCreativeRuntimeBackup-20261010, CovertEvidence, CovertLab,
CovertModelAccessEvidence-20261009, CovertModelQualificationEvidence-20261010, CovertModels,
CovertRecordings, CovertRuntime, CovertSource, CovertTools, CovertTransfer, CovertWorkspaces,
CovertWorktrees, dsh-asar-inspect, E-RESCUE-20261124, evidence, NomadicEmergencyBackup,
NomadicHandoffs, NomadicLabs, LOREIN, _HDD_BACKUP_2026-11-04, CET, CGBT, FiverrPortfolio,
FiverrUpload, MiniMaxCode, MiniMaxData, MiniMaxDatasessions, MiniMaxFast, MiniMaxStoreCleanData,
MiniMaxTemp.

## Security observation

A Google OAuth client-secret JSON file sits at the E: root, named
client_secret_976165477218-....apps.googleusercontent.com.json. It was not opened, read or
copied, and it is outside every repository and outside this commit. A client secret at a drive
root is exposed to every tool that lists the drive; it should be moved into a protected location
and rotated.

## What this pass does not establish

- Whether any of these trees is a duplicate, a superset or a stale copy of another.
- Which tree holds the most advanced or most correct implementation of anything.
- Whether project material was lost with D:.
- Sizes, git status, last-modified dates and contents of any tree.

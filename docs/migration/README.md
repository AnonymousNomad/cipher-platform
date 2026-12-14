# CIPHER → COVERT MIGRATION KIT

**Status:** preparation only. MiniMax/Covert owns the eventual integration and acceptance.
**Cipher source:** `E:\pc-manager` @ `05f3965b41035771268ccd33fa77a58bb5d39bf0`
**Canonical Covert store:** `E:\aide-sovereign-workbench` @ `b79d2480498e446cff36b26dd4b4faef7745726b` (`resident/marathon-h1`)
**Covert development worktree inspected:** `E:\covert-nightshift-integration` @ `7f79be9f09afa43283d3548b3b2fd0c98a6dbca7`
**Read-only audit worktree:** `C:\CovertWorktrees\cipher-migration-audit` @ `b79d248` (detached; no edits)
**Certified runtime:** `E:\covert-engine-lfm3-runtime` (FROZEN)

## Documents

| # | Document | Purpose |
|---|---|---|
| 1 | [identity-persistence-inventory.md](identity-persistence-inventory.md) | Identity/personality, memory, conversation, journal, project and configuration inventory with counts/schemas/hashes |
| 2 | [migration-plan.md](migration-plan.md) | Reversible snapshot, canonical export bundle, mapping and rollback procedure |
| 3 | [ui-preservation.md](ui-preservation.md) | Cipher interface layout, assets, interaction contracts and preservation constraints |
| 4 | [resident-behavior.md](resident-behavior.md) | Conversation, awareness, tools, refusals, verification and planning behavior contract |
| 5 | [runtime-adapter.md](runtime-adapter.md) | Certified LFM3 Engine contract and the missing Covert Model Access adapter |
| 6 | [capability-matrix.md](capability-matrix.md) | 107-capability map to Covert service ownership/status |
| 7 | [migration-tests.md](migration-tests.md) | Isolated migration, rollback, authority and runtime verification results |
| 8 | [known-gaps.md](known-gaps.md) | Exact missing/overlapping Covert contracts and defects |

## Machine-readable evidence

- `artifacts/cipher-migration/snapshot-manifest.json` — hashes/counts only; no memory or conversation content.
- `artifacts/cipher-migration/capability-matrix.json` — all 107 capabilities with service/status/note.
- `docs/migration/verification-report.json` — isolated test results (copy of the protected run report).
- Protected payload: `C:\CipherMigrations\cipher-migration-v1-20261029\payload` (ACL current user only; **not in Git**).

## Identity invariant

Cipher must remain:

- **identity ID:** `97288b21-a1d6-420a-8388-db097cba1846`
- **name:** `Cipher`
- **born:** `2026-10-19T18:58:35.771Z`
- **identity JSON SHA-256:** `302c80646bff69057ca68919da4d54ffe88151447fd974cdad0f72d64286bf1e`
- **personality JSON SHA-256:** `67ed686108af180b62fb2430cfc2b77b887fc84a8a6b44133e4b458721a55264`

No integration is complete if any of these change.

## Boundary

- No Covert worktree was modified.
- No live Cipher state was modified by the snapshot or tests.
- No Authority grants are included in the snapshot (`authority.json` contains only `{"grants":[],"schema":1}`).
- The snapshot contains private memory/conversation content; it is excluded from Git and restricted to the current Windows user.
- The migration kit is not a claim that Covert currently imports these records; the destination contracts are missing or partial (see `known-gaps.md`).

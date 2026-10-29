# CIPHER MIGRATION PLAN

## 1. Snapshot

| Field | Value |
|---|---|
| Version | `cipher-migration-v1-20261029` |
| Location | `C:\CipherMigrations\cipher-migration-v1-20261029` |
| Payload | `payload/` (identity, memory, conversations, journals, projects/config) |
| Manifest | `manifest.json` (counts/hashes; no record content) |
| Repo copy | `artifacts/cipher-migration/snapshot-manifest.json` |
| ACL | current Windows user only; `icacls` returned success |
| Secret scan | no matches; no excluded files |
| Live state mutated | none |

The snapshot is private. Do not commit `payload/`, copy it into Covert, or transmit it without operator approval.

## 2. Canonical export bundle

The isolated test produces a destination-neutral bundle under the protected verification directory:

- `identity.json` — exact Cipher identity.
- `personality.json` — exact personality contract.
- `projects.json` — observed project registry.
- `memories.jsonl` — 247 records, each wrapped as
  `{schema:"cipher-memory-export/1", namespace, record:{...}}`.
- `helix-events.jsonl` — 247 records, `cipher-helix-export/1`.
- `conversations.jsonl` — 149 records, `cipher-conversation-export/1`.
- `journals.jsonl` — 255 records, `cipher-journal-export/1`.
- `manifest.json` — identity ID, identity/personality hashes, counts, source snapshot.

This bundle is an input contract for MiniMax; it is not a Covert-specific schema invention in Cipher.

## 3. Destination mapping and required adapters

| Source | Covert destination | Required adapter |
|---|---|---|
| `identity.json` + `personality.json` | No canonical persona contract; chat accepts only system/user/assistant messages | Add a persisted `ResidentIdentity`/persona contract owned by Covert, or inject `personalityPrompt()` as a bounded system message. Do not seed a new identity. |
| Raw memory records | `/api/memory` exposes only `DayDigest` | Add a raw namespaced memory import contract preserving `memory_id,namespace,type,content,provenance,confidence,supersedes,contradicted_by`. Do not collapse 247 records into day counts. |
| Helix events | Memory Spine/Helix (experimental) | Import as typed events; prove recall parity before replacing Cipher recall. |
| Conversation turns | `ChatHistoryConversation` (`id,modelId,title,messages,updatedAt`) | Add per-turn `ts,intent,state` sidecar or extend the contract; preserve 149 turns and order. |
| Journals | `harness/cipher-state` + audit trail | Typed journal event import; preserve timestamps; no authority semantics. |
| Projects | workspace/project projection | Rebuild observed registry; preserve paths/branches/dirty; do not turn registry entries into ownership. |
| Authority | Covert `Execution Authority` | **Do not migrate grants.** Snapshot grants are empty. Do not run both authorities; MiniMax must define the single-authority cutover. |
| Capabilities | Covert routes/services | Use the 107-row matrix; port/adapt only qualified contracts. |
| UI | Covert browser/frontend | Theme/view preservation per `ui-preservation.md`; no second desktop app. |
| Runtime | Covert Model Access/Runtime | Add the custom runtime descriptor in `runtime-adapter.md`; current ModelRuntime is llama-server-only. |

## 4. Import procedure

1. Verify `manifest.json` against `payload/` (all SHA-256).
2. Run `scripts/migration/cipher-migration-tests.mjs` against the snapshot; require 10/10.
3. Produce the export bundle in the protected verification directory.
4. MiniMax imports into an **isolated Covert workspace**, not production.
5. Recompute identity/personality hashes and memory/conversation/journal counts in Covert storage; require exact match.
6. Run Cipher persona/conversation fixtures through Covert chat; require same identity ID, personality hash and 149-turn recovery.
7. Run the governance probes: unauthorized write refused, no grants fabricated, runtime identity verified.
8. Only then perform a controlled cutover with Cipher’s standalone service still available.
9. Keep the standalone Cipher service and snapshot until Covert acceptance and rollback are proven.

## 5. Rollback

Rollback is **restore the snapshot payload over a fresh `CIPHER_HOME`** and verify every manifest hash, then start standalone Cipher:

```text
1. Stop the migrated Covert Resident.
2. Create a fresh CipherHome.
3. Copy snapshot payload/ over it.
4. Verify every manifest sha256 and identity/personality hashes.
5. Start E:\pc-manager service; verify /api/identity, /api/memory, /api/chat/history.
6. Compare counts: 247 raw memories, 247 Helix events, 149 turns, 255 journal entries.
```

The snapshot is not deleted on migration; it remains the recovery source.

## 6. Non-goals

- No Authority replacement in this kit.
- No Covert Resident/contract implementation by Cipher.
- No model switch.
- No UI rewrite.
- No deletion of CipherHome or journals.
- No migration of secrets (none were copied).

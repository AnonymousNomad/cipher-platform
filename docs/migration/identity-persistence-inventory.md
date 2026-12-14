# CIPHER IDENTITY AND PERSISTENCE INVENTORY

Source: `E:\CipherHome` (live, read-only)
Snapshot: `C:\CipherMigrations\cipher-migration-v1-20261029`
Manifest: `artifacts/cipher-migration/snapshot-manifest.json`

## 1. Identity

| Field | Value |
|---|---|
| Identity ID | `97288b21-a1d6-420a-8388-db097cba1846` |
| Name | `Cipher` |
| Born | `2026-10-19T18:58:35.771Z` |
| Schema | `1` |
| Identity JSON SHA-256 | `302c80646bff69057ca68919da4d54ffe88151447fd974cdad0f72d64286bf1e` |
| Personality JSON SHA-256 | `67ed686108af180b62fb2430cfc2b77b887fc84a8a6b44133e4b458721a55264` |

Identity keys: `id,name,born,schema,traits,quirks,preferences,notes,updated`.

Traits (0–1): `loyal .85`, `curious .85`, `observant .8`, `helpful .85`, `independent .7`, `playful .5`, `candid .75`, `concise .7`, `quiet .6`.

Personality keys: `schema,name,role,core_character,mentor_behavior,disagreement,praise,humor,abrasive_allowed,abrasive_never,observation_first,psychological_observation,voice,vocabulary,relationship,governance_supremacy,calibration,final_rule,adopted,primary_rule`.

The runtime projection is bounded by `src/identity.mjs` `personalityPrompt()`. The personality never grants Authority; `governance_supremacy` explicitly says so. A different model must wake up as the same Cipher by receiving this persisted contract, not a new seed.

## 2. Memory

| Namespace | File | Records | First-line schema keys |
|---|---|---:|---|
| self | `memory/self.jsonl` | 148 | `memory_id,namespace,type,subject,content,created_at,updated_at,source,provenance,confidence,importance,recency,retrieval_count,last_retrieved,expires_at,supersedes,contradicted_by,evidence_refs,owner_editable,consolidation_state` |
| working | `memory/working.jsonl` | 97 | same |
| operator | `memory/operator.jsonl` | 2 | same |
| Helix events | `memory/helix/events.jsonl` | 247 | `format,timestamp_ms,namespace,session_id,project_id,task_id,subject,kind,payload,provenance,confidence,verified,id` |

- Raw memory records: **247** across self/working/operator.
- Helix event records: **247**.
- Helix state: `memory/helix/state.json` (12,116 bytes).
- The records carry provenance/confidence/supersession fields that Covert’s day-digest contract does not represent. A raw migration cannot be reduced to `DayDigest` without semantic loss.

## 3. Conversation continuity

| File | Turns | Schema |
|---|---:|---|
| `state/chat-session.jsonl` | **149** | `ts,operator,reply,intent,state` |

This is Cipher’s conversation history used by `/api/chat/history` and the UI log. Covert `ChatHistoryConversation` stores `id,modelId,title,messages,updatedAt`; it lacks per-turn timestamps, intent and state. A compatibility extension or sidecar is required.

## 4. Journals and decisions

- 9 daily files under `journal/`; **255 entries** total.
- Entry keys: `ts,text,event`.
- Latest day: `journal/2026-10-29.jsonl` (18,310 bytes).
- These are audit evidence, not authority. Import should preserve timestamps and text; do not convert entries into permissions.

## 5. Project/task continuity

| Item | Value |
|---|---|
| `state/projects.json` | 315,207 bytes; **30 projects**; keys include `schema,generated_at,roots,scan,projects,missing,relationships,changes,history,provenance` |
| `state/initiative.json` | 56,015 bytes; keys include `summary,suggestions,methodology` |
| `state/commission.json` | 36,219 bytes; first-run discovery consent/provenance |
| `tasks/` | 0 task files at snapshot time |
| `documents/` | 0 document files at snapshot time |

Project registry is observed state, not mutation authority. Migration must preserve paths/branches/dirty metadata, not grant ownership.

## 6. Configuration and authorization

- `state/authority.json`: `{"grants":[],"schema":1}` at snapshot time.
- `state/senses.json`, `state/edition.json`, `state/shutdown.json` included.
- No credentials/tokens were copied. Snapshot secret scan: **no matches**.
- Excluded: logs (`cipher-service*.log`, `cipher-live-*`), scratch media/PNG/STT files, browser data, model files, runtime binaries.

## 7. Snapshot integrity

- 22 files copied; no excluded files due to secret patterns.
- ACL restricted to the current Windows user (`icacls` succeeded).
- Full per-file SHA-256/byte/line counts are in the protected `manifest.json` and the redacted repo copy.
- The payload is **not in Git** and must not be committed or transmitted without operator approval.

## 8. Migration invariant

Identity, personality, raw memory records, conversation turns, journal entries and project registry must survive with their IDs/timestamps/hashes intact. The snapshot and isolated tests prove this before any Covert import is attempted.

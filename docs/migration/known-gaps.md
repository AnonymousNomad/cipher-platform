# KNOWN GAPS AND UNRESOLVED COMPATIBILITY REQUIREMENTS

Audited against Covert canonical `b79d248` (`resident/marathon-h1`) and Cipher `05f3965`.

## 1. Persona / Resident contract

Covert `common/contracts/resident.ts` is a workspace advisor: project type, git, LSP, model availability, deps, conditions, workflow. It has no identity ID, personality, conversation history, tool-loop iteration, mission receipt or persona.

`common/contracts/chat.ts` accepts `modelId`, messages and options; it has no persisted persona field.

**Required:** a persisted `ResidentIdentity`/persona contract, or a bounded system-prompt injection sourced from `identity/personality.json`, plus a conversational Resident contract that does not seed a new assistant.

## 2. Raw memory contract

Covert `common/contracts/memory.ts` exposes only `DayDigest` and digest refresh. It cannot represent Cipher’s 247 raw records with `memory_id,namespace,type,content,provenance,confidence,supersedes,contradicted_by,evidence_refs`.

**Required:** a raw namespaced memory import/recall contract with provenance and supersession, or a documented lossless sidecar. Do not reduce records to counts.

## 3. Conversation history

Covert `ChatHistoryConversation` has `id,modelId,title,messages,updatedAt`; it lacks per-turn `ts,intent,state` used by Cipher’s 149-turn history.

**Required:** a typed history extension/sidecar preserving timestamps, intent and state.

## 4. Authority

Cipher uses a grant ledger (`state/authority.json`); Covert uses paired actor sessions and opaque operation IDs (`execution-authority.mjs`, `/api/authority`). They are not interchangeable.

**Required:** one authority owner. Do not run both. Migration must not import grants. Define the cutover and rollback before any swap.

## 5. Runtime / Model Access

Covert `model-runtime.ts` spawns `llama-server.exe` and allows only `llama`/`qwen2`. `ModelRegisterRequest` has no runtime kind, executable hash, model hash, tokenizer/template identity, admission or cancellation contract. Cipher’s certified `covert-engine-lfm3.exe` cannot be registered.

**Required:** the custom runtime descriptor/adapter in `runtime-adapter.md`; verify binary/model hashes and live listener identity; preserve Resource Admission and one-process ownership.

## 6. Capability coverage

Registry: 107 capabilities.

| Status | Count |
|---|---:|
| `REQUIRES_ADAPTATION` | 48 |
| `REQUIRES_PARITY_VERIFICATION` | 21 |
| `NOT_YET_SUPPORTED` | 38 |
| `ALREADY_SUPPORTED` | 0 |

Important unsupported/duplicated families: raw memory, journals, scratchpad, vision/audio/voice/camera, adb, Godot, browser, worker mesh, Authority grants, build/test as a single typed contract, desktop control parity.

Full matrix: `docs/migration/capability-matrix.md` and `artifacts/cipher-migration/capability-matrix.json`.

## 7. UI

Covert’s frontend is canonical; Cipher’s chamber/orb/ocean experience has no equivalent view. A Cipher theme/view adapter is required (see `ui-preservation.md`). Do not ship a second desktop application.

## 8. Migration data

The protected snapshot exists and validates, but no raw-memory/persona/history import contract exists in Covert. The kit is ready; the destination is not.

## 9. Explicit non-claims

- Migration is **not complete**.
- No live Covert state or worktree was modified.
- No live Cipher state was modified by the snapshot/tests.
- No model switch occurred.
- Cipher’s identity was not recreated.
- The snapshot is private and must not be committed or distributed.

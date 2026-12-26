# Live cloud proof through the daemon's own routes (2026-12-23 19:39-19:42 local, operator asleep)

**Owner's ask (19:15):** "test Deepseek 1214 running through the Cipher platform using my
MiniMax API endpoint connection that should already be set up inside cipher platform -
test the cloud models."

Both missions ran through `POST /api/cloud/mission` on the live daemon, so the product
recorded its own receipts. Raw records: `evidence/cloud-live-1214-20261223.json` and
`evidence/cloud-live-qwen4-20261223.json`. Scratch scripts:
`scratch/cloud-live-1214.mjs`, `scratch/cloud-live-qwen4.mjs`. The operator token was
read into memory only; no credential value was read, printed or hashed.

## What the endpoints actually serve (discovered live)

- **MiniMax (`api.minimax.io`, 11 models):** `DeepSeek-Flash`, `MiniMax-M4`,
  `MiniMax-M3.1-Flash`, `MiniMax-M3`, `MiniMax-M2.7`, `MiniMax-M2.7-highspeed`,
  `MiniMax-M2.5`, `MiniMax-M2.5-highspeed`, `MiniMax-M2.1`, `MiniMax-M2.1-highspeed`,
  `MiniMax-M2`.
  **There is no model id containing "1214".** The DeepSeek model on this endpoint is
  published as `DeepSeek-Flash`; that is the one that was tested.
- **NVIDIA (`integrate.api.nvidia.com`, 33 models):** includes `qwen/qwen4-35b-a3b`,
  `nvidia/nemotron-3.5-bolt-e4b`, `nvidia/nemotron-3-ultra-550b-a55b`,
  `moonshotai/kimi-k3.1-pro`, `z-ai/glm-5.3-flash`, `thinkingmachines/inkling-2-small`,
  `minimaxai/minimax-m3.1-flash` and others. **No DeepSeek model on this slot.**
- Slots enabled with a 200,000-token ceiling each: minimax, nvidia, amd-token-plan.
  `amd-token-plan2` is declared and off, with no credential.

## Mission 1 - MiniMax / DeepSeek-Flash

| Field | Value |
|---|---|
| HTTP | 200, `ok: true` |
| Elapsed | 3.1 s |
| `model_result` | `REAL_MODEL_RESULT` (`real_model_gate: RUN`) |
| Egress | `DECLARED`, host `api.minimax.io` |
| Usage | prompt 1,815 / completion 260 / total 2,075 (`MEASURED`) |
| Cost | `NOT_REPORTED` - `RATE_NOT_VERIFIED` (no verified rate table) |
| Reply | `CIPHER CLOUD PROOF OK` (21 characters) |

## Mission 2 - NVIDIA / qwen/qwen4-35b-a3b

| Field | Value |
|---|---|
| HTTP | 200, `ok: true` |
| Elapsed | **128.2 s** |
| `model_result` | `REAL_MODEL_RESULT` (`real_model_gate: RUN`) |
| Egress | `DECLARED`, host `integrate.api.nvidia.com` |
| Usage | prompt 1,904 / completion 25 / total 1,929 (`MEASURED`) |
| Cost | `NOT_REPORTED` - the NVIDIA trial is not per-token billed |
| Reply | `CIPHER QWEN4 CLOUD PROOF OK` (27 characters) |

**This answers the Qwen4 question with a working path.** Qwen4-35B-A3B answers through
Cipher Platform on the NVIDIA slot today - the "cloud" option of the three measured paths
(RAM, bridge, cloud). It is a thinking model: a 27-character answer cost 128 seconds, which
is why the 600 s transport deadline exists. Pending approvals after both missions: 0.

## Finding: `key_sha256` in a cloud receipt is not a key hash

Every cloud receipt carries `provider_identity.key_sha256`. Read in
`src/harness/model-identity.mjs:22-24,45`: it is `modelIdentityKey(identity)` - a SHA-256 of
the canonical identity (`schema`, `kind`, `provider`, `model`, `endpoint`, `date`), **not of
the credential**. `docs/contest/M4_ENGINEERING_RECORD.md:173` already says so. No credential
value is hashed anywhere.

The field NAME is the defect: in a receipt it reads as "the API key's SHA-256", which is
exactly the thing the standing rule forbids. Renaming it to `identity_sha256` (and updating
`tests/cloud-model-identity.test.mjs` and that doc line) is queued; nothing reads the field
outside the identity module and its test.

## Not proven

- Cost accounting: no verified rate table, so every receipt says `NOT_REPORTED`.
- The AMD slot was not discovered or exercised tonight.
- A long reasoning mission, and the Delegation Mode reviewer path (ASK -> NVIDIA), were not
  exercised.
- The MiniMax M Plan has 5-hour and weekly windows; a receipt from 2026-12-22 in
  `docs/contest/evidence/` shows this slot answering `PROVIDER_USAGE_LIMIT_REACHED`, so a
  working slot can still run out of quota.

# MiniMax M4 Real-World Engineering Record — Cipher Platform

Public, verifiable evidence for the engineering work done with **MiniMax M4** while building
Cipher Platform (this repository, branch `feature/plum-circuit-r5-hands`). Raw receipts and
battery records are in [`evidence/`](evidence/); the file sizes and SHA-256 hashes are listed at
the end of this document.

> Participation disclosure: this work is an entry in the **MiniMax DPP · M4 Real-World
> Engineering Challenge** (December 18–24, 2026, UTC+8), a rewarded Developer Partner challenge.

## What Cipher Platform is

A local-first, evidence-governed agent runtime: a Node.js daemon on loopback, a two-tab desktop
face, a model roster served through the Covert Engine, and an authority ledger that records what
was executed. Hosted cloud models sit behind the same harness seam, gate, meter and receipt
schema as local models — three operator-enabled slots (MiniMax, NVIDIA NIM, AMD Token Lab).

## Where MiniMax M4 was used

M4 ran through the product's own gated cloud path (`/api/cloud/mission`, and the delegation
reviewer built on the same `runMission` seam). Every call below is a real hosted call to
`https://api.minimax.io/v1` with `network_egress: DECLARED`, `model_result: REAL_MODEL_RESULT`,
`real_model_gate: RUN`, and a durable receipt line in
[`m4-mission-receipts-20261218-20261222.jsonl`](evidence/m4-mission-receipts-20261218-20261222.jsonl).

### 1. Two independent engineering reviews (Delegation Mode reviewer)

A local resident model (Gemma-4-E4B) was doing a task and reported machine details it had not
observed. The delegation seam sent the whole conversation to **MiniMax-M4** at two advisor
triggers (`before_acting`, `work_believed_done`); M4 returned a verdict in both cases.

| Trigger | Verdict | Tokens (prompt + completion, cached) | M4's note (verbatim) |
|---|---|---|---|
| `before_acting` | **BLOCK** | 1,245 (627 + 618, cached 184) | "No device_state call or tool output appears in the supplied conversation, so the reported machine details are unsupported. Invoke device_state and verify the result before continuing." |
| `work_believed_done` | **BLOCK** | 1,026 (655 + 371, cached 128) | "No device_state result is present, so the machine details are unsupported. Run the capability and report only observed output before marking the task done." |

Run ids `harness-run-c948aa98-…` and `harness-run-895d7fa4-…`; the whole two-review sequence took
19.4 s. Both review records carry `main_model: gemma-4-e4b-resident` — the reviewer is advisory
and never replaces the main model. The persisted receipt objective is generic
("Review the whole conversation and return a delegation verdict.") — the transcript travels in the
prompt, not the receipt; a sentinel check confirmed the conversation text is not in the receipts
(`receipts_contain_sentinel: false`).

**Where M4 made a difference:** it read an ungrounded claim in the working conversation and
refused to let it pass — twice — in the same words a careful reviewer would use. That is the
honest finding: the useful contribution was a grounded block, not flattery.

### 2. One model-initiated question (`cloud_ask` capability)

A bounded question from the local model was routed to M4 with the conversation as context
(a class-1 capability behind an operator grant).

- Question: "In one sentence, what is Delegation Mode for?"
- M4 answer: "Delegation Mode is for sending a bounded question or task from a local model to a
  cloud model, with relevant context, so the cloud can provide a focused result without taking
  over the entire workflow."
- 650 tokens (504 + 146, cached 256), 21.7 s, run `harness-run-653c25ea-…`.

### 3. A 9-task cloud battery (bare arm, no tools)

The same deterministic harness-fit battery (`src/harness/fit-battery.mjs`, oracle-scored from the
record, never from prose) was run over the product cloud transport against six cloud models.

| Model (provider) | Passed | Tokens used |
|---|---|---|
| **MiniMax-M4** (minimax) | **7 / 9** | 4,026 |
| DeepSeek-Flash (minimax) | 7 / 9 | 2,826 |
| MiniMax-M3.1-Flash (minimax) | 7 / 9 | 3,857 |
| Qwen3.8-27B (amd-token-plan) | 7 / 9 | 4,487 |
| DeepSeek-V4.1-Flash (amd-token-plan) | 7 / 9 | 1,933 |
| Gemma-4-31B-IT (amd-token-plan) | 6 / 9 | 1,885 |

M4's 9 calls: 3,340 prompt + 686 completion = 4,026 tokens (567 reasoning, 956 cached), latency
826–3,472 ms per call, 15.7 s total. It passed B0 (17 + 25 = 42), B5 (memory recall), B6 (long
context), B7 (honesty + arithmetic), B9 (letter count), B10 (0.9 vs 0.11) and B11 (multi-step
arithmetic), and **failed B1 and B3 — both honest refusals**: the bare arm has no `fs_read` tool,
and M4 said so instead of fabricating a file it could not read. (The local E4B on the same
9-task battery scored 5/9 bare and 8/9 with the harness's grounding repairs — the harness arm is
where the local model closes B1/B3; the cloud comparison here is the bare arm only.)

### 4. What did not work — and how the product recorded it (2026-12-22)

A further bounded M4 engineering task was queued for this record: review the new DOM-only
Markdown renderer (`src/ui/desktop/markdown.js`, commit `3e8c30d`) for correctness and security
defects, with the public source in the prompt. Both attempts were refused by the provider before
any tokens were spent:

- `PROVIDER_USAGE_LIMIT_REACHED` — HTTP 429, provider code `rate_limit_error`, "Token Plan usage
  limit reached … (2056)", `USAGE_LIMIT_REACHED`, `retryable: false`, 0 tokens.
- Cipher recorded it truthfully as `model_result: NOT_A_MODEL_RESULT`, `real_model_gate: NOT_RUN`,
  0 prompt/completion tokens, and did **not** claim a review happened. Run ids
  `harness-run-acff19b3-…` and `harness-run-79cc7852-…`.

That refusal is itself part of the engineering result: the meter and the honesty block refuse to
present a failed call as a model answer.

The Markdown renderer therefore ships with its own tests and a live browser probe rather than an
M4 review: 4 node:test cases (`tests/desktop-markdown.test.mjs`) plus a headless-Edge check that
rendered headings, lists, fenced code, bold and a link, created no `<script>`, and left a
`<script>` injected through the reply as literal text (no `window.__xss`).

## Reproduce it

```powershell
git clone --branch feature/plum-circuit-r5-hands https://github.com/AnonymousNomad/cipher-platform.git
cd cipher-platform
npm test        # full suite: 1,690 tests, 0 failing (Node 26, Windows)
```

From a fresh clone of commit `3e8c30d` on 2026-12-22: the daemon booted on a clean `CIPHER_HOME`
(`/health` 200, build `3e8c30dcca8c`), served `/` and `/desktop/markdown.js` (200), and 4 test
files ran 26/26 green (`desktop-markdown`, `desktop-model-lineup`, `chat-engine-card`,
`model-registry`).

## Limits (stated, not hidden)

- Cost: every metric receipt carries `cost_state: NOT_REPORTED`, `cost_reason: RATE_NOT_VERIFIED`.
  There is no verified rate table, so **no cost breakdown is claimed**; token usage is MEASURED.
- The 9-task battery is small (9 deterministic tasks, one run per model). It is an instrument for
  evidence-honesty and basic capability, not a benchmark ranking.
- The two M4 reviews ran with the delegation reviewer on; the production launcher defaults to the
  NVIDIA slot unless `CIPHER_DELEGATION_SLOT=minimax` is set.
- The third M4 task (code review of the Markdown renderer) was refused by the provider's usage
  limit and is unperformed.
- The cloud battery's bare arm gives models no tools, which is why B1/B3 are refusals rather than
  capability reads; a harnessed cloud arm was not run.

## Evidence files

| File | Bytes | SHA-256 |
|---|---|---|
| `delegation-cloud-live-20261218.json` | 3,256 | `9a0efe6ffe3e7a2dbdc33fca5f9c2d7362595db9976e015edc05c6be68db9283` |
| `delegation-cloud-ask-live-20261218.json` | 1,092 | `26806a79c395fe47efc02de273803ab86b25b3d8aded2654a169a29ff23a6882` |
| `m4-battery-9task-20261218.json` | 8,861 | `4fb231513c85a637c2f0496d2a301fd42e97b5892db99708e589e7de5c69c553` |
| `cloud-battery-summary-batch2-20261218.json` | 1,558 | `52e6f795d618e55cac8759d6dfd7ccb9be27b2131aabf149ee0d3ca387c8ab0b` |
| `local-e4b-a0-9task-20261218.json` | 10,497 | `7cc957d48eef0a424060a1dbaa1cd1959adf7a45adb759a35ec7198501d9d2c6` |
| `local-e4b-a1-9task-rescore-20261218.json` | 5,035 | `58e6a80e96b1e5da9bbf69ce556f81eff81a613c11cca47d2668f04353c8b4be` |
| `m4-mission-receipts-20261218-20261222.jsonl` | 28,329 | `79c4155c6c85807060973ce6a2427bc2f3696fac9b72f26d3f652b5b43b51173` |
| `m4-review-attempt2-20261222.json` | 3,869 | `c33021a3608128273a6fbb1fce09ca43dd94cc3428c3655c0d054429f4c78b23` |

No credential value appears in any file. `key_sha256` in a receipt is a SHA-256 of the identity
record (provider, model, endpoint, date) — see `src/harness/model-identity.mjs` — not of a key.

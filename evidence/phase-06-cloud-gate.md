# Phase 6 — the cloud gate: what is proven, and what is not

**Date:** 2026-12-08 · **Status: IN PROGRESS — the key half and the schema half are MET as tests; the live
provider proof is BLOCKED on the operator's credentials; the "same UI" half belongs to phase 7**

**Gate (ledger row 6):** "Each provider answers through the same interface and emits the same evidence
schema as a local turn, in the same UI — and no key value is ever read or logged. The second half is a test,
not an assertion."

## The second half, as a test — MET

`tests/cloud-key-never-read.test.mjs` (6 tests) plants a key in the environment and a provider that echoes it
everywhere it can: as a model id in the catalogue, in the assistant text, inside a tool call's arguments, and
in an upstream failure body. It then runs the product's own route with the REAL transport and only the socket
replaced, and asserts:

- the key went into the `authorization` header of every request and into no other part of any request;
- a key echoed by the provider did not travel back in the next request;
- **no file under the home** contains the key, its SHA-256 or its base64;
- nothing returned to a caller and no receipt contains it;
- only two files in `src/` read a cloud key variable at all: the transport (to put it in the header) and the
  presence check (which returns a boolean).

**The test failed first, and that is the finding.** The transport redacted the reply text and the tool
arguments and nothing else, so a provider that echoed the key as a model id put it into the discovery receipt.
Redaction now happens at the one exit — the whole parsed body — so a field nobody has written a reader for yet
is covered too.

## The first half, as far as it goes without a credential — MET as a test

`tests/cloud-provider-parity.test.mjs` (3 tests) runs a REAL cloud provider (the product's provider, meter
and transport, socket stubbed) against a REAL local provider (the product's local provider, chat, gate and
parser stubbed) through the same seam, and asserts that the run record, the mission receipt and the honesty
block carry identical key sets on both tiers. It repeats that for all four slots.

The tiers differ only where the tier differs: execution remote/local, egress DECLARED/NONE, identity kind
cloud/local, cache state NOT_REPORTED/NOT_APPLICABLE, and cost null (no verified rate) against a measured
zero.

`tests/cloud-delegation-parity.test.mjs` already proves seam-level parity and bidirectional delegation
receipts with the deterministic fixture providers.

## What changed in the adapter

| item | what it was | what it is now |
|---|---|---|
| a 429 | `PROVIDER_RATE_LIMITED` with a redacted excerpt | a typed state — `RATE_LIMITED`, `USAGE_LIMIT_REACHED`, `INSUFFICIENT_BALANCE` or `MODEL_UNAVAILABLE` — with `retryable`, `retry_after_s`, `retry_at` and the provider's own code |
| a provider error inside a 200 | read as an empty successful turn | a typed refusal; an unclassifiable envelope is named `PROVIDER_ERROR_ENVELOPE` and never filed under a limit state |
| a 200 with no choices | recorded as a successful turn with empty text | `PROVIDER_NO_CHOICES` |
| a rate-limited mission | the receipt said a real model ran | `real_model_gate: NOT_RUN`, `model_result: NOT_A_MODEL_RESULT`, and `provider_refusal` carries the state |
| the prompt prefix | step and context sat in the first user message, so only the system prompt could be cached | the stable objective and criteria first, the volatile step and context last, the tool history between them |
| cache reads | not recorded | `usage.cached` and `usage.cached_state` (MEASURED / NOT_REPORTED / PARTIAL); the cost formula is unchanged and says so |
| cloud identity | none | provider + model + the endpoint the transport resolved + date, with a digest; a missing part refuses the identity |
| key redaction | field by field | the whole parsed body, at the one exit |

## Tests

Cloud logic files: 11 files, **92 tests, 92 pass**. Every cloud file including the client-surface contracts:
15 files, 124 tests, 107 pass, 17 fail — all 17 are the missing client files (`src/ui/desktop/cloud.html`,
`cloud.js`, `design-cloud-ui.css`, `cloud-task.mjs`), which are phase 7's work. The harness contract suite
and the affected resident and route suites: 36 files, **340 tests, 340 pass**.

## What is NOT proven

- **No provider was contacted.** No credential exists on this machine; every `CIPHER_CLOUD_*` variable is
  absent. The live half of the gate — each provider answering through this interface — has not been run.
- **No slot was enabled.** Enabling needs a spend ceiling, which is the operator's setting, and the gate
  refuses a call without a credential in any case.
- **"In the same UI" is not proven.** The projection both tiers feed is the same shape, and the cloud
  projection now carries `rate_limit`; the page that renders it does not exist yet.
- **The parity test compares providers, not a live local turn.** The local side is the product's local
  provider with a stubbed chat and gate, not the certified engine answering.

## What the operator's material would unblock

1. The three `CIPHER_CLOUD_*` keys, dropped into the environment by the operator
   (`scripts/set-cloud-endpoints.ps1`). The values never come to this agent.
2. A spend ceiling per slot, which is the operator's number.
3. Then: enable the slots, run discovery, run one mission per provider, and read the receipts against a local
   turn.

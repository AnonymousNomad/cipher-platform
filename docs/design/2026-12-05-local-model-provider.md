# The local half of the seam: a real local model provider

Date: 2026-12-05
Status: IMPLEMENTED and TESTED against a stubbed engine. NOT YET RUN against the real engine.
REVISED by section 9 - the local model now receives a bounded machine digest.
No commit. No key read. No network call. No credit spent.

## 1. The defect this closes

The seam had exactly one real-model provider: `src/cloud/provider.mjs`. Every local
mission ran `createFixtureProvider`, whose `model_result` is NOT_A_MODEL_RESULT. So the
goal's condition - my local models and my three cloud endpoints work the same project
through one harness - could not be true. No amount of work in the Resident changed that,
because the Resident has its own turn loop and is not the seam.

## 2. What was built

`src/harness/local-provider.mjs` - one provider that speaks the seam's contract and drives
the CERTIFIED Covert Engine.

- the runtime is NOT reimplemented: the default chat is `providerChat` from
  `src/engine/provider.mjs`;
- the identity is NOT assumed: the default gate is `certifiedEngineGate`, which proves the
  build id, the hash of the process owning the port, and the loaded model's digest;
- the tool-call parser is the SHIPPED one (`parseToolMessage` from `src/resident.mjs`). A
  second parser would be a second opinion about what a reply means, and that parser was
  hardened against measured model transcripts;
- the defaults are resolved LAZILY, so a contract that injects stubs never loads the engine,
  the gate or the Resident.

## 3. The wire constraint that shaped it

The certified engine's `/v1/chat` refuses unknown top-level fields with
UNSUPPORTED_PARAMETER. Everything below follows from that:

- no `tools` array can be sent. The legal tools are named in the prompt, with their
  argument schemas, and the reply is read with the shipped parser;
- the provider passes only `messages`, `maxTokens`, `timeoutMs` and `endpoint`;
- no model name is sent. The loaded artifact is the gate's observed one, so a mission that
  asked for a different model is REFUSED (LOCAL_MODEL_MISMATCH) rather than answered by
  whatever happens to be resident;
- the tool result is carried back as a USER message, because the engine's chat template is
  not asked to know a `tool` role.

## 4. The refusals

| Refusal | When |
| --- | --- |
| the gate's own reason - ENGINE_UNREACHABLE, BUILD_ID_MISMATCH, BINARY_HASH_MISMATCH, MODEL_HASH_MISMATCH, NO_TOKEN, PROBE_TIMEOUT, LISTENER_LOOKUP_INCOMPLETE | the engine is not the certified build, or the check could not complete |
| LOCAL_ENGINE_NOT_LOOPBACK | the engine endpoint is not loopback |
| LOCAL_MODEL_NOT_REGISTERED, LOCAL_MODEL_MISMATCH | the requested model is not the loaded one |
| the engine's own reason - EMPTY_MODEL_REPLY, TIMEOUT, UNREACHABLE, MALFORMED_RESPONSE | the engine refused the call |
| NO_SUCH_CAPABILITY, INTENT_MALFORMED, INTENT_INCOMPLETE, MULTIPLE_TOOL_INTENTS | the reply named a tool that does not exist, or an intent that is malformed or ambiguous |

Identity, loopback and the model tie are checked BEFORE any prompt is sent. A refusal is
never a quiet "done": the seam marks the mission FAILED and carries the reason.

## 5. Honesty

- `real_model` and `model_result` are GETTERS. A real model is claimed only after the engine
  answered. A provider that declared them up front would put RUN in a receipt for a run
  that never reached a model.
- egress is NONE with a null host, and the loopback check means a "local" provider cannot
  become a cloud provider wearing a local label.
- `spend()` reports `credits_spent: 0` with `state: MEASURED`, `unit: NONE` and
  `reason: LOCAL_INFERENCE_NO_METERED_PROVIDER`. A zero is only honest with its reason.
- REVISED by section 9: the machine's context payload never travels OFF this machine. The local
  provider hands the model a bounded digest of it; the cloud provider still sends only ids, kinds,
  granted and error.
- a model may propose arguments; it may never propose permission. The decision never
  carries an `approval`, and the arguments pass through the shipped `sanitizeToolArgs`.

## 6. The receipt defect this closed

`providerReading` kept the cost STATE and dropped the billing unit and the reason. A receipt
that said only NOT_REPORTED left the reader to guess whether a rate was missing or a
provider reported no usage at all. `cost_unit` and `cost_reason` now travel into the mission
receipt and the honesty block for EVERY provider - the cloud provider's `spend()` already
returned both and they were being thrown away.

## 7. Measured

- 14 of 14 laws green in `tests/harness-local-provider.test.mjs`, written and watched RED
  before the module existed;
- 216 of 216 across the cloud, harness and surface neighbours.

## 8. What this document does not claim

- It has never driven the real engine. Every law injects a stub chat and a stub gate; one
  law uses the shipped parser end to end. A real run needs the certified engine with a
  model loaded, which is starting a service on his machine.
- No surface starts a local mission yet. The seam accepts a provider per mission; the route
  that would construct this one is the next step, and so is the both-directions proof.
- Nothing here changes the cloud tier, which is still OFF.

## 9. REVISED 2026-12-05 - the local model receives a bounded machine digest

Section 5 recorded that the machine's context payload never travels. That was true when it was
written and it is still true of the CLOUD provider. It is no longer true of the local one, and the
reason is the wiring that came after it.

MEASURED, after the production own computer was bound:

- `src/harness/kernel.mjs:177` projects the contract on every step and hands the whole projection
  to `provider.next()`;
- the local provider reduced it to `{ id, kind, granted, error }`, so the prompt carried no
  reading of the machine;
- `context_observe` returns the same shape, and no seam tool reads the machine directly.

So a local mission read this machine through the real bus and then told the model nothing about
it. **D17 - the local provider hands the model a BOUNDED digest; the cloud provider keeps the
shape-only rule.** The engine is loopback-only, the provider already sends tool results to it, and
the cloud path is unchanged and now guarded by its own law.

The bound: `MACHINE_DIGEST_CAP` 6,000 characters for the whole context block, a diff clipped to
1,200, 25 workspace entry names, 10 process rows. A clipped reading says so; a reading dropped to
stay inside the budget is dropped BY NAME. The projection bounds the diff it reads at 8,000
characters (`OWN_COMPUTER_DIFF_CAP`), because `git diff` on the bus has no cap of its own and the
contract is projected on every step.

What this document still does not claim: no real engine has received this. Every law injects a
stub chat and a stub gate.

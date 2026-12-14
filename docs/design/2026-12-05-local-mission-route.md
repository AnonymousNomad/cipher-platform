# The local tier's entry point, and a delegation that runs the counterpart

Date: 2026-12-05
Status: IMPLEMENTED and TESTED with a stubbed engine and stubbed counterparts.
NOT RUN against the real engine. No real cloud counterpart exists yet.
No commit. No key read. No network call. No credit spent.

## 1. The defects this closes, all measured in `src/harness/service.mjs`

1. `delegate()` ran the subtask with **no provider**, so the deterministic fixture answered
   every delegated subtask in BOTH directions. The goal's condition - my local models and my
   three cloud endpoints work the same project through one harness, in both directions - could
   not be true, whatever the route layer published.
2. The delegation receipt **hardcoded** `provider: FIXTURE`, `model_result: NOT_A_MODEL_RESULT`,
   `network_egress: NONE` and `credits_spent: 0`. A real metered counterpart would have produced
   a receipt reporting ZERO credits for a call that spent credits.
3. The subtask was handed `executing_identity: route.model`, so the child's own record named a
   model that never ran while the fixture answered - the provenance blur the seam exists to
   prevent. The parent mission named the fixture; the child named the route.

And a fourth, at the product level: no route could start a local mission with the real local
provider. Every local mission a surface could start ran the fixture.

## 2. What was built

- `src/harness/local-routes.mjs` - the local tier's own route table and handler.
  `POST /api/local/mission`, OPERATOR. Its own receipt log (`state/local/receipts.jsonl`, or
  `CIPHER_LOCAL_RECEIPTS`), so a local mission is never mixed into the cloud journal. It carries
  NO operator state: no slot, no ceiling, no enable flag, because the local tier has none.
- `src/harness/counterpart.mjs` - `createLocalCounterpart`, which builds the local provider for a
  local route and refuses every other tier (`COUNTERPART_TIER_MISMATCH`).
- `src/harness/service.mjs` - `options.counterpart`; the refusal rule in section 3; the child's
  identity taken from the provider that ran it; and a receipt derived from the SUBTASK's own
  reading.
- `src/delegation/specialist-adapter.mjs` - `resolveOwnedRoute` now lives in the route layer. The
  cloud route module's private copy is gone: a second copy of a route decision is a drift waiting
  to be discovered, and only one of the copies would be the truth.
- `src/cloud/routes.mjs` - the cloud service now carries the local counterpart, so a cloud mission
  can hand a bounded subtask to the local tier and that subtask runs the local provider.
- `src/server.mjs` - the local table is dispatched beside the cloud table, with the same
  method-exact, no-silent-fallback rule.

## 3. The refusal rule - the decision worth arguing with

A factory that refuses a route which CLAIMS a real model refuses the delegation outright: a
fixture must never answer under a real route's name.

A route that declares it is NOT a real model keeps its fixture lane, because the fixture is
exactly what that route publishes. Refusing it would have removed a working capability for
nothing, and the receipt would have been no more honest than before.

That is why wiring the counterpart into the cloud service changes nothing for a cloud-to-cloud
delegation today: the only cloud route the route layer publishes is the deterministic fixture
lane, which declares `real_model: false`.

## 4. What the delegation receipt now carries

From the SUBTASK's own reading, never a repeated default: `provider`, `model_result`,
`network_egress`, `egress_host`, `real_model_gate`, `credits_spent`, `cost_state`, `cost_unit`,
`cost_reason`, `usage`. On a refusal nothing ran, and the receipt says `cost_reason:
'NO_SUBTASK_RAN'` with `policy_decision: DENY` and no evidence.

The parent's own reading is untouched: a mission receipt carries what the PARENT spent, and each
delegation receipt carries what its subtask spent. The log is the sum.

## 5. Measured

- 18 of 18 in the two new contracts, written and watched RED first. The RED run failed 8 tests,
  and each failure named the defect: `actual: 'FIXTURE'` where a counterpart ran, `actual: 0`
  where a metered subtask spent 7, `actual: 'stub/cloud-counterpart'` as the identity that ran,
  and `ERR_MODULE_NOT_FOUND` for the route module that did not exist yet.
- Two of the eighteen passed before the change because they guard laws that already held (one
  schema in both directions, and lineage). They were kept as regression guards, not as proof of
  new behaviour.
- 234 of 234 across the cloud, harness and surface neighbours.
- the full canonical suite: 1221 tests, 1216 pass, 0 fail, 5 skipped, 224,896 ms, runner exit 0.

## 6. What this document does not claim

- The local provider has still never driven the real engine. The route's provider factory is a
  measurement seam; every test substitutes the ENGINE behind the REAL provider, so the route, the
  seam, the provider and the shipped parser are all product code - only the engine is a stub.
- No real cloud counterpart exists. The route layer publishes only the deterministic fixture
  cloud lane, so a delegation to the cloud tier still runs that fixture, and the receipt says so.
  Publishing a real cloud route is the remaining piece and it spends credits.
- The production daemon still serves the OLD tree, so `/api/local/mission` is not live until that
  daemon is restarted. It was not restarted.
- Nothing here changes the cloud tier, which is still OFF.

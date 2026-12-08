# Q13 — Cloud terms, confirmed on the official pages

**Answer: both providers are usable for probing without a purchase, and neither is a dependency.
The cloud adapter must treat a rate limit as a first-class answer, not an error.**

## AMD — official pages, PRIOR-OPENED

| fact | value | source |
|---|---|---|
| Token Lab allowance | "Eligible AMD AI Developer Program members receive **5 complimentary Token Lab points with 30 day validity** upon account activation" | developer.amd.com/cloud-credit |
| How usage is measured | in points | same |
| AMD Instinct Developer Cloud | **$100 (~50 hours)**, expires 30 days after activation | same |
| Credit request for Token Lab | **not needed** | same |
| Fireworks AI alternative | **$50**, redeem within 90 days | developer.amd.com/resources |
| Programme membership | free to join | developer.amd.com/ai-developer-program |

**A recorded discrepancy:** a third-party tracker (`that.promo`) recorded the official Token Lab term
changing from 10 points to 5 points on 2026-11-29. The **5-point** figure is what the official page
says now. A third-party tracker is not evidence of a term; the official page is.

## NVIDIA — official page, PRIOR-OPENED

From `build.nvidia.com/rate-limits`:

- "All models on build.nvidia.com are **free to prototype with**."
- "The free tier runs on rate limits — up to **40 requests per minute (RPM)** for most models, with
  **no per-token billing**."

## What this means for the platform

1. **The cloud tier is reachable without a purchase**, so a cloud probe costs credits or rate-limit
   budget, not money — and the owner has already ruled that credits are not a blocker.
2. **Rate limits are a state, not a failure.** A 429 must be reported as "rate limited, retry after
   X", never as "the model failed". The earlier research in this session hit a real 429 from a local
   NVIDIA compatibility proxy ("too many concurrent requests for this NVIDIA account"), which is
   exactly the case.
3. **Prompt caching is a cost control as well as a speed control** on the paid paths, so the prefix
   discipline in Q2 applies to the cloud adapter too.
4. **The cloud tier is not the default path.** The platform's default is local; cloud is a tab, and
   the loop must stay closed — a cloud turn emits the same evidence schema as a local turn.

## What to do

- One adapter interface over AMD, NVIDIA and the owner's MiniMax subscription. Credentials by
  **variable name only**; never a value, never logged, never hashed, never stored by this project.
- Model the rate limit as a typed state with a retry-after, surfaced in the UI.
- Keep cloud identity binding explicit: a cloud model has no artifact to hash, so its dossier
  identity must be built from the provider, the model identifier, the endpoint and the date (Q8).
- Re-check the terms at the start of Phase 7. They have already changed once.

## What not to do

- Do not hard-code a hosted model identifier. The brief records them as UNVERIFIED.
- Do not read, print, log, hash or store a provider key value. Name the variable, never the value.
- Do not treat a free tier as unlimited. 40 RPM is a real ceiling.
- Do not quote a third-party tracker's figure as the term.

## Open issues

- The licence texts for the cloud models were not fetched and must be read before any
  redistribution, embedding or commercial packaging.
- Whether the owner's MiniMax subscription route reaches a specific model is a credential check and
  a separate authorisation.

## Dependencies

Phase 7, Q2 (prefix discipline), Q8 (cloud identity binding).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a key value is logged or hashed by a receipt | a credential leak in an evidence file | name the variable only; the receipt records the variable name |
| a 429 is reported as a model failure | a model is wrongly marked unqualified | rate limit is a typed state with retry-after |
| a term changes and the plan is stale | the platform budgets against a number that no longer exists | re-check the official pages at Phase 7 entry |
| a hosted model identifier is hard-coded | the adapter breaks on a rename | identifiers come from configuration, never source |
| the free tier is treated as the product | the platform silently depends on a rate-limited service | local is the default path; cloud is a tab |

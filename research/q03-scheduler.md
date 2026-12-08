# Q3 — Scheduler

**Answer: one warm slot with prompt caching, continuous batching OFF for the session, and a separate
isolated slot for probes. The scheduler's job on this platform is isolation, not throughput.**

## What the reference implementation offers

From the llama.cpp server documentation (`llama-server(1)`, Debian manpage; `tools/server` README):

| flag | meaning | default |
|---|---|---|
| `-np, --parallel N` | number of server slots | -1 (auto) |
| `-cb, --cont-batching` / `-nocb` | continuous (dynamic) batching | enabled |
| `--cache-prompt` / `--no-cache-prompt` | prompt caching | enabled |
| `--cache-reuse N` | min chunk to reuse via KV shifting | 0 |
| `--slot-save-path PATH` | save a slot's KV cache to disk | disabled |
| `--slots` / `--no-slots` | expose the slots monitoring endpoint | enabled |
| `--kv-unified-per-slot N` | context limit per parallel slot | unset |
| `--endpoint-metrics` | Prometheus-compatible metrics | disabled |

## Why continuous batching is the wrong default here

Continuous batching exists to raise **throughput across concurrent requests**. This platform has one
user, one GPU and one long-lived session that must stay warm. Batching buys nothing there, and it
costs exactly what the platform cannot spare: batch-size variability, which is the same mechanism
that makes prompt-cache reuse nondeterministic (see Q2).

**Decision: continuous batching off for the warm session.**

## The real scheduling problem — probe isolation

Harness Sync will run role batteries while a session is live. That is two workloads on one 6 GiB
card, and the scheduler's actual job is to keep them from hurting each other.

- **Slot 0 is the warm session.** It is never preempted and never evicted by a probe.
- **Probe runs take a separate slot**, with reuse disabled, their own memory namespace, and no write
  access to the session's journals, skills or identity.
- A probe that needs the whole card must **queue**, not steal. The permission prompt already tells
  the owner the estimated time and token cost; queueing is the same honesty applied to the GPU.

## What to do

1. Implement one warm slot plus an explicit probe slot. No general-purpose batch scheduler.
2. Make slot state visible: which slot is warm, how many tokens it holds, what it is doing.
3. Persist the warm slot across a client restart (Phase 3) so a restart does not cost a full prefill.
4. Measure the interference: run a probe while a session is live and record the session's TTFT
   before, during and after. If it moves, that is a finding, not a footnote.

## What not to do

- Do not enable continuous batching "for later". It changes the determinism contract now.
- Do not let a probe share the session's KV pool.
- Do not let a long probe silently delay a live turn. Either queue it or say so in the UI.

## Open issues

- Whether a probe can run at all while a session holds most of the card is a **measurement**, not a
  design assumption. Nobody has tried it.
- Multi-session (two live conversations) is out of scope until the single-session case is measured.

## Dependencies

Q1 (the planner decides whether a second slot even fits), Q2 (reuse policy), Phase 4 (probe ladder).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a probe evicts the warm slot | every live turn becomes a full prefill | slot 0 is never evicted; probes queue |
| a probe writes into the session's memory | the model's journals are contaminated by test text | separate memory namespace, enforced not promised |
| batching changes batch geometry between runs | a scored probe stops reproducing | batching off; probes disable reuse |
| slot state lost on restart | a cold prefill on every client restart | persist the slot, and report when it was not restored |
| the scheduler hides queueing | the owner thinks the platform is slow for no reason | surface the queue state in the UI |

# Phase 4 — close-out

**Date:** 2026-12-08 · **Exit gate: MET** · **Context-engine wiring carried, with owners**

## The exit gate

| condition | state |
|---|---|
| a mission resumes with zero lost receipts | **MET** — the journal is wired into the harness kernel and bound by both services on an explicit resume; a resumed run invokes nothing twice and its evidence stays complete (kernel 2 of 2, journal 4 of 4) |
| an approval executes at most once per durable record, across processes, proven through the real endpoint | **MET** — two processes, one Cipher home, one record; the second is refused with 409 and the durable ledger holds exactly one claim |

## The context engine

| gate | state |
|---|---|
| 4a compaction | built and verified (9 tests); **not wired** into the resident |
| 4b window default | built and verified (7 tests); the 4,096 default is **my proposal**, not a measurement |
| 4c ceiling | **receipt wired** into every turn (turn-ceiling 2 of 2); **ceiling not enforced** — the engine reports thinking as text |
| 4d advisor | built and verified (7 tests); **no reviewer chosen** |
| 4e affordances | built and verified (10 tests); **no surface calls them** |

## What is carried, and why

1. **Compaction wiring.** The resident's messages do not carry the `kind` and `round` the protections
   depend on, so the wiring needs a conservative adapter that protects anything it cannot identify as a
   tool output. That adapter touches the live turn path, and a wrong guess evicts the round the model is
   reasoning about.
2. **The window default.** 4,096 would change live trimming behaviour. The number is mine to propose and
   **his to approve**.
3. **The advisor's reviewer.** Which model reviews decides both the quality of the review and its cost —
   the local resident in a fresh context, or a cloud model. **His choice.**
4. **The affordances.** Steer, Queue, Side Chat, manual Compact and Fork need a session surface, which
   is phase 7's work.
5. **The second transport.** The approval binding has been proven over one endpoint; carrying it across a
   second transport is not started.

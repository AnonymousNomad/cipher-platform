# GATE LEDGER

**Opened 2026-12-08 as phase 1 of the master goal.** One row per exit gate. A status is written only with
evidence; absence is its own state and is never a zero.

**Status vocabulary:** NOT STARTED · RESEARCHED · WRITTEN · IMPLEMENTED · TESTED · VERIFIED ·
OWNER-ACCEPTED · BLOCKED, plus NOT VERIFIED · NOT_TESTED · PRELIMINARY · MEASURED.

**Evidence convention:** one file per gate at `evidence/<phase>-<gate>.md`, each carrying the label of what
it is. A green gate is never visual acceptance, and no claim is written stronger than its evidence.

---

## Gates

| # | phase | exit gate | status | evidence |
|---|---|---|---|---|
| 1 | Baseline | the planning corpus is committed and every gate has a place to put its evidence | **MET** | commit `098e292`, 138 files, working tree clean |
| 2 | Model server | a client killed and restarted mid-session loses no receipt, and the warm slot is either restored or its loss reported | **MET — VERIFIED** | `evidence/phase-02-gate.md` — four client-death cases, a read-back through a second daemon, and an engine-death timeline. Scope: the product has no slot-state field, so "loss reported" means readiness plus the supervisor's exit verdict, not a statement that a prefill was required |
| 3 | Harness Sync | an unknown model is never served silently; a tampered dossier is refused; the adapter's behaviour demonstrably changes when the dossier changes | **MET — VERIFIED** | `evidence/phase-03-identity.md`, `evidence/phase-03-read-path.md`, `evidence/phase-03-onboarding-gate.md` — identity model extended (49 dossier tests), the harness read path proven against the real substrate (5 tests), and the onboarding gate with its probe ladder and remembered permission (16 tests); 174 harness contract tests unchanged throughout. A tampered dossier is refused with no fallback, an unknown model is refused outright, and a probe cannot run without a matching permission or outside a probe namespace. evidence/phase-03-role-change.md proves a role that is a hypothesis in one store is measured in another (2 tests), so the adapter answer demonstrably changes with the dossier. GATE STATUS: tampered-refusal MET, adapter-change MET, unknown-never-silent NOW VISIBLE AT THE SERVING POINT - the engine route states whether its model has evidence, and the role surface empties on a refusal. What is still absent is a routing decision that BLOCKS an unmeasured model: the gate labels rather than blocks, and whether to block is an operator policy question this phase should not answer alone. evidence/phase-03-surface-wiring.md wires the one surface that consumes roles to the dossier (3 tests: unconfigured unchanged, refused empties the list, measured replaces the hypothesis). NOTE: tests/cloud-surface-contract.test.mjs fails 7 of 9 on ENOENT for src/ui/desktop files; git ls-tree HEAD returns zero files there, so those failures pre-date this work and belong to phase 7. evidence/phase-03-serving-evidence.md wires the SERVING point: /api/engine states whether the model actually serving is described by measured evidence, and every chat turn carries the same verdict beside its answer (7 tests, both routes included). An unmeasured model may answer; it may never answer silently. evidence/phase-03-permission-route.md gives the operator a hand: three operator-authenticated routes grant, list and revoke a probe permission (5 tests). No probe exists yet, so a grant currently authorises nothing that can execute. evidence/phase-03-unknown-model-gate.md closes the last enforcement gap: the engine refuses to START a model the roster does not name (4 tests on the rule). CORRECTED 2026-12-08 after evidence/roster-disk-mismatch.md measured that the roster names 19 artifacts that are not on disk: the gate now also requires the FILE to exist. It enforces KNOWN, not MEASURED - an unmeasured model still starts and is labelled at the serving point. **No dossier store exists on this machine, so the honest answer today is NOT_MEASURED - and it is now visible where the model is served rather than inferred.** Uncommitted in both repos: the engine assignment requires the operator's word for a commit |
| 4 | Harness core | a mission resumes with zero lost receipts, and an approval executes at most once per durable record **across processes**, proven by a test that drives the real endpoint | **IN PROGRESS — gate NOT met** | `evidence/phase-04-idempotency.md` — the durable claim exists and is proven across processes (5 tests, including a real two-process race with exactly one winner and one ledger entry). evidence/phase-04-mission-resume.md adds the other half: a mission killed after step 2 in one process resumes in another with exactly one receipt per step, in order, no duplicates (4 tests). evidence/phase-04-approval-wiring.md wires the claim into the approval execute path (3 tests: two bridges with separate in-process state sharing one durable directory, the tool running exactly once; a throwing tool releases the claim). Both services (local and cloud) now BIND the durable ledger beside the operator pending ledger, with the harness contract suite unchanged at 174. THE REAL ENDPOINT IS NOW DRIVEN ACROSS TWO PROCESSES (tests/approval-endpoint.test.mjs): process A opens, approves and executes a record through /api/pending/decide and /api/harness/pending/execute; process B is refused with 409 and the durable ledger holds exactly one claim. Scope stated: no real tool action runs (the kernel refuses with UNKNOWN_TOOL without a mission), and the refusing layer here is the pending ledger result_at, not the claim. GATE 4 IS NOW MET: the mission journal is wired into the harness kernel and bound by both services on an explicit resume (kernel-level 2 tests; a resumed run invokes nothing twice and its evidence stays complete), with the harness contract suite unchanged at 174. Phase 4 is NOT complete: the context-engine mechanisms (4a-4e) exist as verified units and are not wired into the resident turn path, and the approval binding has not been carried across a second transport |
| 4a | Context engine | two-stage loss-aware compaction: tool outputs past 256 KiB archived behind a one-line path receipt, protecting the latest 5 tool rounds, every error result and control states, with no model call and no prefix change; then a quarter of the window reserved for output and a checkpoint at 95% of what remains | **IMPLEMENTED and VERIFIED as a unit — NOT WIRED** | `evidence/phase-04-compaction.md` — 9 tests, each protection proven separately, prefix digest identical before and after, zero model calls, only file writes. Nothing calls it yet: the turn path does not archive |
| 4b | Context engine | a context-window default that is not the maximum, with the rot threshold stated | **IMPLEMENTED and VERIFIED as a unit — NOT WIRED** | `evidence/phase-04-turn-budget.md` — a default equal to or above the maximum is refused; at 8,192 maximum the default is 4,096 and the rot threshold is stated as 3,276 tokens. The 4,096 is a proposal grounded in the measured 4.5-6.8 ms/token prefill, not itself a measurement |
| 4c | Context engine | a single-turn output ceiling that counts thinking, and a receipt that shows reasoning volume | **RECEIPT WIRED and VERIFIED; ceiling NOT ENFORCED** | `evidence/phase-04-turn-budget.md` — every turn now carries the reasoning-volume receipt on its record (turn-ceiling 2 of 2; turn-state 20 of 20). The thinking count is an ESTIMATE and says so, because the engine reports thinking as text. The ceiling is not enforced: callMaxTokens is fixed before the call and the engine does not charge thinking against its budget |
| 4d | Context engine | Advisor: a second model reviews the whole conversation before acting, when stuck, before changing approach, and when the work is believed done, with its own effort and context, without switching the main model | **IMPLEMENTED and VERIFIED as a unit — NOT WIRED, no reviewer chosen** | `evidence/phase-04-advisor.md` — 7 tests: four triggers only, the main model reported unchanged, every conversation item visible to the reviewer, its own effort and context, and a throwing or silent reviewer refused rather than passed. Cost stated: a 2,000-token review is roughly 10 s at the measured prefill rate |
| 4e | Context engine | Steer versus Queue, Side Chat, manual Compact, and Fork session | **IMPLEMENTED and VERIFIED as a unit — NOT WIRED** | `evidence/phase-04-affordances.md` — 10 tests. While a turn is live the delivery mode must be chosen, never defaulted; a queued message is never delivered early; a side chat and a fork leave the parent transcript digest unchanged; manual compact is refused while a turn is live and writes no checkpoint for a refusal. Nothing calls them yet |
| 5 | Memory, identity, skills | one identity across a model switch, shown in a transcript | **IN PROGRESS — gate NOT met** | `evidence/phase-05-memory-layers.md` — work item 1 done: the memory layers are declared as context sources with scope, class, grant and provenance (7 tests; harness contract unchanged at 174). The live home was measured: research/ is EMPTY and helix/ is unassessed. evidence/phase-05-identity-chain.md adds work item 3: identity is versioned, append-only and receipted (6 tests; an unattributed or unreasoned change is refused, and history is never rewritten). The LIVE identity is untouched - every test runs in a temporary directory. evidence/phase-05-skills.md adds work item 4: the skill read path with provenance and review (7 tests; an unreviewed skill is listed and never usable, an anonymous review is refused, and changing the bytes voids the review). Authoring is not built and no product path activates skills. The journal read path now also records a CONTRADICTION as a receipted event that cites the entry sha256, source and date and never rewrites the memory (4 tests). evidence/roster-disk-mismatch.md MEASURED the roster against the disk: 7 present and matching, 2 size mismatches, 19 MISSING, 8 with no file named. Two admissible artifacts that fit this card DO exist (LFM3-Omni-2B at 1.10 GB and the LFM2.6B distill at 1.56 GB), so the exit gate is REACHABLE here without a download or a credential - it needs the binding swapped and the engine restarted per model, which is the next step. The identity chain is now BOUND to both services (service.identityChain and service.identityVersion), binding writes nothing to the operator home, and the harness contract suite is unchanged at 174 |
| 6 | Cloud | each provider emits the same evidence schema as a local turn in the same UI, and no key value is ever read or logged — the second half is a test | NOT STARTED | — |
| 7 | Client | rendered images compared by eye against `references/ui-benchmark-face.png`, with per-region drift measured and reported | NOT STARTED | — |
| 8 | Environment | a sandboxed action provably has no outside effect, and the proof says exactly what it covers | NOT STARTED | — |
| 9 | LIVE | a spoken answer with no network call, every stage timing emitted per turn, and voice refuses to start if any stage cannot run locally | NOT STARTED | — |
| 10 | Integration and record | a clean install from the artifact passes, keyed to the artifact hash, and the record states what is implemented, tested, verified and not verified | NOT STARTED | — |

## Machine budget at the start — MEASURED 2026-12-08

```
RAM total GB: 15.92
RAM free GB: 5.55
GPU: NVIDIA GeForce GTX 1060, 6144 MiB, 714 MiB, 5318 MiB
C: 6.97 GB free of 118.1 GB
E: 87.05 GB free of 818.5 GB
L: 20.2 GB free of 113.01 GB
node: v26.4.0
measured at: 2026-12-08 07:02
```

This is the baseline every later measurement is read against. It is not a claim about what the platform
needs; it is what the box had when the work started.

## Open items carried into the build

- **The full suite shows 1199 tests, 1107 pass, 86 fail**, and the harness core is clean in it. The 86 are
  unclassified, and two confounds are known: the resident engine is not running, and the run's working
  directory was not the project root because the safety policy blocked the change twice. Gate 4 cannot
  close until they are separated.
- **Throughput at the depth the platform uses is now MEASURED** (`evidence/phase-02-throughput.md`): the
  platform's own floor is 1,988 prompt tokens, prefill costs 4.5–6.8 ms/token and dominates every turn,
  decode runs at 15.7–26.5 tok/s. Prefix reuse at depth is still NOT ESTABLISHED — the repeat probe is
  not byte-identical because the platform's history and context-fit change between turns.
- **Phase 2 is closed.** Exit gate MET, throughput measured at the platform's own depth, turn
  telemetry and the loud device report implemented and verified. The one carried item is the reuse
  measurement. Product changes from this phase are uncommitted in `E:\pc-manager` for the owner's review.
- **Telemetry gap G13 is now three-quarters closed** (`evidence/phase-02-turn-telemetry.md`): the turn
  record carries the platform-side TTFT, the exit code and the receipt ids, verified against a live engine,
  with 20 of 20 turn-state tests passing. The reuse measurement is still NOT implemented, and a refused
  governed action still writes no ledger receipt — recorded, not changed.
- **M4 has no published licence text.** The precedent is the M3.1-Flash Community License, read in full on
  2026-12-08. The licence gate in the goal applies before any redistribution, embedding or packaging.

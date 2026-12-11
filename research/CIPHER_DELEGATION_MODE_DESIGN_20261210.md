# Cipher Platform — DELEGATION MODE: local and cloud models working together on one project

**Date:** 2026-12-10
**Status:** DESIGNED from the source and the owner directive. **Nothing here has been built.**
**Companion:** research/CIPHER_OVERSEER_DESIGN_20261210.md — the cloud Advisor and the Cipher Overseer.

## 0. The owner directive this answers

The Advisor is renamed **DELEGATION MODE**. It is not a review pause. The local models must be able to
**communicate with the big models and work together on a project**: small delegation where the cloud model
changes, reviews or debugs something, and full delegation where local and cloud work on the same project at
the same time, with governed checkpoints. The toggles are how much, how long and how deep they may work
together.

Standing instruction for this work: do not drift from the project, verify everything, run actual tests,
never trust the code, always verify it.

## 1. What the product ALREADY has (read from the source, not assumed)

This matters because the delegation mode is mostly an ASSEMBLY of existing primitives. Designing new
machinery where the product already has it would be the drift the owner warned against.

| primitive | file | what it does | provenance |
|---|---|---|---|
| the delegation broker | src/delegation/broker.mjs | mission records, route availability, admission, create/cancel/wait/list/status/summary, receipts | read: exports and the receipt path |
| the cloud route | src/delegation/cloud-adapter.mjs | the cloud specialist route, running through the harness seam with the same journal shape as a local run | read in full |
| the in-house agent runtime | src/delegation/claw-loop.mjs | a bounded, tool-calling agent loop on Cipher own models, inside Cipher own sandbox, through Cipher own bus | read: header and the three laws |
| the local model provider | src/harness/local-provider.mjs | the local route, with cache keys shared across tiers so one receipt schema serves both | read: exports and the cache-key note |
| the mission journal | src/harness/mission-journal.mjs | one receipt per step, a mission resumes without losing receipts | file and earlier gate evidence |
| the idempotency ledger | src/harness/idempotency.mjs | an approval or a step executes at most once per durable record, across processes | measured in phase 4 |
| mandates | src/harness/mandates.mjs | the authority a mission runs with | file name and the harness inspection |
| the write path and write binding | src/harness/write-path.mjs, write-binding.mjs | the scoped write path with a checkpoint, one named file and one named test | the harness inspection |
| the egress guard | src/harness/egress-guard.mjs | what may leave the machine | file name and the harness inspection |
| the cloud meter | src/cloud/meter.mjs | token and cost ceilings, and a refusal instead of a guess | measured in phase 6 |
| the cloud transport | src/cloud/transport.mjs | the OpenAI-compatible transport, with redaction at one exit | measured in phase 6 |

### 1.1 The cloud route is a FIXTURE today, and it says so

The cloud adapter currently runs a deterministic in-process provider called fixture/cloud-tier. Its own
record states: real_model false, model_result NOT_A_MODEL_RESULT, egress NONE, hosted_api_id UNVERIFIED,
and the reason CLOUD_ROUTE_FIXTURE_PROVIDER. Its comment says the hosted candidates are unverified, that no
credential path exists, and that they become routes only when a credential path exists and availability can
say PUBLISHED.

**That is the insertion point.** The delegation mode does not need a new cloud lane: when the owner keys
exist, this adapter is where a real provider replaces the fixture, and the journal shape, the mandates and
the receipts stay exactly as they are.

### 1.2 The local side is already a real agent runtime

The Claw loop laws are the ones the delegation mode needs: the legal universe is fixed for the task BEFORE
the first turn and an intent outside it is refused before execution; the loop is bounded by steps, tool
calls and wall clock; and the specialist gets no more than the task — workspace-scoped paths, no network, no
paid provider. The third law is what a local delegate must keep when a cloud delegate is added beside it.

## 2. The four levels

The level is the DEPTH of the relationship. The caps (how much, how long) are a separate axis, and the
authority the delegate receives is a third. They are deliberately not one dial.

### D0 — OFF (the default)

No delegation. The local model works alone. This is what the platform does today.

### D1 — ASK: the cloud model advises, and cannot write

The local model may send a bounded question, with only the excerpts it names, to a cloud delegate and
receive an answer. The answer enters the local model context as a tool result, exactly like any other tool.

- The cloud side runs with a read-only mandate: no workspace write path, no tools that change anything.
- The request carries the excerpts and nothing else: no raw transcript, no files that were not named.
- The receipt names the provider, the model, the prompt and completion tokens, the cost, the egress and the
  verdict. The Advisor unit already has the shape for this, with its own effort and its own context, and
  the main model reported unchanged.
- This is the case the owner described as the cloud model changing, reviewing or debugging something, and
  it is the smallest thing that can be built and measured first.

### D2 — HANDOFF: the cloud model does a bounded piece of the work

The local model delegates a WORK UNIT with acceptance criteria. The cloud delegate runs it in its own
session with its own tools, and returns a receipt and an artifact.

- The work unit is bounded by the local side: the objective, the acceptance criteria, the excerpts or the
  files it may read, and the wall-clock and token budgets.
- **The cloud side never writes into the operator tree.** Its output comes back as an artifact or a patch,
  and the local side applies it through the governed write path, so every write still passes the write
  binding, the checkpoint and the operator approval.
- The mission journal records the cloud unit as a step with its own receipt, so a resumed mission does not
  run it twice (the idempotency ledger already guarantees at-most-once per durable record, across
  processes).

### D3 — PARALLEL: both sides work on the same project at the same time

The local model keeps building while a cloud delegate works on another part of the same project, and the two
meet at a declared merge point.

**THE TECHNICAL TRUTH FIRST, because it shapes everything.** A remote provider cannot edit the local
filesystem. There is no shared tree. So D3 is not two agents writing one directory: it is the local side
and the cloud side working on the same PROJECT from the same STATE, each in its own scope, and the results
meeting at a merge point where the local side applies the cloud side patch under the write path.

The governed concurrent protocol, in five rules:

1. **DISJOINT WRITE SCOPES.** Each delegate is granted a declared set of paths. The write binding refuses a
   write outside its grant, and it must also refuse a SECOND writer on a path already claimed by the other
   delegate, naming the owner. THIS MUST BE VERIFIED before D3 is built: the write binding exists and is
   proven for a scoped write path with a checkpoint, but the cross-process, cross-delegate claim on one path
   is not yet measured, and the whole level depends on it.
2. **A SHARED BASE, NAMED.** Both sides start from the same named commit or checkpoint, so the merge point
   is a real diff rather than a guess. The base is recorded in both receipts.
3. **CHECKPOINTS AT DECLARED BOUNDARIES.** The harness already has the checkpoint contract (one named file,
   one named test). Each delegate reports at its boundary, and the merge refuses to proceed on a failed
   checkpoint.
4. **A MERGE POINT WITH AN AUTHOR.** The local side applies the cloud patch. The local side is the author of
   the merged result, because it is the side that can verify it against the operator own tests. The cloud
   side proposes; the local side commits.
5. **ONE EGRESS RECORD FOR EVERYTHING THE CLOUD SIDE RECEIVED.** What left the machine is named in the
   receipt, per delegated unit, and the platform measures it with the same two instruments and control the
   phase 8 proof used.

## 3. The toggles, and who owns each

| toggle | what it caps | owner |
|---|---|---|
| HOW DEEP | the level D0 to D3 | the operator, per session; the main model may REQUEST a level but never raise it |
| HOW MUCH | tokens and spend per delegated unit, and the number of units per turn | the operator ceiling, enforced by the cloud meter, which already refuses rather than guesses |
| HOW LONG | the wall clock per unit and per delegation session | the operator ceiling, enforced by the existing bounded loop |
| WHAT MAY BE SENT | the excerpts and files that may leave the machine | the operator, per scope, and recorded in the egress record |
| WHAT MAY BE WRITTEN | the write scope of each delegate | the operator at dispatch; the write binding refuses anything else |

**The rule that keeps this honest: the main model may request delegation, and it may not authorise it.** The
level and the caps are policy; the model asks within them; the meter, the mandates, the write binding and
the approval path decide. A request that exceeds a cap is REFUSED with the cap named, and the refusal is a
receipt, not a failure.

## 4. The model to model conversation

D1 and D2 both need the local model to TALK to the cloud model inside a turn, and that conversation is a
capability like any other:

- A bus capability (class 1, because it spends) that takes a bounded request and returns the cloud answer,
  the receipt and the egress record.
- The request is a SUBTASK REQUEST, which the product already has a shape for: the cloud adapter already
  passes bounded subtask requests with a mission, so the journal can name the counterpart.
- The answer is a tool result, so the local model reads it in its own context and the receipt names it.
- The main model is never switched: the cloud delegate is a different provider, so the local cache is
  untouched. This is the whole reason the delegation mode uses the cloud tier.

## 5. What is genuinely missing, and what each level needs

- **D1 needs:** a real cloud route in place of the fixture (blocked on the owner credentials and a ceiling),
  the bus capability above, and the receipt that carries the egress. The Advisor unit already enforces the
  main model unchanged, the own effort and context, and the refusal on a missing verdict.
- **D2 needs:** the artifact and patch return path from a cloud delegate, the local apply step under the
  write path, and the journal entry that makes the cloud unit one step of the mission.
- **D3 needs, and this is the hard one:** the cross-process, cross-delegate claim on a path, the shared named
  base, the merge point with an author, and the checkpoint refusal on failure. The write binding and the
  checkpoint contract exist; the CONCURRENT claim does not, and it must be measured before the level is
  promised.

## 6. Open decisions, with my recommendation

1. **Level naming.** Recommendation: D0 OFF, D1 ASK, D2 HANDOFF, D3 PARALLEL. The names say what happens,
   not what is enabled.
2. **Who may raise the level.** Recommendation: only the operator, through a policy setting; the main model
   may request a level and the request is refused if it exceeds policy.
3. **The D3 base.** Recommendation: a named checkpoint rather than a commit, because Cipher projects are not
   always one git repository and the checkpoint contract already exists.
4. **Whether the cloud side may see the local transcript.** Recommendation: no. D1 sends named excerpts; the
   whole conversation only goes out if the operator explicitly grants that scope, because a cloud model sees
   whatever it is given.
5. **The default level.** Recommendation: D1 with a small ceiling, and no D3 until the concurrent claim is
   measured and proven.

## 7. Build plan, in order, nothing built yet

- **Stage 1 — the real cloud route.** Replace the fixture with a real provider in the existing adapter, with
  the meter ceiling, the redaction at one exit, the egress record and the same receipt schema. Gate: a live
  cloud unit with a receipt that names the model, the cost and what left the machine.
- **Stage 2 — D1 ASK.** The bus capability, the bounded request, the tool result, the refusal path. Gate:
  the local model asks the cloud model one bounded question and the answer arrives with its receipt.
- **Stage 3 — D2 HANDOFF.** The artifact and patch return, the local apply under the write path, the journal
  step. Gate: a delegated work unit completes and its result is applied by the local side under approval.
- **Stage 4 — the concurrent claim.** The cross-process path claim, the shared base, the merge point. Gate: two
  delegates on one project, one path, one refusal, one merge, measured.
- **Stage 5 — D3 PARALLEL on a real project.** The first governed parallel run on a game project, with the
  checkpoints and the egress measured.

Each stage carries its own evidence file and its own gate, in the ledger discipline the platform already
uses. Nothing is built until the owner corrects this design.

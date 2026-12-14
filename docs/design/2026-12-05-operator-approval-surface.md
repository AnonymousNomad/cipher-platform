# The operator approval surface for a harness tool call - designed 2026-12-05

**Status: sections 1-11 WRITTEN; sections 10 and 11 IMPLEMENTED and TESTED (contracts green), not owner-accepted.
The local seam now binds a production own computer for one operator-configured project (section 11), so an
approved write lands with a checkpoint, a named test and measured hashes. On an unconfigured machine there is
no own computer and an approved write still refuses by name; the cloud seam is unchanged. The installed
product's actor question is open and is the operator's decision, not a defect (section 11.6).**

Companion to `docs/audit/2026-12-05-write-binding-reachability.md` (the measurement) and
`docs/design/2026-12-05-harness-write-binding.md` (the binding this design would make reachable).

## 1. What the reads established

Four facts, all from the current tree.

1. **No product route supplies an approval.** All five `runMission` call sites pass none:
   `src/harness/local-routes.mjs:87`, `src/cloud/routes.mjs:178`, `src/cloud/routes.mjs:204`,
   `src/delegation/cloud-adapter.mjs:133` and `src/harness/service.mjs:408` (the delegate subtask).
   `src/pending.mjs` has no connection to the harness seam. The write path is therefore unreachable.

2. **An operator policy is silently overridden.** `DEFAULT_POLICY_BY_CLASS['write-file']` is `ASK`
   (`src/harness/schema.mjs:22-31`). `policyVerdict` (`src/harness/kernel.mjs:15-21`) returns `ALLOW` for a
   REGISTERED `write-file: ALLOW` policy regardless of approval - but the seam passes
   `approval: input.approval || null` into the kernel call (`src/harness/service.mjs`, in `runMission`) and
   the binding refuses `FILE_WRITE_APPROVAL_REQUIRED` without `approval.by`. The operator's policy entry
   therefore has no effect, and nothing says so.

3. **The seam's approval is unbound.** `policyVerdict` reads `approval.by` and nothing else. A mission-level
   approval authorises EVERY `ASK`-class call in that mission, including a write the operator never saw.

4. **The kernel accepts an approval from the provider.** `src/harness/kernel.mjs:130` reads
   `decision.approval || approval`, and `decision` is what `provider.next()` returned - the model side.
   `src/harness/local-provider.mjs:231` states "NO APPROVAL IS EVER RETURNED"; the local provider keeps that
   promise by hand and the kernel does not enforce it. `src/doctrine/developer-way.mjs:42` says
   "No self-approval."

## 2. What already exists, and is reused

The product already has an operator approval surface, built for the resident's capability layer:

- `src/pending.mjs` - an append-only JSONL ledger at `homePath('state', 'pending.jsonl')`.
  `openPending({ kind: 'approval', capability, args, args_summary, ... })`,
  `decidePending(id, { decision, by })`, `recordResult(id, result)`, `OPEN_CAP = 32`,
  `OPEN_TTL_MS = 24 h`, `expireStale()`.
- **Its central law is the one the seam is missing.** The arguments are stored BYTE-EXACT and, in the
  module's own words, "come from the record, never from the operator's approval request - so approving a
  pending action cannot smuggle in different arguments." `projectPending` withholds `args` from every
  surface and sets `args_withheld` instead.
- `src/resident.mjs:3503-3539` - on a governance refusal the resident opens the record with
  `capability: blocked.tool` and `args: blocked.args`, then tells the operator to approve in WAITING ON YOU.
- `src/authority.mjs:89` - `decide(name, { approval })`: `approval === true` is per-call, and a standing
  grant is by capability NAME. That is a different layer from the kernel's matrix, which is by CLASS.

**D0 - the seam uses this surface. No second approval UI, no second ledger, no second vocabulary.**

Reason: a second surface would be a second way for an approval to be unbound, and the pending ledger already
solves the hard part - arguments the approval cannot rewrite.

## 3. The decisions

**D1 - an approval is bound to what it authorises.**
A harness approval carries `{ by, pending_id, tool_id, args_sha256, mission_id, issued_at }`. The kernel
refuses an approval whose `tool_id` is not the tool being called, or whose `args_sha256` is not the hash of
the arguments being passed, with `APPROVAL_SCOPE_MISMATCH`. An unbound `{ by }` no longer satisfies an `ASK`
class.

**D2 - the kernel never takes an approval from a provider.**
`decision.approval` is removed from `src/harness/kernel.mjs:130`. A provider is the model side. The local
provider already refuses to return an approval; the kernel enforces it for every provider, so the property
no longer depends on a provider behaving well.

**D3 - the seam's `approval` input is a pending record id, never a hand-built object.**
A caller cannot construct an approval in memory. The seam reads the record, requires `status === 'approved'`,
`kind === 'approval'` and `capability === tool_id`, and builds the bound approval from the RECORD's byte-exact
arguments.

**D4 - the shape is mid-mission suspension, not mission-start approval.**
An operator cannot approve arguments that do not exist yet, so a mission-start approval can only authorise a
CLASS - which is exactly the unbound approval D1 removes. The kernel hits `ASK`, the seam opens a pending
approval record carrying the proposed arguments byte-exact, the mission SUSPENDS, and the operator decides.
This is the resident's own pattern (`src/resident.mjs:3493-3539`) applied to the seam.

**D5 - the binding's per-call requirement wins over a registered ALLOW policy, and the refusal says so.**
The fail-closed rule stands. What changes is that the refusal names BOTH rules, so a reader sees that a
registered `write-file: ALLOW` policy was overridden rather than honoured. A product control that is silently
ignored is the defect; the security posture is not being changed.

## 4. The laws the contract must hold

| Law | What it asserts |
|---|---|
| L1 | an unbound `{ by }` approval does not satisfy an `ASK` class - `APPROVAL_SCOPE_MISMATCH` |
| L2 | an approval naming a different `tool_id` is refused |
| L3 | an approval whose `args_sha256` differs is refused - arguments cannot be rewritten between approval and execution |
| L4 | a provider-supplied `decision.approval` is ignored; the call is refused as if no approval existed |
| L5 | an `ASK`-class call opens a pending approval record carrying the proposed arguments byte-exact |
| L6 | the record's `args` are withheld from every projection (`args_withheld`) |
| L7 | an approved record lets exactly that call run, exactly once |
| L8 | a denied record records the refusal in the run evidence and the mission CONTINUES - no silent stop |
| L9 | a second decision on a decided record is refused (`PENDING_ALREADY_DECIDED`) |
| L10 | a suspended mission that is never decided expires on the TTL and the run records that; it does not hang |
| L11 | the run evidence names who approved (`approval_by`) and which record (`approval_pending_id`) |
| L12 | a registered `write-file: ALLOW` policy overridden by the binding produces a refusal naming both rules |

## 5. What must be verified before any code

- `POST /api/pending/execute` - whether an approved record is executed from the RECORD's arguments. The
  reachability audit says it "runs a capability from the pending record"; this turn did not read the route.
- Whether an approved resident approval actually RESUMES suspended work, or only records a decision. D4 needs
  a resume, and if the resident has none, the seam needs the first one.
- **Whether a mission can suspend and resume at all.** `kernel.runMission` is one `await` over a
  `while (step < maxSteps)` loop (`src/harness/kernel.mjs:99` onward); nothing in it yields to an operator.
  This is the largest unknown and it decides whether D4 is a small change or a new mechanism.

## 6. Honest labels

WRITTEN: this document. IMPLEMENTED: nothing. TESTED: nothing. The write path stays unreachable until D1-D5
are built, and no operator policy is honoured for `write-file` today. That is recorded, not hidden.

One housekeeping note: the tier-exclusion registry added on 2026-12-05 shifted the line numbers inside
`src/harness/service.mjs` below the own-computer refusal, so any `service.mjs` citation above that point in
the reachability audit is now off by about twenty-seven lines.


## 7. VERIFIED 2026-12-05 - the three unknowns, answered from the code

**Status: the design is now implementable. Nothing in this section is implemented.**

### 7.1 The unknowns, answered

| Unknown | Answer |
|---|---|
| Does `POST /api/pending/execute` run from the RECORD's arguments? | **Yes.** `src/server.mjs:530-547` reads the record, requires `kind === 'approval'`, a `capability` and `status === 'approved'`, then calls `invokeOperatorApproved(rec.capability, rec.args || {})`. Its own comment: "The capability and its arguments come from the PENDING RECORD, never from this request: the operator cannot inject either." |
| Does an approved approval RESUME suspended work? | **No.** Nothing resumes an approval. `src/resident.mjs` only ever OPENS a request (lines 3507 and 3873); `src/router.mjs:1279-1281` resumes QUESTIONS only, through `resolveByAnswer`. The model is decide, then execute from the record. |
| Can a mission suspend and resume? | **No.** `src/harness` has no suspend or resume of any kind - the only `pending` there is an unrelated transcript variable in `local-provider.mjs`. `kernel.runMission` is one `await` over a `while (step < maxSteps)` loop. |

### 7.2 D4 is REVISED, and it removes the need for a new mechanism

The original D4 proposed mid-mission suspension. The reads show the product's approval model is **decide, then execute from the record**; there is no resume anywhere, and building the first one would be a new mechanism with no precedent in this codebase.

**D4 (revised) - the seam OPENS the record and names it; the operator's existing surface executes it.**
When the kernel answers `ASK`, the seam opens a pending approval record carrying the proposed arguments byte-exact, records `approval_pending_id` in the run evidence, and the call is refused exactly as it is today (`APPROVAL_REQUIRED`). The mission does not suspend and does not hang. The operator decides in WAITING ON YOU and the record executes. This is the resident's own pattern, unchanged, and it needs no new mechanism.

### 7.3 A NEW finding - the execute route cannot run a HARNESS tool

`/api/pending/execute` dispatches through `invokeOperatorApproved(name, args)` (`src/workstation/index.mjs:775`), which runs the Assignment gate, then Authority with `approval: true`, then the WORKSTATION capability `cap.fn(effectiveArgs)`.

The harness's tool ids are not workstation capabilities: the seam registers `file_write` (`SERVICE_TOOLS` in `src/harness/service.mjs`) while the write path itself drives the bus with `fs_write` (`src/harness/write-path.mjs:67-70`). A record whose `capability` is a harness tool id would be dispatched to a workstation capability that does not exist under that name.

**This is not a second write path.** `src/harness/write-path.mjs:21` requires a bus carrying BOTH `bus.invoke` and `bus.invokeOperatorApproved`, and drives `fs_write` and `terminal_execute` through that operator-approved bus. The harness write path is a governed layer ON TOP of the workstation bus, not a rival to it.

**D6 - an approved HARNESS record executes through the seam, not through `/api/pending/execute`.**
`/api/pending/execute` stays exactly as it is for workstation capabilities. The seam needs its own execute path for harness tools, or the approval surface would run something other than the path the goal names.

### 7.4 The blocking defect - the operator had no working approval path at all

The surface D0 says to reuse was BROKEN. This is now fixed.

MEASURED: `src/ui/constellation/cipher-pending.js` called `/api/pending/execute` on a record that was still `open`, and never called `/api/pending/decide` for a record that has a capability. The route requires `status === 'approved'` and answers `409 NOT_APPROVED`; `apiPost` throws `HTTP_409`. Lines 105 and 111 of that file are the only callers of either route anywhere in `src/ui`, and the desktop approval card (`src/ui/desktop/command-centre.js:882-915`) is read-only. **Every approval the resident opens carries a capability, so every one of them hit the dead button.**

FIXED: `decide()` now decides the record first and executes second. The security property is untouched - the execute call still carries only the id, and the capability and arguments still come from the record.

| Step | Result |
|---|---|
| Contract | `tests/constellation-pending-approval-contract.test.mjs`, 6 laws, 9,119 bytes |
| First RED | 6 tests, 2 pass, 4 fail - but L3 failed for a TEST defect (`assert.equal(null, undefined)` under `node:assert/strict`), not the product's |
| Corrected RED | 6 tests, 3 pass, 3 fail - L1, L2, L6, the three that assert the approval actually works |
| GREEN | 6 tests, 6 pass, 0 fail, exit 0 |
| Neighbours | 8 files, 92 tests, 92 pass, 0 fail |
| Full suite | 1355 tests / 1350 pass / 0 fail / 5 skipped, exit 0, 293.6 s |

The fake server in that contract mirrors `src/server.mjs:530-547`, including the 409, so the broken panel could not have passed it.

### 7.5 What is still unknown before the seam is built

- Whether the Assignment gate and Authority should apply to a harness tool executed from an approved record, and how the seam reports them. `invokeOperatorApproved` applies both; the seam's `policyVerdict` applies neither.
- Whether a harness tool id should be registered as a workstation capability so the existing route can reach it, or whether the seam needs its own execute route (D6).


## 8. IMPLEMENTED 2026-12-05 - D2, the self-approval door, is closed

**Status: IMPLEMENTED and TESTED. Not owner-accepted.**

D2 was the one part of this design that was a hole rather than a missing feature, so it was built
first and on its own.

### 8.1 What was measured

`src/harness/kernel.mjs` read the approval from the PROVIDER's decision in two places:
`policyVerdict(registries, patchTool, decision.approval || approval)` and
`invokeTool(toolId, args, { approval: decision.approval || approval })`.

The provider is the model side. `src/harness/local-provider.mjs:231` states "NO APPROVAL IS EVER
RETURNED" and keeps that promise by hand; the kernel enforced it for no other provider.
`src/doctrine/developer-way.mjs:42` says "No self-approval."

A grep of the whole tree found NO producer of `decision.approval` - not the cloud routes, not the
seam, not one test. The only approvals in the product are the mission-level `input.approval` and a
direct `invokeTool(..., { approval })`. An unguarded door that nobody uses is still an unguarded door.

### 8.2 What was built

Both reads now take the operator-side approval only. The change is two lines plus the reason, in
`src/harness/kernel.mjs`.

### 8.3 Evidence

| Step | Result |
|---|---|
| Contract | `tests/harness-no-self-approval-contract.test.mjs`, 6 laws, 6,584 bytes |
| RED | 6 tests, 3 pass, 3 fail - and the failures were the proof: L1 expected false and got TRUE (the self-approved write ran); L2 expected null and got 'model' (the evidence named a model as the approver) |
| GREEN | 6 tests, 6 pass, 0 fail, exit 0 |
| Neighbours | 17 files, 170 tests, 170 pass, 0 fail |
| Full suite | 1361 tests / 1356 pass / 0 fail / 5 skipped, exit 0, 267.6 s |

L3 and L4 are the guards that matter: the mission-level approval and the direct `invokeTool`
approval still authorise, so the operator path was not narrowed by closing the model's.

### 8.4 D6 answered - the execute route cannot run a harness tool, and refuses cleanly

`REGISTRY` in `src/workstation/index.mjs:50` is a static name-to-function table, and an unknown name
returns `{ ok: false, error: 'UNKNOWN_CAPABILITY', name }` (`:617`). So a harness tool id cannot
execute through `/api/pending/execute` today - and it also cannot do anything wrong: it refuses
cleanly rather than dispatching somewhere unintended.


## 9. DECIDED 2026-12-05 - the last two unknowns, answered from the code

**Status: DECIDED. Nothing in this section is implemented yet.**

### 9.1 The two unknowns of 7.5, answered

| Unknown | Answer |
|---|---|
| Should the Assignment gate and Authority apply to a harness tool executed from an approved record, and how does the seam report them? | **They already apply, one layer down, and the seam must REPORT them instead of re-applying them.** |
| Register a harness tool id as a workstation capability, or give the seam its own execute route? | **The seam gets its own route. A harness tool id is NOT registered as a workstation capability.** |

### 9.2 The decisions

**D7 - the workstation gates apply where they already apply, and the seam reports them.**

MEASURED: every mutation the harness write path performs goes through the workstation bus's
operator-approved entry. `src/harness/write-path.mjs:67` (the checkpoint), `:70` (the write) and
`:78` (the named test) each call `bus.invokeOperatorApproved(...)`, which is
`src/workstation/index.mjs:775` -> `invokeCapability(name, args, { operatorApproved: true })`, which
runs the Assignment gate (`:647`) and then Authority with `approval: true` (`:663`). The reads go
through `bus.invoke` (`:763`), which runs the same two gates without an approval. The harness matrix
(`src/harness/kernel.mjs:15-22`) applies neither, and it is not a third copy of them: it is the
harness's own class matrix.

So the seam does NOT re-apply Assignment or Authority to a harness tool. A second, differently shaped
gate on the same action would be a second decision to drift. What the seam must do is REPORT the lower
gate. MEASURED GAP: `src/harness/write-path.mjs` keeps only `write.error` from the envelope, so an
Assignment denial (`PROJECT_NOT_ASSIGNED`) or an Authority refusal (`AUTHORITY_REQUIRED`) is flattened
to `WRITE_FAILED` and the verdict the bus already knew is lost. `src/harness/own-computer.mjs:62`
`gateRefusal(envelope)` already extracts exactly that verdict, and the write path does not use it. The
fix is to carry `gate: gateRefusal(envelope)` on every bus call the write path makes, so an approved
record's refusal names the real gate.

**D8 - a harness tool id is not a workstation capability.**

MEASURED: the seam registers `file_write` (`src/harness/service.mjs:82`) while the write path drives
the bus with `fs_write` (`src/harness/write-path.mjs:67-70`). `REGISTRY` in
`src/workstation/index.mjs:50` is a static name-to-function table, and an unknown name returns
`{ ok: false, error: 'UNKNOWN_CAPABILITY', name }` (`:617`). Registering `file_write` there would create
a SECOND way to run the same action - one that does not pass the kernel matrix and does not carry a
bound approval. The seam therefore owns `POST /api/harness/pending/execute`, and
`/api/pending/execute` stays exactly as it is for workstation capabilities.

**D9 - the seam refuses a hand-built approval by name.**

MEASURED: `src/harness/service.mjs:550` passes `approval: input.approval || null` into the kernel, and
no product route supplies one (section 1). After D1 an unbound object authorises nothing, so accepting
one silently would be a control that is ignored without saying so. The seam answers
`MISSION_APPROVAL_NOT_ACCEPTED` and runs no mission on it, so the matrix asks and the seam opens the
record.

**D10 - the execute route runs the LOCAL seam.**

`file_write` and `terminal_execute` are `execution: 'local'` (`src/harness/service.mjs:82-83`), so the
local seam is the instance whose bindings can perform them. An approval is bound to a tool and to its
arguments, not to a tier. A record whose mission the local seam no longer knows still executes the
tool; only the bindings that need that mission's context refuse, and they refuse by name
(`MISSION_CONTEXT_UNAVAILABLE`).

### 9.3 A SECOND, INDEPENDENT reason the write path cannot land a byte

MEASURED 2026-12-05, whole-tree grep: `ownComputer:` appears in exactly two places - the seam's own
read (`src/harness/service.mjs:224`) and one test (`tests/harness-own-computer-binding.test.mjs:56`,
`:80`, `:89`). `localService` (`src/harness/local-routes.mjs:59-67`), `cloudService`
(`src/cloud/routes.mjs:59-67`) and the delegation adapter's service
(`src/delegation/cloud-adapter.mjs:132`) all omit it.

So in production `createFileWriteBinding` is built with `bus: null` and `roots: []`, and an approved
`file_write` answers `FILE_WRITE_NO_BUS` (`src/harness/write-binding.mjs:56`). The write path is
therefore unreachable for TWO independent reasons, and this build closes ONE of them:

1. no approval path - closed by this build;
2. no production service binds an own computer - NOT closed by this build, and not a defect in the
   approval surface.

The roots decision, on the record before it is built: the harness's write roots must come from the
product's own registry and never from a request - `projectRoots()` in `src/containment.mjs:71` reads
the operator's registered projects, and the operator exclusion never becomes a root even when the
registry names it. The checkpoint root stays the binding's own default under `CIPHER_HOME`
(`src/harness/write-binding.mjs:48`). Wiring it is a separate change with its own contract, and it
widens what the product reads and writes on this machine, so it is announced before it is built.

## 10. What the build measured, and the decisions it forced

IMPLEMENTED and TESTED 2026-12-05. Green: the seam's approval surface (16 laws), the execute route
(12 laws, a real server over real HTTP against the real ledger), the panel's endpoint choice
(10 laws) and the pending projection (9 laws). What is NOT true is named in 10.4.

### 10.1 The route runs the seam that OWNS the mission (D11 revises D10)

D10 said the execute route runs the local seam, because `file_write` and `terminal_execute` are
`execution: 'local'`. That is true of the TOOL and false of the RECORD: an approval is bound to a
tool and to its arguments, and the record's mission may belong to the cloud seam.

MEASURED, and it is a defect rather than a preference: `approvalInvoke` resolved the mission context
with `contexts.get(mission_id)` and passed whatever came back - including `null` - into
`internalInvoke`. `internalInvoke` refuses a null context only for `context_observe` and
`mission_manifest`, so an approved record naming a mission the seam never ran EXECUTED THE WRITE.
The red law proved it: L16 expected `false` and got `true`.

- **D11 - the record names the tier that asked, and the route runs the seam that owns the mission.**
  The seam's per-run hook adds `tier` and `execution` to the record's context, and the route answers
  `executed_by`. A record that names no tier is executed by the local seam.
- **D12 - a seam executes only the missions it ran.** `approvalInvoke` answers
  `MISSION_CONTEXT_UNAVAILABLE` when the record's mission is unknown to it. A write can no longer
  land behind a mission that never asked for it, and a wrong-seam execution is observable instead of
  silent.

### 10.2 The ledger is bound only where a record can be executed (D13)

`pending` is injected into `localService` and `cloudService`, so an ASK-class call opens a record the
operator decides. It is NOT injected into the delegation adapter's service
(`src/delegation/cloud-adapter.mjs:132`): that service is created per task and its contexts die with
the task, so a record it opened could never be executed - a dead-end approval, the defect class the
panel fix removed. It refuses `NO_PENDING_LEDGER_BOUND` instead, and the route contract asserts both
halves of that wiring (L11 bound, L12 not bound).

### 10.3 A SECOND copy of the arguments reached the browser

MEASURED with a probe against the real route: the response body carried the record's argument text
at `.pending.result.call.args.text`. The kernel's evidence row keeps the arguments of the call it ran,
the bridge records that whole result on the ledger, and `projectPending` withheld only the top-level
`args`. The ledger may hold the arguments; a response may not. `projectPending` now withholds the
row's own arguments too and says so with `call_args_withheld`. The law was added to the projection's
own contract, RED then GREEN.

### 10.4 What is still not true

No production service binds an own computer, so an approved `file_write` still answers
`FILE_WRITE_NO_BUS` (section 9.3). The approval path is complete; the write path is not reachable
until that wiring is built. It is announced before it is built, because it widens what the product
reads and writes on this machine.

## 11. IMPLEMENTED 2026-12-05 - the production own computer is wired, scoped and gated

The second reason the write path could not land a byte (section 9.3, reason 2) is closed for the
local seam. It is closed narrowly, on purpose: one operator-configured project, the real workstation
bus, and no change at all to the cloud seam.

### 11.1 What was measured before anything was built

- **No production service bound an own computer.** `localService` and `cloudService` were both built
  with no `ownComputer`, so the seam answered `FILE_WRITE_NO_BUS` for an approved write and a
  mission's context carried only the session.
- **`projectRoots()` is not a scope.** MEASURED on this machine: 31 roots, every one a discovery-scan
  entry (`schema: cipher-project-registry/1`, generated 2026-10-28, `status: DISCOVERED_UNASSIGNED`),
  owned by six different workers, and the first root is arbitrary (`E:\NomadicCreedGodotRPG`).
  Declaring all 31 would tell a model its workspace is a project it may not even read, while the
  write path's containment would accept all 31.
- **The seam's own-computer shape is one root and one repo**, so a single project is also the only
  scope it can declare honestly.
- **Binding one to the cloud seam would refuse every cloud mission.** `src/harness/service.mjs`
  refuses any mission whose execution is not local once an own computer is bound
  (`OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION`).
- **The checkpoint root must already exist.** `src/workstation/v0/fs.mjs` resolves a root's real path
  before it writes.
- **A gate refusal was reported as a missing file.** The write path's before-hash refusal answered
  `TARGET_NOT_FOUND`, so an Assignment refusal could reach the operator as an absent target. No test
  anywhere expected `TARGET_NOT_FOUND` for a refusal.

### 11.2 The decisions

- **D14 - the scope is ONE operator-configured project, and the earlier roots decision is REVISED.**
  `CIPHER_HARNESS_PROJECT`, read when the factory is called.
- **D15 - no own computer at all when nothing is configured.** Unset, blank, relative, or inside the
  operator exclusion returns `null`; the seam then stays exactly as it was and an approved write
  refuses by name. The module does not probe the filesystem to decide, and it never decides
  ownership: the Assignment gate, the Authority gate and the receipt ledger decide live, per call.
- **D16 - the local seam only.** The module is shared (one roots decision, one bus) and bound only on
  `localService`. The cloud seam keeps session-only context and answers `FILE_WRITE_NO_BUS` for an
  approved write.
- **The factory creates the checkpoint root** (`CIPHER_HOME/state/write-checkpoints`, recursive)
  because the bus resolves a root's real path before writing. It is Cipher's own state, never inside
  a project, never inside the exclusion, and it is created only after every null check.
- **A gate refusal is not a missing file.** The before-hash refusal now carries the gate's own code
  and verdict: `{ ok: false, state: 'REFUSED', error: beforeHash.error || 'HASH_FAILED', gate:
  beforeHash.gate || null, target }`.

### 11.3 What was built

- `src/harness/production-own-computer.mjs` (new): `PRODUCTION_OWN_COMPUTER_SCHEMA`, the env name,
  and `createProductionOwnComputer()` - the real workstation bus (`invoke`,
  `invokeOperatorApproved`), one root, one repo, `paths: []`, `namedFiles: []`, and the checkpoint
  root.
- `src/harness/local-routes.mjs`: imports the factory, adds
  `localRouteInternals.createOwnComputer`, and passes
  `ownComputer: localRouteInternals.createOwnComputer()` into `localService`. Not bound on
  `cloudService`.
- `src/harness/write-path.mjs`: the gate refusal above.

### 11.4 Evidence

The contract was written RED first: `tests/harness-own-computer-production-wiring.test.mjs`, 16 laws,
a hermetic scratch Cipher home, scratch Mesh root and scratch storage projection.

| measurement | result |
|---|---|
| RED, before the module existed | 16 tests, 1 pass, 15 fail, exit 1 - every failure `production-own-computer.mjs must load: Cannot find module` |
| GREEN, after the build | 16 / 16, exit 0 |
| the one law green on the RED run | L12, the cloud guard - labelled a GUARD in the contract, not new behaviour |
| `tests/harness-*.test.mjs` | 167 / 167, exit 0 |
| `tests/phase4-*.test.mjs` | 16 / 16, exit 0 |
| `tests/pending*.test.mjs` | 17 / 17, exit 0 |
| `tests/constellation-*.test.mjs` | 11 / 11, exit 0 |
| full suite at concurrency 2 | 1437 tests, 1432 pass, 0 fail, 5 skipped, exit 0, 0 failing lines, 288.8 s of task wall clock |

The suite grew by exactly the 16 new laws (1421 -> 1437), so the full run includes the new contract.
All four files were last modified before that run started and the newest file under `src/` and
`tests/` is older than the run, so the numbers describe this tree. The audit record carries their
content hashes.

### 11.5 What the green laws prove

- no own computer at all when nothing is configured, and a blank or relative value is refused rather
  than resolved against the working directory (L2, L3);
- the operator exclusion never becomes a root (L4);
- the scope is exactly the configured project, and building creates the checkpoint root and nothing
  else under Cipher home state (L5, L6);
- the environment is read when the factory is called, not when the module loads (L7);
- the bus is the real workstation and the Assignment verdict travels on the envelope - `ALLOWED`,
  `ACTIVE_ASSIGNMENT_MATCH`, actor `minimax`, tier `content-read` (L8);
- a project another worker owns is refused `PROJECT_NOT_ASSIGNED` by name, with `live_owner: 'luna'`
  (L9);
- a configured path that is no registered project still builds, and the bus refuses it
  `PATH_OUTSIDE_ASSIGNED_SCOPE` (L10);
- the local service binds it, and a local mission projects the six own-computer sources through the
  real bus (L11);
- the cloud seam is unchanged: a remote mission still runs and is handed no machine (L12, guard);
- **an approved write lands end to end** - ASK, operator decision, `executeApproved`, the file on
  disk, a checkpoint holding the prior bytes, a named test with `exit_code 0`, measured before and
  after hashes, and the outcome recorded on the record (L13);
- a write outside the configured project is refused `PATH_ESCAPE` with nothing written (L14);
- a write into another worker's project is refused `PROJECT_NOT_ASSIGNED`, with the gate verdict
  reaching the projection and nothing written (L15);
- the local route builds its own computer through the shared factory, so an unconfigured machine has
  none (L16).

### 11.6 What is still not true

- **The installed product's actor cannot write the operator's project today.** MEASURED: the
  production daemon declares `CIPHER_PRODUCTION=1`, so `actorWorker()` is `cipher`, and the live Mesh
  ledger holds `pc-manager` ACTIVE under `minimax` (`cipher` owns only `black-vector`). A production
  daemon's approved write into `E:\pc-manager` is therefore refused `PROJECT_NOT_ASSIGNED` until the
  actor/assignment question is decided, and the Mesh forbids two ACTIVE owners
  (`ASSIGNMENT_CONFLICT`). This is a governance decision for the operator; the ledger was not
  touched.
- **The cloud tier has no own computer and no write bus.** Binding one would refuse every cloud
  mission, so a cloud mission's approved write answers `FILE_WRITE_NO_BUS` by name. Widening that - a
  cloud model writing to this machine after operator approval - is an operator decision.
- **The seam is process-wide and single-project.** The scope is frozen when `localService` is built
  at module import, so a project commissioned afterwards is out of scope until a restart, and there is
  no per-mission project selection. Ownership is still checked live per call.
- **The own computer names no file contents** (`paths: []`, `namedFiles: []`): a mission sees the
  workspace listing, git, processes, resources and session, and the seam's `context_observe` has no
  targeted read.
- **Whether `git_diff` is bounded was NOT verified.** `src/workstation/v0/git.mjs:172` runs
  `git -C repo diff` and the read of the function's tail was cut, and the context projection now
  carries the repo diff on every local mission.
- No commit was made, nothing was installed, no model was called, no network egress, no credit spent,
  no key read.

# HARNESS INSPECTION — 2026-12-08

**What this is:** the inspection the owner asked for before he sets the master goal. He asked whether his
harness is solid, whether it needs a proven advance, or whether it needs adjustments.

**The verdict: the mechanism is solid. One layer is weak. It needs adjustments, not an advance and not a
rebuild — and three things I told him earlier were wrong.**

---

## What I inspected

| what | where | size |
|---|---|---|
| the harness core | `E:\pc-manager\src\harness` | 19 files, 151,315 B |
| the orchestrator | `E:\pc-manager\src\resident.mjs` | 206,545 B, one file, last edited 2026-12-05 |
| the rest of the product | `E:\pc-manager\src` | 33 `.mjs` files |
| the tests | `E:\pc-manager\tests` | 161 files, 1,374,973 B |
| the path boundary | `src\containment.mjs`, `src\workstation\v0\fs.mjs` | read |
| the cloud layer | `src\cloud\providers.mjs` | read |

The 2026-12-07 research note recorded this harness as 19 files and 151,315 B. **That matches the disk
exactly**, so the note described this code, not an older state.

## What I measured, this session

- **The harness contract tests pass.** 17 harness test files, **174 tests, 174 pass, 0 fail**, 81.4 seconds,
  exit code 0. This is the first hard pass/fail evidence in this lane.
- **The working tree was clean before and after**, so the run changed nothing.
- **The dossier is not wired.** A search of every file under `E:\pc-manager\src` for `dossier`,
  `covert-dossier`, `qualification_for_env` and `eligible_roles` returns **zero files**. I re-ran this
  myself rather than trusting the earlier note.
- **`package.json` declares no dependencies at all** — no runtime and no dev dependencies.
- Node on this machine is v26.4.0.

## What is solid, and the evidence for each

**1. The six registries are real, with validators.** `schema.mjs` defines `model, context, tool, policy,
mission, evidence`; every entry is validated, frozen on insert, and a duplicate id is rejected. The law is
stated in the file: nothing reaches the network or the filesystem except through a registry entry.

**2. The default policy fails closed.** `read` and `observe` are ALLOW; `write-file` and `write-process` are
ASK; `network`, `credential`, `model-swap`, `provider-change`, `production-restart` and `install` are DENY
until a policy entry says otherwise.

**3. An approval is bound to what it authorises.** `approvalScope` requires `pending_id`, `tool_id` and
`args_sha256`, and checks all three against the call in front of the kernel. An approval that names another
tool, or another set of arguments, authorises nothing. This is the exact discipline that another project's
daemon transport could not carry at all — and it is already here.

**4. An ASK is not a dead end, and a refusal is still evidence.** The kernel opens a pending record through
a hook, keeps the request id in the run record, and if the hook fails the record says why. A tool that does
not exist is recorded as an attempt rather than dropped. A capability's own refusal detail is kept beside
the code instead of being flattened.

**5. The context contract is implemented.** A source declares an exact scope and a grant; a revoked grant
removes it from the next projection and the removal is recorded; an undeclared target answers `UNKNOWN`
with a receipt rather than a plausible substitute. The module also carries a real fix in its own words:
the old path called `project()` and fetched **every** granted source on the machine to answer a question
about one of them. A request now reads one source.

**6. The evidence is raw and it is honest about the model.** The full call list with arguments and outcomes,
never a count; `requested_model_id` beside `model_id` so a request can never be mistaken for a result; a
code fingerprint hashed over the harness bytes, because a path cannot distinguish two versions of one
directory.

**7. Replay never calls the model.** `replayRun` re-executes the recorded tool calls and reports sequence
reproduction and result stability. It is a determinism check on the harness, and it says so.

**8. The egress guard states its own limit and survives nesting.** Every outbound API is intercepted,
recorded and refused; loopback is permitted only if **every** active guard allows it; and the module
documents the re-entrancy bug that made the first version unsafe when two guards overlapped.

**9. There is one path policy, and it is the right shape.** `containment.mjs` owns which roots are
authorised, roots are never taken from a request, and the check itself is `resolveInside`, which resolves
relative paths against the scoped root and then always compares **real** paths — so a symlink or junction
escape is caught by default, with a stricter per-segment mode available. The file records that six
surfaces had each been deciding containment for themselves and one had none.

**10. The write path is reversible by construction.** Prior bytes are taken before the write, the write
touches exactly one named file, a named test runs after it, and the receipt carries the file hashes. Every
mutation goes through the product bus, so the assignment gate, the Authority gate and the receipt ledger
still apply.

**11. The cloud layer already exists.** Four slots — MiniMax, NVIDIA, and two AMD Token Lab plans — each
**off by default**, each reporting credential **presence and never a value**, with a per-route egress
reading that treats a loopback gateway as the machine rather than as egress.

**12. Two things the platform needs already exist in the orchestrator:** `stripThinking` and
`extractThinking` handle model reasoning, and `toolProtocol(maxTools = 3)` caps the tool surface — which is
what the tool-surface research in round 4 says a small model needs.

## What is weak, in order of weight

**1. The dossier is not wired, and it is the best-evidenced thing in the estate.** The dossier substrate is
built, hash-chained, tamper-tested and reproduced class-for-class with an identical result digest; its
verification battery is 70 tests. **Nothing in the harness reads it.** The component that decides which
model runs is not connected to the component that holds the evidence about models.

**2. Model selection is a static hypothesis table.** Every row of `MODEL_ROLE_TABLE` is
`HYPOTHESIS_NOT_SCORED`, and `STRUCTURAL_PATCHES` cite vendor benchmark numbers as their basis. The code
labels them honestly — "a vendor table justifies a hypothesis; only a scored run on our own instrument
promotes a model into a role" — so this is a correctly-labelled placeholder, not a false claim. But no
model has been promoted by our own instrument, and the role table is what the harness actually serves from.

**3. Two blockers sit under that.** The probe producer and the daemon both pin `DeviceKind::Cpu`, so no
role score says anything about the placement a model will actually run in. And the environment key has no
representation for a Vulkan run, so the engine that is actually serving has **no dossier representation at
all**. Until the identity model carries the runtime kind and a bounded accelerator, the read path cannot be
built for the engine that is running.

**4. There is no capability class for listening.** `CAPABILITY_CLASSES` has ten entries and a microphone is
not one of them. Voice cannot be authorised until it is.

**5. The egress proof covers one process, and missions spawn processes.** The guard says so itself: it
observes the harness process and not sockets opened by a child. The write path runs its named test through
`terminal_execute`, so a real mission does spawn a child. The limit is therefore material, not theoretical.

**6. "Exactly once" is process-level, and the honest claim is idempotency.** The approval seam enforces
exactly-once against the ledger and against an in-flight set, and says plainly that the set is
process-level, not cross-process. The moment thin clients and an OS-level daemon exist, that claim stops
being true of the system.

**7. The path boundary is user-space.** `resolveInside` is careful — it resolves, compares real paths, and
refuses symlink escapes — but it is still an application-level check. Round 13 records what the published
evidence says about that pattern under a hostile-code threat model.

**8. The orchestrator is one 206 KB file, and it is live code.** Its top-level declarations mix prompt
protocol, history bounding, thinking extraction, tool-call parsing, argument sanitisation, projection and
the turn loop. It was edited on 2026-12-05, so it is not a frozen reference; the earlier advice to treat it
as one and never split it in place is contradicted by its own modification date.

## Three things I told you that were wrong

**D12 is reversed.** I recommended reaching MiniMax over the Anthropic Messages surface because the
thinking-block contract was documented there. That was incomplete: the OpenAI-compatible surface carries
the same thinking, as `reasoning_content`, with `reasoning_effort` and a `reasoning_split` switch — and it
is the surface the product already uses. One wire protocol across all three providers is worth more than my
preference. **Decision D12 is withdrawn and replaced: MiniMax stays on the OpenAI-compatible base, and
reasoning is read from `reasoning_content`.**

**D15 was aimed at a gap that is already closed.** I wrote that the approval path must be designed into the
wire protocol from the first client, because another project's transport could not carry a tool decision.
Your harness already binds approvals to `pending_id` + `tool_id` + `args_sha256`. The work is to carry that
binding across a **second** transport when the OS integration forces thin clients — not to invent it.

**The credential names in the contract I wrote you do not match your product.** I used `NVIDIA_API_KEY`,
`AMD_TOKENLAB_API_KEY` and `MINIMAX_API_KEY`. Your cloud layer reads `CIPHER_CLOUD_NVIDIA_KEY`,
`CIPHER_CLOUD_AMD_PLAN_KEY`, `CIPHER_CLOUD_AMD_PLAN2_KEY` and `CIPHER_CLOUD_MINIMAX_KEY`. **If you had
dropped keys into my names, nothing would have seen them.** The contract and both scripts are corrected.

## Solid, advance, or adjust

**Adjust.** The harness does not need a new architecture and it does not need a borrowed framework. It
needs four wirings, and three of the four already have their other half built and tested:

1. **Wire the dossier read path.** Extend the environment key so it can describe the runtime kind and a
   bounded accelerator, remove the CPU pins, then let the adapter read the dossier's current revision and
   fall back to the static table only where a capability is not measured. The substrate, the batteries and
   the producer are already done.
2. **Add `listen` as a capability class** with its own default policy, before any microphone exists.
3. **Carry the approval binding across a second transport**, and replace the exactly-once claim with
   idempotency over a durable key.
4. **Make the egress proof survive a child process**, or state on the face exactly what the proof covers.

**The one thing I would call an advance rather than an adjustment is not a new harness.** It is the
dossier, already 70 tests deep, finally being wired in — plus, on a Linux host, the kernel-level
containment that round 13 documents. Neither is a rebuild.

**What this changes in the master goal:** phases 4, 5 and 7 were written as *build the harness core, build
the Harness Sync wire, build the cloud adapter*. All three exist. They become **wire, extend and prove** —
which is a much smaller and much safer body of work than the plan assumed.

## What I did not do

- **I did not run the full suite.** I ran the 17 harness contract files (174 tests). The other 144 test
  files were not executed, so I make no claim about them.
- **I did not modify anything in `E:\pc-manager`.** The working tree was clean before and after.
- **I did not read every harness file.** Of the 19, I read 10 in full or in large part: `schema`, `context`,
  `evidence`, `kernel`, `registries`, `pending-approval`, `egress-guard`, `replay`, `own-computer`,
  `write-path`, `model-adapters` and `index`.
- **I did not research the engine's backend**, and I did not open the design brief.
- **I did not touch the spend ceiling** that gates your cloud slots, or enable any slot.

**Process note:** one node process appeared during the session. It is `harness/host/run-task.mjs` under
`C:\NomadicLabs\runtime`, the runtime's own task host — not a child of the test run, which exited cleanly.
I left it alone.

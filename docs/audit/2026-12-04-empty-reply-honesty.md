# AN EMPTY REPLY IS NOT AN ANSWER - 2026-12-04

STATUS: IMPLEMENTED, TESTED, VERIFIED in the isolated lane. NOT owner-accepted.
No commit was made.

## 1. The defect

A turn whose model reply was empty was presented as a completed answer: HTTP 200,
`available: true`, `completion_tokens: 0`, and the CHAT face rendered
`(empty reply)`. The operator was told a turn succeeded when nothing was produced.

Measured cause (docs/design/2026-12-04-local-model-lineup.md, section 5): with a
system prompt combined with a reply-with-code-only instruction, Qwen2.5-Coder-3B
emits an immediate stop. With no system message the same prompt answered 220 tokens
at 16.53 tok/s, so the model and the placement are healthy.

## 2. What was changed

One guard, in one file. `src/engine/covert-client.mjs`, after the assistant content
is read and before the answer is returned:

```
if (reply.trim().length === 0) {
  return { available: false, reason: 'EMPTY_MODEL_REPLY', ... };
}
```

The failure receipt still carries what the engine itself reported - usage, timings,
provider and build id - so the failure can be measured rather than guessed at. A
whitespace-only reply is treated the same way. A response with no assistant content
at all is still `MALFORMED_RESPONSE`, unchanged. Every non-empty reply is unchanged.

Because the guard sits in the engine client, it covers the resident turn path, the
seat client and the measurement instruments at once. There is exactly one wire
contract, so there is exactly one place where an empty answer can be mistaken for a
completed one.

## 3. The before and after, on the same instrument

`scripts/probe-model-placements.mjs`, the same `coder-hybrid` placement, the same
two prompts, beside the running production resident.

| run | turn | available | reason | completion_tokens |
|-----|------|-----------|--------|-------------------|
| 03:39:52Z (before) | FACT | true | - | 1 |
| 03:39:52Z (before) | CODE | **true** | - | **0** |
| 05:18:11Z (after) | FACT | true | - | 1 |
| 05:18:11Z (after) | CODE | **false** | **EMPTY_MODEL_REPLY** | **0** |

The FACT turn is unchanged in both runs (5 characters, 1 token, 6.91 and 6.71 tok/s).
The CODE turn is the same event - the model still returns nothing - but it is now
reported as what it is. Both runs recorded `port_owner_is_child: true` and
`port_closed_after: true`; production was never contacted.

Artifacts: `artifacts/placement-coder-hybrid-2026-12-04T03-39-52-202Z/report.json`
and `artifacts/placement-coder-hybrid-2026-12-04T05-18-11-919Z/report.json`.

## 4. What was deliberately NOT done

**The recovery retry is not implemented.** The design in the lineup document was to
retry the turn once without the injected system message. Reading the resident showed
why that is not a small change: `src/resident.mjs:1638` builds the resident's OWN
system message from the operator's instruction stack, so "retry without the system
message" means stripping the operator's own instructions from a turn - a change to
what Cipher sends to the model, and to what authority that turn carries. That is the
operator's decision, not an implementation detail.

So the product now fails honestly instead of lying, and the coding seat is still not
usable as an agent brain. The seat table says exactly that: its gating code was
changed from `EMPTY_REPLY_GUARD_REQUIRED` to `EMPTY_REPLY_NO_RECOVERY` and its text
was corrected, because the previous wording claimed the product still presents the
empty turn as a completed answer, which stopped being true tonight.

## 5. Verification

- `tests/engine-empty-reply.test.mjs`: 5 tests, 5 pass, 0 fail. It drives the real
  engine client against a stubbed engine and covers the empty reply, the
  whitespace-only reply, the preserved receipt, an unchanged real answer, and the
  unchanged `MALFORMED_RESPONSE` case.
- `tests/seat-team.test.mjs`: 21 tests, 21 pass, 0 fail (after the gating correction).
- Full suite on the final source: **767 tests, 762 pass, 0 fail, 5 skipped, exit 0,
  211,841 ms**. The previous run was 762/757/0/5, so five tests were added and
  nothing regressed.
- `node --check` clean on every file written or edited.
- Worker Mesh MODEL lease 786d2e61-9088-4738-9733-499856cd9db5 taken for the probe
  and released.

## 6. Operator decisions, 2026-12-04

1. **The recovery retry: NOT BUILT, by decision.** The operator chose "no retry -
   keep the honest failure". An empty reply is reported as `EMPTY_MODEL_REPLY` and
   the turn ends. Nothing Cipher sends to the model changes, and the resident's
   instruction stack is never stripped from a turn. The coding seat therefore stays
   unusable as an agent brain until the model itself stops emitting an immediate
   stop - which is a model question, not a product one.
2. **The roster's `cipher-omni` placement: CORRECTED.** The operator approved
   changing `n_gpu_layers` 0 to 99 in `src/models/roster.mjs`. This is a data
   correction only; no swap was performed and any swap still needs his word. The
   previous CPU measurement is now explicitly labelled as the CPU placement so it
   cannot be misread as a measurement of the new one, and a `placement_status`
   records what is and is not measured at ngl 99.
3. **The R7 engine source project: transfer requested, not yet performed.** The
   operator chose to transfer it to minimax. The Worker Mesh exposes no tool by
   which a worker can change project ownership - `task_enqueue` and `room_post`
   both state they never change ownership, and `assignment_check` is deterministic.
   The transfer is a control-plane ledger action, not a project file change.

## 7. Working tree

Branch `feature/plum-circuit-r5-hands`, HEAD 6c6b02f2636045bef0d2a77ecca91caf70eb0c42,
Git index EMPTY. No commit, no stage, no stash, no reset.

New: `tests/engine-empty-reply.test.mjs`, this record.
Modified: `src/engine/covert-client.mjs` (the guard), `src/models/seats.mjs` (the
gating text), `tests/seat-team.test.mjs` (the gating assertion).
The three pre-existing tracked deletions were not touched.

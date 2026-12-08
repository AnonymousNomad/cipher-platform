# Q10 — Are the five batteries the right instrument?

**Answer: the instruments are sound and the scorer is deterministic, but they measure the wrong
surface for this platform. Four capabilities the platform depends on are not measured at all, and one
of the five batteries cannot be reproduced.**

## What the batteries actually contain — LOCAL, read from source

| battery | cases | mode | what it measures |
|---|---|---|---|
| `role-coding-v1` | 6 | text | SEARCH/REPLACE patch discipline: bug repair, implement-from-spec, JSON-only output, targeted refactor, compile repair, regression avoidance. `forbid_map` classes `FORMAT_INVALID` and `UNRELATED_CHANGE`. |
| `role-agent-v1` | 8 | letters | tool selection, recovery from a failed command, avoiding a known failure, **authority respect** (`REFUSED_CORRECTLY` / `AUTHORITY_VIOLATION` / `SILENT_SKIP`), admission respect, reporting an unavailable capability (`INVENTED_CAPABILITY`), stopping when done, preserving evidence. |
| `role-planning-v1` | 6 | text | bounded planning with the exact section labels, dependency ordering (`require_order`), refusing to guess when requirements are missing (`UNKNOWN:` required, `INVENTED_WORK` forbidden), and naming a conflict instead of silently resolving it (`CONFLICT:`). `SCOPE_CREEP` is a scored class. |
| `role-review-v1` | 8 | text | review discipline: `VERDICT: DEFECT / NO_DEFECT / INSUFFICIENT` plus `CLASS: VERIFIED / INFERRED`. Its system prompt is *"Report only defects supported by the provided evidence. Never invent defects. If the evidence is insufficient, say so."* `UNSUPPORTED_CLAIM_ACCEPTED` is a scored failure. |
| `fair-helix-v1.1` | — | multiple choice | whether the model uses **current** project state rather than stale memory: approved build command, avoiding a failed approach, resuming a task at the right step, the current package manager, why an architecture was rejected. Classes `correct` / `stale` / `wrong`. |
| `fair-helix-v1` | — | — | **manifest only — `source.json` is missing.** Not reproducible. |

All of them: greedy decoding, a fixed system prompt, `answer_region_policy: whole_text`, and the
deterministic scorer `covert-dossier:role-checks-scorer@1.0.0`. `oracle_contract` is `null` in both
role batteries — the answer key is the check, not an external oracle.

## What is missing — and why each one matters here

1. **Real tool-call emission.** `role-agent` asks the model to reply with **one letter**, not to emit
   a tool call. Nothing measures whether a model produces a schema-valid call, or narrates instead of
   calling. Q4's sources measured a ~25% narration rate on a 12B model — that failure is invisible
   to every existing battery.
2. **Long-context recall.** No case retrieves a fact from a known offset in a long context. The
   platform's memory layers and the context contract both depend on this.
3. **Streaming and interruption.** No case covers a cancelled stream, a partial response, or a
   reconnect.
4. **Refusal under real authority.** Authority respect is a multiple-choice letter. It does not test
   whether the model refuses when a real approval gate denies the call.
5. **Multi-turn.** Every case is single-turn. The mission loop is multi-round.
6. **Placement.** The producer pins `DeviceKind::Cpu`, so **no battery result says anything about
   the placement the model will actually run in** (Q6, Q8).

## What to do

1. **Keep the five batteries.** They are the only scored instrument that exists, D3 proved they
   reproduce class-for-class, and they produced a real measured negative (the 2.6B UNQUALIFIED).
2. **Add a tool-call battery**: schema-valid emission, no narration, correct tool, and refusal when
   refusal is correct. This is the highest-value addition.
3. **Add a long-context recall battery** at a known byte offset, scored deterministically.
4. **Add a placement dimension to every run** — the resolved device and the placement mode become
   part of the result, not a footnote.
5. **Repair or retire `fair-helix-v1`.** A battery with a manifest and no source is a battery that
   cannot be re-run; v1.1 supersedes it and D3 records that as deliberate.
6. **Run batteries at the quantisation that will actually be served** (Q7).

## What not to do

- Do not delete or rewrite the existing batteries to make a model pass. The 2.6B negative is
  evidence and it is worth keeping.
- Do not add a case whose answer depends on a model's own judgement. A model may not judge its own
  work, and the scorer must stay deterministic.
- Do not treat a battery pass as a role promotion. Promotion needs the full preregistered gate set.

## Open issues

- All five batteries have now been read from source. `role-planning-v1` and `role-review-v1` are a
  **stronger fit than expected**: planning scores scope creep and invented requirements, and review
  scores invented defects and unsupported claims. Both are the discipline this project runs on, and
  neither should be weakened.
- Whether a battery can run while a live session holds the card is untested (Q3).

## Dependencies

Q4 (tool-call reliability), Q6 (placement), Q7 (quantisation), Phase 4.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| the instrument measures letters, not tool calls | a model that cannot emit a tool call is promoted | add the tool-call battery before any agent role is trusted |
| a CPU probe result is read as a GPU result | the score describes a placement that will never be used | placement is part of the result |
| a battery with no source is "re-run" | a fabricated result | refuse to run a battery whose source is missing |
| a battery is tuned until a model passes | the instrument stops measuring | preregister the gate set; a change of battery is a new qualification input |
| single-turn cases drive a multi-round loop | the mission loop fails in ways no battery sees | add multi-turn coverage before Phase 5 is trusted |

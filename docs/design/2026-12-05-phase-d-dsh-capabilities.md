# Phase D: the operator's DSH capabilities, carried across

Date: 2026-12-05
Status: PART 1 IMPLEMENTED and TESTED. PART 2 (the game preset) DESIGNED, not built.
No DSH code vendored. No file copied out of his DSH install. No commit.

## 1. What is actually in his DSH install (measured, not remembered)

Two different things live there, and my first two verdicts about them were both wrong.
The corrections are recorded because a wrong catalogue is how a wrong port happens.

- VERDICT 1, WRONG: "the game-development plugin is the collaboration suite." It is not.
- VERDICT 2, WRONG: "the game preset is absent." It is not. It is installed as a pnpm
  `link:` from the desktop profile manifest, which is why searching `plugins/` found nothing.
- THE MEASURED ANSWER: `C:\Users\Grey_\.dsh\profiles\desktop\package.json` declares
  `"@nomadic-labs/dsh-nomadic-creed-studio": "link:C:/Users/Grey_/OneDrive/Documents/deepseek-harness/default-workspace/NOMADIC_CREED_HANDOFF_20261125/06_continuation_20261125/dsh-nomadic-creed-studio"`
  and lists it in `dsh.profile.bundles`. It reads at the junction
  `...\profiles\desktop\node_modules\@nomadic-labs\dsh-nomadic-creed-studio`.

### 1.1 The collaboration suite - dsh-nomadic-collaboration-suite v0.1.0

Four tools plus a system-prompt context section:

- `nomadic_memory_search` - reads local memory: the operator profile, project
  boundaries, AGENTS.md, PROJECT_INDEX.md, memories.jsonl and decisions.jsonl. Its own
  text says saved entries are context, not proof of current state.
- `nomadic_memory_save` - append-only. Requires `user_authorized: true` on every call,
  rejects anything that matches a secret pattern, and routes decisions to a separate file.
- `nomadic_metacognition_review` - a review PROTOCOL for the active model. It does not
  expose private reasoning and it does not claim a second model ran.
- `nomadic_challenge_idea` - steelman first, then pressure-test. Same honesty rule.

Its own STATUS.md (2026-11-20) says it is NOT yet runtime-verified, because the DSH
desktop process was never restarted after install. Its data files `memories.jsonl` and
`decisions.jsonl` are both 0 bytes, so there is no saved memory to carry across.

### 1.2 The game-development preset - @nomadic-labs/dsh-nomadic-creed-studio v1.0.1

It is NOT a tool set. It is a configuration-only DSH Agent Preset
(`preset-nomadic-creed-studio`, order 20) containing:

- a persona prefix: GROUND, PROTECT, IMPLEMENT, VERIFY, CHECKPOINT, HANDOFF; worktree
  preservation; render, magnify, name the defect, smallest correction, re-render;
  evidence-state labels; read-only bounded reviewers; no recursive delegation; disjoint
  write scopes; and "never claim availability from saved configuration alone";
- a tool composition: `tool-fs` with `applyPatch: false`, `tool-fs-search` with
  `sampleOverCapGlobResults: false`, compaction thresholds 8192/4096/1024, plan-mode
  rules, and a delegation group whose `tool-subagent` defaults to
  `provider: nvidia-nim`, `model: minimaxai/minimax-m3.1-flash` with model selection
  and model discovery on;
- no root model choice. Kimi is selected separately, outside the preset;
- two named development lanes: `E:\nomadic-creed-assets\.agents\worktrees\creed-art-foundation`
  and `E:\NomadicCreedUnityFanRPG\.agents\worktrees\creed-foundation`;
- enabled 2026-11-25T21:20:55.

## 2. What became a governed Cipher capability today

Two capabilities, both read-class, local, egress none, bound internally in the seam
(`src/harness/service.mjs`) and owned by `src/harness/mandates.mjs`:

- `review_mandate`
- `challenge_mandate`

THE DECISIONS, for the operator to correct:

1. A mandate is work for the model that CALLED the tool. Every mandate carries
   `executed_by: ACTIVE_MODEL`, `second_model_ran: false`, `independent_review: false`,
   and its limits say the same thing in words. A capability that let a model believe a
   second opinion happened would manufacture an independent review that never occurred.
   Cross-model review stays an explicit, cost-aware act behind the live gate.
2. The wording is ours. Nothing is vendored from DSH, per the recorded decision of
   2026-12-02 (reimplement, do not vendor).
3. The argument contract is declared ONCE and used twice: the schema a model reads and
   the validation the seam enforces are the same constants, and the seam's tool entries
   import them, so they cannot drift. A contract test holds the identity.
4. The cloud tool list now carries a capability's own description and argument schema
   when it declares one. A capability that declares neither keeps the generic shape it
   always had, so nothing existing changed.
5. Refusals are typed, never an empty instruction: `SUBJECT_REQUIRED`,
   `SUBJECT_TOO_LONG`, `IMPACT_INVALID`, `IDEA_REQUIRED`, `IDEA_TOO_LONG`. A malformed
   optional field is dropped and NAMED in `omitted_fields` rather than silently carried.
6. No mandate asks for private reasoning to be exposed, and no step asks for a chain of
   thought. Conclusions and the evidence behind them, nothing more.

MEASURED: 11 of 11 laws green in `tests/harness-review-capabilities.test.mjs`, written
and watched RED before the implementation existed. 202 of 202 across the cloud, harness
and surface neighbours.

## 3. Why the memory pair was NOT ported today

`nomadic_memory_search` and `nomadic_memory_save` are a different class of capability
and they do not fit the seam as it stands:

- a save is a durable WRITE. In Cipher's matrix that is at least `write-file`, which is
  ASK, so every call would need an operator approval. DSH's own rule is stricter: an
  explicit `user_authorized: true` on every single save.
- a search reads the operator's profile and his project boundaries. In Cipher that is
  his own machine's context, which belongs to the own-computer contract, not to a
  free-text search tool.
- Cipher's own memory design still has open lines: `owner_editable` has no consumer,
  `retrieval_count` and `last_retrieved` are never persisted, and retraction has no
  workstation-bus capability. Porting a second memory store before those are decided
  would create two memories that disagree.

DECISION: the memory pair is DEFERRED. This is my sequencing call, not his, and it is
recorded here so it can be corrected.

## 4. The game preset: the decision I am making, for him to correct

The preset cannot be ported as a tool set because it is not one. Its four parts map
onto four different Cipher things:

| Preset element | Cipher home | Decision |
| --- | --- | --- |
| persona prefix (the six stages, evidence labels, no recursive delegation, disjoint write scopes) | mission operating rules | write our own from his rules; keep the discipline, drop the DSH wording |
| tool composition (`applyPatch: false`, no sampled glob results, compaction thresholds) | the seam's tool policy and context compaction | adopt as policy where it is measurable; do not copy numbers blindly |
| subagent default (nvidia-nim plus minimax-m3.1-flash) | the delegation route | RE-POINT to M4. The pairing predates M4. NVIDIA stays OFF until he enables it. |
| two absolute worktree lanes under E:\ | authorised roots | needs his word: they sit outside Cipher's two areas |

So the honest status is: the preset is a DESIGN INPUT, not a capability. Nothing in it
may be presented as a governed Cipher capability until each row above is built and
measured.

## 5. Fragility in his DSH install (not mine to fix)

The preset is a pnpm `link:` into
`C:\Users\Grey_\OneDrive\Documents\deepseek-harness\default-workspace\NOMADIC_CREED_HANDOFF_20261125\06_continuation_20261125\dsh-nomadic-creed-studio`.
If that folder moves, is renamed, or is cleaned by OneDrive, the preset breaks
silently. The collaboration suite's README documents the repair
(`dsh plugin --profile desktop add <path>`), but that changes his DSH install and
needs his word. NOT DONE.

## 6. What this document does not claim

- No DSH code was vendored and no file was copied out of his DSH install.
- No commit was made. The tree is dirty and that is reported.
- The two review capabilities are IMPLEMENTED and TESTED. They are not yet behind a
  real model: the fixture lane replays a declared plan and the cloud tier is OFF.
- The game preset is DESIGNED, not built. Nothing in section 4 exists in the product.

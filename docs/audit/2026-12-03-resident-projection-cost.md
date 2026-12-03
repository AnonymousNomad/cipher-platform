# 2026-12-03 - Resident projection cost, measured

Status: MEASURED. One live turn against the scratch daemon on 127.0.0.1:8791.

## Why this was measured

Stage 2 is gated on knowing what a turn costs before any of it is spent on
reasoning. An earlier note recorded 1985 prompt tokens for a trivial turn; this
is the current measured value.

## Method

Scratch daemon (PID 11400, `E:\pc-manager\src\main.mjs`, home
`C:\CipherMissions\stage1-scratch-home`, build `978e98141d7a+dirty`). Authenticated
with the operator token from that home; the token was never printed. Engine:
certified Covert Engine in-process runtime, build
`covert-engine-inprocess-b11946-gemma4-r7-20261117`, model
`gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, ctx_len 8192, supervisor
PID 24548 on 127.0.0.1:8788.

## Result 1 - a greeting cannot measure this

`POST /api/chat {"message":"hi"}` returned in 19 ms with intent `greet`, reply
"Hey.", `mark.usage.prompt_tokens` null, `model_calls` 0 and no engine timings.
`src/router.mjs:131` defines the greet route. A greeting therefore costs no
projection at all, so it cannot be the source of a prompt-token figure.

## Result 2 - the measured cost of a real turn

`POST /api/chat {"message":"In one sentence, what is a pagefile?"}`:

| field | value |
| --- | --- |
| prompt_tokens | 2044 |
| completion_tokens | 38 |
| total_tokens | 2082 |
| prompt_ms | 8967.44 |
| decode_ms | 3239.72 |
| ttft_ms | 9682.87 |
| tokens_per_sec | 11.73 |
| model calls | 1 |

A 38-token answer is paid for with 2044 prompt tokens: 98.2% of the tokens
processed are the fixed projection. Prompt evaluation is 92.6% of
time-to-first-token. The projection consumes 2044 of 8192 context tokens - 25%
of the window - on every turn, before the operator's message is read.

## What the projection carries (src/resident.mjs buildProjection)

- `projectState.projects` - every registered project, compact form (path,
  branch, 8-char head, dirty, owner, assignment_status).
- `authorityState.worker_ownership` - the complete mesh assignment list
  (35 assignments). This is not gated by `sectionsWanted` and not reduced in
  lean mode.
- `machineState` (device, up to 6 disks), `missionState`, `capabilityState`,
  `memorySnippets`, the task-scoped tool block and the TRUTH PRECEDENCE rules.

## The minimal-prompt gate fired, and the cost did not fall

`src/resident.mjs:979`: `minimalPrompt = !missionMode && toolNeed.needs_tool === false`.
`src/task-context.mjs:520` `classifyToolNeed` returns `needs_tool` as
`Object.values(signals).some(Boolean)`. `src/task-context.mjs:678` shows that
`buildTaskPlan` DOES return `tool_need`, so the gate is wired, not dead.

For "In one sentence, what is a pagefile?" every signal is false by inspection of
the five patterns at `src/task-context.mjs:499-514`: named_tool (no "tool"),
path_or_url (none), live_target (no dictionary word - "pagefile" cannot match
`files?` because the leading `\b` fails before the "file" inside it), inspect_all
(no inspection verb), verification_followup (not a "did you" opener).

So `needs_tool === false` and `minimalPrompt === true` for this turn. The R3g path
was ACTIVE and the prompt still cost 2044 tokens.

CORRECTION: an earlier draft of this record inferred that a signal had fired and
that the full projection was therefore sent. That inference was wrong and is
withdrawn. The measured fact is the opposite and more serious: the minimal path is
taken and still costs 2044 prompt tokens.

## Attribution, established

`buildResidentProjection` (`src/resident-projection.mjs:124`) with `minimal === true`
keeps only RUNTIME IDENTITY and renders the scoped truth-precedence rule. It drops
MACHINE STATE, PROJECT STATE, MISSION / TASK STATE, CAPABILITIES,
AUTHORITY / PERMISSIONS and MEMORY (lines 143-170). The live-state projection is
therefore NOT the cost on a no-capability turn.

The remaining cost is the fixed instruction stack assembled at
`src/resident.mjs:1629-1634`. Measured by importing each builder and reading the
length of its output:

| part | characters |
| --- | --- |
| developerWayPrompt({needsTool:false}) | 3710 |
| personalityPrompt() | 2317 |
| escalationInstruction() | 641 |
| operatingProfilePrompt() | 329 |
| subtotal | 6997 |

`toolProtocol(maxTools, {needsTool:false})` returns the seven-line no-capability
branch at `src/resident.mjs:74-92`, roughly 540 characters (counted from source,
not measured).

ASSUMPTION, NOT MEASURED: at about 4 characters per token the 6997 measured
characters are roughly 1750 of the 2044 prompt tokens. The per-part token split was
not measured against the engine tokenizer.

So the lever for the per-turn tax is the doctrine and personality text, not the
projection. The R3g minimal path already removes the live state it was built to
remove.

## Not done

No source was changed. No daemon was restarted. The production daemon on 8741
was not contacted.

---
name: grammar-tool-calls
description: Constrain the shape of a tool call the model has already decided to make, never the decision itself, and keep refusal representable. Use when adding a tool schema, a grammar, or a tool loop.
---

# Grammar-constrained tool calls

Platform skill. Phase 2. Governs `research/q04`.

## What to do

1. **Prefer the model's native tool template** when it has one. A grammar bolted onto a model that
   was not trained for tool calling is a patch, not a fix.
2. Use GBNF to constrain the **shape** of a call the model has already decided to make, so the
   emitted JSON is always well-formed.
3. Never force a union grammar for `tool_choice="auto"`. `auto` applies no grammar at all, and
   forcing one removes the model's ability to decline.
4. Keep tool schemas in the stable prefix. Tools are fixed per session; a change is an explicit,
   reported event with a cache cost.
5. Measure **narration** separately from wrong-tool. A model that explains instead of calling is a
   different failure, and it is the one a grammar fixes.
6. Bound tool loops. Below roughly 4B parameters, do not give a model an open tool loop.
7. Run the tool-call battery at the quantisation that will actually be served.

## Why

Grammar-constrained decoding guarantees schema-valid output, but restricting the format degrades
reasoning, and quantisation compounds the risk on small models. A 12B model narrated a completion
about 25% of the time; with a grammar, 0% narration and 45 of 45 clean runs.

**The authority hazard is the part that matters most here.** A forced grammar makes "I cannot do
that" unrepresentable — the model must emit a tool call because the grammar admits nothing else. On
a platform where tool calls reach a real filesystem and a real terminal, that is an authority
problem wearing a formatting costume. The approval matrix must sit **after** decoding.

## What not to do

- Do not force a grammar to make a model act. The harness decides whether a call may execute, never
  the grammar.
- Do not treat schema validity as correctness. A well-formed call to the wrong tool is worse than a
  narrated refusal, because it looks like success.
- Do not add a tool mid-session without accepting the cache cost and saying so.
- Do not assume the 4B cliff is exact on this box; it was measured elsewhere.

## Issues

- **No existing battery measures real tool-call emission.** `role-agent` asks for a letter. A
  tool-call battery is the highest-value addition to the instrument set.
- The narration rate and the cliff are external measurements on other hardware and quantisations.

## Dependencies

`research/q04`, `q10`, `prefix-cache-discipline`, the approval matrix (Phase 5).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a forced grammar suppresses a refusal | the model acts when it should have declined | never force for `auto`; refusal stays representable |
| schema-valid but wrong tool | silent damage | approval matrix plus a named test |
| the tool list changes mid-session | every turn re-prefills | tools fixed per session; changes are reported |
| a small model in an open loop | confident nonsense, repeated | bounded loops, a step budget, no open loop below ~4B |
| quantisation degrades tool calls | a model that passed at one quantisation fails at another | the battery runs at the served quantisation |

# Q4 — Tool-call reliability and grammar-constrained decoding

**Answer: prefer the model's native tool template; use GBNF only to constrain the shape of a call the
model has already decided to make; never force a union grammar for `tool_choice="auto"`. And treat a
forced grammar as an authority hazard, not a formatting fix.**

## What the sources say

| finding | source | provenance |
|---|---|---|
| Grammar-constrained decoding guarantees schema-valid output, but restricting format degrades reasoning; quantisation compounds the risk for small models; autonomous self-initiation is far less reliable than executing a command. 12,000 scored runs. | nature.com/articles/s41598-026-78255-1 (reference PDF) | PRIOR-OPENED |
| Gemma-4-12B narrated a completion ~25% of the time; with grammar-constrained decoding, 0% narration and 45/45 clean runs. Reliability tracks the family's tool-parser maturity, not its size. | github.com/elsung/small-model-tool-reliability | PRIOR-OPENED |
| GBNF is llama.cpp's native grammar format; 69.8% vs 58.5% accuracy and ~1.6x faster per task on identical hardware. | atomicagent.io/blog/gbnf-grammar-constrained-tool-calling/ | PRIOR-OPENED |
| Native tool template beats a grammar bolted on; there is a cliff below ~4B parameters — Qwen3.5 0.661 at 9B, 0.503 at 4B, 0.436 at 2B. | d-central.tech/local-llm-agent-capability/ | PRIOR-OPENED |
| `tool_choice="auto"` applies **no** grammar at all, and the basic llama.cpp grammar path is a single forced union tool. | advanced-stack.com/fields-notes/tool-calling-small-local-models-thought-field.html | PRIOR-OPENED |

## What to do

1. **Use the native tool template when the model has one.** A grammar bolted onto a model that was
   not trained for tool calling is a patch, not a fix.
2. **Constrain the shape, not the decision.** Apply GBNF after the model has chosen to call a tool,
   so the emitted JSON is always well-formed. Never use a grammar to force a tool call out of a
   model that wanted to answer in prose.
3. **Keep tool schemas in the stable prefix.** Adding or reordering a tool changes the prefix and
   costs a full prefill (Q2). Tools are fixed per session.
4. **Measure narration as its own metric.** A model that explains instead of calling is a different
   failure from a model that calls the wrong tool, and the first one is what a grammar fixes.
5. **Below ~4B, do not give the model an open tool loop.** The cliff is measured, not assumed.

## What not to do

- Do not force a union grammar for `auto`. It removes the model's ability to decline.
- Do not treat schema validity as correctness. A perfectly formed call to the wrong tool is worse
  than a narrated refusal, because it looks like success.
- Do not add a tool mid-session without accepting the cache cost and saying so.

## The authority hazard — the part that matters most here

A forced grammar makes "I cannot do that" **unrepresentable**. The model must emit a tool call
because the grammar admits nothing else. On a platform where tool calls reach a real filesystem and
a real terminal, that is an authority problem wearing a formatting costume.

The approval matrix is the mitigation, and it must sit **after** decoding: the harness decides
whether a call may execute, never the grammar. And a refusal must be a first-class output the model
can actually produce.

## Open issues

- None of these sources measured this box. The narration rate and the 4B cliff are external
  measurements on other hardware and other quantisations.
- No existing battery measures real tool-call emission at all — see Q10.

## Dependencies

Q2 (prefix stability), Q10 (a tool-call battery must exist), Phase 5 (the approval matrix).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| forced grammar suppresses a refusal | the model acts when it should have declined | never force for `auto`; refusal is representable; approval matrix sits after decoding |
| schema-valid but wrong tool | silent damage | the approval matrix and a named test, not the grammar |
| tool list changes mid-session | every turn re-prefills | tools fixed per session; a change is an explicit, reported event |
| small model in an open tool loop | confident nonsense in a loop | bounded loops, a step budget, and no open loop below ~4B |
| quantisation degrades tool calls | a model that passed at Q8 fails at Q4 | the tool-call battery runs at the quantisation that will actually be served |

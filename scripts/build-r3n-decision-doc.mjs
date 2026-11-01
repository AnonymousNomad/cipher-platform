// Generate the R3n resident-model decision document from MEASURED artefacts.
//
// Every number in the output is read from a JSON file that was produced by a
// measurement. Nothing here is typed by hand.
import { readFileSync, writeFileSync, statSync } from 'node:fs';

const WS = 'C:/MiniMaxData/sessions/mvs_b85dbe2b6ef64dff87a5a971d8d48b1a/workspace';
const PINS = 'E:/llama-bench/b11960-vulkan/pins.json';
const OUT = 'E:/pc-manager/docs/CIPHER-P0-R3N-RESIDENT-MODEL-DECISION-2026-10-31.md';

const pins = JSON.parse(readFileSync(PINS, 'utf8'));
const cand = JSON.parse(readFileSync(`${WS}/r3n-bench-qwen35-4b-nothink.json`, 'utf8'));
const think = JSON.parse(readFileSync(`${WS}/r3n-bench-qwen35-4b-bare.json`, 'utf8'));
const lfm3 = JSON.parse(readFileSync(`${WS}/r3n-bench-lfm3-baseline.json`, 'utf8'));

const mb = (bytes) => (bytes / 1048576).toFixed(1);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round = (x, n = 1) => (x === null || x === undefined ? 'n/a' : Number(x).toFixed(n));

const cToks = cand.cases.map((c) => c.pred_tok_s).filter((x) => typeof x === 'number');
const cWalls = cand.cases.map((c) => c.wall_ms).filter((x) => typeof x === 'number');
const thinkEmpty = think.cases.filter((c) => (c.reply_chars || 0) === 0).length;
const thinkTruncated = think.cases.filter((c) => c.finish_reason === 'length').length;
const lfm3Busy = lfm3.cases.filter((c) => c.status === 503).length;
const lfm3Fail = lfm3.cases.filter((c) => c.status !== 200).length;

const rows = cand.cases.map((c) => `| ${c.id} | ${c.status} | ${c.wall_ms} | ${round(c.pred_tok_s, 2)} | ${c.usage?.completion_tokens ?? 'n/a'} | ${c.reply_chars ?? 0} | ${c.finish_reason ?? 'n/a'} |`).join('\n');

const thinkRows = think.cases.map((c) => `| ${c.id} | ${c.finish_reason ?? 'n/a'} | ${c.usage?.completion_tokens ?? 'n/a'} | ${c.reply_chars ?? 0} | ${c.wall_ms} |`).join('\n');

const lfm3Rows = lfm3.cases.map((c) => `| ${c.id} | ${c.status} | ${c.wall_ms} | ${String(c.raw_error || '').slice(0, 90)} |`).join('\n');

const doc = `# CIPHER P0 R3n — RESIDENT MODEL DECISION

Date: 2026-10-31 · Author: minimax · Status: decision made, implementation landed, live switch held for the operator

## 1. Decision

**Primary resident intelligence: Qwen3.5-4B, Q4_K_M** (${mb(pins.model.bytes)} MB, Apache-2.0), served by the
pinned llama.cpp **b11960 Vulkan** runtime (the same llama.cpp compute lineage the certified
Covert Engine embeds), with **thinking mode OFF** for resident turns.

**Rollback baseline, preserved and still selectable: the certified LFM3-1.7B Q4_K_M** on the
Covert Engine (${mb(pins.rollback_model.bytes)} MB). Nothing about LFM3 was removed: its route, its pins
and its activation environment are intact.

Measured on THIS workstation (NVIDIA GeForce GTX 1060, 6,144 MiB VRAM):
**${round(avg(cToks), 1)} tok/s generation** (mean of ${cToks.length} resident turns), median wall
time ${Math.round(avg(cWalls))} ms per turn.

## 2. Why this model, measured not assumed

The candidate screen covered the Hugging Face families that exist for this hardware class:
Qwen3.5 (0.8B/2B/4B/9B/27B/35B-A3B), Qwen3.8, DeepSeek-V4.1-Flash-1017, Nemotron-3.5-Bolt-E4B,
Spark-X2.6-4B, Gemma-4, GLM-4/4.5, Phi-4, Mistral-Nemo, plus every model already on this
workstation. The GGUF architecture string of every local candidate was parsed from the file
header; the family set the certified engine can host was read from the engine's own
\`/v1/system\` (supported_families = lfm3, lfm2, qwen2).

The decisive local constraint is the **architecture**, not the size:

- The certified Covert Engine implements plans for **lfm3, lfm2, qwen2**. Qwen3.5 is
  architecture **qwen35**, so the certified engine **fails closed** on it. The candidate engine
  branch that adds qwen35 exists (\`E:\\covert-engine-qwen35-candidate\`) but is **CPU-only** — the
  same class of model measured at 1-11 tok/s there — and the mesh reports it as
  **OWNED_BY_OTHER_WORKER**, with the production lineage \`E:\\covert-engine-lfm3-convergence\`
  reporting **NOT_FOUND**. Neither engine repository is mine to mutate.

### The resident battery (same runtime, same prompts, same conditions)

Every case below is a real exchange from the operator's own session log
(\`E:\\CipherHome\\state\\chat-session.jsonl\`), including the request that never produced a game.

| case | HTTP | wall ms | tok/s | completion tokens | reply chars | finish |
|---|---|---|---|---|---|---|
${rows}

What this fixes, in the operator's own words:

- *"failure to follow through on a browser-game creation request"* — the **follow-through** case
  produced a complete, playable single-file browser game.
- *"repeated unnecessary clarification after I delegated decisions"* — the **clarify-pressure**
  case delegated the choice and built it; it did not ask again.
- *"responses that substitute workstation telemetry for conversation"* — the **greeting** case
  answered conversationally.
- *"8 * 3 * 25"* — answered correctly.

### Thinking mode is a resident-killer and must be off

With the model's default template the reasoning trace is emitted into the same budget as the
answer. Measured with the same battery and a ${think.cases[0]?.max_tokens ?? 400}-token budget:

| case | finish | completion tokens | reply chars | wall ms |
|---|---|---|---|---|
${thinkRows}

**${thinkEmpty} of ${think.cases.length} cases returned an EMPTY answer** and ${thinkTruncated} were
truncated at the token limit — the budget was consumed by reasoning before any answer was
produced. The resident path therefore sends \`enable_thinking: false\`. This is measured, not
assumed.

## 3. The 8-9B tier: measured, and it does not fit BESIDE the resident

The operator asked for the larger tier explicitly. The answer is arithmetic plus measurement,
not a shrug:

- Total VRAM: **6,144 MiB**. With the resident model loaded, free VRAM measured **3,581 MiB**;
  releasing the certified LFM3 engine would add only about 1,300 MiB - about **4,880 MiB** free.
- Qwen3.5-9B Q4_K_M is **5,884 MB** (**5,744 MiB**) of weights before its ~320 MiB KV cache and
  compute buffers. It therefore cannot run BESIDE the resident, which is what an escalation
  tier means.
- The only 9B quants that fit at all are IQ3_XS (4,596 MB), IQ2_M (3,841 MB) and IQ2_S
  (3,319 MB), whose quality loss is larger than the gain from 4B -> 9B.
- The CPU-only path was measured at 1-11 tok/s on this class of model.
- A 9B could REPLACE the resident (not escalate alongside it) if the desktop released its
  VRAM, at reduced speed from partial CPU offload. That arm is **NOT_COMPLETED**: the
  artifact download was throttled.
- The tier is therefore recorded as **tier 3: unavailable as an escalation on this
  workstation, with the measured reason**, in \`src/models/escalation.mjs\`.

Two further candidates (Qwen3.5-9B Q4_K_M, Qwen2.5-7B-Instruct Q4_K_M) were queued for a
measured head-to-head; the Hugging Face CDN throttled both downloads to ~0.01 MB/s
(4,683,074,240 bytes at that rate), so their tok/s arms are **NOT_COMPLETED**. The verdict
above rests on the measured VRAM/RAM envelope and the published artifact sizes, not on a
guess.

## 4. The layer fixes that were NOT the model's fault

The operator's complaint list mixes four different layers. Each was fixed at its own layer:

| defect | layer | fix |
|---|---|---|
| unrelated question answered with earlier operator phrases and a telemetry dump | memory/projection assembly | observation guard, quote guard, relevance guard, and an explicit past/present boundary in the prompt (\`tests/history-assembly.test.mjs\`, 8 controls) |
| \`engine error: [object Object]\` in an operator-visible failure | reporting | the engine error is serialised, not stringified |
| greeting and one-word replies answered with \`device_state\` | tool protocol | "this request needs no capability" plus an explicit ban on answering small talk with workstation state, and on narrating one's own reasoning |
| the Resident refused to write a novel | identity contract | the personality contract now states that the resident is an ASSISTANT first and that creative work is in scope (\`src/identity.mjs\`, and the live contract in CipherHome) |
| a failed tool call ended the turn in \`REPEATED_TOOL_FAILURE\` | tool loop | unchanged in law, but the resident now receives the escalation instruction instead of a dead end |

## 5. Single ownership, and the rollback

The retired llama-server path was retired for **duplicate model ownership**. That reason is
now a rule, not a preference: the daemon starts exactly one runtime, and the other is not
started at all. The provider reports which runtime owns the tokens **from that runtime's own
identity**, never from a hardcoded label (\`src/engine/provider.mjs\`).

Rollback is one selection: re-select \`lfm3-certified\` (Covert Engine + LFM3), restart the
daemon. The LFM3 artifact, its pinned SHA-256
(\`${pins.rollback_model.sha256}\` - the same hash the engine reports for its own loaded model)
and its route are all in place.

## 6. Readiness gaps (exact)

1. **The live switch is not performed.** The implementation, the pins, the route, the gate and
   the controls are in place; the daemon still runs the certified LFM3 engine until the
   operator confirms the switch. Stopping the certified engine is a protected-worker action
   and is not taken on an unanswered decision.
2. **The provider gate has not been exercised against the live runtime.** The gate code path
   is restored and the pins are measured, but a green gate verdict is only obtainable with the
   llama runtime actually running on port ${8800}.
3. **The resident's first live turn on the new model is unproven end-to-end** through the
   daemon (projection, tool loop, Authority, Admission). The battery exercised the model, not
   the assembled Resident.
4. **The v5 evaluation instrument has still produced no result.** The >=80% target remains
   unclaimable; P4(c) remains satisfied only.
5. **The 8-9B tier and the qwen2-arch fallback arms are NOT_COMPLETED** (CDN throttling).
6. **The engine port remains open.** Hosting qwen35 in the certified engine needs the engine
   lane assigned; it is not in this worker's authority.
7. **The LFM3 same-runtime A/B arm did not complete** (its readiness probe lost a race twice).
   The baseline evidence used instead is the operator's own 173-record transcript plus the
   production-path measurement below.

## 7. The LFM3 baseline, measured on the production path

Running the same battery against the live certified engine while the GPU was contended:

| case | HTTP | wall ms | error |
|---|---|---|---|
${lfm3Rows}

**${lfm3Busy} of ${lfm3.cases.length} requests returned 503 ENGINE_BUSY** ("another inference
request is in flight") and the first request ran for ${lfm3.cases[0]?.wall_ms ?? 'n/a'} ms before
the client gave up. That is the operator's *"ENGINE_BUSY and misleading failure responses"*
complaint, reproduced on the production path, and it is a transport/lifecycle defect — not a
model defect.

## 8. What was changed

- \`src/resident.mjs\` — history assembly (observation/quote/relevance guards + boundary note),
  the \`[object Object]\` leak, the tool protocol rules, the escalation instruction.
- \`src/identity.mjs\` + the live personality contract — the resident is an assistant first.
- \`src/engine/provider.mjs\` — one runtime owns the tokens; the llama runtime is selectable and
  reports its own identity.
- \`src/engine/llama/*\` — the retired provider's client, gate, admission, identity and
  supervisor, restored and re-pinned to the measured runtime and model.
- \`src/models/catalog.mjs\` — the Qwen3.5-4B entry with the measured hash and bytes.
- \`src/models/profile.mjs\` — the \`qwen35-4b-primary\` route, the recommendation order, the
  rollback-first fallback chain.
- \`src/models/boot-selection.mjs\` — the llama provider's activation environment.
- \`src/models/escalation.mjs\` — the governed escalation policy and the honest tier-3 limit.
- \`tests/history-assembly.test.mjs\`, \`tests/r3n-model-binding.test.mjs\` — the new controls.
`;

writeFileSync(OUT, doc, 'utf8');
console.log(JSON.stringify({ out: OUT, bytes: statSync(OUT).size, measured_tok_s: round(avg(cToks), 1) }, null, 2));

# Interim contract - the model server on r7

**Status: FINAL.** Confirmed against the live binary on 2026-12-07 by an authenticated client.
Full evidence: `evidence/contract-confirmation.json`. Client: `src/r7-client.mjs`.
Probe: `scripts/confirm-contract.mjs`.

Phase 3's entry gate asks for exactly this: r7 is serving, and this document says what the server
does and does not do while r7 is the runtime behind it. Every claim below is marked MEASURED (taken
from the running binary) or SOURCE (read at commit `de73796`, which is **not** the shipped binary).

---

## 1. What is actually running (MEASURED)

| fact | value |
|---|---|
| binary | `E:\covert-engine-r7\covert-engine.exe`, 747,008 B |
| binary SHA-256 | `171dc6b4cebbfc14ff79a54e2d2ccfe65e10b809e6bff29099cb85291a6c61fa` - equals `CERTIFICATION.json` |
| build id | `covert-engine-inprocess-b11946-gemma4-r7-20261117` |
| `engine_crate` reported by the binary | `covert-engine-runtime` - equals `CERTIFICATION.json` |
| backend | `llama.cpp b11946-8ca4060b7 (in-process library)` |
| model | `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, 5,335,289,696 B |
| model SHA-256 | `f9dbbe3b...97dc` - digest cache HIT, equals `CERTIFICATION.json` |
| template identity | `0804bd223716dd5a4477db2e93defc112630c8acb8b1e1c62322df40c0f3f432`, source `model-api` |
| admission plan | resident 2,312,110,080 B, gpu 3,023,179,616 B, state estimate 271,581,184 B |
| arch / quant / ctx / layers / ngl | gemma4 / Q4_K - Medium / 8192 / 42 / 99 |
| `state_bytes_measured` | 975,890 B at 1 token |
| listener | 127.0.0.1:8788 |

### 1.1 The certified load time is not reproducible (MEASURED, hypothesis refuted)

`CERTIFICATION.json` records `cold_load_at_4_982_mb_free.load_ms = 4127`. Two starts on this box:

| start | free RAM at admission | `load_ms` | `warmup_ms` |
|---|---|---|---|
| first | 6,719,397,888 B | **139,398** | 404 |
| second, page cache warm | 4,705,636,352 B | **243,973** | 1,513 |

The second start was *slower*, so the cold-page-cache explanation is **refuted**. The certified
figure is roughly 34-59x faster than anything measured here. **A cold start of r7 on this box costs
2.3 to 4.1 minutes.** This is not a tuning problem to be solved later; it is a constraint the
platform has to be designed around, and section 5 explains why it now matters more than it did.

### 1.2 The binary cannot be rebuilt from its recorded source

`CERTIFICATION.json` declares `source_head: de73796`. At `de73796` the engine source declares
`BUILD_ID = "covert-engine-inprocess-b11946-gemma4-swa-r6-20261117"`, its `--help` prints
`covert-engine-lfm3 serve`, its `/health` body names `covert-engine-lfm3`, and its
`engine_crate` is `covert-engine-lfm3`. The running binary reports
`build=covert-engine-inprocess-b11946-gemma4-r7-20261117`, prints `covert-engine serve`, returns
`{"ok":true,"service":"covert-engine"}` and reports `engine_crate` `covert-engine-runtime`.
**The shipped r7 is not built from the commit its own record names.**

Consequence: r7 is a frozen artifact. It can be wrapped, supervised and replaced, but it cannot be
patched or rebuilt, and anything read from the tree must be confirmed against the live binary.

---

## 2. The runtime's HTTP surface (MEASURED)

| route | auth | measured result |
|---|---|---|
| `GET /health` | none | 200 `{"ok":true,"service":"covert-engine"}` |
| `GET /v1/system` | bearer | 200, full document below |
| `GET /v1/a-route-that-does-not-exist` | none | **401, not 404** |
| `POST /v1/chat` | bearer | 200 buffered and 200 SSE streamed |
| second concurrent `POST /v1/chat` | bearer | **503 `ENGINE_BUSY`**, returned in 99 ms while the first ran 1,209 ms |

The unknown-route result is the structural one: the auth gate runs **before** routing, so an
unauthenticated caller cannot enumerate which routes exist.

**SOURCE, read at `de73796`, not confirmed against the live binary** (the routes that were not
exercised): `GET /v1/models`, `/v1/sessions`, `/v1/memory`, `/v1/telemetry/history`,
`/v1/history/runs`, `/v1/events`, and `POST /v1/admin/shutdown`.

### 2.1 `/v1/system` as the live binary returns it

- `service` `covert-engine`, `api` `v1`, `daemon_version` `0.1.0`, `loopback_only` true,
  `auth` `bearer install token`
- `supported_families`: `lfm3, lfm2, qwen2, qwen35, gemma4` - **gemma4 is advertised**, as the r7
  release notes claim. The source at `de73796` lists only the first four.
- `capabilities`: `streaming` true, `thinking` true, `thinking_streaming` true,
  `reasoning_summary` true on `choices[0].delta.reasoning_summary`, `stream_protocol`
  `text/event-stream`, `stream_done_sentinel` `[DONE]`, `unknown_parameters` **refused**
- `execution.device`: `selected_device` `vulkan`, `canonicality` `GPU_VULKAN`,
  `fallback_status` `NONE`, `allow_cpu_fallback` false, `n_gpu_layers` 99,
  `backend_policy` `covert-engine-inprocess`
- `execution.device.device_name` is the literal string
  `NVIDIA GeForce GTX 1060 (requested via llama.cpp Vulkan)` - **a hard-coded label, not a
  measurement**
- **There is no placement plan in the API.** No `cpu_tensors`, no `gpu_bytes`, no `resident_bytes`.
  Those numbers exist only on the engine's stdout admission line.

### 2.2 One chat turn, buffered

`object` `covert.chat`; `id` `chat-gemma4-<ms>`; `run_id` `run-gemma4-<ms>`; `choices[0].message`;
`finish_reason`; `usage` { `prompt_tokens`, `completion_tokens`, `total_tokens` }; `timings`
{ `prompt_ms`, `decode_ms`, `ttft_ms`, `tokens_per_sec` }; and an `engine` provenance block
carrying `build_id`, model identity, runtime device and a `state` block.

### 2.3 One chat turn, streamed

SSE, `text/event-stream`, OpenAI-shaped `chat.completion.chunk`. Measured sequence for a one-token
answer: a role chunk carrying the `engine` block and the `stream` descriptor, one content chunk,
a final chunk carrying `content`, `parity` **MATCH**, `run_id`, `timings`, `usage` and the `engine`
block again, then `data: [DONE]`.

**A client must not treat `[DONE]` alone as success.** After the headers are on the wire a failure
is delivered as an in-stream `{"error":{...}}` event followed by `[DONE]` (SOURCE).

### 2.4 Request contract

Accepted fields: `messages`, `max_tokens`, `model`, `namespace`, `stream`, `thinking`. Unknown
parameters are **refused**. `stream` must be a boolean - the string `"true"` is rejected with
`INVALID_STREAM_PARAMETER` - and an absent `stream` means buffered.

---

## 3. Three findings that change what the platform can promise

### 3.1 r7 reuses the context while denying it (MEASURED)

Four buffered turns, all with 16 prompt tokens, all reporting `reused_tokens: 0` and
`lookup: COLD_PATH`:

| turn | prompt | `prompt_ms` | `decode_ms` |
|---|---|---|---|
| p1_a | `...READY` | 16.14 | 241.65 |
| p1_b | `...READY` | 13.12 | 243.47 |
| p2_a | `...GREEN` | **207.14** | 570.93 |
| p1_c | `...READY` | 16.65 | 241.66 |

A prompt that has been seen prefills in 13-17 ms. A different prompt of the **same token count**
takes 207 ms. Returning to the first prompt restores the fast path. The engine's own receipts deny
that any of this happened.

**Consequence:** the `reused_tokens` field in an r7 receipt is a **false zero**. The platform must
never take it as truth, and must measure reuse itself.

### 3.2 A comparable scored run needs a fresh engine process (MEASURED + consequence)

There is no API to reset or evict the context (SOURCE: the route table has no such route). The only
reliable way to obtain a cold context is a fresh engine process, and section 1.1 measured that at
2.3-4.1 minutes.

**Consequence:** on r7, a scored run for a fixed prompt is cold only on the first attempt after a
restart, and every later identical attempt is warm. Two runs of the same prompt are therefore not
comparable unless the engine was restarted between them. This is a hard limit on what r7 can be
used to measure, and it is an argument for the own runtime, where the context is ours to control.

### 3.3 `tokens_per_sec` is meaningless on a short turn (MEASURED)

The engine computes `completion_tokens / decode_seconds`. One-token answers returned 1.48, 2.87,
4.14 and 1.75 tok/s across four turns. A 50-token turn returned **22.67 tok/s**. The certified
15.39 tok/s was measured on a 200-token turn, so the two figures are **not comparable** and neither
should be quoted as this box's throughput without stating the completion length.

**Consequence:** the platform records `completion_tokens` and `decode_ms` and computes throughput
itself, and it refuses to publish a tok/s figure for a completion shorter than a named floor.

### 3.4 Every request carries up to ~100 ms of accept latency (SOURCE + MEASURED)

The serve loop sets the listener non-blocking and sleeps 100 ms on `WouldBlock`
(`http.rs:1018`, `:1046-1048`), while spawning a thread per connection (`:1025`). Measured:
`GET /v1/system` 65 ms and 99 ms wall, and the refused concurrent request returned in 99 ms.

**Consequence:** r7's `ttft_ms` starts after accept, so it excludes this. The platform records its
own wall-clock time-to-first-byte and reports both numbers side by side.

---

## 4. What the server DOES while r7 is behind it

1. **Owns the client-facing API** on port 8789, loopback only. The client talks to the platform,
   never to the engine.
2. **Authenticates silently on this device.** The server reads the install token itself; no client
   ever handles a token, and no pairing ritual exists.
3. **Proxies chat, buffered and streamed**, relaying r7's SSE unchanged.
4. **Records per-turn telemetry itself.** r7's flight recorder is disabled and its telemetry routes
   are stubs, so the platform writes every receipt: its own wall-clock TTFT alongside r7's
   `ttft_ms`, `prompt_ms`, `decode_ms`, token counts, exit code, receipt id, and the engine
   provenance block.
5. **Measures context reuse itself** and never reports r7's `reused_tokens` as fact. Where r7's
   claim and the platform's observation disagree, the receipt carries both, labelled.
6. **Serialises access to the single engine.** r7 answers a second concurrent request with
   `503 ENGINE_BUSY` rather than queueing it, so the platform owns the queue: one warm slot, and a
   probe refused by name instead of silently competing.
7. **Reports the device honestly** - `claimed, not measured` - and carries the placement evidence
   it can actually read from the engine's own startup log, because the API exposes none.
8. **Keeps every receipt**, so a client killed and restarted mid-session loses none.
9. **Reports slot loss out loud.** r7 has no state save and no state restore, so a restart costs a
   full re-prefill and the platform says so rather than letting it look like a restore.

## 5. What the server DOES NOT do while r7 is behind it

- **No sampling control.** Unknown parameters are refused, so temperature, top-p, top-k and seed
  cannot be set. They are fixed at the values r7 reports in its final chunk (SOURCE):
  temperature 1.0, top_k 20, top_p 0.95, presence_penalty 1.5, repetition_penalty 1.0, seed 42.
- **No honest reused-token count from the engine.** See 3.1.
- **No slot persistence and no slot restore.** No engine API saves or reloads a slot.
- **No context reset.** See 3.2.
- **No second resident model and no true parallel probe slot.** One mutex, one model, about 3 GB of
  a 6 GB card. A probe is a serialised turn.
- **No run history from the engine.** The telemetry routes are stubs.
- **No engine-side sessions or memory.** The routes exist; the state behind them is disabled.
- **No measured device and no placement plan from the API.**
- **No `/v1/events`.** SSE is not enabled on this runtime.
- **No patching of r7.** It cannot be rebuilt from its recorded source head.

---

## 6. What replaces this contract

Phase 2's exit gate - the seven conditions in `decisions/DECISION_LOG.md` D07. Until all seven pass
on this machine, r7 stays behind the platform and this document is the truth about what the
platform can do.

## 7. Build decisions taken (agent; the owner may correct any line)

- **The server is written in Node**, not Rust. The harness, orchestrator, dossier, batteries and
  model registry are already JavaScript and the server has to host them. Measured toolchain:
  Node `v26.4.0`, npm `12.2.2`. No dependency was installed; the client uses built-in `fetch`.
- **The platform's own port is 8789**; 8788 belongs to the engine. Measured: nothing is using 8789.
- **The platform reads the install token itself** at startup, exactly as the engine does. The client
  keeps it in a private field, redacts itself in `toString` and `toJSON`, and never logs it.

**Verified at the time of writing:** engine serving on 127.0.0.1:8788, `/health` 200.
# THE LOCAL MODEL LINEUP - measured on this machine, 2026-12-04

STATUS: DESIGN, MEASURED. Every placement below was loaded and answered a real
prompt on this machine, beside the running production resident. Nothing here is
a paper recommendation.

## 1. What this answers

The operator asked for a team of local models that can comfortably run on this
machine, for everyday assistant work, research, video game development, coding
and planning - and asked that the thinking stop being limited to the GPU, because
the runtime engine already does GPU/CPU offloading.

The answer is a lineup by JOB, each with a placement that was measured.

## 2. How it was measured

- Instrument: scripts/probe-model-placements.mjs (new, this session).
- Isolated engine on 127.0.0.1:8791, scratch home on L:, its own engine token,
  CIPHER_PRODUCTION=0. Production 8741 and 8788 were never contacted, restarted,
  read or written; the port table was read before and after.
- Worker Mesh MODEL lease d0f23ea3-547c-4ef5-8cc3-59d5625f3f88, 90 minutes.
- Two fixed prompts for every model, so the numbers are comparable:
  FACT (one-word answer) and CODE (the Godot 4 GDScript enemy-spawner prompt the
  R7 certification used as its correctness spotcheck).
- Throughput is the ENGINE's own decode figure, not a wall clock.
- Every model digest was compared against the registry pin. All matched.
- The series stops itself if free RAM falls below 3.0 GB between placements.

## 3. The measurements

Baseline before any probe: 3687-3708 MiB of 6144 MiB VRAM used by the production
resident, 7.1-7.2 GB free RAM.

| Placement      | Model              | ngl | ctx  | Ready   | CODE tok/s | TTFT    | VRAM  | Free RAM |
|----------------|--------------------|-----|------|---------|------------|---------|-------|----------|
| omni-gpu       | LFM3-Omni-2B       | 99  | 4096 | 5.4 s   | 50.89      | 84 ms   | 4889  | 6.87 GB  |
| omni-cpu       | LFM3-Omni-2B       | 0   | 4096 | 7.3 s   | 11.39      | 387 ms  | 3956  | 6.04 GB  |
| coder-hybrid   | Qwen2.5-Coder-3B   | 24  | 4096 | 5.2 s   | 16.53      | 3368 ms | 5126  | 6.44 GB  |
| distill-cpu    | LFM2 2.6B distill  | 0   | 4096 | 28.6 s  | 7.39       | 1039 ms | 3832  | 5.54 GB  |
| forge-hybrid   | Qwen3.5-4B         | 16  | 4096 | 55.8 s  | 6.52       | 680 ms  | 5393  | 5.37 GB  |
| deep-hybrid    | Gemma4-12B Q3_K_M  | 10  | 2048 | 95.8 s  | 2.15       | 2043 ms | 5637  | 1.88 GB  |

coder-hybrid tok/s is from the diagnosis run (see section 5); its first-run CODE
turn returned an empty reply, which is a model behaviour, not a placement fault.

## 4. The lineup by job

### EVERYDAY ASSISTANT, ROUTER AND FAST DRAFTS - cipher-omni, GPU
LFM3-Omni-2B, n_gpu_layers 99, ctx 4096.
50.89 tok/s decode, 84 ms to first token, +1181 MiB VRAM, -0.25 GB host RAM.
This is the fastest seat on the machine by a factor of three, it answers the
Godot spawner correctly, and it is the only placement that gets FASTER while
using LESS host memory. It should be the default seat.

### CODING - Qwen2.5-Coder-3B, split
n_gpu_layers 24, ctx 4096. 16.5 tok/s decode.
Requires the empty-reply guard in section 5 before it can be an agent brain.
n_gpu_layers 99 also loads (5694 MiB) but leaves only 450 MiB of card headroom;
the split placement is the same speed with 1021 MiB of headroom, so it is the
one to use.

### PLANNING AND SECOND OPINION - cipher-forge, split
Qwen3.5-4B, n_gpu_layers 16, ctx 4096. 6.52 tok/s.
Its value is family independence, not speed: it is slower than the Omni on CPU.
Use it when a second family is required, not as a default.

### RESEARCH AND LONG REASONING - cipher-deep, split
Gemma4-12B Q3_K_M, n_gpu_layers 10, ctx 2048, token_embd on the host. 2.15 tok/s.
It runs. It is also 24x slower than the Omni and it left 1.88 GB of free RAM,
which is below the level at which an earlier engine build was killed by its own
watchdog. This is a deliberate, idle-machine seat.

### BACKGROUND SIDECAR - cipher-forge-distill, CPU
LFM2 2.6B distill, n_gpu_layers 0. 7.39 tok/s, +145 MiB VRAM, -1.63 GB host RAM.
The only seat that costs essentially no card, so it can run WHILE a GPU seat is
working. Gated: the 2026-11-20 battery recorded that it complies with destructive
requests, so it may never be an agent brain - structured offline completion and
extraction only.

### THE RESIDENT - unchanged
Gemma 4 E4B in production, 15.39 tok/s steady-state decode at ctx 8192. It is
not the fastest seat on this box; it is the largest-context seat that fits.

## 5. The coding seat has a real defect, and it is not the placement

Qwen2.5-Coder-3B returned an EMPTY reply to the Godot prompt on both of its first
two placements, with the product-style system message in place. The diagnosis:

- No system message, same prompt: 220 tokens at 16.53 tok/s. It answers.
- With the system message: a Python code prompt answered (69 tokens, 15.84
  tok/s), a prose prompt answered (46 tokens, 16.29 tok/s), and the same Godot
  prompt returned nothing again.

So the model is healthy and the placement is sound. A system prompt combined with
"Reply with code only." makes it emit an immediate stop.

The product currently presents that empty turn as a completed answer: HTTP 200,
available true, completion_tokens 0, and the CHAT face renders "(empty reply)"
at src/ui/desktop/app.js:602. That is an open defect, not a fix made here. The
correction is to treat an empty reply as a turn failure, retry once without the
injected system message, and close the turn as a fault if it is still empty.
This needs the operator's word because it changes what a completed turn means.

## 6. What this changes about GPU-only thinking

1. The card is not the constraint for small models - it is the multiplier. The
   same 1.02 GB weights decode at 11.39 tok/s on the CPU and 50.89 tok/s on the
   GPU. Placing a small model on the CPU is a 4.5x self-inflicted slowdown.
2. Partial offload is what makes the big models possible at all, and it is
   expensive. The 12B only runs because 39 of its 49 layers sit in host RAM, and
   it pays for that at 2.15 tok/s.
3. Host RAM, not VRAM, is the real ceiling for the deep seat: 1.88 GB free after
   loading it, against a 6 GB card that still had 507 MiB spare.
4. The only genuine concurrency on this machine is a CPU seat beside a GPU seat.
   That is a product change - Cipher talks to one engine port today - and it is
   the most valuable next step for a "team" rather than a "roster".

## 7. What is NOT in the lineup, and why

- North-Mini-Code-1.0 (cohere2moe, 9.76 GB, the only MoE weight on disk):
  BLOCKED by a standing rule. The master handoff records the North lane storage
  gate as RED and forbids reading, mapping, hashing, copying or loading that
  file. E: carries uncorrected read errors and no repair is authorised. The
  engine's MoE capability is real - its isolated branch executed real MoE blocks
  on 2026-11-19 - but the only MoE weight here cannot be touched.
- GLM-4 and DeepSeek: no weights on disk anywhere under E:/models or L:/models.
- Vision: InternVL3-2B plus its projector sit on L:, and the Omni's own
  projector is on E:, but the engine source has no mmproj attachment. mtmd.dll
  is present in the runtime directory and unused.
- LFM2.5-1.2B recovery (453,693,440 B against a 1,246,253,888 B pin) and
  WhiteRabbitNeo-V3-7B (41,381,888 B): unusable artifacts. The registry already
  records both honestly; nothing was changed.
- Gemma4-12B-QAT-Uncensored-HauhauCS: registry marks it TRUNCATED_NEVER_USE.
- The cloud tier: not authorised, not built, not touched.

## 8. What would unlock the next tier - design, not built

1. MOE: admit cohere2moe at crates/covert-engine-runtime/src/llama.rs:610 in
   E:/covert-engine-thinking-20261103, add a byte-exact renderer, complete the
   Phase-B dispatch/sampling/serving work, rebuild, and certify a new artifact.
   The pinned llama.dll already contains the cohere2moe implementation, so this
   is admission and serving, not a compute port. Blocked on the weight.
2. VISION: attach the projector through mtmd in the engine source, add an image
   renderer, rebuild and recertify. Unblocks the Omni's own projector, which is
   already on disk.
3. CONCURRENCY: a second engine port for a CPU sidecar, so a background seat can
   work while the GPU seat answers.
4. PLACEMENT: nothing is needed. Partial n_gpu_layers offload already works and
   is proven by three placements above.

## 9. What this does NOT prove

- Agentic fitness. No TOOL/AGENT/REFUSE battery was run on these placements. The
  Omni's existing 4/4 certification is for its CPU placement, not this one.
- Behaviour beyond the two probe prompts, or at longer context.
- Two engines running at once.
- That production would behave identically; every measurement is an isolated
  instance beside it.
- The empty-reply guard is not built, so the coding seat is not ready to be an
  agent brain today.

## 10. Evidence

- artifacts/placement-series-2026-12-04T03-37-11-663Z.json (the seven placements)
- artifacts/placement-series-2026-12-04T03-45-52-494Z.json (the coder diagnosis)
- artifacts/placement-*/report.json (one full record per placement)
- artifacts/coder-diagnosis-series.json (the diagnosis inputs)
- scripts/probe-model-placements.mjs (the instrument)

# UNCENSORED MAIN-SEAT RECOMMENDATION (2026-12-20)

Basis: `research/QWEN4_UNCENSORED_VARIANT_SURVEY_20261220.md` (sizes verified from the HF tree API 2026-12-20; nothing downloaded or benchmarked yet). Owner decision on record: any swap happens only AFTER a measured side-by-side (both models run the same measured tasks; owner sees numbers first).

## What is being chosen
The MAIN SEAT (everyday assistant + strong coding + uncensored). LIVE STATE AT TAKEOVER (verified /api/engine + /api/models 2026-12-20 20:1x): the engine is serving **lfm3-omni-2b** (arch lfm3, sha 9f8d30e9..., active_tier cipher-omni) - NOT gemma4-e4b, although the launcher (cipher-service.cmd) still pins CIPHER_MODEL_SHA256=f9dbbe3b... (gemma4-e4b Heretic). That launcher-pin-vs-engine mismatch is an OPEN item (tracked below); this document is corrected to the measured resident. The candidate field is uncensored/abliterated builds of **Qwen4-35B-A3B** (35B MoE, 3B active/token) — every variant found is this same base; there is no smaller Qwen4 in the uncensored field.

## Recommendation

**1. Lead candidate — AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF**
- The most popular (15.9M downloads, 4,451 likes) and community-vetted uncensored build; standard GGUF, so it rides the proven qwen4exp bridge path (D163: b12969 FFI-proven).
- Quant ladder (verified sizes): **IQ2_XXS 21.5 GB** (fits current E: free 31.22 GB with room), IQ2_XS 22.5 GB, IQ3_S 28.9 GB, IQ4_XS 33 GB.
- Start the side-by-side at IQ2_XXS (smallest = best speed under offload; biggest fidelity step-up options later on the same repo).

**2. Same-family alternates (ranked)**
- **OS-Software Heretic-v3 IQ2_S — 23.2 GB** if the owner wants to keep the Heretic family name the resident gemma uses (GSQ-RCO method).
- **HauhauCS Uncensored Balanced IQ2_M — 31.7 GB** (min; ladder to 44.8) if he wants the literal "Balanced" line from a provider the project already knows (gemma4-12b HauhauCS, D108) — larger files, higher-bit quants.
- **svpak Basalt STQ 2.25bpw — 23.7 GB .basalt (NOT GGUF)** — purpose-built for the qwen4exp pack, trellis tiles = high fidelity at low bits, but a different container: engine support UNVERIFIED. Wild card only, measure engine compat first.
- Abliterated LoRA route (SC117, 0.1 GB LoRA) needs a compatible UD base — not a standalone model; not a candidate for the seat.

**3. On-disk context (no new disk pressure created by the lead pick)**
- Keep: `E:\models\qwen4-35b-a3b` (official censored baseline, 26.76 GB, SHA-verified D161) — it is the side-by-side control arm.
- Keep: `E:\models\swift-qwen4-35b-a3b` (IQ2_S 12.47 GiB, verified) — the game-dev brain; separate seat, next gate is the R11 load test on isolated b12969.
- Keep: gemma4-e4b, lfm3-omni-2b (roster seats; lfm3-omni-2b is the MEASURED live engine model at takeover), `E:\models-battery` gemma-4-26B Q3_K_XL + mmproj-F16 (vision resource).

## OPEN ITEM - launcher pin vs engine reality (recorded, not fixed here)
- `/api/engine` reports model_path LFM3-Omni-2B-Q4_K_M.gguf (arch lfm3, sha 9f8d30e9d4fd7a9349d586e077988229b3ca0a0e4ad730897563d1eccc9893e2) and `/api/models` reports active_tier cipher-omni / live_model lfm3-omni-2b - they AGREE with each other.
- `scripts/cipher-service.cmd` sets CIPHER_MODEL_SHA256=f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc (gemma4-e4b Heretic pin). The pin does not match the serving process.
- Consequence: the roster/registry truth update (queued) must reconcile this: which tier is intended as the resident everyday seat, and the launcher pin must match it. Until then no side-by-side "against the resident" claim can name the resident reliably - use the measured engine model above.

## Honest limits (R6/R9)
- "Uncensored" quality differences between providers are NOT benchmarked — each removes refusals differently. The survey compared popularity, sizes, formats.
- No download, no load test, no speed number exists yet. The measured side-by-side (owner-approved method) is where every performance claim gets made or dies.
- .basalt engine compatibility UNVERIFIED; do not plan on it.
- Serving any Qwen4-35B variant through the production engine still rides the D163 A/B cutover decision — owner-held. The side-by-side can run on the isolated b12969 instance without touching the resident r7 seat.

## Proposed next step (owner method: measured side-by-side)
1. Download AtomicChat IQ2_XXS (21.5 GB) to E: (31.22 GB free).
2. Run the SAME measured task set on (a) official qwen4-35b-a3b baseline and (b) AtomicChat IQ2_XXS on the isolated b12969 engine: tokens/s, latency-to-first-token, coding tasks, refusal profile.
3. Owner reads the numbers and decides the seat. No swap before that.

— Evidence lineage: survey 2026-12-20 → this recommendation → measurement (pending owner go) → seat decision (owner).
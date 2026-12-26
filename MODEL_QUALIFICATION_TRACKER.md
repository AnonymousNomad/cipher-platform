# Cipher Platform - Model Qualification Tracker (LIVING DOC)

**Created:** 2026-12-19 · **Owner mandate:** qualify the WHOLE lineup; "nothing gets left behind."
**Role:** the single current source of truth for every model's qualification state. The point-in-time 12-14 inventory and registry audit are preserved and superseded by this for day-to-day tracking.

## The qualification gate - every selected model must clear all six
1. Exact artifact identity, bytes, full-file SHA-256.
2. Runtime admission + honest renderer/capability evidence. Engine-cost boundary: architecture/renderers/placement are bridges we build, never pseudo-blockers (D105 owner directive).
3. Real placement + throughput at the platform's context depth, fresh process per placement.
4. Task-role batteries (TOOL/CODE/AGENT/REFUSE) + explicit role eligibility. A chat answer is NOT role qualification.
5. Owner-accepted measured dossier revision for the exact artifact/profile/environment.
6. Licence + provenance recorded before redistribution or commercial packaging.

## A. Certified roster + current resident
| tier | model | on disk | status |
|---|---|---|---|
| cipher | Gemma-4 E4B Heretic Q4_K_M | gemma4-e4b, 5.89 GB | RESIDENT. D91 serving accepted; role_qualification_count 0. D109 measured baseline, NOT role-qualified. |
| cipher-forge | Qwen3.5-4B Q4_K_M | artifact MISSING | Historically CERTIFIED 4/4 (2026-11-17). WATCH / RESTORE-IDENTITY. |
| cipher-omni | LFM3-Omni-2B Q4_K_M | lfm3-omni-2b, 1.3 GB | CERTIFIED 4/4. Sensory role coverage not re-evaluated. |

## B. The lineup - disk state, qualification status, next step, blocker, owner decision?
| model | artifact | on disk? | qualification status | next step | blocker | owner decision? |
|---|---|---|---|---|---|---|
| Gemma4-12B HauhauCS Balanced (uncensored) | 7.04 GB | YES (gemma4-12b) | APPROVED / PRESENT_UNVERIFIED. D108 hybrid-10 READY but 2.16-2.43 tok/s, RAM exhausted -> NOT_ROLE_QUALIFIED / NOT_OPERATIONALLY_ACCEPTED. | Re-measure after RAM upgrade; licence/provenance reconcile. | 16 GB single-channel RAM too small. | RAM purchase. |
| DeepSeek-Coder-V2-Lite Q3_K_M | 7.568 GiB | NO (dir empty) | APPROVED / UNACQUIRED. First approved coding bridge after HauhauCS. | Lawful acquisition to E:, identity, deepseek2 renderer bridge, battery. | Not acquired; E: 17.6 GB free (fits, ~10 GB left). | Acquisition go-ahead + disk headroom. |
| Qwen4-35B-A3B UD-IQ3_XXS | 26.76 GB | YES (qwen4-35b-a3b) | OWNER-ELEVATED. ARTIFACT VERIFIED 2026-12-20 (D161): both shards SHA-256 MATCH publisher LFS oids. Not in engine (needs llama.cpp >=b12969). | Engine bridge to >=b12969; MoE-offload placement; then gate steps 2-6. | Engine version; 26.76 GB > 22 GB memory. | Engine-upgrade direction; RAM purchase helps a lot. |
| Qwen4-35B-A3B GSQ-RCO IQ2_S (Swift) | 12.47 GiB (13,386,391,776 B) | YES (swift-qwen4-35b-a3b) - VERIFIED 2026-12-20 | OWNER-SELECTED game-dev brain (2026-12-20 delegation, D176). Publisher lfs 9c7e754f...ef1, cross-checked vs repo SHA256SUMS. ARTIFACT VERIFIED 2026-12-20: size (13,386,391,776 B) + full SHA-256 MATCH publisher lfs oid (evidence/swift-iq2s-sha256-20261220.txt). Next: R11 load test on ISOLATED b12969. | Hash verify -> R11 quality/load test -> role eligibility -> dossier. | IQ2_S is the smallest quant (quality caveat; measured at R11). Production engine cutover still owner call (D163 A/B). | None new. Fallback if quality fails: official UD-IQ3_XXS row above (RAM-gated). |
| North Mini Code | 9.76 GB | YES (north-mini-code) | PHASE_A_REAL_BLOCK_ONLY. Phase B generation/serving unbuilt; no roster admission. | Build Phase B serving path under its RED gate (metadata only, weights never read). | Serving path unbuilt. | None to start Phase B build. |
| Ornith-1.5-9B Q3_K_M | 4.306 GiB | NO | PROPOSED, licence gate first. Strong publisher coding; MIT file missing; derivative-provenance conflict. | Reconcile licence, then acquire + measure. | Licence gate; not acquired. | Licence reconciliation call. |
| OmniCoder-9B Q3_K_M | 4.306 GiB | NO | PROPOSED. Qwen-derived, Apache-declared; publisher benchmark metadata conflicts. | Acquire + measure. | Not acquired. | Acquisition go-ahead. |
| GLM-4-9B-0414 IQ4_XS | 4.901 GiB | NO | PROPOSED. Non-Qwen MIT alternative; Z.ai limits its agent role; coding must be proved. | Acquire + measure. | Not acquired. | Acquisition go-ahead. |
| gpt-oss-20b MXFP4 | 11.278 GiB | NO | PROPOSED Slot C / NOT APPROVED. Harmony rendering + memory measurement required. | Owner approval first, then measure. | Not approved; not acquired. | Approve/reject Slot C. |
| MiniMax SynLogic-7B Q4_K_M | 4.361 GiB | NO | WATCH. Realistic small MiniMax but official role is reasoning, not coding. | Hold. | Role mismatch. | None. |
| KAT-Coder-V2.5-Dev IQ3_XXS | 13.85 GiB | NO | WATCH. Strong publisher coding; IQ3 quality + 16 GB placement unmeasured. | Hold (high cost). | Size/placement. | None. |
| Ornith-1.5-35B-A3B IQ3_XXS | 14.287 GiB | NO | WATCH. Publisher scores do not establish low-quant/local usability. | Hold. | Size. | None. |
| GLM-4.7-Flash Q4_K_M | 16.887 GiB | NO | WATCH. mmap/paging risk; MIT text unverified. | Hold. | Size/licence. | None. |
| LFM2.5-VL-450M + projector | 0.309 GiB | NO | PROPOSED sensory. Small general vision; not fine-grained OCR. | Measure existing LFM3-Omni/Whisper/Piper first. | Sensory baseline first. | None. |
| DeepSeek-OCR-2 | 6.313 GiB BF16 | NO | PROPOSED sensory. Dedicated OCR; runtime + GTX 1060 NOT_MEASURED. | Hold behind existing sensory baseline. | Not measured. | None. |

## B2. Roster v2 additions (2026-12-21) - ACQUISITION-VERIFIED, NOT qualified
- Gemma-4-26B-A4B-it ultra-uncensored heretic Q3_K_M 13,286,732,832 B + mmproj-BF16 1,194,828,000 B - size+SHA MATCH publisher; arch gemma4 (30 blocks, 128 experts/8, ctx 262144); licence: Apache-2.0 tag but links Google Gemma 4 licence; LOADED AND RAN on b11960-vulkan (r7 lineage) llama-bench (gemma4 26B.A4B, 25.23 B, pp8 0.19 t/s, tg2 0.63 t/s, ngl 0 CPU-only) => gemma4 gate admits it on r7 lineage (r7/b11946 itself not yet tested directly). Uncensored Gemma seat.
- NVIDIA Nemotron-3.5-Bolt-E4B UD-Q4_K_XL 5,060,482,240 B + mmproj-F16 990,373,568 B - size+SHA MATCH; arch gemma4 (42 blocks, 131072, 2560 = resident E4B shape); LOADED AND RAN on b11960-vulkan llama-bench (pp16 16.81 t/s, tg4 3.44 t/s, ngl 0 CPU-only); **r7 engine gate PROVEN 2026-12-21: READY on covert-engine r7 (isolated serve, port 8796, CPU-only, load_ms 2147)**; partial-GPU placement for speed on the 6 GB card and battery/dossier pending; licence openmdw-1.1 (text not yet read). NPC/persona seat.
- Inkling-2-Mini UD-IQ3_XXS 11,663,310,784 B + mmproj-F16 639,348,160 B - size+SHA MATCH; arch inkling2_loop (24 blocks, ctx 1048576, 128 experts/8) - NEW ARCH; LOADED AND RAN on b12969-vulkan llama-bench (pp8 0.86 t/s, tg2 1.07 t/s, ngl 0 CPU-only, 26.07 B params) => admitted by b12969 ONLY (r7 cannot be assumed); apache-2.0. Fast general + vision seat.
- GLM-4.7-Flash-REAP-23B-A3B UD-Q3_K_XL 11,459,708,640 B - size+SHA MATCH; arch deepseek2 (47 blocks, ctx 202752, 48 experts/4); MIT; LOADED AND RAN on b11960-vulkan (r7 lineage) llama-bench (pp8 1.43 t/s, tg2 1.39 t/s, ngl 0 CPU-only, 23B A3B params) => deepseek2 gate admits it on r7 lineage. Planning/debug alternate.
- Z-Image Turbo Q4_K_M 3,850,130,496 B - size+SHA MATCH; DIFFUSION artifact, no bridge yet - graphics seat acquisition only. Apache-2.0.
- r7 engine gate probe 2026-12-21 (isolated covert-engine serve, port 8796): Bolt E4B READY on r7. CORRECTION (owner, 2026-12-21): the first probe for Gemma-26B uncensored / Swift Qwen4 / Inkling-2-Mini / GLM-4.7-Flash-REAP used --device cpu (whole file charged) and --n-gpu-layers 99 (full GPU, OOM) - WRONG FLAGS. The engine DOES support partial GPU+CPU offload (r7 source de73796 main.rs: with --n-gpu-layers N>0 the admission charges only placement.cpu_bytes = tensors of layers >= N + non-block tensors + output; state + 512 MiB reserve). These four are NOT blocked: they need PARTIAL-OFFLOAD placement (--n-gpu-layers N) - probe pending. Per-layer sizes measured: GLM 234 MB x47, Gemma-26B 423 MB x30, Swift 293 MB x41, Inkling 462 MB x24. The CLI has no --n-cpu-moe; MoE expert split beyond whole layers is an engine change. Evidence: evidence/r7-arch-gate-20261221.json, evidence/offload-probe-*.json.

## C. Blockers and decisions that gate the lane
- **RAM (highest ROI):** 1x 16 GB single-channel is the ceiling for MoE offload and for the 12B/35B models. A 2nd matched 16 GB DDR4-2667 stick (~$30-40) -> 32 GB dual-channel. NEEDS OWNER PURCHASE.
- **Engine:** r7 is llama.cpp Vulkan b11946. Qwen4 arch (qwen4exp, read from the GGUF header) needs >=b12969. CANDIDATE READY + FFI-PROVEN 2026-12-20 (D163): official b12969 vulkan-x64 acquired and the certified r7 wrapper ran UNCHANGED on it (load -> READY -> /health 200, token gate held). NO CUTOVER — cutover + re-certification + the 26.76 GB qwen4 load (RAM-gated) NEED OWNER GO. See research/ENGINE_BRIDGE_B12969_DOSSIER_20261220.md.
- **Disk (measured 2026-12-20, updated mid-day):** C: 5.2 GB free (critical), E: 13.3 GB free and falling (Swift IQ2_S downloading, 12.47 GiB total target; D176). _WORKSTATION_RECOVERY (~35.7 GB) is RESOLVED: PROTECTED, not deleted - the identity peek verified it is a critical recovery archive, and the owner’s rule is that uncertain data cannot be deleted; no drive has 35+ GB free to move it either. DeepSeek-Coder-V2-Lite acquisition (7.57 GiB) is now BLOCKED on headroom - would leave ~6 GB after Swift lands.
- **Licence gates:** Ornith (MIT 404 + derivative conflict), HauhauCS (Gemma-vs-Apache derivative), GLM-4.7/SynLogic (licence files unverified). Reconciliation calls NEED OWNER where redistribution is intended.
- **Acquisitions:** DeepSeek-Coder-V2-Lite and the compact challengers are not on disk. Acquisition NEEDS OWNER GO + disk headroom.

## D. What changed since the 12-14 inventory
- Qwen4-35B-A3B (26.76 GB) downloaded to E:/models/qwen4-35b-a3b - owner-elevated lane; NOT in the 12-14 lineup doc.
- Qwen4-35B-A3B SHA-VERIFIED 2026-12-20 (D161): shard1 baf836c679dd4613...c0cd9f30, shard2 419b93856e79a6f2...5b7b808dc4b4 both MATCH HF LFS oids; evidence/qwen4-shards-sha256-20261219.txt. Download needed an outer-round resume (curl exit 56 at 98.1% on shard 1). Next: engine >=b12969 bridge.
- Hardware research completed 2026-12-19 (research/HARDWARE_MOE_OFFLOAD_RESEARCH_20261219.md): MoE expert offloading is the path to bigger models; dual-channel RAM is the key unlock; honest ceiling ~30-40B MoE at ~20-35 tok/s post-upgrade.
- North Mini Code artifact confirmed present (9.76 GB), still Phase-A-only.
- DeepSeek-Coder-V2-Lite directory confirmed EMPTY (not acquired), consistent with the inventory.
- Game-dev lineup decision recorded D176 (2026-12-20): Swift Qwen4-35B-A3B GSQ-RCO IQ2_S is the acquired game-dev brain (the only quant fitting E: without deletion); download in background, hash-verify + R11 test on isolated b12969 to follow. Wake-word stack (sherpa-onnx KWS + keywords-cipher.txt) verified complete on disk at E:\CipherModels\sherpa. CORRECTED 2026-12-20 20:55: whisper ASR + Piper TTS ARE on disk at C:\CipherModels (whisper-cli\Release\whisper-cli.exe + whisper\ggml-base.en.bin hash-verified 2026-12-11; tts\piper\piper.exe + en_US-amy-medium.onnx); the earlier "not found" was a wrong-root probe (E: only). Both smoke-tested exit 0 (whisper transcribe 2.7 s; piper RTF 0.084). Voice acquisition is NOT missing; remaining voice item = LIVE wiring proof (offline spoken answer, stage timings).

## Recommended sequence (respects the gate + the blockers)
1. Owner decisions first: RAM purchase, engine-upgrade direction, disk-cleanup go-ahead. These unblock almost everything.
2. While waiting: safe non-destructive work - Phase B serving path build for North Mini Code; licence reconciliation research. (Qwen4 shard-1 SHA re-measure DONE 2026-12-20 - both shards verified, D161.)
3. Then the D107 order: HauhauCS re-measure (post-RAM) -> DeepSeek-Coder-V2-Lite bridge -> licence-cleared compact challengers.
4. Sensory: LFM3-Omni + Whisper + Piper all present and smoke-tested 2026-12-20 - next is the LIVE offline spoken-answer proof, before any new sensory download.

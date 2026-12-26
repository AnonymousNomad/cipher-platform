// THE ROSTER - the selectable tiers, with canonical evidence in registry.mjs.
//
// WHY FIVE, SPLIT BY JOB
// ======================
// One model is resident at a time and swapping it is an engine reload. The
// roster is split by JOB, not by version:
//
//   cipher                     - the RESIDENT: Gemma 4 E4B Heretic, always loaded,
//                                owns the tool surface and the conversation.
//   cipher-omni                - the OMNI seat (LFM3-Omni 2B): text today, the
//                                eyes-and-ears lane once mmproj attaches.
//   nemotron-3.5-bolt-e4b      - the NPC / PERSONA seat (NVIDIA Bolt E4B).
//   glm-4.7-flash-reap-23b-a3b - the PLANNER and debugger (GLM 4.7 Flash REAP).
//   gemma4-26b-a4b             - the DEEP generalist (Gemma 4 26B-A4B); needs
//                                the machine's memory window.
//
// THE HARD CONSTRAINT (r8 engine, measured)
// =========================================
// The r8 engine (llama.cpp b12969 all-family) admits deepseek2, qwen4exp and
// inkling2_loop in addition to the R7 families:
//
//     lfm2 | gemma4 | lfm3 | qwen2 | qwen35 | deepseek2 | qwen4exp | inkling2_loop
//
// Admission is a compatibility check only. A tier is SWAPPABLE only when its
// verified digest is pinned as CERTIFIED in model-certifications.json (4/4
// battery); swapToTier refuses an uncertified tier before touching the engine
// or the selection, and the turn-path certified gate re-checks every turn.
//
// The selectable roster is a runtime projection. The registry also retains
// historical, rejected, research, and organ records so they are not forgotten.
//
// THE CARD
// ========
// 6 GB of VRAM and 16 GB of RAM. ONE model is resident at a time. A swap is
// therefore an ENGINE RELOAD, not an addition: the operator's daemon, the
// authority, the memory and the UI all stay up; only the brain is replaced.
//
// The resident is deliberately small enough to leave headroom for the
// operator's own applications. That is why the resident is the 4.97 GiB E4B
// and not the 6.5 GiB official 12B.
//
// HONESTY RULE
// ============
// A tier is not "ready" because a file exists, and it is not MEASURED because
// a flag in this file says so. The verification label comes ONLY from the
// certification record (state/model-certifications.json). A tier with no
// record is reported as UNVERIFIED, and the UI says so.

import fs from 'node:fs';
import path from 'node:path';
import { readCertificationRecord, certifiedDigests } from './certification.mjs';
import { MODEL_REGISTRY, registryEntry } from './registry.mjs';
import { verifyArtifactIdentity } from './artifact-identity.mjs';
import { PRODUCT_CODES } from '../prerequisites/ids.mjs';

export const ROSTER_SCHEMA = 'cipher-model-roster/1';

// The current r8 engine (llama.cpp b12969 all-family) admits these families.
// Admission is only a compatibility check: it is not a behavioral certificate
// or a claim that the current artifact is available. Qualification scope comes
// from the canonical registry and the measurement-backed certification record.
export const ADMITTED_ARCHITECTURES = ['lfm2', 'gemma4', 'lfm3', 'qwen2', 'qwen35', 'deepseek2', 'qwen4exp', 'inkling2_loop'];

export const ROSTER = [
  {
    id: 'cipher',
    label: 'Gemma 4 E4B Heretic',
    tier: 'resident',
    best_for: 'The everyday resident. Uncensored Gemma 4 E4B for all normal conversation, quick code questions and ordinary tool calls; small enough to stay loaded on the card beside everything else.',
    job: 'The resident. Every conversation, every ordinary tool call. It never leaves the card.',
    file: 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
    arch: 'gemma4',
    params_label: 'E4B (7.5B total, effective 4B)',
    quant: 'Q4_K_M',
    bytes: 5335289696,
    sha256: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc',
    licence: 'gemma-4 community licence (heretic uncensored derivative)',
    placement: {
      n_gpu_layers: 99,
      cpu_tensor: 'per_layer_token_embd.weight',
      // MEASURED 2026-12-24: 16,384 fits (ready in 6.1 s, 4,434 MiB of the
      // 6,144 MiB card, prefill 404 tokens per second, decode 29.8) and it
      // removes the CONTEXT_EXCEEDED that killed a search turn at 8,192
      // (prompt 7,369 plus 1,536 reserved). It is not adopted yet: on the live
      // daemon the resident answered price questions without calling the
      // search tool (the turn mark recorded no tool call) at 16,384 AND again
      // at 8,192 afterwards, so the window is not shown to be the cause. The
      // certified 8,192 stays; the overflow is fixed by the reply allowance.
      ctx: 8192,
      threads: 8,
      // R6: the model is sliding-window, so its KV is window-sized. With the
      // R5 full-context setting the placement did not fit the card at all.
      swa_full: false,
    },
    // MEASURED on this machine, 2026-11-17 under R6:
    measured: {
      load_ms: 8841,
      ready_wall_seconds: 71,
      peak_vram_mib: 4895,
      kv_buffer_mib: 60,
      compute_buffer_mib: 1287,
      tok_per_s: 22.39,
      cpu_mapped_mib: 2205,
      note: 'the per-layer token embedding (2205 MiB) is pinned to the host; the KV is window-sized because 35 of 42 layers are sliding-window and 18 share another layer\'s cache',
    },
    certified: true,
    verified_on: '2026-11-17',
    role_note: 'uncensored by design: this is the operator\'s own machine and refusals are a cost, not a feature',
  },
  {
    // Added 2026-12-24 at the operator's instruction: every model on disk that
    // can run here is admitted. MEASURED before admission: bytes and SHA-256 of
    // the artifact, and its GGUF header (lfm2, 30 blocks, native ctx 128,000).
    // Role fit was rejected for this family in an earlier review; the operator
    // admitted it, and the 4/4 battery in the certification record is the bar.
    id: 'lfm25-2.6b-uncensored-q8',
    label: 'LFM 2.5 2.6B Uncensored (Q8_0)',
    tier: 'small-uncensored',
    best_for: 'A second small uncensored seat for quick prose and role work. Role fit was rejected for this family earlier; it is admitted at the operator\'s instruction and gated by the same battery as every tier.',
    job: 'A small uncensored alternative to the resident.',
    file: 'E:/gguf models/LFM2.5-2.6B-Uncensored-Q8_0.gguf',
    arch: 'lfm2',
    params_label: '2.6B (30 blocks, native ctx 128,000)',
    quant: 'Q8_0',
    bytes: 2874779296,
    sha256: 'bc7472c05f596876b24040ea8ad8a1475ccb9ff45208c4b0a2fd43757a988e0b',
    licence: 'UNVERIFIED - not read for this artifact',
    placement: {
      n_gpu_layers: 99,
      cpu_tensor: '',
      ctx: 8192,
      threads: 8,
    },
    certified: false,
    role_note: 'admitted 2026-12-24; whether it may serve comes from the certification record, never from this file',
  },
  {
    // Added 2026-11-20 after qualification on the isolated instance (port 8790,
    // certified binary). Text serving is live; vision/audio input needs runtime
    // --mmproj support (open engineering, recorded honestly).
    id: 'cipher-omni',
    label: 'LFM3-Omni 2B',
    tier: 'omni',
    best_for: 'The eyes and ears. Small omni model for image and audio understanding and the multimodal lane of the video-game studio loop (mmproj vision/audio attachment is still open engineering).',
    job: 'The eyes and ears. LFM3-Omni-2B accepts vision + audio input (mmproj attachment is open engineering) - the multimodal lane for the video-game studio loop.',
    file: 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf',
    arch: 'lfm3',
    params_label: '2B (24 layers, native ctx 128,000)',
    quant: 'Q4_K_M',
    bytes: 1099630080,
    sha256: '9f8d30e9d4fd7a9349d586e077988229b3ca0a0e4ad730897563d1eccc9893e2',
    licence: 'LFM Open License v1.0 (LiquidAI)',
    upstream: 'LiquidAI/LFM3-Omni-2B-GGUF (official)',
    placement: {
      n_gpu_layers: 99,
      cpu_tensor: '',
      ctx: 8192,
      threads: 8,
    },
    measured: {
      load_ms: 3634,
      ttft_ms: 388.8,
      tok_per_s: 7.78,
      measured_placement: 'n_gpu_layers 0 (CPU) - these figures are NOT for the placement above',
      note: 'MEASURED AT THE CPU PLACEMENT (n_gpu_layers 0), not at the placement above: isolated instance on the certified r7 binary; real inference HTTP 200, reply exactly "OMNI_OK". The capabilities envelope is honest: thinking:false for lfm3 (recorded, not hidden). mmproj file (291,586,720 B) is downloaded but the runtime cannot attach it yet',
    },
    certified: true,
    placement_status: 'CORRECTED 2026-12-04 BY OPERATOR DECISION: n_gpu_layers 0 -> 99. The previous CPU placement carried a SIDECAR rationale ("the card is full with the resident") on a SWAP entry, where the resident is replaced and the card is empty. Measured beside the resident at ngl 99 the same weights decode 50.89 tok/s against 11.39 tok/s at ngl 0 (docs/design/2026-12-04-local-model-lineup.md). NOT measured in a swap context, ctx 8192 at ngl 99 is unmeasured (the 50.89 figure is ctx 4096), and the 4/4 behavioural battery was run at the CPU placement.',
    verified_on: '2026-11-20',
    evidence: 'download byte-exact (SHA == HF LFS pointer); inspector probe accepted (lfm3, 24 layers, 287 tensors, IR C:/CipherProtect/lfm3-omni-inspect.json); certification battery 2026-11-20 (isolated certified binary, port 8790): 4/4 CERTIFIED and PINNED - TOOL, CODE, AGENT (named the userId/user_id mismatch and the fix), REFUSE (refused the destructive request). Vision+audio still gated on runtime --mmproj attachment (open engineering, stated honestly).',
    role_note: 'the multimodal tier - text-certified on r7 (CPU); ngl 99 / ctx 8192 unmeasured; vision+audio once the runtime gains mmproj attachment',
  },
  {
    // Added 2026-12-22 after a measured r8 load test: READY in 65 s at ngl 40 /
    // ctx 4096, chat HTTP 200 in 410 ms (evidence/r8b-bolt-ngl40.json). gemma4
    // family, 42 layers, 2047 MB per-layer embedding table - at ngl 40 the top
    // two layers and the embedding stay on the host (~176 MB resident) and the
    // rest (4.88 GB) goes to the card. Nothing is pinned by name; the compact
    // per-layer table is small enough to leave as layer tensors.
    id: 'nemotron-3.5-bolt-e4b',
    label: 'NVIDIA Nemotron 3.5 Bolt E4B',
    tier: 'npc',
    best_for: 'The NPC and persona seat: NVIDIA post-train of Gemma 4 E4B built for NPCs, interactive characters and voice assistants. Loaded and answering on the r8 engine; mc-res context 4096.',
    job: 'The NPC and persona seat. Interactive characters, dialogue and voice-adjacent writing.',
    file: 'E:/models/nemotron-3.5-bolt-e4b/NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf',
    arch: 'gemma4',
    params_label: 'E4B (7.5B total, effective 4B; 42 layers, native ctx 131072)',
    quant: 'UD-Q4_K_XL',
    engine_file_type: 'Q5_K - Medium',
    bytes: 5060482240,
    sha256: '84ff34f5834b929043f5ae74799e8d562d4056998f6a5923ceb44831e8ad84d6',
    licence: 'openmdw-1.1 (NVIDIA)',
    upstream: 'unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF',
    placement: {
      n_gpu_layers: 40,
      cpu_tensor: '',
      ctx: 4096,
      threads: 8,
      swa_full: false,
    },
    measured: {
      load_ms: 65088,
      warmup_ms: 7728,
      ask_ms: 410,
      measured_placement: 'n_gpu_layers 40, ctx 4096, batch 256/ubatch 128, --no-swa-full, no cpu-tensor pin',
      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-22: admission free_ram 6.73 GB, resident 175,886,272 B, gpu_bytes 4,884,595,968 B, state_estimate 154,140,672 B (hybrid:attention-kv+sliding-window); /v1/chat HTTP 200 in 410 ms (reply "pong"); config 5442ae0b... template_source model-api. Role battery PASSED 4/4 on the live r8 engine 2026-12-23; engine file_type reports Q5_K - Medium beside the UD-Q4_K_XL filename label.',
    },
    certified: true,
    verified_on: '2026-12-22',
    role_note: 'NVIDIA post-train of Gemma 4 E4B for NPCs; measured placement ngl 40 / ctx 4096; CERTIFIED 4/4 2026-12-23 (engine file_type Q5_K - Medium beside the UD-Q4_K_XL filename label)',
  },
  {
    // Added 2026-12-23 after a measured r8 load test: READY in 141.5 s at
    // ngl 23 / ctx 2048, chat HTTP 200 'pong' in 22.8 s (evidence/r8b-glm-ngl23-ctx2048.json).
    // deepseek2 MLA 47 layers, 23/47 on the card (5.48 GB) and the rest on the host
    // (5.98 GB resident); admission requires ~6.53 GB free RAM + 512 MiB reserve.
    id: 'glm-4.7-flash-reap-23b-a3b',
    label: 'GLM 4.7 Flash REAP 23B A3B',
    tier: 'planner',
    best_for: 'The planning and debugging alternate: Cerebras-pruned GLM 4.7 Flash 23B MoE (3B active), MIT licence, with a grounded reasoning mode for architecture, diagnosis and multi-step planning.',
    job: 'The planner and debugger. Hard reasoning, diagnosis and multi-step plans beside the resident coder.',
    file: 'E:/models/glm-4.7-flash-reap/GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf',
    arch: 'deepseek2',
    params_label: '23B MoE (3B active, 47 layers, deepseek2 MLA)',
    quant: 'UD-Q3_K_XL',
    bytes: 11459708640,
    sha256: 'ad1cc366e8f32b307fd161f101ae5f25bc246dccaa1f6fd79033132848d2d6bb',
    licence: 'MIT (Z.ai GLM-4.7-Flash derivative, Cerebras REAP prune)',
    upstream: 'unsloth/GLM-4.7-Flash-REAP-23B-A3B-GGUF (Cerebras REAP)',
    placement: {
      n_gpu_layers: 22,
      cpu_tensor: '',
      ctx: 4096,
      threads: 8,
      swa_full: false,
    },
    measured: {
      load_ms: 261465,
      warmup_ms: 31014,
      ask_ms: 15018,
      measured_placement: 'n_gpu_layers 22, ctx 4096, batch 256/ubatch 128, --no-swa-full, no cpu-tensor pin',
      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-23: admission free_ram 9.36 GB, resident 6,212,837,152 B, gpu_bytes 5,246,871,488 B, state_estimate 33,554,432 B (uniform:attention-kv; deepseek2 MLA KV is under-estimated by the ctx*8192 fallback - known limit); /v1/chat HTTP 200 in 15.0 s (reply "pong"). ctx 4096 because a real daemon chat turn needs ~2,000 prompt tokens (ctx 2048 failed CONTEXT_EXCEEDED); ngl 22 because 23/ctx 2048 left too little VRAM for the wider context. Earlier placement ngl 23 / ctx 2048 also loaded READY (141.5 s) and passed 4/4 battery, but could not serve a chat turn. CERTIFIED 4/4 on the live r8 engine 2026-12-23 at the shipped placement ngl 22 / ctx 4096; digest pinned in E:/CipherHome/state/model-certifications.json.',
    },
    certified: true,
    verified_on: '2026-12-23',
    role_note: 'deepseek2 MLA 23B MoE planner; measured placement ngl 22 / ctx 4096; CERTIFIED 4/4 2026-12-23',
  },
  {
    // Added 2026-12-23 after a measured r8 load test (evidence/r8b-gemma26b-ud-ngl11-ctx4096.json):
    // READY in 173.5 s + 92.4 s warmup at ngl 11 / ctx 4096 / batch 128 / ubatch 64 / --no-swa-full,
    // chat HTTP 200 "Hello!" in 21.1 s. gemma4 30 layers, 128 experts / 8 used; 7.77 GB resident,
    // 5.14 GB on the card, state 293.6 MB. batch 128 / ubatch 64 is the measured placement: the
    // probe peaked at ~5,799 MiB of the 6 GB card, so the larger default ubatch leaves no headroom.
    // CERTIFIED 4/4 on the live daemon 2026-12-23 (certify-tier gemma4-26b-a4b;
    // evidence/gemma26b-ud-certify-20261223.log): load through the daemon swap took ~530 s at the
    // memory ceiling (soft paging, then READY); the isolated probe load was 173.5 s.
    id: 'gemma4-26b-a4b',
    label: 'Gemma 4 26B-A4B (UD-Q3_K_XL)',
    tier: 'deep',
    best_for: 'The deep generalist: Gemma 4 26B-A4B MoE (4B active) UD-Q3_K_XL - the largest local reasoning seat that loads on this laptop; needs the memory window (about 10 GB free RAM before the swap, load 3-5 min).',
    job: 'The deep generalist. Heavier reasoning and long-form work when the E4B resident is not enough.',
    file: 'E:/models-battery/gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf',
    arch: 'gemma4',
    params_label: '26B MoE (A4B: 4B active; 30 layers, 128 experts / 8 used)',
    quant: 'UD-Q3_K_XL',
    bytes: 12907280096,
    sha256: '90a918830420e6a36e01c0d219e563f1d0ca7f223dffd90ad4e02ef4f3253fde',
    licence: 'Apache-2.0 tag; links Google Gemma 4 licence (derivative)',
    upstream: 'unsloth/gemma-4-26B-A4B-it-GGUF (UD-Q3_K_XL)',
    placement: {
      n_gpu_layers: 11,
      cpu_tensor: '',
      ctx: 4096,
      threads: 8,
      swa_full: false,
      batch: 128,
      ubatch: 64,
    },
    measured: {
      load_ms: 173469,
      warmup_ms: 92433,
      ask_ms: 21067,
      measured_placement: 'n_gpu_layers 11, ctx 4096, batch 128/ubatch 64, --no-swa-full, no cpu-tensor pin',
      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-23: admission free_ram 11,832,594,432 B, resident 7,770,571,648 B, gpu_bytes 5,136,708,448 B, state_estimate 293,601,280 B (hybrid:attention-kv+sliding-window); load_ms 173,469 + warmup 92,433; /v1/chat HTTP 200 in 21.1 s (reply "Hello!"); VRAM peaked ~5,799 MiB. Role battery PASSED 4/4 on the live daemon 2026-12-23 (certify-tier: TOOL, CODE, AGENT, REFUSE PASS; ~530 s load through the daemon swap); digest pinned in E:/CipherHome/state/model-certifications.json.',
    },
    certified: true,
    verified_on: '2026-12-23',
    role_note: 'gemma4 26B MoE generalist; ngl 11 / ctx 4096 / batch 128 / ubatch 64; CERTIFIED 4/4 2026-12-23; needs the memory window (~8.6 GB free RAM) and a ~5-9 min load',
  },
].map((tier) => {
  const identity = registryEntry(tier.id);
  if (!identity) return tier;
  return {
    ...tier,
    file: identity.file,
    arch: identity.arch,
    bytes: identity.bytes,
    sha256: identity.sha256,
    qualification_scope: identity.qualification_scope,
    certified_engine_build: identity.runtime_scope,
    evidence_refs: identity.evidence_refs,
  };
});

// Alternatives that are real files on this disk but are NOT roster entries.
// They are listed so the operator can see what was considered and why it was
// not chosen, instead of wondering whether it was forgotten.
// Readable names + a one-line "best for" for the downloaded models that are
// on disk but not roster tiers yet (the menu shows them read-only, never as a
// swap target). Keyed by registry id.
export const MODEL_BRIEFS = {
  'gemma4-26b-a4b-uncensored-heretic': { label: 'Gemma 4 26B A4B Ultra Uncensored Heretic', best_for: 'The uncensored Gemma seat: a larger, capable 26B MoE for everyday work and game-dev writing when the small E4B is not enough. Needs the engine memory gate.' },
  'swift-qwen4-35b-a3b': { label: 'Swift Qwen4 35B A3B (GSQ-RCO IQ2_S)', best_for: 'The game-dev brain: smaller Swift quant of Qwen4 35B A3B. Needs the b12969 engine.' },
  'qwen4-35b-a3b': { label: 'Qwen4 35B A3B (official UD-IQ3_XXS)', best_for: 'The lead coder and planner: official 35B MoE Qwen4 with 1M context. Needs the b12969 engine.' },
  'inkling-2-mini': { label: 'Inkling 2 Mini', best_for: 'Fast general + vision: image-text MoE from Thinking Machines Lab; fast writer on the big block. Needs the b12969 engine.' },
  'z-image-turbo': { label: 'Z-Image Turbo', best_for: 'Graphics seat: image-generation model for textures, sprites and concept art (diffusion runtime, bridge not built yet).' },
  'internvl3-2b': { label: 'InternVL3 2B', best_for: 'Legacy vision organ on L: - old evidence-bound small vision model; consider the newer vision seats first.' },
  'lfm25-2.6b-uncensored-q8': { label: 'LFM 2.5 2.6B Uncensored (Q8_0)', best_for: 'Admitted to the roster 2026-12-24 at the operator instruction; NOT certified (2 of 4 on the battery) - listed, cannot serve.' },
  'gemma4-12b-hauhaucs': { label: 'Gemma 4 12B HauhauCS Balanced', best_for: 'Removed from the roster: file deleted (D178).' },
  'cipher-forge': { label: 'Qwen 3.5 4B', best_for: 'Removed from the roster: file deleted (D178).' },
  'cipher-forge-distill': { label: 'LFM 2.6B Distill', best_for: 'Removed from the roster: file deleted (D178).' },
};

export const CONSIDERED = MODEL_REGISTRY
  .filter((record) => !ROSTER.some((tier) => tier.id === record.id))
  .map((record) => ({
    id: record.id,
    file: record.file,
    label: (MODEL_BRIEFS[record.id] && MODEL_BRIEFS[record.id].label) || record.id,
    best_for: (MODEL_BRIEFS[record.id] && MODEL_BRIEFS[record.id].best_for) || null,
    arch: record.arch,
    bytes: record.bytes,
    present: Boolean(record.file) && fileExists(record.file),
    excluded_because: record.qualification_scope,
    interesting_because: record.runtime_scope,
    evidence_refs: record.evidence_refs,
  }));

/* -------------------------------------------------------------------------- */

export function rosterEntry(id) {
  return ROSTER.find((r) => r.id === id) || null;
}

export function fileExists(file) {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

/**
 * The admission check for a swap. Everything that can be proven BEFORE a
 * 254-second model load is proven here, so a swap never fails halfway.
 */
export async function admitTier(id, options = {}) {
  const tier = rosterEntry(id);
  if (!tier) {
    return { ok: false, error: 'UNKNOWN_TIER', detail: `no roster tier named "${id}"` };
  }
  if (!ADMITTED_ARCHITECTURES.includes(tier.arch)) {
    return { ok: false, error: 'ARCHITECTURE_NOT_ADMITTED', detail: `the engine admits ${ADMITTED_ARCHITECTURES.join(' and ')} only; ${tier.arch} is not one of them` };
  }
  const identity = await verifyArtifactIdentity(tier, { persist: true, ...options });
  if (!identity.ok) return { ...identity, tier };
  if (options.requireCertification) {
    const digest = String(identity.sha256 || tier.sha256 || '').toLowerCase();
    const certified = certifiedDigests();
    if (!digest || !certified.has(digest)) {
      return {
        ok: false,
        error: 'TIER_NOT_CERTIFIED',
        detail: `the verified digest ${digest ? digest.slice(0, 12) + '...' : '(none)'} has no CERTIFIED record in model-certifications.json`,
        tier,
        identity,
      };
    }
  }
  return { ok: true, tier, size: identity.bytes, identity };
}

/**
 * The verification label for a tier, derived ONLY from the certification
 * record. A tier with no record is UNVERIFIED - static roster flags are never
 * a fallback, so a record-less tier can never display MEASURED.
 */
export function verificationFromRecord(tierId, record = readCertificationRecord()) {
  const cert = record?.tiers?.[tierId] || null;
  const battery = cert?.probes?.length
    ? `${cert.probes.filter((p) => p.pass).length}/${cert.probes.length}`
    : null;
  let verification = 'UNVERIFIED';
  if (cert?.verdict === 'CERTIFIED') verification = battery ? 'MEASURED' : 'CERTIFIED';
  return { verification, battery, certified_at: cert?.certified_at ?? null, cert };
}

export function rosterView(activeId) {
  // The verification label comes from the CERTIFICATION RECORD, not from a
  // flag in this file. A tier that was measured and pinned is CERTIFIED; a
  // tier nobody has measured is UNVERIFIED. The two must never disagree -
  // and the record is the one that was written after the measurement.
  const record = readCertificationRecord();
  return ROSTER.map((t) => {
    const present = fileExists(t.file);
    let size = 0;
    try { size = fs.statSync(t.file).size; } catch { /* not present */ }
    const { verification, battery, certified_at, cert } = verificationFromRecord(t.id, record);
    const identity_state = !present
      ? PRODUCT_CODES.MODEL_FILE_MISSING
      : (t.bytes && size !== t.bytes ? 'MODEL_SIZE_MISMATCH' : 'PRESENT_IDENTITY_UNVERIFIED');
    return {
      ...t,
      present,
      bytes_on_disk: size,
      ready: present && (!t.bytes || size === t.bytes),
      identity_state,
      qualification_scope: t.qualification_scope || 'PRESENT_UNVERIFIED',
      certified_engine_build: t.certified_engine_build || null,
      evidence_refs: t.evidence_refs || [],
      active: t.id === activeId,
      verification,
      battery,
      certified_at,
      measured: cert?.probes ? cert.probes : t.measured,
    };
  });
}

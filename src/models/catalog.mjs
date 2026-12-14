import { MODEL_REGISTRY, registryEntry } from './registry.mjs';

// Known model/license facts used by the per-collaborator model profile.
//
// This is evidence, not a download catalog: an entry supplies the license and
// resource expectations for a model that is already present or explicitly
// acquired by the collaborator. Licenses were checked at the source URLs below
// on 2026-10-28. A license summary here is not legal advice; the binding terms
// are the source license itself.

export const CATALOG_SCHEMA = 'cipher-model-catalog/1';
export const CATALOG_CHECKED_AT = '2026-10-28';

export const LICENSE = {
  LFM_OPEN_1_0: {
    name: 'LFM Open License v1.0',
    spdx: 'LicenseRef-LFM-Open-1.0',
    source: 'https://huggingface.co/LiquidAI/LFM3-1.7B-GGUF/blob/main/LICENSE',
    commercial_use: 'CONDITIONAL_10M_REVENUE',
    commercial_note: 'Commercial use is licensed only for entities at or below the license revenue threshold; above it, a separate license is required.',
    redistribution: 'ALLOWED_WITH_LICENSE_AND_NOTICE',
    attribution: 'REQUIRED',
    requires_acknowledgement: true,
    checked_at: CATALOG_CHECKED_AT,
  },
  QWEN_RESEARCH: {
    name: 'Qwen Research License Agreement',
    spdx: 'LicenseRef-Qwen-Research',
    source: 'https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct/blob/main/LICENSE',
    commercial_use: 'NOT_ALLOWED_WITHOUT_SEPARATE_LICENSE',
    commercial_note: 'The license grants non-commercial research/evaluation use only; commercial use requires a separate license from the licensor.',
    redistribution: 'ALLOWED_WITH_AGREEMENT_AND_NOTICE',
    attribution: 'REQUIRED',
    requires_acknowledgement: true,
    checked_at: CATALOG_CHECKED_AT,
  },
  APACHE_2_0: {
    name: 'Apache License 2.0',
    spdx: 'Apache-2.0',
    source: 'https://www.apache.org/licenses/LICENSE-2.0',
    commercial_use: 'ALLOWED',
    commercial_note: 'Permissive license with patent grant and notice/attribution conditions; no revenue threshold.',
    redistribution: 'ALLOWED_WITH_LICENSE_AND_NOTICE',
    attribution: 'NOTICE_IF_PRESENT',
    requires_acknowledgement: false,
    checked_at: CATALOG_CHECKED_AT,
  },
  UNKNOWN: {
    name: 'UNKNOWN',
    spdx: null,
    source: null,
    commercial_use: 'UNKNOWN',
    commercial_note: 'No license evidence is available for this artifact. Do not assume it is redistributable or commercially usable.',
    redistribution: 'UNKNOWN',
    attribution: 'UNKNOWN',
    requires_acknowledgement: true,
    checked_at: null,
  },
};

// `expected` is deliberately limited to facts we can pin from the certified
// runtime or the upstream artifact. Missing expected values stay null and are
// reported as NOT_PINNED rather than guessed.
const CATALOG_ROWS = [
  // R7 production resident. R5 (2026-11-16) moved the resident to this Gemma-4
  // E4B artifact on the certified R7 Covert Engine; until 2026-12-03 the catalog
  // had no row for it, so it reached the profile only as an unbound registry
  // projection with runtime UNBOUND. The catalog now follows production.
  //
  // This row deliberately does NOT restate the resident's bytes or digest:
  // withRegistryIdentity projects them from the canonical registry record
  // 'cipher', and the binding test pins the projected values against that
  // record. A second copy of the resident's identity here is how the binding
  // drifts.
  {
    id: 'gemma4-e4b-uncensored-heretic-q4_k_m',
    family: 'Gemma4',
    display: 'Gemma-4 E4B-it "ultra-uncensored-heretic" Q4_K_M (production resident)',
    filename_pattern: /gemma[-_. ]?4[-_. ]?e4b.*ultra[-_. ]?uncensored[-_. ]?heretic.*q4_k_m.*\.gguf$/i,
    filename: 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
    expected_bytes: null,
    runtime: 'covert-engine',
    template_filename: null,
    // LICENCE TERMS ARE NOT KNOWN. The artifact directory holds no
    // LICENSE/LICENCE/COPYING/NOTICE file (read 2026-12-03) and the terms of the
    // upstream "heretic" variant were NOT fetched, because no network egress was
    // authorised. UNKNOWN is the honest record: nothing in this project may be
    // read as permission to redistribute it or to use it commercially.
    license: LICENSE.UNKNOWN,
    license_evidence: {
      local_license_files: [],
      checked_at: null,
      egress_check: 'NOT_AUTHORISED',
      note: 'No licence file exists beside the artifact and the upstream terms were not fetched. Treat the artifact as not redistributable and not commercially cleared until the operator supplies the terms.',
    },
    architecture: 'gemma4',
    resource: {
      // Size input for the RAM fit estimate only; identity is the registry's.
      model_bytes: 5335289696,
      // ESTIMATE, NOT MEASURED HERE. src/engine/certified-identity.mjs (R6)
      // records that the window-sized sliding-window KV cache for this model at
      // ctx 8192 is about 60 MiB, where the pre-R6 full-context sizing demanded
      // 784 MiB. The figure is carried forward as an estimate.
      kv_bytes: 62914560,
      kv_bytes_source: 'ESTIMATED from the R6 engine record (window-sized KV ~60 MiB at ctx 8192); not measured by this catalog',
      reserve_bytes: 1073741824,
      // Sized from model_bytes + reserve on a 16 GB host; not a measurement.
      recommended_ram_mb: 8192,
    },
    expected: {
      model_sha256: null,
      template_sha256: null,
      runtime_sha256: null,
      build_info: null,
    },
  },
  {
    id: 'lfm3-1.7b-q4_k_m',
    family: 'LFM3',
    display: 'LFM3 1.7B Q4_K_M',
    filename_pattern: /lfm3[-_. ]?1[._-]?7b.*q4_k_m.*\.gguf$/i,
    filename: 'LFM3-1.7B-Q4_K_M.gguf',
    expected_bytes: 1099627808,
    // R3o: LFM3 is served by the Covert Engine (in-process llama.cpp compute
    // library, not a standalone llama-server). The runtime field records the
    // authorized inference RUNTIME, not the compute library underneath it.
    runtime: 'covert-engine',
    template_filename: 'chat_template.jinja',
    license: LICENSE.LFM_OPEN_1_0,
    resource: { model_bytes: 1099627808, kv_bytes: 201326592, reserve_bytes: 1073741824, recommended_ram_mb: 4096 },
    expected: {
      model_sha256: '3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4',
      template_sha256: 'f45005c50cd2a97329722bf3a2dee9f16c04cdf825a589b280fb7e99e6827818',
      runtime_sha256: '512740adb47320b7b99eb3d23d580309f4ecf240de40672fdffa624dfab12594',
      build_info: 'b11946-8ca4060b7',
    },
  },
  {
    id: 'qwen2.5-coder-3b-instruct',
    family: 'Qwen2.5-Coder',
    display: 'Qwen2.5-Coder 3B Instruct Q4_K_M',
    filename_pattern: /qwen2[._-]?5[-_. ]coder[-_. ]?3b.*\.gguf$/i,
    filename: 'Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf',
    expected_bytes: 1929903360,
    runtime: 'covert-engine',
    license: LICENSE.QWEN_RESEARCH,
    resource: { model_bytes: 1929903360, kv_bytes: 268435456, reserve_bytes: 1073741824, recommended_ram_mb: 6144 },
    expected: {
      model_sha256: '3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460',
      template_sha256: null,
      runtime_sha256: null,
      build_info: null,
    },
  },
  {
    id: 'qwen3.5-4b-q4_k_m',
    family: 'Qwen3.5',
    display: 'Qwen3.5 4B Q4_K_M (Apache-2.0, Covert Engine)',
    filename_pattern: /qwen3[._-]?5[-_. ]?4b.*q4_k_m.*\.gguf$/i,
    filename: 'Qwen_Qwen3.5-4B-Q4_K_M.gguf',
    expected_bytes: 3013027808,
    // R3o: the authorized runtime is the Covert Engine. The R3n standalone
    // llama.cpp cutover is reverted - there is no second token source.
    runtime: 'covert-engine',
    // The chat template is embedded in this GGUF (tokenizer.chat_template),
    // so there is no separate template artifact to pin.
    template_filename: null,
    license: LICENSE.APACHE_2_0,
    source_repo: 'https://huggingface.co/bartowski/Qwen_Qwen3.5-4B-GGUF',
    upstream_repo: 'https://huggingface.co/Qwen/Qwen3.5-4B',
    architecture: 'qwen35',
    resource: {
      model_bytes: 3013027808,
      // 8192 ctx * 8 full-attention layers * 4 KV heads * 256 key/value
      // length * 2 bytes (f16) * 2 (K and V).
      //
      // R3o: the HYBRID state is now MEASURED, not assumed. The Qwen3.5
      // architecture is hybrid - it also carries a gated delta-net recurrent
      // state and a conv state on top of its attention KV.
      //
      // Measured against llama.cpp's OWN allocation report for this model at
      // ctx 8192 (engine log):
      //   llama_kv_cache:        size = 256.00 MiB (8192 cells, 8 layers)
      //   llama_memory_recurrent: size =  50.25 MiB (R 2.25 MiB, S 48.00 MiB)
      // and the Covert Engine's derived admission estimate reproduces that
      // total exactly: 321,126,400 bytes.
      recurrent_bytes: 52690944,
      state_bytes_total: 321126400,
      state_measurement_source:
        'llama.cpp b11946 allocation report (llama_kv_cache size + llama_memory_recurrent size), ctx 8192, cross-checked against the Covert Engine admission estimate',
      kv_bytes: 268435456,
      reserve_bytes: 1073741824,
      recommended_ram_mb: 4096,
      // MEASURED, not estimated. Source: workspace/r3n-bench-qwen35-4b-nothink.json
      // (schema cipher-r3n-model-bench/1, 7 operator exchanges, thinking
      // disabled). Mean predicted tok/s over the 7 cases.
      measured_tok_s: 31.9,
      measured_tok_s_min: 31.5,
      measured_tok_s_max: 32.6,
      measured_on: 'llama.cpp b11960 Vulkan / GTX 1060 (reference measurement; the Covert Engine adaptation must be measured against this)',
      measured_tok_s_bare_condition: 32.6,
    },
    expected: {
      model_sha256: '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983',
      template_sha256: null,
      // R3o: the Covert Engine build that serves this model does not exist yet,
      // so its runtime hash is NOT pinned here. Pinning the retired
      // llama-server hash against a Covert route would be a false identity.
      runtime_sha256: null,
      build_info: null,
    },
    // Historical artifact of the R3n standalone llama.cpp cutover, which the
    // operator cancelled on 2026-10-31. Kept for evidence; NOT a runtime pin
    // for this route.
    retired_runtime: {
      kind: 'llama.cpp b11960 standalone llama-server (cancelled R3n cutover)',
      path: 'E:\\llama-bench\\b11960-vulkan\\llama-server.exe',
      runtime_sha256: '81f65c6681d66099e5d48757aa2c050ba958dc43816e584f0bb4181eb7c910d8',
      build_info: 'b11960',
      pins: 'E:\\llama-bench\\b11960-vulkan\\pins.json',
      note: 'Evidence of the cancelled cutover and the source of the 31.9 tok/s reference measurement. Not selectable.',
    },
  },
  {
    id: 'lfm2.5-1.2b-instruct-q8_0',
    family: 'LFM2.5',
    display: 'LFM2.5 1.2B Instruct Q8_0 (recovery)',
    filename_pattern: /lfm2[._-]?5[-_. ]?1[._-]?2b.*q8_0.*\.gguf$/i,
    filename: 'LFM2.5-1.2B-Instruct-Q8_0.gguf',
    expected_bytes: 1246253888,
    runtime: 'covert-engine',
    license: LICENSE.LFM_OPEN_1_0,
    resource: { model_bytes: 1246253888, kv_bytes: 134217728, reserve_bytes: 805306368, recommended_ram_mb: 4096 },
    expected: {
      model_sha256: 'f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a',
      template_sha256: null,
      runtime_sha256: null,
      build_info: null,
    },
  },
  {
    id: 'qwen2.5-coder-1.5b-instruct',
    family: 'Qwen2.5-Coder',
    display: 'Qwen2.5-Coder 1.5B Instruct (Apache-2.0 candidate)',
    filename_pattern: /qwen2[._-]?5[-_. ]coder[-_. ]?1[._-]?5b.*\.gguf$/i,
    filename: null,
    expected_bytes: null,
    runtime: 'llama.cpp',
    license: LICENSE.APACHE_2_0,
    resource: { model_bytes: 1100000000, kv_bytes: 134217728, reserve_bytes: 805306368, recommended_ram_mb: 4096 },
    expected: { model_sha256: null, template_sha256: null, runtime_sha256: null, build_info: null },
    acquisition_note: 'License-clean candidate. Not installed; acquisition requires explicit approval. Not automatically downloaded.',
  },
  {
    id: 'smollm2-1.7b-instruct',
    family: 'SmolLM2',
    display: 'SmolLM2 1.7B Instruct (Apache-2.0 candidate)',
    filename_pattern: /smollm2[-_. ]?1[._-]?7b.*\.gguf$/i,
    filename: null,
    expected_bytes: null,
    runtime: 'llama.cpp',
    license: LICENSE.APACHE_2_0,
    resource: { model_bytes: 1100000000, kv_bytes: 134217728, reserve_bytes: 805306368, recommended_ram_mb: 4096 },
    expected: { model_sha256: null, template_sha256: null, runtime_sha256: null, build_info: null },
    acquisition_note: 'License-clean candidate. Not installed; acquisition requires explicit approval. Not automatically downloaded.',
  },
  {
    id: 'lfm3-omni-2b-q4_k_m',
    family: 'LFM3',
    display: 'LFM3 Omni 2B Q4_K_M (vision+audio input; mmproj downloaded)',
    filename_pattern: /lfm3[-_. ]?omni[-_. ]?2b.*q4_k_m.*\.gguf$/i,
    filename: 'LFM3-Omni-2B-Q4_K_M.gguf',
    expected_bytes: 1099630080,
    // Qualified 2026-11-19 (records/LFM3_OMNI2B_QUALIFICATION-20261119.md):
    // download byte-exact vs HF LFS pointer, metadata probe accepted by the
    // Covert inspector (lfm3, 24 layers, 287 tensors), isolated-instance READY
    // in 3.6 s on the certified binary, real inference verified (OMNI_OK,
    // ttft 388.8 ms, 7.78 tok/s CPU placement). Vision input requires runtime
    // --mmproj support (pending runtime engineering); text serving is live.
    runtime: 'covert-engine',
    license: LICENSE.LFM_OPEN_1_0,
    resource: { model_bytes: 1099630080, kv_bytes: 201326592, reserve_bytes: 1073741824, recommended_ram_mb: 4096 },
    expected: {
      model_sha256: '9f8d30e9d4fd7a9349d586e077988229b3ca0a0e4ad730897563d1eccc9893e2',
      template_sha256: null,
      runtime_sha256: null,
      build_info: 'b11946-8ca4060b7',
    },
  },
  {
    id: 'lfm2-2.6b-frontier-distill-q4_k_m',
    family: 'LFM2',
    display: 'LFM2 2.6B Frontier-Distill i1 Q4_K_M (Apache-2.0, reasoning/coding)',
    filename_pattern: /lfm[-_. ]?2[._-]?6b.*distilled.*q4_k_m.*\.gguf$/i,
    filename: 'LFM-2.6B-Claude4.8-GPT-5.6-Sol-Grok-4.6_Fable5-Distilled.i1-Q4_K_M.gguf',
    expected_bytes: 1563669920,
    // Downloaded 2026-11-19: byte-exact vs HF LFS pointer
    // (ecba92eb...0d96e). Arch lfm2 (engine gate already admits). Imatrix
    // i1 quant by mradermacher; base OpenIntelligenceNet frontier-distill
    // (Claude4.8/GPT-5.6/Sol/Grok4.6/Fable5 synthetic data). License
    // Apache-2.0 per HF API. Load qualification pending (same isolated-
    // instance chain as LFM3-Omni-2B).
    runtime: 'covert-engine',
    license: LICENSE.APACHE_2_0,
    resource: { model_bytes: 1563669920, kv_bytes: 268435456, reserve_bytes: 1073741824, recommended_ram_mb: 6144 },
    expected: {
      model_sha256: 'ecba92ebe421f903dda449c1aac056a42186b590a8041979b92d57a0ee50d96e',
      template_sha256: null,
      runtime_sha256: null,
      build_info: 'b11946-8ca4060b7',
    },
  },
];

const REGISTRY_IDS_BY_CATALOG = {
  'gemma4-e4b-uncensored-heretic-q4_k_m': 'cipher',
  'lfm3-1.7b-q4_k_m': 'lfm3-1.7b',
  'qwen2.5-coder-3b-instruct': 'qwen25-coder-3b',
  'qwen3.5-4b-q4_k_m': 'cipher-forge',
  'lfm2.5-1.2b-instruct-q8_0': 'lfm25-recovery',
  'qwen2.5-coder-1.5b-instruct': 'qwen25-coder-1.5b',
  'smollm2-1.7b-instruct': null,
  'lfm3-omni-2b-q4_k_m': 'cipher-omni',
  'lfm2-2.6b-frontier-distill-q4_k_m': 'cipher-forge-distill',
};

function fileName(file) {
  return file ? String(file).split(/[\\/]/).pop() : null;
}

function filePattern(file) {
  const name = fileName(file);
  if (!name) return /$a/;
  return new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
}

function withRegistryIdentity(entry) {
  const registryId = REGISTRY_IDS_BY_CATALOG[entry.id];
  const identity = registryId ? registryEntry(registryId) : null;
  if (!identity) return entry;
  return {
    ...entry,
    artifact_path: identity.file,
    filename: fileName(identity.file) || entry.filename,
    filename_pattern: filePattern(identity.file),
    expected_bytes: identity.bytes ?? entry.expected_bytes,
    architecture: identity.arch,
    qualification_scope: identity.qualification_scope,
    evidence_refs: identity.evidence_refs,
    expected: {
      ...entry.expected,
      model_sha256: identity.sha256 ?? entry.expected?.model_sha256 ?? null,
    },
  };
}

const projectedRows = CATALOG_ROWS.map(withRegistryIdentity);
const projectedRegistryIds = new Set(Object.values(REGISTRY_IDS_BY_CATALOG).filter(Boolean));
const additionalRows = MODEL_REGISTRY
  .filter((record) => !projectedRegistryIds.has(record.id))
  .map((record) => ({
    id: record.id,
    family: record.arch,
    display: record.id,
    filename_pattern: filePattern(record.file),
    filename: fileName(record.file),
    artifact_path: record.file,
    expected_bytes: record.bytes,
    runtime: 'UNBOUND',
    license: LICENSE.UNKNOWN,
    architecture: record.arch,
    qualification_scope: record.qualification_scope,
    evidence_refs: record.evidence_refs,
    expected: {
      model_sha256: record.sha256,
      template_sha256: null,
      runtime_sha256: null,
      build_info: null,
    },
  }));

export const CATALOG = [...projectedRows, ...additionalRows];

export function catalogForPath(file) {
  const name = String(file || '');
  return CATALOG.find((entry) => entry.filename_pattern.test(name)) || null;
}

export function catalogById(id) {
  return CATALOG.find((entry) => entry.id === id) || null;
}

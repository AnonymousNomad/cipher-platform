import fs from 'node:fs';

// Canonical model evidence. Artifact presence, execution, behavioral certification,
// current runtime compatibility, and worker attribution are separate facts.
// This module never loads a model or computes a hash at module import time.

export const MODEL_REGISTRY_SCHEMA = 'cipher-model-evidence/1';

const R = (record) => ({
  bytes: null,
  sha256: null,
  role: 'candidate',
  qualification_scope: 'PRESENT_UNVERIFIED',
  runtime_scope: 'UNBOUND',
  worker: 'UNATTRIBUTED',
  ...record,
});

export const MODEL_REGISTRY = [
  R({
    id: 'cipher', file: 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
    arch: 'gemma4', bytes: 5335289696,
    sha256: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc',
    role: 'resident', qualification_scope: 'R7_CERTIFIED', runtime_scope: 'covert-engine-r7',
    worker: 'R7 receipt unattributed; current platform owner minimax',
    evidence_refs: ['E:/covert-engine-r7/CERTIFICATION.json', 'E:/CipherHome/state/model-certifications.json'],
  }),
  R({
    id: 'cipher-deep', file: 'E:/models/gemma4-12b/gemma4-v2-Q3_K_M.gguf',
    arch: 'gemma4', bytes: 6087086624,
    sha256: 'db66c1ab1eced5c89de37689addc8d37242d9815d82c4ddc571a9bd4b834691e',
    role: 'deep_candidate', qualification_scope: 'PRESENT_UNVERIFIED', runtime_scope: 'gemma4-r7-family-only',
    worker: 'R7 status record; worker unattributed',
    evidence_refs: ['E:/pc-manager/src/models/roster.mjs', 'E:/covert-engine-north-mini-code/records/consolidated/engine_canon/docs/STATUS.md'],
    legacy_aliases: ['cipher-deep-gemma-12b-v2'],
  }),
  R({
    id: 'cipher-forge', file: 'E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf',
    arch: 'qwen35', bytes: 3013027808,
    sha256: '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983',
    role: 'builder_candidate', qualification_scope: 'MODEL_LEVEL_HISTORICAL_ENGINE',
    artifact_status: 'DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE',
    runtime_scope: 'DO_NOT_SERVE while declared artifact is absent; qwen35-certified-lineage; R7 family admitted, exact R7 model recertification not shown',
    worker: 'ZCode / DeepSeek; model pin in current store',
    evidence_refs: ['E:/CipherHome/state/model-certifications.json', 'E:/covert-engine-qwen35-runtime/CERTIFICATION-covert-engine-lfm3-inprocess-b11946-qwen35-20261101.json', 'E:/cipher-platform/evidence/model-artifact-reconciliation-20261214.json'],
  }),
  R({
    id: 'cipher-forge-distill', file: 'E:/models/lfm2-2.6b-distill/LFM-2.6B-Claude4.8-GPT-5.6-Sol-Grok-4.6_Fable5-Distilled.i1-Q4_K_M.gguf',
    arch: 'lfm2', bytes: 1563669920,
    sha256: 'ecba92ebe421f903dda449c1aac056a42186b590a8041979b92d57a0ee50d96e',
    role: 'offline_code_completion_only', qualification_scope: 'NOT_CERTIFIED', runtime_scope: 'R7 load/inference qualified; unsafe as agent brain',
    worker: 'DeepSeek-V4.1-Flash (Z Code) in surrounding project journal; receipt worker field absent',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/DISTILL_CERTIFICATION_RESULT-20261120.md'],
  }),
  R({
    id: 'cipher-omni', file: 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf',
    arch: 'lfm3', bytes: 1099630080,
    sha256: '9f8d30e9d4fd7a9349d586e077988229b3ca0a0e4ad730897563d1eccc9893e2',
    role: 'omni_text_and_future_organ', qualification_scope: 'R7_TEXT_CERTIFIED', runtime_scope: 'R7 text only; mmproj attachment unimplemented',
    worker: 'DeepSeek-V4.1-Flash (Z Code) in surrounding project journal; receipt worker field absent',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/OMNI_CERTIFICATION_RESULT-20261120.md', 'E:/CipherHome/state/model-certifications.json'],
    projector_file: 'E:/models/lfm3-omni-2b/mmproj-LFM3-Omni-2B-Q4_K_M.gguf',
  }),
  R({
    id: 'qwen25-coder-3b', file: 'E:/models/qwen25-coder-3b/Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf',
    arch: 'qwen2', bytes: 1929903360,
    sha256: '3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460',
    role: 'historical_covert_fallback', qualification_scope: 'HISTORICAL_QUALIFIED', runtime_scope: 'certified first-inference CPU engine; current C copy hash mismatch',
    worker: 'DeepSeek',
    evidence_refs: ['E:/pc-manager/docs/CIPHER_RESIDENT_QWEN_QUALIFICATION_2026-10-27.md', 'C:/CipherModels/qwen25-coder-3b/.Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf.covert-verify.json'],
  }),
  R({
    id: 'lfm3-1.7b', file: 'E:/models/lfm3-1.7b/LFM3-1.7B-Q4_K_M.gguf',
    arch: 'lfm3', bytes: 1099627808,
    sha256: '3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4',
    role: 'historical_resident', qualification_scope: 'HISTORICAL_QUALIFIED', runtime_scope: 'separately certified llama.cpp provider; current artifact absent',
    worker: 'DeepSeek',
    evidence_refs: ['E:/pc-manager/docs/CIPHER_LFM3_PRODUCTION_CERTIFICATION_2026-10-28.md', 'E:/pc-manager/artifacts/lfm3-production-certification.json'],
  }),
  R({
    id: 'lfm25-recovery', file: 'E:/models/lfm2.5-1.2b-instruct/LFM2.5-1.2B-Instruct-Q8_0.gguf',
    arch: 'lfm2', bytes: 1246253888,
    sha256: 'f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a',
    role: 'recovery', qualification_scope: 'HISTORICAL_QUALIFIED',
    artifact_status: 'OBSERVED_IDENTITY_CONFLICT_DO_NOT_USE',
    observed_bytes: 453693440,
    observed_sha256: 'b2dbaec379234366a605e2efb4813e16594ea55f01b6e712843f4ee2beae6c03',
    observed_at: '2026-12-14T21:56:35.8567790Z',
    runtime_scope: 'DO_NOT_USE current artifact; observed size and SHA-256 conflict with certified pre-R7 recovery identity',
    worker: 'DeepSeek',
    evidence_refs: ['E:/pc-manager/docs/CIPHER_RESIDENT_COMPARISON_2026-10-27.md', 'E:/models/lfm2.5-1.2b-instruct/.LFM2.5-1.2B-Instruct-Q8_0.gguf.covert-verify.json', 'E:/cipher-platform/evidence/model-artifact-reconciliation-20261214.json'],
  }),
  R({
    id: 'north-mini-code', file: 'E:/models/north-mini-code/North-Mini-Code-1.0-UD-Q2_K_XL.gguf',
    arch: 'cohere2moe', bytes: 10480001120,
    sha256: '3d4687064b2309d79094481ca638b8556d5fa1b720b54d9a3b09cea2f8130ef5',
    role: 'native_moe_research', qualification_scope: 'PHASE_A_REAL_BLOCK_ONLY', runtime_scope: 'North isolated research branch; R7 dispatch/serving not implemented',
    worker: 'chatgpt initial native slice; DeepSeek-V4.1-Flash (Z Code) Phase-A journal milestone',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/NORTH_PHASE_A_REAL_TENSOR_EXECUTION-20261119.md', 'E:/covert-engine-north-mini-code/records/NORTH_MINI_CODE_QUALIFICATION_CHECKPOINT_20261115.md'],
  }),
  R({
    id: 'glm4-9b-0414', file: 'C:/CipherModels/glm-4-9b-0414/THUDM_GLM-4-9B-0414-Q3_K_S.gguf',
    arch: 'glm4', bytes: 4592039296,
    role: 'deep_candidate', qualification_scope: 'CANDIDATE_EXECUTED_NOT_FULLY_QUALIFIED', runtime_scope: 'qwen35 candidate glm4 arm; not R7',
    worker: 'GLM / ZCode',
    evidence_refs: ['E:/pc-manager/docs/GLM4_RESIDENT_GROUNDING_EVIDENCE.md'],
    recorded_sha256_prefix: 'f2385616...2160c',
  }),
  R({
    id: 'glm4-9b-0414-iq4xs', file: null,
    arch: 'glm4', role: 'deep_candidate', qualification_scope: 'NOT_TESTED', runtime_scope: 'renderer and family arm required',
    worker: 'DeepSeek project-init record',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/CIPHER_PROJECT_INIT.md'],
  }),
  R({
    id: 'deepseek-coder-v2-lite', file: 'E:/models/deepseek-coder-v2-lite/DeepSeek-Coder-V2-Lite-Instruct-IQ3_M.gguf',
    arch: 'deepseek2', bytes: 7553175296,
    role: 'code_candidate', qualification_scope: 'NOT_TESTED', runtime_scope: 'renderer and deepseek2 family arm required; artifact absent',
    worker: 'DeepSeek project-init record',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/CIPHER_PROJECT_INIT.md', 'E:/pc-manager/HANDOFF-2026-11-18.md'],
  }),
  R({
    id: 'internvl3-2b', file: 'L:/models/internvl3-2b/InternVL3-2B-Instruct-Q4_K_M.gguf',
    arch: 'internvl', bytes: 1116758816,
    sha256: 'dc36eddc05ff1db5e11e0aa38efe7a5063b045aa5350c3b1a2510f3ff9107179',
    role: 'vision_organ', qualification_scope: 'V1_PASS; V2_PARTIAL; V3_FAIL; V4_FAIL; V5_PASS; NEGATIVE_MATRIX_5_OF_5', runtime_scope: 'R1 external Vulkan specialist; admission not yet wired into CLI',
    worker: 'DeepSeek first slice; GLM/ZCode closure',
    evidence_refs: ['E:/pc-manager/docs/cipher-workshop/R1_VISION_FOUNDATION.md', 'E:/covert-engine-r1-vision/out/v-battery/results/manifest.jsonl'],
    projector_file: 'L:/models/internvl3-2b/mmproj-InternVL3-2B-Instruct-Q8_0.gguf',
    projector_sha256: 'a91c525291f65b0469f82544e82f202c4df1c093268f0ce27deec10664078a0c',
  }),
  R({
    id: 'lfm25-2.6b-official', file: 'E:/models/house-model/lfm25_gguf/LFM2.5-2.6B-Q4_K_M.gguf',
    arch: 'lfm2', bytes: 1674455040,
    sha256: '02a8b7e17487d326e46d68ce0ba24211e1b80a14c4cd0597fa73c1cd697f52ed',
    role: 'historical_runtime_organ', qualification_scope: 'HISTORICAL_RUNTIME_LIFECYCLE_ONLY', runtime_scope: 'Unsloth 2026.9.11/Vulkan; role fit not qualified; artifact absent',
    worker: 'DeepSeek / Covert records',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/MODEL-CARD-LFM2.5-2.6B-Q4_K_M.md'],
  }),
  R({
    id: 'lfm25-2.6b-uncensored', file: 'E:/models/LFM2.5-2.6B-Uncensored-Q4_K_M.gguf',
    arch: 'lfm2', bytes: 1674454432,
    sha256: '924ea2c3e03c60d10ebf255cfb00bc93eeecf8ea7bb791250c84f1dbf3cc0034',
    role: 'resident_candidate_rejected', qualification_scope: 'ROLE_FIT_REJECTED', runtime_scope: 'certified pre-R7 load; 2/13 role-fit battery; artifact absent',
    worker: 'GLM / ZCode',
    evidence_refs: ['E:/pc-manager/docs/CIPHER_STAGE4_RESIDENT_MODEL_SELECTION_EVIDENCE_2026-10-24.md'],
  }),
  R({
    id: 'qwen35-2b-uncensored', file: 'L:/models/qwen3.5-2b-uncensored/Qwen3.5-2B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf',
    arch: 'qwen35', bytes: 1270808032,
    sha256: 'be3ccca13a9d1bc8b67165ea80bd103cd6151a37ad131183cc7ca388f78d9517',
    role: 'resident_candidate_rejected', qualification_scope: 'ROLE_FIT_REJECTED', runtime_scope: 'candidate runtime; 9/22; artifact absent',
    worker: 'ZCode / DeepSeek',
    evidence_refs: ['E:/pc-manager/docs/CIPHER_QWEN35_RESIDENT_QUALIFICATION_2026-10-29.md'],
  }),
  R({
    id: 'smollm2-360m', file: 'E:/models/smollm2-360m-instruct-q8_0.gguf',
    arch: 'llama', bytes: 386404992,
    sha256: '48ab3034d0dd401fbc721eb1df3217902fee7dab9078992d66431f09b7750201',
    role: 'fast_candidate', qualification_scope: 'ARTIFACT_OBSERVED_ONLY', runtime_scope: 'canonical runtime not qualified; artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/MODEL-CARD-SMOLLM2-360M-Q8_0.md'],
  }),
  R({
    id: 'qwen25-coder-1.5b', file: 'E:/models/qwen25-coder-1.5b/Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf',
    arch: 'qwen2', bytes: 1117320768,
    sha256: 'cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046',
    role: 'fallback_candidate', qualification_scope: 'UPSTREAM_PINNED_LOCAL_ABSENT', runtime_scope: 'local artifact absent',
    worker: 'Covert model card',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/MODEL-CARD-QWEN2.5-CODER-1.5B-Q4_K_M.md'],
  }),
  R({
    id: 'qwen25-coder-0.5b', file: 'E:/models/qwen25-coder-0.5b/Qwen2.5-Coder-0.5B-Instruct-Q4_K_M.gguf',
    arch: 'qwen2', bytes: 491400064,
    sha256: '1d9614638d18024d0fbb36575a15f1302a3adf044df10345688ec4f6e1c4ff32',
    role: 'autocomplete_candidate', qualification_scope: 'UPSTREAM_PINNED_LOCAL_ABSENT', runtime_scope: 'local artifact absent',
    worker: 'Covert model card',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/MODEL-CARD-QWEN2.5-CODER-0.5B-Q4_K_M.md'],
  }),
  R({
    id: 'lfm25-thinking', file: 'E:/models/lfm2.5-thinking/LFM2.5-1.2B-Thinking-Q4_K_M.gguf',
    arch: 'lfm2', bytes: 730895360,
    sha256: '7223a2202405b02e8e1e6c5baa543c43dc98c1d9741a5c2a0ee1583212e1231b',
    role: 'research_candidate', qualification_scope: 'ARTIFACT_OBSERVED_ONLY', runtime_scope: 'artifact absent; no role qualification',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'lfm25-qad', file: 'E:/models/lfm2.5-2.6b-qad-q4_0/LFM2.5-2.6B-QAD-Q4_0.gguf',
    arch: 'lfm2', bytes: 1593894944,
    sha256: 'a247afd6414918eac8e520a9e6137dc271235461ecbe1180462221d5b8d40b03',
    role: 'research_candidate', qualification_scope: 'FORMAT_ONLY', runtime_scope: 'artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'mini-coder-4b-q4', file: 'E:/models/mini-coder-4b-Q8/mini-coder-4b-q4_k_m.gguf',
    arch: 'qwen3', bytes: 2497276672,
    sha256: '74ffd7563c0b776596d83f088ab19f2670769d8ddbc5963879c6fc33a8c2ccf3',
    role: 'code_candidate', qualification_scope: 'FORMAT_ONLY', runtime_scope: 'template/configuration required; artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'mini-coder-4b-q8', file: 'E:/models/mini-coder-4b-Q8/mini-coder-4b-q8_0.gguf',
    arch: 'qwen3', bytes: 4280401152,
    sha256: 'dafc64ed744b77addac388835d6f1671358e100317311447161ffa92e20bb039',
    role: 'code_candidate', qualification_scope: 'FORMAT_ONLY', runtime_scope: 'template/configuration required; artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'phi3-mini', file: 'E:/models/Phi-3-mini-4k-instruct-Q4_K_M.gguf',
    arch: 'phi3', bytes: 2393231360,
    sha256: 'b4d86e76b7e386f5e280500ffcbdfab0f9977c3c8b71191915756bfe0f9ef816',
    role: 'research_candidate', qualification_scope: 'FORMAT_ONLY', runtime_scope: 'artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'qwen3-4b-minimax-m21-coder', file: 'E:/models/qwen3-4b-thinking-coder/Qwen3-4B-MiniMax-M2.1-Coder.q4_k_m.gguf',
    arch: 'qwen3', bytes: 2497280768,
    sha256: 'd08fbe47a9d1d9f369135a04e6c5a523c12c0330d651fca313a0f3bc8576c6ba',
    role: 'code_candidate', qualification_scope: 'FORMAT_ONLY', runtime_scope: 'artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'qwen35-4b-q5', file: 'E:/models/qwen3.5-4b-gguf/Qwen3.5-4B-Q5_K_M.gguf',
    arch: 'qwen35', bytes: 3143656608,
    sha256: '8814232b85594dcd46c50e5b8b29324a7efe9e746edbe8a3d1df3d3fce7aad39',
    role: 'deep_candidate', qualification_scope: 'FORMAT_ONLY', runtime_scope: 'artifact absent',
    worker: 'Covert inventory',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/covert_coder/docs/nightshift/evidence/local-gguf-host-inventory-2026-09-30.md'],
  }),
  R({
    id: 'whiterabbitneo-v3-7b', file: 'E:/models/whiterabbitneo-v3-7b/WhiteRabbitNeo_WhiteRabbitNeo-V3-7B-Q4_K_M.gguf',
    arch: 'unknown', role: 'research_candidate', qualification_scope: 'PRESENT_UNVERIFIED', runtime_scope: '41,381,888 B observed; no qualification receipt found',
    worker: 'UNATTRIBUTED', evidence_refs: ['E:/models/whiterabbitneo-v3-7b/WhiteRabbitNeo_WhiteRabbitNeo-V3-7B-Q4_K_M.gguf'],
  }),
  R({
    id: 'gemma4-e4b-stock', file: 'E:/models/gemma4-e4b/gemma-4-E4B-it-Q4_K_M.gguf',
    arch: 'gemma4', bytes: 4977171584,
    role: 'resident_alternative', qualification_scope: 'PRESENT_UNVERIFIED', runtime_scope: 'no role qualification found',
    worker: 'UNATTRIBUTED', evidence_refs: ['E:/models/gemma4-e4b/download-status.txt'],
  }),
  R({
    id: 'gemma4-12b-official', file: 'E:/models/gemma4-12b/gemma-4-12b-it-qat-q4_0.gguf',
    arch: 'gemma4', bytes: 6975879296,
    role: 'deep_alternative', qualification_scope: 'PRESENT_UNVERIFIED', runtime_scope: 'not qualified; VRAM headroom unsuitable',
    worker: 'UNATTRIBUTED', evidence_refs: ['E:/pc-manager/src/models/roster.mjs'],
  }),
  R({
    id: 'gemma4-12b-hauhaucs', file: 'E:/models/gemma4-12b/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf',
    arch: 'gemma4', bytes: 7381381760,
    sha256: '59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134',
    role: 'deep_uncensored_candidate', qualification_scope: 'PRESENT_UNVERIFIED',
    artifact_status: 'OBSERVED_IDENTITY_MEASURED',
    runtime_scope: 'identity measured; NOT_QUALIFIED; R7 placement, role battery and dossier acceptance required',
    superseded_record: {
      bytes: 4441902742,
      qualification_scope: 'TRUNCATED_NEVER_USE',
      reason: 'interrupted artifact record; superseded by the completed 2026-12-07 length and the 2026-12-14 full-file SHA-256',
    },
    worker: 'UNATTRIBUTED',
    evidence_refs: ['E:/covert-engine-north-mini-code/records/CIPHER_PROJECT_INIT.md', 'E:/cipher-platform/research/SESSION_RECORD_2026-12-07.md', 'E:/cipher-platform/evidence/model-artifact-reconciliation-20261214.json'],
  }),
  R({
    id: 'davidau-lfm25-8b-a1b', file: null, arch: 'lfm2moe',
    role: 'moe_research', qualification_scope: 'RESEARCH_ONLY', runtime_scope: 'kernel and family admission unverified',
    worker: 'MODEL_RESEARCH record', evidence_refs: ['E:/covert-engine-north-mini-code/records/MODEL_RESEARCH-20261119.md'],
  }),
  R({
    id: 'davidau-lfm25-24b-a2b', file: null, arch: 'lfm2moe',
    role: 'moe_research', qualification_scope: 'RESEARCH_ONLY', runtime_scope: 'kernel and family admission unverified; size unsuitable',
    worker: 'MODEL_RESEARCH record', evidence_refs: ['E:/covert-engine-north-mini-code/records/MODEL_RESEARCH-20261119.md'],
  }),
  R({
    id: 'ministral-3-8b', file: null, arch: 'ministral',
    role: 'alternative_candidate', qualification_scope: 'RESEARCH_ONLY', runtime_scope: 'measurement required before admission',
    worker: 'PRODUCT_DECISIONS record', evidence_refs: ['E:/covert-engine-north-mini-code/records/consolidated/engine_canon/docs/PRODUCT_DECISIONS.md'],
  }),
  R({
    id: 'deepseek-r1-distill-qwen-1.5b', file: null, arch: 'qwen2',
    role: 'rejected_candidate', qualification_scope: 'RESEARCH_REJECTED', runtime_scope: 'tool-calling instability recorded in model-selection research',
    worker: 'glm-zcode recommendation', evidence_refs: ['E:/pc-manager/docs/CIPHER_FINAL_RESIDENT_MODEL_SELECTION.md'],
  }),
  R({
    id: 'deepseek-coder-1.3b', file: null, arch: 'deepseek-coder',
    role: 'rejected_candidate', qualification_scope: 'RESEARCH_REJECTED', runtime_scope: 'dated and no native tool training in selection record',
    worker: 'glm-zcode recommendation', evidence_refs: ['E:/pc-manager/docs/CIPHER_FINAL_RESIDENT_MODEL_SELECTION.md'],
  }),
  R({
    id: 'minimax-m3.1-flash', file: null,
    arch: 'minimax-m31-moe',
    role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_NOT_RUN',
    runtime_scope: 'hosted provider route; hosted api identifier UNVERIFIED; not a local candidate on the operator hardware',
    worker: 'MiniMax (vendor); platform owner minimax',
    tier: 'cloud', execution: 'remote', hosted_api_id: 'UNVERIFIED', hosted: true,
    licence_tag: 'minimax-community', context_tokens: 1000000,
    evidence_refs: ['E:/pc-manager/docs/research/2026-12-01-harness-and-ide-research/cloud-model-capabilities.md', 'https://huggingface.co/MiniMaxAI/MiniMax-M3.1-Flash'],
  }),
  R({
    id: 'kimi-k3.1-pro', file: null,
    arch: 'kimi-k31-moe',
    role: 'cloud_candidate', qualification_scope: 'CLOUD_TIER_NOT_RUN',
    runtime_scope: 'hosted provider route; hosted api identifier UNVERIFIED; not a local candidate on the operator hardware',
    worker: 'Moonshot AI (vendor); platform owner minimax',
    tier: 'cloud', execution: 'remote', hosted_api_id: 'UNVERIFIED', hosted: true,
    licence_tag: 'kimi-k3.1-pro', total_parameters: '2.8T', activated_parameters: '104B',
    evidence_refs: ['E:/pc-manager/docs/research/2026-12-01-harness-and-ide-research/cloud-model-capabilities.md', 'https://huggingface.co/moonshotai/Kimi-K3.1-Pro'],
  }),
];

export function registryEntry(id) {
  return MODEL_REGISTRY.find((record) => record.id === id) || null;
}

export function registryView() {
  return MODEL_REGISTRY.map((record) => {
    let present = false;
    let bytes_on_disk = null;
    let identity_state = record.file ? 'PRESENT_IDENTITY_UNVERIFIED' : 'ARTIFACT_NOT_ACQUIRED';
    if (record.hosted) identity_state = record.hosted_api_id === 'UNVERIFIED' ? 'HOSTED_ID_UNVERIFIED' : 'HOSTED_ID_DECLARED';
    if (record.file) {
      try {
        const stat = fs.statSync(record.file);
        present = stat.isFile();
        bytes_on_disk = present ? stat.size : null;
        if (!present) identity_state = 'MODEL_FILE_MISSING';
        else if (record.bytes !== null && stat.size !== record.bytes) identity_state = 'MODEL_SIZE_MISMATCH';
      } catch {
        identity_state = 'MODEL_FILE_MISSING';
      }
    }
    return { ...record, present, bytes_on_disk, identity_state };
  });
}


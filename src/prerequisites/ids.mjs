// PREREQUISITE IDS — the registration layer for machine prerequisites (Directive 003).
//
// One id per machine prerequisite the product or the test surface consults.
// Product code uses these constants (and the PRODUCT_CODES below) instead of
// bare literals when it refuses because a prerequisite is absent; the gate
// test (tests/prerequisite-manifest.test.mjs) fails when a skip reason or a
// guard constant in tests/ is not registered here.
//
// Dependency-free by design: the manifest and every suite import it.

export const PREREQ_IDS = {
  DOSSIER_BINARY: 'prereq.dossier-binary',
  LIVE_STACK_OFFLINE: 'prereq.live-stack-offline',
  LIVE_STACK_RUNNING: 'prereq.live-stack-running',
  FFMPEG_AUDIO: 'prereq.ffmpeg-audio',
  KWS_RUNTIME: 'prereq.kws-runtime',
  DSH_SESSION_STORE: 'prereq.dsh-session-store',
  DSH_RUNNER_MODULE: 'prereq.dsh-runner-module',
  DSH_RUNNER_INSTALL: 'prereq.dsh-runner-install',
  RESIDENT_ARTIFACT: 'prereq.resident-artifact',
  SWAP_FIXTURE_ARTIFACT: 'prereq.swap-fixture-artifact',
  WS3_TIER_ARTIFACTS: 'prereq.ws3-tier-artifacts',
  MODEL_ROOTS: 'prereq.model-roots',
  ROSTER_ARTIFACT: 'prereq.roster-artifact',
  DEGRADED_MEDIA_VERDICT: 'prereq.degraded-media-verdict',
  STORAGE_EVIDENCE: 'prereq.storage-evidence',
  LIVE_C_INDEX: 'prereq.live-c-index',
  NTFS_DACL_OBSERVABILITY: 'prereq.ntfs-dacl-observability',
  SUPERVISOR_OWNERSHIP_OBSERVABILITY: 'prereq.supervisor-ownership-observability',
  MESH_LEDGER: 'prereq.mesh-ledger',
  GODOT_BINARY: 'prereq.godot-binary',
  PTY_HELPER: 'prereq.pty-helper',
  WINDOWS_PLATFORM: 'prereq.windows-platform',
  CIPHER_TEST_SANDBOX: 'prereq.cipher-test-sandbox',
  TYPEPERF_BINARY: 'prereq.typeperf-binary',
};

// Product refusal codes that MEAN "a registered machine prerequisite is
// absent". Call sites import these instead of spelling the literal; the codes
// and the API responses are unchanged - this is registration, not semantics.
export const PRODUCT_CODES = {
  MODEL_FILE_MISSING: 'MODEL_FILE_MISSING',
  DSH_RUNNER_UNAVAILABLE: 'DSH_RUNNER_UNAVAILABLE',
  GODOT_NOT_FOUND: 'GODOT_NOT_FOUND',
};

// The test surface's guard constants, registered to their manifest ids. The
// gate reads this registry: a guard constant that names no manifest entry
// fails the gate.
export const GUARD_CONSTANTS = [
  { file: 'tests/audio-utterance.test.mjs', constant: 'NEEDS_FFMPEG', id: PREREQ_IDS.FFMPEG_AUDIO },
  { file: 'tests/goals-verifier.test.mjs', constant: 'NEEDS_STORAGE', id: PREREQ_IDS.STORAGE_EVIDENCE },
  { file: 'tests/goals-verifier.test.mjs', constant: 'NEEDS_DEGRADED', id: PREREQ_IDS.DEGRADED_MEDIA_VERDICT },
  { file: 'tests/dsh-credential-env.test.mjs', constant: 'NEEDS_DSH_RUNNER', id: PREREQ_IDS.DSH_RUNNER_MODULE },
  { file: 'tests/dsh-external-runner-isolation.test.mjs', constant: 'NEEDS_DSH_RUNNER', id: PREREQ_IDS.DSH_RUNNER_INSTALL },
  { file: 'tests/mission-dispatch.test.mjs', constant: 'NEEDS_MESH_LEDGER', id: PREREQ_IDS.MESH_LEDGER },
  { file: 'tests/model-lineup-closure.test.mjs', constant: 'NEEDS_MODEL_ROOTS', id: PREREQ_IDS.MODEL_ROOTS },
  { file: 'tests/model-swap-identity.test.mjs', constant: 'NEEDS_CIPHER_ARTIFACT', id: PREREQ_IDS.SWAP_FIXTURE_ARTIFACT },
  { file: 'tests/r3n-model-binding.test.mjs', constant: 'NEEDS_LOCAL_MODEL_ROOTS', id: PREREQ_IDS.RESIDENT_ARTIFACT },
  { file: 'tests/serving-truth-ws3.test.mjs', constant: 'NEEDS_TIER_ARTIFACTS', id: PREREQ_IDS.WS3_TIER_ARTIFACTS },
  { file: 'tests/excluded-path-gate.test.mjs', constant: 'NEEDS_LIVE_INDEX', id: PREREQ_IDS.LIVE_C_INDEX },
  { file: 'tests/cloud-dossier-roles.test.mjs', constant: 'DOSSIER_BINARY_GUARD', id: PREREQ_IDS.DOSSIER_BINARY },
  { file: 'tests/voice-kws-runtime.test.mjs', constant: 'RUNTIME_ABSENT_REASON', id: PREREQ_IDS.KWS_RUNTIME },
  { file: 'tests/unknown-model-gate.test.mjs', constant: 'ROSTER_ON_DISK', id: PREREQ_IDS.ROSTER_ARTIFACT },
  { file: 'tests/pty-sessions.test.mjs', constant: 'NEEDS_HELPER', id: PREREQ_IDS.PTY_HELPER },
  { file: 'tests/http-credential-hardening.test.mjs', constant: 'WINDOWS_ONLY', id: PREREQ_IDS.WINDOWS_PLATFORM },
  { file: 'tests/dossier-qualification.test.mjs', constant: 'DOSSIER_BINARY_GUARD', id: PREREQ_IDS.DOSSIER_BINARY },
  { file: 'tests/dossier-read-path.test.mjs', constant: 'DOSSIER_BINARY_GUARD', id: PREREQ_IDS.DOSSIER_BINARY },
  { file: 'tests/serving-model-evidence.test.mjs', constant: 'DOSSIER_BINARY_GUARD', id: PREREQ_IDS.DOSSIER_BINARY },
  { file: 'tests/terminal-model-caps.test.mjs', constant: 'NEEDS_HELPER', id: PREREQ_IDS.PTY_HELPER },
  { file: 'tests/voice-kws-runtime.test.mjs', constant: 'RUNTIME_PRESENT', id: PREREQ_IDS.KWS_RUNTIME },
];

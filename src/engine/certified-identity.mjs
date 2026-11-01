import fs from 'node:fs';
import path from 'node:path';

// Certified Covert Engine identity — the pinned expectations Cipher uses to
// decide whether the loopback engine it is talking to is the FROZEN,
// CERTIFIED artifact and not some other binary that happens to hold the port.
//
// S3 law: Cipher's canonical resident-inference path must terminate in the
// certified Covert Engine. A runtime that is reachable but NOT certified is
// not a usable brain: inference from an uncertified engine would make every
// downstream receipt an unverifiable claim.
//
// Pinned values come from the certification record:
  'E:\\covert-engine-lfm3-runtime\\CERTIFICATION.json';
//   status FROZEN, token COVERT_ENGINE_POST_B5_RUNTIME_FOUNDATION_FROZEN
//
// Nothing here is derived at runtime — the point of a pin is that it is
// written down BEFORE the observation, so a later observation cannot
// silently redefine what "certified" means.

export const CERTIFICATION_RECORD =
  process.env.COVERT_CERTIFICATION_RECORD ||
  'E:\\covert-engine-qwen35-runtime\\CERTIFICATION.json';

// The engine build id reported by GET /v1/system (`engine.build_id`). The
// certification record binds this build id to the certified binary below.
//
// R3o (2026-11-01): the Covert Engine was adapted to serve Qwen3.5-4B. The
// build id changes because two different binaries must never be
// indistinguishable in a receipt.
export const CERTIFIED_BUILD_ID =
  process.env.COVERT_CERTIFIED_BUILD_ID ||
  'covert-engine-lfm3-inprocess-b11946-qwen35-20261101';

// SHA-256 of the certified binary. The certification record binds
// build_id -> binary_sha256; we re-verify the bytes of the LIVE listener.
export const CERTIFIED_BINARY_SHA256 =
  process.env.COVERT_CERTIFIED_BINARY_SHA256 ||
  '83c6bfbbb9e73ffd14f57a1a469e71f076925ff2f056a09c921a82e19a7962ad';

// The certified artifact on disk.
//
// The superseded LFM3 runtime is NOT modified: it stays frozen and
// hand-selectable as the recovery artifact, and its own certification record
// remains valid at E:\covert-engine-lfm3-runtime\CERTIFICATION.json.
export const CERTIFIED_ARTIFACT =
  process.env.COVERT_CERTIFIED_ARTIFACT ||
  'E:\\covert-engine-qwen35-runtime\\covert-engine-lfm3.exe';

// Optional model pin. The engine certification binds the runtime, not the
// resident model; when Cipher binds a specific resident artifact, this pins
// its SHA-256 so a model swap cannot pass as the same brain. Unset means "no
// model pin" (the runtime gate still applies).
export const CERTIFIED_MODEL_SHA256 =
  process.env.CIPHER_MODEL_SHA256 || null;

// The closure token the certification record carries. Recorded in receipts so
// a receipt states WHICH certified basis it was taken under.
export const CERTIFIED_TOKEN = 'COVERT_ENGINE_LFM3_INPROCESS_RUNTIME_FROZEN';

// Read the certification record if it is present. Absence is reported, never
// assumed away.
export function readCertification() {
  try {
    const raw = fs.readFileSync(CERTIFICATION_RECORD, 'utf8').replace(/^\uFEFF/, '');
    const j = JSON.parse(raw);
    return {
      available: true,
      path: CERTIFICATION_RECORD,
      status: j.status ?? null,
      token: j.token ?? null,
      source_head: j.source_head ?? null,
      build_id: j.build_id ?? null,
      binary_sha256: j.binary_sha256 ?? null,
      artifact: j.artifact ?? null,
    };
  } catch (err) {
    return {
      available: false,
      path: CERTIFICATION_RECORD,
      error: String(err?.message || err),
    };
  }
}

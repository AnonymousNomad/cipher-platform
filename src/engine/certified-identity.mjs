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
  'E:\\covert-engine-gemma4-runtime\\CERTIFICATION.json';

// The engine build id reported by GET /v1/system (`engine.build_id`). The
// certification record binds this build id to the certified binary below.
//
// R3o (2026-11-01): the Covert Engine was adapted to serve Qwen3.5-4B. The
// build id changes because two different binaries must never be
// indistinguishable in a receipt.
//
// R3s (2026-11-01): the Engine's WIRE CONTRACT changed again - `stream` is
// now a known parameter and /v1/chat can answer with text/event-stream. The
// build id changes for the same reason: a receipt that says the previous
// build must never be read as having produced a streamed reply.
//
// R3t (2026-11-01): the request socket's lifetime was fixed. The previous
// streaming build could reset a connection it had already answered, so a
// receipt must never read as having been served reliably.
//
// R3u (2026-11-01): a character-boundary defect in the streaming filter
// panicked the request thread and truncated an answer mid-stream. The split
// is floored to a character boundary, and a panic in the inference is now
// converted into a COMPLETE response that carries an error, so a failed
// request can never be mistaken for a finished one.
// R5 (2026-11-16): the resident model changed. The Covert Engine gained the
// `gemma4` architecture family, its own byte-exact Gemma turn renderer, and
// the OPTIONAL reasoning channel (Gemma chooses whether to think; Qwen's
// prompt opens a think block - conflating them swallowed answers). The build
// id changes because the resident brain changed, and a receipt that names the
// previous build must never be read as having produced this answer.
export const CERTIFIED_BUILD_ID =
  process.env.COVERT_CERTIFIED_BUILD_ID ||
  'covert-engine-inprocess-b11946-gemma4-resident-r5-20261116';

// SHA-256 of the certified binary. The certification record binds
// build_id -> binary_sha256; we re-verify the bytes of the LIVE listener.
//
// R3s/R3t/R3u: this pin moved together with CERTIFIED_BUILD_ID. The certified
// gate hashes the binary that is actually holding port 8788, so the two pins
// and the certification record have to move as one or the Engine is correctly
// refused as uncertified.
export const CERTIFIED_BINARY_SHA256 =
  process.env.COVERT_CERTIFIED_BINARY_SHA256 ||
  '7d31be385ca854caca1883a8d58bca8b107c218cc7950664e1731ee946b1c3c1';

// The certified artifact on disk.
//
// R5: the Gemma-capable engine lives in its OWN runtime directory so the
// previous Qwen runtime stays frozen and hand-selectable as the recovery
// artifact, exactly as the superseded LFM3 runtime does. A runtime directory
// is not modified to hold a different binary; a new one is created.
export const CERTIFIED_ARTIFACT =
  process.env.COVERT_CERTIFIED_ARTIFACT ||
  'E:\\covert-engine-gemma4-runtime\\covert-engine-lfm3.exe';

// Optional model pin. The engine certification binds the runtime, not the
// resident model; when Cipher binds a specific resident artifact, this pins
// its SHA-256 so a model swap cannot pass as the same brain. Unset means "no
// model pin" (the runtime gate still applies).
export const CERTIFIED_MODEL_SHA256 =
  process.env.CIPHER_MODEL_SHA256 ||
  // The default is the certified resident's own digest. With it null, the
  // documented `npm start` path serves a model the gate cannot verify, and
  // the resident runs uncertified - which is exactly what happened.
  'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc';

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

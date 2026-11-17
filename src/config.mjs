import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, '..');
export const SRC = here;

export const CIPHER_HOME = process.env.CIPHER_HOME || 'E:\\CipherHome';

// Isolated mission workspaces must live on a verified HEALTHY volume. This is
// deliberately separate from CipherHome: durable Cipher state stays on E:,
// while heavy verification runs on healthy media with capacity admission.
export const CIPHER_MISSION_ROOT = process.env.CIPHER_MISSION_ROOT || 'C:/CipherMissions';

// Edition identity is explicit, never inferred from a person's name or machine.
// A packaged private edition may set CIPHER_EDITION, or leave a marker at
// CipherHome/state/edition.json so a launcher that predates this field still
// receives the correct gating behavior.
function readEditionMarker() {
  try {
    const marker = JSON.parse(fs.readFileSync(path.join(CIPHER_HOME, 'state', 'edition.json'), 'utf8'));
    return typeof marker?.edition === 'string' ? marker.edition.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}
const REQUESTED_EDITION = String(process.env.CIPHER_EDITION || readEditionMarker() || 'operator').toLowerCase();
// Production identity and the lean projection are the DEFAULTS, not
// launcher-only settings: the documented `npm start` path used to run
// the actor as glm-zcode with a full projection, and the resident
// behaved materially worse under it.
export const CIPHER_PRODUCTION = String(process.env.CIPHER_PRODUCTION || '1');
export const CIPHER_LEAN_PROJECTION = String(process.env.CIPHER_LEAN_PROJECTION || '1');

export const CIPHER_EDITION = ['operator', 'barry'].includes(REQUESTED_EDITION) ? REQUESTED_EDITION : 'operator';
export const CIPHER_COLLABORATOR_ID =
  process.env.CIPHER_COLLABORATOR_ID || (CIPHER_EDITION === 'barry' ? 'barry' : 'operator');

export const HOST = process.env.CIPHER_HOST || '127.0.0.1';
export const PORT = Number(process.env.CIPHER_PORT || 8741);

export const ENGINE_HOST = process.env.COVERT_HOST || '127.0.0.1';
export const ENGINE_PORT = Number(process.env.COVERT_PORT || 8788);
export const ENGINE_TOKEN_FILE =
  process.env.COVERT_TOKEN_FILE ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), 'covert-engine', 'token');

// The locked resident model. Qwen3.5-4B Q4_K_M is the primary resident; LFM3
// stays hand-selectable as a RECOVERY artefact and is never a default.
//
// MEASURED (R3o): this default still named 'LFM3-1.7B-Q4_K_M' after the
// Qwen cutover. Nothing imported it, so it was inert - but a stale default
// that names the wrong model is exactly the shape of the silent fallback the
// operator's directive forbids, and it is the value a future caller would
// inherit. The default now names the LOCKED model.
export const DEFAULT_MODEL = process.env.CIPHER_MODEL || 'Qwen_Qwen3.5-4B-Q4_K_M';

// The R1 vision organ: the engine-owned, admission-gated CLI (see
// E:\covert-engine-r1-vision). Every interpret call goes through it; the CLI
// itself enforces Resource Admission before inference and cannot be bypassed.
export const COVERT_VISION_EXE =
  process.env.COVERT_VISION_EXE || 'E:\\covert-engine-r1-vision\\target\\debug\\covert-vision.exe';

export const BACKEND_ROOT = process.env.CIPHER_BACKEND_ROOT || ROOT;

export const VERSION = '0.1.0';

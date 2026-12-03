import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, '..');
export const SRC = here;

// A Cipher home is a directory Cipher OWNS. Booting with CIPHER_HOME pointed
// at a directory that already holds the operator's own data creates Cipher's
// state layout inside it, and because CIPHER_HOME is an always-writable root
// (see runtime-roots.mjs) the resident could then read and write everything
// under it.
//
// MEASURED 2026-12-03: a launch error started a daemon with
// CIPHER_HOME=C:\Users\Grey_ (the operator profile root). In the two minutes
// before it was stopped it created twelve directories and seven files in the
// profile and appended to a pre-existing evidence ledger there. The daemon
// reported the wrong home in its own boot banner and in /api/status, and
// nothing checked the reading.
//
// The refusal is deliberately narrow: the profile root, a drive root, or a
// Windows system directory, or an ancestor of any of them. A home INSIDE the
// profile is still accepted - that is a separate decision, not this guard.
function samePath(a, b) {
  return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
}

function isSameOrAncestor(candidate, target) {
  if (samePath(candidate, target)) return true;
  const rel = path.relative(path.resolve(candidate), path.resolve(target));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function unsafeCipherHomeReason(candidate) {
  const resolved = path.resolve(String(candidate || ''));
  const root = path.parse(resolved).root;
  if (resolved.toLowerCase() === root.toLowerCase()) return 'it is a drive root (' + root + ')';
  const guarded = [
    os.homedir(),
    process.env.SystemRoot,
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.ProgramData,
  ].filter(Boolean);
  for (const target of guarded) {
    if (isSameOrAncestor(resolved, target)) {
      return samePath(resolved, target)
        ? 'it is the protected directory ' + resolved
        : 'it is an ancestor of the protected directory ' + path.resolve(target);
    }
  }
  return null;
}

const CIPHER_HOME_REQUESTED = process.env.CIPHER_HOME || 'E:\\CipherHome';
const CIPHER_HOME_UNSAFE_REASON = unsafeCipherHomeReason(CIPHER_HOME_REQUESTED);
if (CIPHER_HOME_UNSAFE_REASON) {
  const error = new Error(
    'CIPHER_HOME_UNSAFE: refusing to boot with CIPHER_HOME=' + CIPHER_HOME_REQUESTED + ' - ' +
    CIPHER_HOME_UNSAFE_REASON + '. Point CIPHER_HOME at a directory Cipher owns, ' +
    'for example E:\\CipherHome or a scratch directory.'
  );
  error.code = 'CIPHER_HOME_UNSAFE';
  throw error;
}

export const CIPHER_HOME = CIPHER_HOME_REQUESTED;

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
// Production identity and the lean projection are ENV-AUTHORITATIVE and FAIL
// CLOSED. A daemon that does not declare CIPHER_PRODUCTION=1 is not production
// (actor = CIPHER_ACTOR_WORKER, or UNASSIGNED_ACTOR when nothing is declared),
// and one that does not declare CIPHER_LEAN_PROJECTION=1 keeps the full
// projection. The service launcher
// (scripts/cipher-service.cmd) and the desktop face
// (desktop/CipherDesktop/MainForm.cs) set both explicitly, so production is
// unaffected by what the code does when the environment is silent.
//
// MEASURED 2026-12-03: these were exported as module-level constants defaulting
// to '1' and no file in the repository imported them, while actorWorker(),
// /api/status and buildProjection() each read process.env directly. The
// documented default therefore never applied, and a live /api/status answered
// actor=glm-zcode production=false. A module-level capture would also be
// defeated by ESM import hoisting in scripts that set the environment in their
// body after a static import. Call-time accessors keep the environment the
// single source of the VALUE and make this module the single source of the
// SEMANTICS.
export function isProduction() {
  return process.env.CIPHER_PRODUCTION === '1';
}

export function isLeanProjection() {
  return process.env.CIPHER_LEAN_PROJECTION === '1';
}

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

// BUILD identifies WHICH bytes answered a request. A version string is shared
// by every build of a version; a build id is not. MEASURED 2026-11-22: a
// dispatcher "deployed" three times in one afternoon never actually replaced
// the running process, and /health could not tell the difference because it
// only reported the version. The id is the git HEAD when the tree is clean,
// HEAD+dirty when it is not, and 'unknown' when git cannot answer - which is
// itself an honest reading. Read once at module load; never re-shelled.
//
// CORRECTED 2026-11-24 (measured, not reasoned): the original reader folded a
// FAILED status call into an EMPTY one, so a timeout printed a clean HEAD for
// a dirty tree. That is precisely the false claim this id exists to kill. A
// failed cleanliness probe now reads '+dirty?' - "dirty, or unknown" - and
// never 'clean'. MEASURED: git status on this repo runs in 79ms normally and
// timed out at 2s while the E: volume was stalling, so the failure is real.
let buildId = 'unknown';
try {
  const { execFileSync } = await import('node:child_process');
  const git = (args) => {
    try {
      return { ok: true, out: execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim() };
    } catch { return { ok: false, out: '' }; }
  };
  const head = git(['rev-parse', '--short=12', 'HEAD']);
  if (head.ok && head.out) {
    const status = git(['status', '--porcelain']);
    buildId = !status.ok ? head.out + '+dirty?' : (status.out ? head.out + '+dirty' : head.out);
  }
} catch { /* buildId stays 'unknown' */ }
export const BUILD = buildId;

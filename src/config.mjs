import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { unsafeCipherHomeReason } from './home-guard.mjs';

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
// The guard itself lives in src/home-guard.mjs so that entry points which must
// not import this module (src/models/boot-selection.mjs, standalone scripts)
// can refuse a guarded home too. It is re-exported here because the boot
// contract and its tests address it through config.
export { unsafeCipherHomeReason };

// Default home derivation (WS-7 item 1). A fresh machine may have no E: drive:
// the original machine's default E:\CipherHome is not a universal constant.
// Order: an explicit CIPHER_HOME is always honoured; otherwise E:\CipherHome
// when E: exists and is writable; otherwise %LOCALAPPDATA%\Cipher. If neither
// candidate is writable the boot fails with a named error instead of an ENOENT
// from mkdir. On the original machine E: exists, so the home stays E:\CipherHome.
function homeWritable(dir) {
  try {
    let probe = dir;
    while (!fs.existsSync(probe)) {
      const parent = path.dirname(probe);
      if (parent === probe) return false;
      probe = parent;
    }
    if (!fs.statSync(probe).isDirectory()) return false;
    fs.accessSync(probe, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function deriveCipherHome({
  env = process.env,
  existsSync = fs.existsSync,
  isWritable = homeWritable,
} = {}) {
  if (env.CIPHER_HOME) return env.CIPHER_HOME;
  const localAppData = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [];
  if (existsSync('E:' + path.sep)) candidates.push('E:' + path.sep + 'CipherHome');
  candidates.push(path.join(localAppData, 'Cipher'));
  for (const candidate of candidates) {
    if (isWritable(candidate)) return candidate;
  }
  const error = new Error(
    'CIPHER_HOME_UNAVAILABLE: no default Cipher home is writable (tried ' + candidates.join(', ') +
    '). Set CIPHER_HOME to a directory Cipher may own.'
  );
  error.code = 'CIPHER_HOME_UNAVAILABLE';
  throw error;
}

const CIPHER_HOME_REQUESTED = deriveCipherHome();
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

// SECURITY ENVIRONMENT SURFACE (WS-7 item 8).
//
// CIPHER_SILENT_ORIGINS lists origins that are granted a session on any
// request carrying that Origin header. The value is UNVALIDATED and ANY
// non-empty value silently widens session granting, so it is kept empty and a
// non-empty value is REFUSED at boot.
const SILENT_ORIGINS_REQUESTED = String(process.env.CIPHER_SILENT_ORIGINS ?? '').trim();
if (SILENT_ORIGINS_REQUESTED) {
  const error = new Error(
    'CIPHER_SILENT_ORIGINS_DISABLED: CIPHER_SILENT_ORIGINS is unvalidated and disabled; ' +
    'a non-empty value would silently widen session granting. Leave it unset or empty.'
  );
  error.code = 'CIPHER_SILENT_ORIGINS_DISABLED';
  throw error;
}

// COVERT_CERTIFIED_BUILD_ID and COVERT_CERTIFIED_BINARY_SHA256 override the
// WRITTEN engine certification pins in src/engine/certified-identity.mjs,
// which bypasses the certified gate. They are refused unless an explicit test
// flag (CIPHER_ALLOW_CERT_OVERRIDES=1) is set by a test.
const CERT_PIN_OVERRIDES = ['COVERT_CERTIFIED_BUILD_ID', 'COVERT_CERTIFIED_BINARY_SHA256'];
const ALLOW_CERT_OVERRIDES = process.env.CIPHER_ALLOW_CERT_OVERRIDES === '1';
for (const name of CERT_PIN_OVERRIDES) {
  if (!ALLOW_CERT_OVERRIDES && process.env[name]) {
    const error = new Error(
      'CERT_PIN_OVERRIDE_REFUSED: ' + name + ' overrides the written certification pin and is refused; ' +
      'unset it, or set CIPHER_ALLOW_CERT_OVERRIDES=1 only in a test.'
    );
    error.code = 'CERT_PIN_OVERRIDE_REFUSED';
    throw error;
  }
}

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
const EDITION_FROM_ENV = String(process.env.CIPHER_EDITION || '').trim().toLowerCase();
const EDITION_FROM_MARKER = readEditionMarker();
const REQUESTED_EDITION = EDITION_FROM_ENV || EDITION_FROM_MARKER || 'operator';
if (!['operator', 'barry'].includes(REQUESTED_EDITION)) {
  const source = EDITION_FROM_ENV ? 'CIPHER_EDITION' : path.join(CIPHER_HOME, 'state', 'edition.json');
  const error = new Error(
    'CIPHER_EDITION_INVALID: ' + source + ' names edition "' + REQUESTED_EDITION +
    '"; only operator or barry is valid. Refusing to fall back silently.'
  );
  error.code = 'CIPHER_EDITION_INVALID';
  throw error;
}
// Production identity and the lean projection are ENV-AUTHORITATIVE and FAIL
// CLOSED. A daemon that does not declare CIPHER_PRODUCTION=1 is not production
// (actor = CIPHER_ACTOR_WORKER, or UNASSIGNED_ACTOR when nothing is declared),
// and one that does not declare CIPHER_LEAN_PROJECTION=1 keeps the full
// projection. The service launcher
// (scripts/cipher-service.cmd) sets both explicitly and the desktop app
// inherits them through that launcher, so production is unaffected by what the
// code does when the environment is silent.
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

export const CIPHER_EDITION = REQUESTED_EDITION;
export const CIPHER_COLLABORATOR_ID =
  process.env.CIPHER_COLLABORATOR_ID || (CIPHER_EDITION === 'barry' ? 'barry' : 'operator');

export const HOST = process.env.CIPHER_HOST || '127.0.0.1';
export const PORT = Number(process.env.CIPHER_PORT || 8741);

export const ENGINE_HOST = process.env.COVERT_HOST || '127.0.0.1';
export const ENGINE_PORT = Number(process.env.COVERT_PORT || 8788);
export const ENGINE_TOKEN_FILE =
  process.env.COVERT_TOKEN_FILE ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), 'covert-engine', 'token');

// There is deliberately NO default model export here.
//
// MEASURED (R3o): this module exported DEFAULT_MODEL naming
// 'LFM3-1.7B-Q4_K_M' long after the Qwen cutover. MEASURED again 2026-12-03
// (defect 6): the value had been repointed to 'Qwen_Qwen3.5-4B-Q4_K_M' while
// the certified resident is the Gemma-4 E4B GGUF, and the comment above it
// claimed the default named the LOCKED model. A repo-wide search found zero
// importers, so it was inert - but a stale default that names the wrong model
// is exactly the shape of the silent fallback the operator's directive
// forbids, and it is the value a future caller would inherit. It is removed
// rather than repointed: a second place that names the resident is how the
// binding drifts.
//
// The resident model has ONE source of truth: CERTIFIED_ENGINE_MODEL in
// src/engine/supervisor.mjs. Note that CIPHER_MODEL is not a model name in
// this codebase: src/models/profile.mjs:116 lists it among the LFM3 model FILE
// candidates. (The local array is named `roots`, which is what an earlier
// "directory ROOT" wording here misread; every candidate must stat as a file.)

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

// AN INSTALLED PACKAGE IS NOT A GIT WORKING TREE, so git can never answer
// there and the health check could never name the bytes that answered. The
// package ships its own BUILD.json; read it when git cannot.
if (buildId === 'unknown') {
  for (const candidate of [path.join(ROOT, 'BUILD.json'), path.join(ROOT, '..', 'BUILD.json')]) {
    try {
      const stamp = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      const commit = stamp && stamp.source && typeof stamp.source.commit === 'string'
        ? stamp.source.commit.slice(0, 12)
        : null;
      if (commit) {
        buildId = stamp.source.dirty ? commit + '+dirty' : commit;
        break;
      }
    } catch { /* try the next candidate */ }
  }
}
export const BUILD = buildId;

// Security-relevant boot surface. Names and flags only; no credential value is
// ever printed. Reported once when the daemon entry itself boots (never from
// --stop/--status, tests or library imports).
export function securitySurface() {
  const sameDeviceOff = /^(0|false|no|off)$/i.test(String(process.env.CIPHER_SAME_DEVICE_BOOTSTRAP ?? '1'));
  return {
    home: CIPHER_HOME,
    host: HOST,
    port: PORT,
    production: isProduction(),
    lean_projection: isLeanProjection(),
    edition: CIPHER_EDITION,
    same_device_bootstrap: sameDeviceOff ? 'off' : 'on',
    silent_origins: 'disabled/empty (unvalidated; non-empty refused at boot)',
    delegation_mode: process.env.CIPHER_DELEGATION_MODE || 'OFF',
    delegation_slot: process.env.CIPHER_DELEGATION_SLOT || null,
    model_sha256_pin: process.env.CIPHER_MODEL_SHA256 ? 'env' : 'written',
    cert_build_id_pin: process.env.COVERT_CERTIFIED_BUILD_ID ? 'env (test flag)' : 'written',
    cert_binary_sha256_pin: process.env.COVERT_CERTIFIED_BINARY_SHA256 ? 'env (test flag)' : 'written',
    build: BUILD,
  };
}

const ENTRY = process.argv[1] ? path.resolve(process.argv[1]).toLowerCase() : '';
const DAEMON_BOOT = ENTRY === path.join(SRC, 'main.mjs').toLowerCase()
  && !process.argv.includes('--stop') && !process.argv.includes('--status');
if (DAEMON_BOOT) {
  console.log('[cipher] security: ' + JSON.stringify(securitySurface()));
}

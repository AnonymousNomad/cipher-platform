// GAME ADAPTER CATALOG — the Games subsystem platform (addendum: games are an
// extensible capability catalog, not hard-coded integrations).
//
// Law: the registry (src/games/manifests/*) is authoritative; the UI is a
// projection. Installing an ADAPTER adds Cipher capability — it never implies
// Cipher owns, installs, or purchases the underlying game. A catalog entry
// exists even when the game is absent (that is deliberate). Paid games are
// optional integrations and are never represented as required.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MANIFESTS = path.join(HERE, 'manifests');

// Truthful lifecycle (addendum §10). computed() derives the state from live
// discovery + adapter-install state; declared states stay untouched.
export const LIFECYCLE = [
  'DISCOVERED', 'AVAILABLE', 'INSTALLABLE', 'INSTALLING', 'INSTALLED',
  'CONFIGURATION_REQUIRED', 'ACCOUNT_REQUIRED', 'GAME_REQUIRED', 'NOT_READY',
  'READY', 'RUNNING', 'BLOCKED', 'UNSUPPORTED',
];

export const ACQUISITION_TYPES = [
  'FREE_OPEN_SOURCE', 'FREE_TO_PLAY', 'OPERATOR_OWNED', 'PAID_OPTIONAL',
  'BUILT_IN_PROJECT', 'NOT_AUTOMATICALLY_ACQUIRABLE',
];

// ---- load manifests --------------------------------------------------------

// ESM dynamic import in a sync function is not possible; use a preloaded
// cache built once at first access.
let _cache = null;
async function preload() {
  if (_cache) return _cache;
  const list = [];
  if (fs.existsSync(MANIFESTS)) {
    for (const f of fs.readdirSync(MANIFESTS).filter((x) => x.endsWith('.mjs')).sort()) {
      try {
        const mod = await import(`file://${path.join(MANIFESTS, f).replace(/\\/g, '/')}`);
        list.push(mod.manifest);
      } catch (e) {
        list.push({ adapter_id: `ERROR:${f}`, manifest_error: String(e?.message || e) });
      }
    }
  }
  _cache = list;
  return list;
}

function await_import() { throw new Error('internal'); } // (unused; kept out)

// ---- discovery helpers (READ-ONLY; never install, never acquire) ----------

function fileExistsAny(dir, names) {
  if (!dir) return false;
  for (const n of names) {
    try { if (fs.existsSync(path.join(dir, n))) return true; } catch { /* */ }
  }
  return false;
}

const CANDIDATE_ROOTS = {
  kotor1: [
    process.env.CIPHER_GAME_KOTOR1_DIR,
    'C:/Program Files (x86)/GOG Galaxy/Games/Star Wars - KotOR',
    'C:/GOG Games/Star Wars - KotOR',
    'C:/Program Files (x86)/Steam/steamapps/common/KotOR',
    'D:/Program Files (x86)/Steam/steamapps/common/KotOR',
    'E:/Program Files (x86)/Steam/steamapps/common/KotOR',
  ],
  kotor2: [
    process.env.CIPHER_GAME_KOTOR2_DIR,
    'C:/Program Files (x86)/GOG Galaxy/Games/Star Wars - KotOR II',
    'C:/GOG Games/Star Wars - KotOR II',
    'C:/Program Files (x86)/Steam/steamapps/common/KotOR II',
    'D:/Program Files (x86)/Steam/steamapps/common/KotOR II',
    'E:/Program Files (x86)/Steam/steamapps/common/KotOR II',
  ],
  swtor: [
    process.env.CIPHER_GAME_SWTOR_DIR,
    'C:/Program Files (x86)/Electronic Arts/BioWare/Star Wars - The Old Republic',
  ],
  luanti: [
    process.env.CIPHER_GAME_LUANTI_DIR,
    'C:/Program Files/Luanti',
    'C:/Program Files/Minetest',
  ],
  mindustry: [process.env.CIPHER_GAME_MINDUSTRY_DIR],
  unciv: [process.env.CIPHER_GAME_UNCIV_DIR],
};

const DETECT_FILES = {
  kotor1: ['swkotor.exe'],
  kotor2: ['swkotor2.exe'],
  swtor: ['swtor_launcher.exe', 'launcher.exe'],
  luanti: ['luanti.exe', 'minetest.exe'],
  mindustry: ['Mindustry.exe', 'mindustry.exe'],
  unciv: ['Unciv.exe'],
};

export function discoverPCInstall(gameKey) {
  const roots = CANDIDATE_ROOTS[gameKey] || [];
  for (const dir of roots) {
    if (dir && fileExistsAny(dir, DETECT_FILES[gameKey] || [])) {
      return { installed: true, path: dir, source: dir === roots[0] ? 'operator-configured' : 'discovered' };
    }
  }
  return { installed: false, path: null, source: null, searched: roots.filter(Boolean).length };
}

// Android discovery goes through the governed ADB capability when asked for.
export async function discoverAndroidPackages(packages) {
  const out = {};
  try {
    const adb = await import('../capabilities/adb.mjs');
    for (const pkg of packages) {
      try {
        const r = await adb.shell({ args: ['pm', 'list', 'packages', pkg] });
        const text = String(r?.result?.stdout ?? r?.stdout ?? '');
        out[pkg] = new RegExp(`package:${pkg}\\b`).test(text);
      } catch {
        out[pkg] = null; // unknown — device absent; report truthfully
      }
    }
  } catch {
    for (const pkg of packages) out[pkg] = null;
  }
  return out;
}

// ---- lifecycle computation -------------------------------------------------

function computeLifecycle(m, live) {
  // live: { pc_installed, adapter_installed, configured, android: {pkg: bool|null}, health, failure_reason }
  if (m.manifest_error) return 'UNSUPPORTED';
  if (live.failure_reason) return 'BLOCKED';
  if (live.health === 'DOWN') return 'NOT_READY';

  if (m.acquisition_type === 'BUILT_IN_PROJECT') {
    return live.adapter_installed ? 'READY' : 'AVAILABLE';
  }

  const gameInstalled = live.pc_installed === true || Object.values(live.android || {}).some((v) => v === true);
  if (!gameInstalled) {
    if (m.acquisition_type === 'PAID_OPTIONAL' || m.acquisition_type === 'OPERATOR_OWNED') {
      return 'GAME_REQUIRED'; // exists in catalog; game absent — operator may own it elsewhere
    }
    if (m.acquisition_type === 'FREE_OPEN_SOURCE' || m.acquisition_type === 'FREE_TO_PLAY') {
      return 'AVAILABLE'; // adapter present, game optional to acquire
    }
    return 'GAME_REQUIRED';
  }
  if (live.account_required) return 'ACCOUNT_REQUIRED';
  if (!live.configured) return 'CONFIGURATION_REQUIRED';
  return live.adapter_installed ? 'READY' : 'INSTALLABLE';
}

// ---- public API ------------------------------------------------------------

export async function gamesCatalog({ android = false } = {}) {
  const manifests = await preload();
  const adapters = [];
  let androidCache = null;
  if (android) {
    const allPkgs = new Set();
    for (const m of manifests) for (const p of m.android_packages || []) allPkgs.add(p);
    if (allPkgs.size) androidCache = await discoverAndroidPackages([...allPkgs]);
  }
  for (const m of manifests) {
    if (m.manifest_error) {
      adapters.push({ adapter_id: m.adapter_id, manifest_error: m.manifest_error, lifecycle: 'UNSUPPORTED' });
      continue;
    }
    const live = m.discover ? m.discover({ discoverPCInstall, androidCache }) : {};
    const state = computeLifecycle(m, live);
    adapters.push({
      adapter_id: m.adapter_id,
      game_family: m.game_family,
      game_name: m.game_name,
      platforms: m.platforms,
      integration_version: m.integration_version,
      integration_grade: m.integration_grade,
      acquisition_type: m.acquisition_type,
      license_class: m.license_class,
      priority: m.priority,
      supported_modes: m.supported_modes,
      explicitly_unsupported: m.explicitly_unsupported || null,
      installed: live.pc_installed === true || Object.values(live.android || {}).some((v) => v === true),
      game_installed: live.pc_installed === true || Object.values(live.android || {}).some((v) => v === true),
      adapter_installed: live.adapter_installed === true,
      configured: live.configured === true,
      ready: state === 'READY',
      lifecycle: state,
      health: live.health || (state === 'READY' ? 'OK' : 'UNKNOWN'),
      failure_reason: live.failure_reason || null,
      discovery: live.discovery || null,
      android: live.android || null,
      capabilities: m.capabilities,
      limitations: m.limitations,
      authority_requirements: m.authority_requirements,
      credential_requirements: m.credential_requirements || 'none',
      server_requirements: m.server_requirements || null,
    });
  }
  return {
    ok: true,
    catalog_version: 1,
    counts: {
      total: adapters.length,
      ready: adapters.filter((a) => a.lifecycle === 'READY').length,
      game_installed: adapters.filter((a) => a.installed).length,
    },
    adapters,
  };
}

export async function gamesAdapter(id) {
  const cat = await gamesCatalog({ android: true });
  const a = cat.adapters.find((x) => x.adapter_id === id);
  if (!a) return { ok: false, error: 'ADAPTER_NOT_FOUND', adapter_id: id };
  return { ok: true, adapter: a };
}

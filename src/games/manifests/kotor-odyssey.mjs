// KOTOR_ODYSSEY_ADAPTER — one adapter family for both owned KOTOR games.
// Shared tooling (PyKotor supports both titles); game-specific profiles.
// Acquisition: OPERATOR_OWNED — never suggests acquisition/repurchase.

export const manifest = {
  adapter_id: 'KOTOR_ODYSSEY_ADAPTER',
  game_family: 'kotor-odyssey',
  game_name: 'Star Wars: Knights of the Old Republic I & II',
  platforms: ['windows'],
  integration_version: '0.1.0',
  integration_grade: 'G2_TOOLING',

  profiles: {
    KOTOR1: {
      game_key: 'kotor1',
      detect_files: ['swkotor.exe'],
      supported_modes: ['MOD_AUTHOR', 'COACH', 'COMPANION_NPC_RESEARCH'],
      required_game: 'Star Wars: Knights of the Old Republic',
      required_game_version: 'any (operator-owned install)',
    },
    KOTOR2_TSL: {
      game_key: 'kotor2',
      detect_files: ['swkotor2.exe'],
      supported_modes: ['MOD_AUTHOR', 'COACH', 'COMPANION_NPC', 'NOMADIC_CREED_LAB'],
      required_game: 'Star Wars: Knights of the Old Republic II — The Sith Lords',
      required_game_version: 'any (operator-owned install)',
      note: 'Nomadic Creed is initially associated with KOTOR II unless the operator changes that decision.',
    },
  },

  required_tools: [
    { name: 'PyKotor', purpose: 'module editing / RIM / TLK / NWScript for BOTH titles', qualified: false },
    { name: 'Holocron Toolset', purpose: 'area/module inspection', qualified: false },
    { name: 'HoloPatcher', purpose: 'mod patch application', qualified: false },
    { name: 'KotorDiff', purpose: 'module diffing', qualified: false },
    { name: 'PyKotor CLI', purpose: 'scripted operations', qualified: false },
  ],

  acquisition_type: 'OPERATOR_OWNED',
  acquisition_source: null, // never suggests acquisition; Locate Existing Installation first
  license_class: 'game content operator-owned; tooling LGPL/GPL per upstream (qualified before use)',

  supported_modes: ['MOD_AUTHOR', 'COACH', 'COMPANION_NPC_RESEARCH', 'NOMADIC_CREED_LAB'],

  capabilities: [
    'discover each installation independently',
    'read module/RIM/2DA/TLK structures via qualified PyKotor tooling',
    'draft and diff mod edits with rollback records',
    'coach from walkthrough + live game-state notes',
  ],
  limitations: [
    'no autonomous gameplay',
    'tooling must pass qualification before mutation-capable use',
    'mutations require project ownership via the Worker Mesh',
  ],
  authority_requirements: 'read: class 0; mod-file mutation: class 1 + project assignment; launch: operator action',
  credential_requirements: 'none',

  discover({ discoverPCInstall }) {
    const p1 = discoverPCInstall('kotor1');
    const p2 = discoverPCInstall('kotor2');
    return {
      pc_installed: p1.installed || p2.installed,
      configured: true, // both profiles discovered independently; no account needed
      adapter_installed: false, // tooling qualification not yet run
      account_required: false,
      health: (p1.installed || p2.installed) ? 'OK' : 'UNKNOWN',
      discovery: { KOTOR1: p1, KOTOR2_TSL: p2 },
    };
  },
};

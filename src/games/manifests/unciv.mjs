// UNCIV — MEDIUM priority open-source 4X (turn-based; no embodiment needed).

export const manifest = {
  adapter_id: 'UNCIV_ADAPTER',
  game_family: 'unciv',
  game_name: 'Unciv',
  platforms: ['windows', 'android', 'linux'],
  integration_version: '0.1.0',
  integration_grade: 'G0_POTENTIAL',

  acquisition_type: 'FREE_OPEN_SOURCE',
  acquisition_source: 'https://github.com/yairm210/Unciv — operator installs; never automatic',
  license_class: 'MPL-2.0',

  android_packages: ['com.unciv.app'],

  supported_modes: ['STRATEGIC_PLAYER', 'COACH', 'MOD_AUTHOR'],

  capabilities: [
    'long-horizon planning and turn-based autonomous reasoning (lab)',
    'persistent game memory / strategy evaluation',
    'discover PC + Android installs',
  ],
  limitations: ['hotjoin multiplayer automation only against operator-owned sessions'],
  authority_requirements: 'discovery: class 0; any play: class 1',
  credential_requirements: 'none',

  discover({ discoverPCInstall, androidCache }) {
    const pc = discoverPCInstall('unciv');
    const android = androidCache ? { 'com.unciv.app': androidCache['com.unciv.app'] ?? null } : null;
    return {
      pc_installed: pc.installed,
      android,
      adapter_installed: false,
      configured: false,
      account_required: false,
      health: 'UNKNOWN',
      discovery: { pc },
    };
  },
};

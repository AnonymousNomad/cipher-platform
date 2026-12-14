// CDDA — LAB priority: agent evaluation and game-understanding research only.

export const manifest = {
  adapter_id: 'CDDA_LAB_ADAPTER',
  game_family: 'cdda',
  game_name: 'Cataclysm: Dark Days Ahead',
  platforms: ['windows', 'linux'],
  integration_version: '0.1.0',
  integration_grade: 'LAB',

  acquisition_type: 'FREE_OPEN_SOURCE',
  acquisition_source: 'https://github.com/CleverRaven/Cataclysm-DDA — operator installs; never automatic',
  license_class: 'CC-BY-SA 3.0 (content) / Apache-2.0 (code parts)',

  supported_modes: ['GAME_LAB_AGENT', 'MOD_AUTHOR', 'COACH'],
  note: 'do not prioritize ahead of Luanti/Mindustry; desktop/upstream validation only (no outdated mobile release)',

  capabilities: ['deep game-understanding research', 'turn-based agent evaluation harness'],
  limitations: ['LAB priority — research only'],
  authority_requirements: 'discovery: class 0; runs: class 1',
  credential_requirements: 'none',

  discover() {
    return { pc_installed: false, adapter_installed: false, configured: false, account_required: false, health: 'UNKNOWN', discovery: { pc: { installed: false, note: 'manual locate when the operator installs it' } } };
  },
};

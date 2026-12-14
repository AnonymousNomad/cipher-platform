// OPTIONAL OPERATOR-OWNED catalog entries. Never required, never acquired by
// Cipher. Each becomes activatable without redesign once the operator owns or
// installs it (games_locate records the path — operator action).

export const manifest = {
  adapter_id: 'MINECRAFT_JAVA_ADAPTER',
  game_family: 'minecraft',
  game_name: 'Minecraft: Java Edition',
  platforms: ['windows', 'linux', 'macos'],
  integration_version: '0.1.0',
  integration_grade: 'G0_POTENTIAL',

  acquisition_type: 'OPERATOR_OWNED',
  acquisition_source: null, // operator-owned; never suggests acquisition
  license_class: 'game operator-owned; adapter tooling per upstream license',

  supported_modes: ['MOD_AUTHOR', 'SERVER_OPERATOR', 'COMPANION_NPC', 'BOT_PLAYER'],

  capabilities: [
    'private-server operation under Resource Admission',
    'governed companion participation on operator-owned worlds',
    'mod authoring with rollback records',
  ],
  limitations: [
    'not present unless the operator owns/installs it; discovery via games_locate',
    'public-server play out of scope until a conduct contract exists',
  ],
  authority_requirements: 'discovery: class 0; server host: class 1 + Resource Admission; mod authoring: class 1 + project assignment',
  credential_requirements: 'none (private offline worlds)',

  discover() {
    return { pc_installed: false, adapter_installed: false, configured: false, account_required: false, health: 'UNKNOWN', discovery: { pc: { installed: false, note: 'manual locate via games_locate when the operator owns it' } } };
  },
};

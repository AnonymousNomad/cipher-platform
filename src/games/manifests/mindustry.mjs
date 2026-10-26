// MINDUSTRY — HIGH priority FREE_OPEN_SOURCE strategic-cooperation testbed.
// Cross-platform multiplayer, private sessions, map scripting (world-processor).

export const manifest = {
  adapter_id: 'MINDUSTRY_ADAPTER',
  game_family: 'mindustry',
  game_name: 'Mindustry',
  platforms: ['windows', 'android', 'linux', 'macos'],
  integration_version: '0.1.0',
  integration_grade: 'G0_POTENTIAL',

  acquisition_type: 'FREE_OPEN_SOURCE',
  acquisition_source: 'https://mindustrygame.github.io (free build) / Google Play — operator installs; never automatic',
  license_class: 'FLOSS core; Play build paid on stores but the free desktop build is NOT required — Cipher never represents a purchase as required',

  android_packages: ['io.anuke.mindustry'],

  supported_modes: ['BOT_PLAYER', 'SERVER_AGENT', 'COACH', 'MOD_AUTHOR'],

  required_game: 'Mindustry (free desktop build sufficient)',
  required_tools: [{ name: 'mindustry dedicated server (built-in)', purpose: 'private server', qualified: false }],

  capabilities: [
    'discover PC + Android installs',
    'host a private server (SERVER_AGENT) under Resource Admission',
    'structured strategic cooperation with the operator in private sessions',
    'map-script (logic) authoring with rollback records',
  ],
  limitations: [
    'public-server play out of scope until a conduct contract exists',
  ],
  authority_requirements: 'discovery: class 0; server host: class 1 + Resource Admission; logic authoring: class 1 + project assignment',
  credential_requirements: 'none (private sessions)',
  server_requirements: 'private/dedicated local server',

  discover({ discoverPCInstall, androidCache }) {
    const pc = discoverPCInstall('mindustry');
    const android = androidCache ? { 'io.anuke.mindustry': androidCache['io.anuke.mindustry'] ?? null } : null;
    const installed = pc.installed || android?.['io.anuke.mindustry'] === true;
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

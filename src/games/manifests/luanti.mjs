// LUANTI (Minetest) — HIGH priority FREE_OPEN_SOURCE teammate environment.
// Native multiplayer + private/local servers + Lua modding: the cleanest
// environment to prove governed co-presence (Cipher enters a world Nomad is
// also in, as another governed participant).

export const manifest = {
  adapter_id: 'LUANTI_ADAPTER',
  game_family: 'luanti',
  game_name: 'Luanti (Minetest)',
  platforms: ['windows', 'android', 'linux'],
  integration_version: '0.1.0',
  integration_grade: 'G0_POTENTIAL',

  acquisition_type: 'FREE_OPEN_SOURCE',
  acquisition_source: 'https://www.luanti.org — operator installs; never automatic',
  license_class: 'LGPL-2.1 (engine), MIT (parts); fully open — no purchase',

  android_packages: ['net.minetest.minetest'],

  supported_modes: ['MOD_AUTHOR', 'COMPANION_NPC', 'BOT_PLAYER', 'SERVER_OPERATOR'],
  future_modes_note: 'modes land as separately qualified bridges; this manifest only declares intent + discovery',

  required_game: 'Luanti engine (free)',
  required_tools: [{ name: 'Lua bridge (design)', purpose: 'server-side mod / mt client automation', qualified: false }],

  capabilities: [
    'discover PC + Android installs',
    'design server-side Lua mods with rollback records',
    'run a private/local server (SERVER_OPERATOR) under Resource Admission',
    'governed companion/bot participation on local or private servers',
  ],
  limitations: [
    'public-server participation out of scope until a conduct contract exists',
    'bot-player mode only on worlds the operator owns/administers',
  ],
  authority_requirements: 'discovery: class 0; mod authoring: class 1 + project assignment; server run: class 1 + Resource Admission',
  credential_requirements: 'none (local/private servers)',
  server_requirements: 'local or operator-administered private server only',

  discover({ discoverPCInstall, androidCache }) {
    const pc = discoverPCInstall('luanti');
    const android = androidCache ? { 'net.minetest.minetest': androidCache['net.minetest.minetest'] ?? null } : null;
    const installed = pc.installed || android?.['net.minetest.minetest'] === true;
    return {
      pc_installed: pc.installed,
      android,
      adapter_installed: false,
      configured: false,
      account_required: false,
      health: installed ? 'UNKNOWN' : 'UNKNOWN',
      discovery: { pc },
    };
  },
};

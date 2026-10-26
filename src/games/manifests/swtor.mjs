// SWTOR_ADAPTER — FREE_TO_PLAY MMO. Observer/coach ONLY.
// Directive: BOT_PLAYER / AUTONOMOUS_GAMEPLAY / INPUT_AUTOMATION /
// PROCESS_MEMORY_CONTROL / PACKET_AUTOMATION are explicitly unsupported and
// must never be advertised.

export const manifest = {
  adapter_id: 'SWTOR_ADAPTER',
  game_family: 'swtor',
  game_name: 'Star Wars: The Old Republic',
  platforms: ['windows'],
  integration_version: '0.1.0',
  integration_grade: 'G1_OBSERVER',

  acquisition_type: 'FREE_TO_PLAY',
  acquisition_source: 'https://www.swtor.com (operator action; never automatic)',
  license_class: 'client operator-run; no client modification',

  supported_modes: ['OBSERVER', 'COACH', 'MEMORY_COMPANION'],
  explicitly_unsupported: ['BOT_PLAYER', 'AUTONOMOUS_GAMEPLAY', 'INPUT_AUTOMATION', 'PROCESS_MEMORY_CONTROL', 'PACKET_AUTOMATION'],

  capabilities: [
    'detect SWTOR launch (process/window presence)',
    'maintain character/build/story/progression notes',
    'voice assistance during operator play',
    'operator-requested advice from allowed workstation sensing',
  ],
  limitations: [
    'Cipher must NOT autonomously play the live MMO — the UI states this honestly',
    'no input automation, no process/packet memory control, ever',
    'session context only from allowed workstation sensing (window/process state)',
  ],
  authority_requirements: 'detection: class 0; notes: class 1 (CipherHome only); nothing else',
  credential_requirements: 'none — never stores game credentials',

  discover({ discoverPCInstall }) {
    const pc = discoverPCInstall('swtor');
    return {
      pc_installed: pc.installed,
      configured: false,
      adapter_installed: false,
      account_required: false, // F2P account is the operator's own affair
      health: pc.installed ? 'UNKNOWN' : 'UNKNOWN',
      discovery: { pc },
    };
  },
};

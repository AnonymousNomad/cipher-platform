// OVERWATCH — not an external catalog game: a NATIVE Nomadic Labs project.
// BUILT_IN_PROJECT; ultimate grade G6 NATIVE. MiniMax owns development;
// Cipher's Games subsystem represents it without special-case UI hacks.

export const manifest = {
  adapter_id: 'OVERWATCH_NATIVE_ADAPTER',
  game_family: 'overwatch',
  game_name: 'Project Overwatch (Nomadic Labs)',
  platforms: ['windows'],
  integration_version: '0.1.0',
  integration_grade: 'G6_NATIVE_TARGET',

  acquisition_type: 'BUILT_IN_PROJECT',
  acquisition_source: 'Nomadic Labs internal — Worker Mesh assignment governs access',
  license_class: 'internal (Nomadic Labs)',

  supported_modes: ['SERVER_OPERATOR', 'MOD_AUTHOR', 'NATIVE_INTEGRATION'],

  capabilities: [
    'registry representation of native projects alongside third-party games',
    'integration rises through the grades as Overwatch matures',
  ],
  limitations: [
    'Overwatch is MiniMax-owned; Cipher has no authority over it without assignment',
  ],
  authority_requirements: 'project ownership via Worker Mesh assignment only',
  credential_requirements: 'none',

  discover() {
    // Native project: represented in the catalog; readiness is governed by
    // its own project state, not by game discovery.
    return { pc_installed: true, adapter_installed: true, configured: true, account_required: false, health: 'UNKNOWN', discovery: { native: true } };
  },
};

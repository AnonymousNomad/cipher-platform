// THE CLOUD PROVIDER SLOTS - the only cloud endpoints Cipher knows about.
//
// A slot is a DECLARATION, not a permission. Every slot is OFF until the
// operator enables it in the provider state, and a slot that is enabled still
// needs a spend ceiling before a single call may be made. Nothing in this
// module opens a socket, and nothing in it can return a key.
//
// THE KEY IS READ FROM A CIPHER-OWNED ENVIRONMENT VARIABLE AT CALL TIME.
// Cipher never reads another application's credential file and never stores
// a key of its own: the operator sets the variable in the environment that
// launches the daemon, and this table only reports whether it is PRESENT.

export const CLOUD_PROVIDER_SCHEMA = 'cipher-cloud-providers/1';

const SLOTS = [
  {
    id: 'minimax',
    display_name: 'MiniMax',
    base_url: 'https://api.minimax.io/v1',
    base_url_env: 'CIPHER_CLOUD_MINIMAX_BASE_URL',
    key_env: 'CIPHER_CLOUD_MINIMAX_KEY',
    auth: 'BEARER',
    discovery_path: '/models',
    chat_path: '/chat/completions',
    billing_unit: 'M_PLAN',
    metered: true,
    default_enabled: false,
    terms: 'M Plan key: individual interactive developer use, pay-as-you-go is recommended for production; 200 RPM and 10,000,000 TPM for M4, M3.1-Flash and M3; 5-hour and weekly usage windows with no carry-over; a rate limit is not a usage limit',
  },
  {
    id: 'nvidia',
    display_name: 'NVIDIA NIM',
    base_url: 'https://integrate.api.nvidia.com/v1',
    base_url_env: 'CIPHER_CLOUD_NVIDIA_BASE_URL',
    key_env: 'CIPHER_CLOUD_NVIDIA_KEY',
    auth: 'BEARER',
    discovery_path: '/models',
    chat_path: '/chat/completions',
    billing_unit: 'NVIDIA_TRIAL',
    metered: true,
    default_enabled: false,
    terms: 'free to prototype with; up to 40 requests per minute for most models with no per-token billing; the account rate limit is shown in the dashboard',
  },
  {
    id: 'amd-token-plan',
    display_name: 'AMD Token Lab (plan)',
    base_url: 'https://api.tokenlab.amd.com/v1',
    base_url_env: 'CIPHER_CLOUD_AMD_PLAN_BASE_URL',
    key_env: 'CIPHER_CLOUD_AMD_PLAN_KEY',
    auth: 'BEARER',
    discovery_path: '/models',
    chat_path: '/chat/completions',
    billing_unit: 'AMD_POINTS',
    metered: true,
    default_enabled: false,
    terms: 'points-metered; eligible AI Developer Program members receive 5 complimentary points with 30 day validity; the per-model usage rate is shown on the platform',
  },
  {
    id: 'amd-token-plan2',
    display_name: 'AMD Token Lab (plan 2)',
    base_url: 'https://api.tokenlab.amd.com/v1',
    base_url_env: 'CIPHER_CLOUD_AMD_PLAN2_BASE_URL',
    key_env: 'CIPHER_CLOUD_AMD_PLAN2_KEY',
    auth: 'BEARER',
    discovery_path: '/models',
    chat_path: '/chat/completions',
    billing_unit: 'AMD_POINTS',
    metered: true,
    default_enabled: false,
    terms: 'points-metered; eligible AI Developer Program members receive 5 complimentary points with 30 day validity; the per-model usage rate is shown on the platform',
  },
];

// A caller receives a COPY. A surface that mutated the table would change
// what every later caller reads, and the table is the product's own truth.
export function cloudProviderSlots() {
  return SLOTS.map((slot) => Object.freeze({ ...slot }));
}

export function slotById(id) {
  const slot = SLOTS.find((entry) => entry.id === String(id || '').trim());
  return slot ? Object.freeze({ ...slot }) : null;
}

// PRESENCE, NEVER A VALUE. This is the only thing any surface, receipt or
// log may learn about a credential.
export function credentialState(slot, env = process.env) {
  if (!slot) return { present: false, env_name: null, source: 'ENV' };
  const raw = env && env[slot.key_env];
  return {
    present: typeof raw === 'string' && raw.trim().length > 0,
    env_name: slot.key_env,
    source: 'ENV',
  };
}

export function resolveBaseUrl(slot, env = process.env) {
  if (!slot) return null;
  const override = env && env[slot.base_url_env];
  return typeof override === 'string' && override.trim() ? override.trim() : slot.base_url;
}

// A LOOPBACK GATEWAY IS NOT EGRESS. The operator's own NVIDIA compatibility
// proxy on 127.0.0.1 is a local process, so a mission that used it left the
// machine only if that proxy did - which Cipher cannot see from here. The
// reading is therefore per-route and honest: NONE for loopback, DECLARED for
// anything else, and an unparseable gateway is treated as egress, never as
// silence.
export function egressFor(baseUrl) {
  let host = null;
  try {
    host = new URL(String(baseUrl)).hostname;
  } catch {
    return { state: 'DECLARED', host: null };
  }
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  return { state: loopback ? 'NONE' : 'DECLARED', host };
}

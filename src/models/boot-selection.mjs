import fs from 'node:fs';
import path from 'node:path';

// Apply a collaborator's saved model-route selection before the provider
// identity modules are evaluated. This module must stay dependency-free: main
// imports it first so CIPHER_RESIDENT_PROVIDER and the model paths are set
// before provider.mjs / llama-identity.mjs read them.
//
// The selection is a local collaborator preference, not Authority. Only
// whitelisted path/provider variables are applied; API keys and tokens are
// never stored in the profile and are never set here.

const ALLOWED = new Set([
  'CIPHER_RESIDENT_PROVIDER',
  'CIPHER_LLAMA_SERVER_EXE',
  'CIPHER_LLAMA_SERVER_SHA256',
  'CIPHER_LLAMA_MODEL_PATH',
  'CIPHER_LLAMA_MODEL_SHA256',
  'CIPHER_LLAMA_TEMPLATE_PATH',
  'CIPHER_LLAMA_TEMPLATE_SHA256',
  'COVERT_ENGINE_EXE',
  'COVERT_ENGINE_MODEL',
  'COVERT_ENGINE_TOKENIZER',
  'CIPHER_MODEL_SHA256',
]);

function apply() {
  if (process.env.CIPHER_IGNORE_MODEL_PROFILE === '1') return { applied: false, reason: 'IGNORED_BY_ENV' };
  const home = process.env.CIPHER_HOME || 'E:\\CipherHome';
  const file = path.join(home, 'state', 'model-profile.json');
  let profile;
  try {
    profile = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return { applied: false, reason: 'NO_PROFILE' };
  }
  const selected = profile?.selected_route;
  if (!selected || selected.status !== 'RESTART_REQUIRED') return { applied: false, reason: 'NO_PENDING_SELECTION' };
  const env = selected.activation_env;
  if (!env || typeof env !== 'object') return { applied: false, reason: 'NO_ACTIVATION_ENV' };
  const provider = env.CIPHER_RESIDENT_PROVIDER;
  if (provider !== 'llama' && provider !== 'covert') return { applied: false, reason: 'UNKNOWN_PROVIDER' };

  // Verify the selected local assets still exist before changing the launch
  // environment. A missing file leaves the current configuration untouched.
  const required = provider === 'llama'
    ? [env.CIPHER_LLAMA_SERVER_EXE, env.CIPHER_LLAMA_MODEL_PATH, env.CIPHER_LLAMA_TEMPLATE_PATH]
    : [env.COVERT_ENGINE_EXE, env.COVERT_ENGINE_MODEL, env.COVERT_ENGINE_TOKENIZER];
  for (const p of required) {
    if (!p) return { applied: false, reason: 'INCOMPLETE_ACTIVATION_ENV' };
    try {
      if (!fs.statSync(p).isFile()) return { applied: false, reason: 'SELECTED_ASSET_NOT_A_FILE' };
    } catch {
      return { applied: false, reason: 'SELECTED_ASSET_MISSING' };
    }
  }

  const applied = {};
  for (const [key, value] of Object.entries(env)) {
    if (!ALLOWED.has(key)) continue;
    if (typeof value !== 'string' || !value.trim()) continue;
    process.env[key] = value;
    applied[key] = value;
  }
  return { applied: true, provider, route_id: selected.route_id, keys: Object.keys(applied) };
}

export const selectionBoot = apply();

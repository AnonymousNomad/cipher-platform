import fs from 'node:fs';
import path from 'node:path';
import { assertSafeCipherHome } from '../home-guard.mjs';

// Apply a collaborator's saved model-route selection before the provider
// identity modules are evaluated. This module must stay free of CIPHER MODULE
// dependencies: main imports it first so CIPHER_RESIDENT_PROVIDER and the model
// paths are set before provider.mjs and the certified Engine identity read
// them. Its one import, src/home-guard.mjs, uses node builtins only and exists
// so this module can refuse a guarded home before it reads anything.
//
// The selection is a local collaborator preference, not Authority. Only
// whitelisted path/provider variables are applied; API keys and tokens are
// never stored in the profile and are never set here.

const ALLOWED = new Set([
  'CIPHER_RESIDENT_PROVIDER',
  'COVERT_ENGINE_EXE',
  'COVERT_ENGINE_MODEL',
  'COVERT_ENGINE_TEMPLATE',
  'COVERT_ENGINE_TOKENIZER',
  'CIPHER_MODEL_SHA256',
  // R3o: the CIPHER_LLAMA_* keys are gone. The standalone llama.cpp cutover
  // was cancelled on 2026-10-31 and the Covert Engine is the only authorized
  // inference runtime, so there is no second token source to select. These
  // keys would only ever set the token source, so removing them removes no
  // Authority, no Admission and no capability.
]);

// Each provider has its own asset contract. A selection that does not name
// every asset its runtime needs is incomplete and is NOT applied: the current
// configuration is left untouched.
//
// R3o: the Covert Engine serves models whose chat template and tokenizer are
// EMBEDDED in the GGUF (Qwen3.5 carries tokenizer.chat_template inside the
// model file), so those two assets are optional for this provider. What is
// NOT weakened: every asset the route DECLARES must exist as a real file, and
// the provider's required minimum (engine executable + model) must be present.
// A route that names a template must still have that template on disk.
const REQUIRED_ASSETS = {
  covert: ['COVERT_ENGINE_EXE', 'COVERT_ENGINE_MODEL'],
};

// Every Covert asset is a filesystem path when it is declared.
const PATH_ASSETS = [
  'COVERT_ENGINE_EXE',
  'COVERT_ENGINE_MODEL',
  'COVERT_ENGINE_TEMPLATE',
  'COVERT_ENGINE_TOKENIZER',
];

function apply() {
  if (process.env.CIPHER_IGNORE_MODEL_PROFILE === '1') return { applied: false, reason: 'IGNORED_BY_ENV' };
  // Refuse a guarded home BEFORE any file is read. main.mjs imports this module
  // first, so src/config.mjs has not been evaluated yet and its boot-time
  // refusal would otherwise come too late for this read.
  const home = assertSafeCipherHome(process.env.CIPHER_HOME || 'E:\\CipherHome', 'the saved model-route selection');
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
  const required = REQUIRED_ASSETS[provider];
  if (!required) return { applied: false, reason: 'PROVIDER_UNKNOWN' };

  // Verify the selected local assets still exist before changing the launch
  // environment. A missing file leaves the current configuration untouched.
  // Required assets must be named; declared optional assets must also exist.
  for (const key of required) {
    if (!env[key]) return { applied: false, reason: 'INCOMPLETE_ACTIVATION_ENV' };
  }
  for (const key of PATH_ASSETS) {
    const p = env[key];
    if (!p) continue;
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

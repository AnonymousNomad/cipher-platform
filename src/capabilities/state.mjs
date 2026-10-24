import { readJson, writeJsonAtomic } from '../store.mjs';
import { homePath } from '../home.mjs';

// Governed sensory state. Persists across restarts so Cipher's senses keep
// their modes and voice identity even though the models behind them are
// replaceable organs.

const DEFAULTS = {
  vision: { mode: 'ON_DEMAND', last_capture_ts: null, captures: 0, record: false }, // OFF | ON_DEMAND | ACTIVE_ASSISTANCE
  audio: { mode: 'PUSH_TO_TALK', hot: false }, // OFF | PUSH_TO_TALK | CONVERSATION
  camera: { enabled: false, privacy_indicator: false },
  voice: {
    voice_profile: 'Microsoft David Desktop',
    speech_rate: 0,
    expressiveness: 0.5,
    volume: 90,
    muted: false,
  },
};

function file() {
  return homePath('state', 'senses.json');
}

export function senses() {
  const saved = readJson(file(), null) || {};
  const out = {};
  for (const key of Object.keys(DEFAULTS)) out[key] = { ...DEFAULTS[key], ...(saved[key] || {}) };
  return out;
}

export function updateSenses(patch = {}) {
  const cur = senses();
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && cur[key]) cur[key] = { ...cur[key], ...value };
    else cur[key] = value;
  }
  writeJsonAtomic(file(), cur);
  return cur;
}

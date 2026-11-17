import { loadIdentity, updateIdentity } from './identity.mjs';

export function thinkingEnabled() {
  const prefs = loadIdentity().preferences;
  if (!prefs || !Object.hasOwn(prefs, 'thinking')) return false;
  if (typeof prefs.thinking !== 'boolean') throw new Error('INVALID_THINKING_PREFERENCE');
  return prefs.thinking;
}

export function setThinking(enabled) {
  if (typeof enabled !== 'boolean') throw new Error('INVALID_THINKING_PREFERENCE');
  updateIdentity({ preferences: { thinking: enabled } });
  return { enabled };
}

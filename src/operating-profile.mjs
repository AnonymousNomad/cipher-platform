import { loadIdentity, updateIdentity } from './identity.mjs';

const PROFILES = Object.freeze({
  personal: Object.freeze({ label: 'Personal Assistant', emphasis: 'Prioritize everyday questions, documents, organization, research and authorized personal tasks.' }),
  developer: Object.freeze({ label: 'Developer', emphasis: 'Prioritize software engineering, project planning, repository evidence, debugging and verified development workflows.' }),
});

// An emphasis preference is not a tool grant, a separate identity, or a
// capability claim. Both profiles use the same persistent core and Authority.
export function operatingProfile() {
  const preferences = loadIdentity().preferences;
  const mode = preferences && Object.hasOwn(preferences, 'operating_mode') ? preferences.operating_mode : 'developer';
  if (typeof mode !== 'string' || !Object.hasOwn(PROFILES, mode)) throw new Error('OPERATING_PROFILE_INVALID');
  return { mode, ...PROFILES[mode], choices: Object.entries(PROFILES).map(([id, p]) => ({ id, label: p.label })) };
}

export function setOperatingProfile(mode) {
  if (typeof mode !== 'string' || !Object.hasOwn(PROFILES, mode)) throw new Error('OPERATING_PROFILE_INVALID');
  updateIdentity({ preferences: { operating_mode: mode } });
  return operatingProfile();
}

export function operatingProfilePrompt() {
  const p = operatingProfile();
  return `Operating profile: ${p.label}. ${p.emphasis} This preference changes emphasis only. Preserve the Developer's Way, Authority, permissions, resource admission and shared project context. Report unavailable capabilities honestly.`;
}

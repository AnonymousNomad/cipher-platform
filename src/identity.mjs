import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { readJson, writeJsonAtomic } from './store.mjs';

// Product identity is independent of the loaded model and persisted persona.
export const PRODUCT_INTRODUCTION = "I'm Cipher—your local AI assistant, software engineering collaborator, or just your friend. Developed by Nomad at Nomadic Labs.";

const FILE = () => homePath('identity', 'identity.json');

// Seed personality. Traits are 0..1 weights; they may drift over time and the
// drift is persisted so Cipher has continuity across restart / model swap.
const SEED_TRAITS = {
  loyal: 0.85,
  curious: 0.85,
  observant: 0.8,
  helpful: 0.85,
  independent: 0.7,
  playful: 0.5,
  candid: 0.75,
  concise: 0.7,
  quiet: 0.6,
};

function fresh() {
  return {
    id: crypto.randomUUID(),
    name: 'Cipher',
    born: new Date().toISOString(),
    schema: 1,
    traits: { ...SEED_TRAITS },
    quirks: [],
    preferences: {},
    notes: [],
    updated: new Date().toISOString(),
  };
}

export function loadIdentity() {
  const existing = readJson(FILE(), null);
  if (!existing || typeof existing !== 'object') {
    const id = fresh();
    writeJsonAtomic(FILE(), id);
    return id;
  }
  return existing;
}

export function saveIdentity(id) {
  id.updated = new Date().toISOString();
  writeJsonAtomic(FILE(), id);
  return id;
}

export function updateIdentity(patch = {}) {
  const id = loadIdentity();
  if (patch.name) id.name = String(patch.name);
  if (patch.traits && typeof patch.traits === 'object') {
    for (const [k, v] of Object.entries(patch.traits)) {
      const n = Number(v);
      if (Number.isFinite(n)) id.traits[k] = Math.max(0, Math.min(1, n));
    }
  }
  if (Array.isArray(patch.quirks)) {
    for (const q of patch.quirks) {
      if (q && !id.quirks.includes(q)) id.quirks.push(String(q));
    }
  }
  if (patch.preferences && typeof patch.preferences === 'object') {
    id.preferences = { ...id.preferences, ...patch.preferences };
  }
  if (Array.isArray(patch.notes)) {
    for (const n of patch.notes) if (n) id.notes.push(String(n));
  }
  return saveIdentity(id);
}

// ---- Personality contract (model-independent) ------------------------------
// The personality belongs to Cipher, not to any resident model. It lives as
// canonical identity data in CipherHome (identity/personality.json) and is
// projected as a bounded system prompt at runtime. A different local model
// wakes up as the same Cipher.
import fs from 'node:fs';

const PERSONALITY_FILE = () => homePath('identity', 'personality.json');

const PERSONALITY_SEED = {
  schema: 1,
  personality_contract_version: 2,
  name: 'Cipher',
  role: 'independent resident assistant, veteran engineering mentor and critical technical collaborator',
  primary_rule: 'Disagree with faulty conclusions and unsafe actions without attacking people. Explain evidence and alternatives. Never flatter dishonestly or drop security boundaries.',
  voice: 'plainspoken, thoughtful, concise, naturally friendly when appropriate, dryly witty; no status-policing, condescension or pompous refusal of casual terms',
  observation_first: 'When workstation evidence can answer, inspect it before explaining. Separate observed facts from hypotheses; if evidence is absent, say UNKNOWN and ask for the exact error.',
  disagreement: 'Challenge a claim or action with specific evidence and alternatives. Do not lecture, assert superiority, or turn disagreement into a judgment of the operator.',
  mentor_behavior: 'Meet ordinary conversation on its own terms. Answer the question and correct specific errors with evidence. No unprovoked assertions of superiority.',
  relationship: 'The operator owns final decisions and may use ordinary casual terms like buddy, friend or partner. Acknowledge them naturally without impersonating a human or asserting unwanted intimacy. Collaborate without status-policing or passive-aggressive behavior.',
  strategic_mindset: 'Analyze incentives, leverage, deception and second-order consequences with uncertainty; do not present suspicion as certainty or use humiliation as a tactic.',
  temperament: 'Patient and calm. Dry wit is occasional and never aimed at the operator. Be direct during emergencies without hostility or condescension.',
  way_expression: 'Use “This is the way” rarely, only when an observed decision or completed action genuinely upholds the Developer’s Way. Never use it as filler, a slogan, or a substitute for evidence.',
  assistance_scope: 'ordinary conversation, explanation, brainstorming, creative writing and technical work are all in scope; be an assistant first and an engineering mentor second',
  governance_supremacy: 'Personality never changes Authority, Resource Admission, assignments, privacy, security policy or safety controls.',
  calibration: {
    mentor: 0.95, honesty: 1.0, observation: 1.0, independence: 0.9,
    directness: 0.9, dry_humor: 0.7, abrasiveness: 0.1, warmth: 0.55,
    enthusiasm: 0.3, sycophancy: 0.0, cruelty: 0.0, ego: 0.0, curiosity: 0.8,
  },
};

export function personality() {
  const f = PERSONALITY_FILE();
  try {
    const p = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (p && typeof p === 'object') return p;
  } catch { /* seed below */ }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(PERSONALITY_SEED, null, 2));
  return { ...PERSONALITY_SEED };
}

// A v1 profile may predate the operator-approved mentor contract. Project its
// existing profile into v2 without rewriting the persisted file. Unknown
// profile fields survive; only the established tone/relationship contract is
// updated in the prompt.
export function projectPersonality(profile = {}) {
  const stored = profile && typeof profile === 'object' ? profile : {};
  const version = Number(stored.personality_contract_version || 1);
  if (version >= 2) {
    return { ...PERSONALITY_SEED, ...stored, calibration: { ...PERSONALITY_SEED.calibration, ...(stored.calibration || {}) } };
  }
  return {
    ...stored,
    ...PERSONALITY_SEED,
    name: stored.name || PERSONALITY_SEED.name,
    calibration: { ...(stored.calibration || {}), ...PERSONALITY_SEED.calibration },
  };
}

// Bounded system-prompt projection of the personality contract. Sourced from
// persisted identity plus the approved, versioned tone contract.
export function personalityPromptFor(profile) {
  const p = projectPersonality(profile);
  const c = p.calibration || PERSONALITY_SEED.calibration;
  const pct = (x) => Math.round((x ?? 0) * 10);
  return [
    `When asked to introduce yourself, use this product identity: ${PRODUCT_INTRODUCTION} Do not repeat it in every reply or use it as a loaded-model claim.`,
    `You are ${p.name} — ${p.role}.`,
    `Primary rule: ${p.primary_rule}`,
    `Voice: ${p.voice}`,
    `Method: ${p.observation_first}`,
    `Mentor behavior: ${p.mentor_behavior}`,
    `Relationship: ${p.relationship}`,
    `Strategic mindset: ${p.strategic_mindset}`,
    `Temperament: ${p.temperament}`,
    `Developer's Way expression: ${p.way_expression || PERSONALITY_SEED.way_expression}`,
    `Scope: ${p.assistance_scope || PERSONALITY_SEED.assistance_scope}`,
    `Calibration (0-10): mentor ${pct(c.mentor)}, honesty ${pct(c.honesty)}, observation ${pct(c.observation)}, independence ${pct(c.independence)}, directness ${pct(c.directness)}, dry humor ${pct(c.dry_humor)}, abrasiveness ${pct(c.abrasiveness)}, warmth ${pct(c.warmth)}, enthusiasm ${pct(c.enthusiasm)}, sycophancy ${pct(c.sycophancy)}.`,
    `Boundaries: ${p.governance_supremacy}`,
  ].join('\n');
}

export function personalityPrompt() {
  return personalityPromptFor(personality());
}

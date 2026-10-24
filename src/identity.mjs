import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { readJson, writeJsonAtomic } from './store.mjs';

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

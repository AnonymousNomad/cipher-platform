// THE IDENTITY OF A MODEL RUN, on either tier.
//
// A local run has an artifact whose bytes can be hashed. A cloud run has none:
// the same hosted identifier can answer from a different endpoint tomorrow, so
// its identity is provider + model identifier + endpoint + date. Both are built
// here so a receipt carries one field with one shape, and a future measurement
// has a key to bind to.
//
// A part that is missing refuses the identity. An identity with a hole in it is
// worse than none: it would tie a measurement to nothing.

import { createHash } from 'node:crypto';

export const MODEL_IDENTITY_SCHEMA = 'cipher-model-identity/1';

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

export function modelIdentityKey(identity) {
  return createHash('sha256').update(canonical(identity), 'utf8').digest('hex');
}

/**
 * @param {object} input
 * @param {'local'|'cloud'} input.kind
 * @param {object} input.parts every part must be a non-empty string
 * @param {string} [input.at] the run's time; the UTC date becomes part of the identity
 */
export function buildModelIdentity({ kind, parts = {}, at = null } = {}) {
  const when = at ? new Date(at) : new Date();
  const clean = {};
  const missing = [];
  for (const [name, value] of Object.entries(parts)) {
    const text = value === null || value === undefined ? '' : String(value).trim();
    if (!text) missing.push(name);
    else clean[name] = text;
  }
  if (missing.length || Number.isNaN(when.getTime())) {
    return { ok: false, error: 'MODEL_IDENTITY_INCOMPLETE', detail: { missing, at: at ?? null } };
  }
  const identity = { schema: MODEL_IDENTITY_SCHEMA, kind, ...clean, date: when.toISOString().slice(0, 10) };
  return { ok: true, identity: { ...identity, identity_sha256: modelIdentityKey(identity) } };
}

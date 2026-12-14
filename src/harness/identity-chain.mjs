// THE IDENTITY CHAIN.
//
// One continuous identity, versioned. Every change is an APPEND with a receipt
// naming who made it and why. There is no mode switch and no branch: a change is
// a new version in one linear history, or it is nothing.
//
// The chain is the answer to the risk that a model's own output drifts into the
// identity. A model may propose a change; the change is attributed, receipted
// and visible, and history is never rewritten.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const IDENTITY_CHAIN_SCHEMA = 'cipher-identity-chain/1';

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

function entryHash(entry) {
  return createHash('sha256').update(canonical({
    version: entry.version,
    parent_sha256: entry.parent_sha256,
    payload: entry.payload,
    by: entry.by,
    reason: entry.reason,
    at: entry.at,
  }), 'utf8').digest('hex');
}

export function createIdentityChain({ file }) {
  if (typeof file !== 'string' || !file) throw new Error('IDENTITY_CHAIN_FILE_REQUIRED');

  function read() {
    try {
      return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
        try { return JSON.parse(line); } catch { return { unparsed: true, raw: line }; }
      });
    } catch {
      return [];
    }
  }

  return {
    file,
    read,
    /** The current version, or null when nothing has ever been written. */
    current() {
      const entries = read();
      return entries.length ? entries[entries.length - 1] : null;
    },
    /**
     * Append a change. `by` and `reason` are required: an unattributed identity
     * change is exactly the drift this chain exists to prevent.
     */
    append({ payload, by, reason, at = new Date().toISOString() }) {
      if (payload === undefined || payload === null) throw new Error('IDENTITY_PAYLOAD_REQUIRED');
      if (typeof by !== 'string' || !by.trim()) throw new Error('IDENTITY_AUTHOR_REQUIRED');
      if (typeof reason !== 'string' || !reason.trim()) throw new Error('IDENTITY_REASON_REQUIRED');

      const entries = read();
      const parent = entries.length ? entries[entries.length - 1] : null;
      if (parent && canonical(parent.payload) === canonical(payload)) {
        return { ok: false, reason: 'IDENTITY_UNCHANGED', version: parent.version };
      }
      const entry = {
        schema: IDENTITY_CHAIN_SCHEMA,
        version: entries.length + 1,
        parent_sha256: parent ? parent.sha256 : null,
        payload,
        by,
        reason,
        at,
      };
      entry.sha256 = entryHash(entry);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // APPEND ONLY. Earlier lines are never rewritten.
      fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
      return { ok: true, reason: null, entry };
    },
    /** Recompute every hash and walk every parent link. Fails closed. */
    verify() {
      const entries = read();
      const problems = [];
      let parent = null;
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        if (entry.unparsed) { problems.push({ index: i, reason: 'UNPARSEABLE' }); continue; }
        if (entry.version !== i + 1) problems.push({ index: i, reason: 'VERSION_OUT_OF_SEQUENCE', version: entry.version });
        const expectedParent = parent ? parent.sha256 : null;
        if ((entry.parent_sha256 ?? null) !== expectedParent) problems.push({ index: i, reason: 'PARENT_LINK_BROKEN' });
        if (entry.sha256 !== entryHash(entry)) problems.push({ index: i, reason: 'HASH_MISMATCH' });
        parent = entry;
      }
      return { ok: problems.length === 0, entries: entries.length, problems };
    },
  };
}

/**
 * THE IDENTITY IN FORCE, as a turn is allowed to see it.
 *
 * Four states, and not one of them is a guess:
 *   RECORDED      - the chain verifies; its last entry is the identity in force
 *   NONE_RECORDED - nothing has ever been appended on this machine
 *   UNVERIFIED    - the chain does not verify, so NO identity is handed over
 *   UNBOUND       - no chain is bound at all
 *
 * A tampered chain hands the model NOTHING. The failure is named so the refusal
 * is visible rather than silent, which is the whole point of versioning identity.
 */
export function projectIdentity(chain) {
  const empty = { version: null, sha256: null, by: null, at: null, reason: null, payload: null, problems: [] };
  if (!chain || typeof chain.read !== 'function' || typeof chain.verify !== 'function') {
    return { state: 'UNBOUND', ...empty };
  }
  const entries = chain.read();
  if (entries.length === 0) return { state: 'NONE_RECORDED', ...empty };
  const verdict = chain.verify();
  const current = entries[entries.length - 1];
  if (!verdict.ok || !current || current.unparsed) {
    return {
      state: 'UNVERIFIED',
      ...empty,
      entries: entries.length,
      problems: verdict.problems.slice(0, 5),
    };
  }
  return {
    state: 'RECORDED',
    version: current.version,
    sha256: current.sha256,
    by: current.by,
    at: current.at,
    reason: current.reason,
    payload: current.payload,
    problems: [],
    entries: entries.length,
  };
}

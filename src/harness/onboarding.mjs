// THE ONBOARDING GATE AND THE PROBE LADDER.
//
// Three laws, in the order of how badly they must not break:
//
//   1. An unknown model is NEVER served silently.
//   2. A probe NEVER runs without a permission that matches exactly what it
//      would measure.
//   3. A probe NEVER touches the model's own memory, journals, skills or identity.
//
// The ladder:
//
//   L0 metadata        free and automatic. Reads what is already there.
//   L1 smoke           permission. A short run that proves the model answers.
//   L2 role batteries  permission, and the ask must carry a time and token
//                      estimate BEFORE it runs. An ask with no cost is not an ask.
//   L3 longitudinal    free and continuous. Appends scored observations.
//
// Permission is keyed on (artifact_profile_id, env_key, battery_digest) and is
// remembered. It is re-asked only when one of those three changes, or when it
// expires - never because a new session started.
//
// THIS MODULE GRANTS NOTHING. `grant` exists so an operator-authenticated
// surface can record a decision; nothing here may call it on its own behalf.

import fs from 'node:fs';
import path from 'node:path';

export const LADDER = Object.freeze({
  L0: 'L0_METADATA',
  L1: 'L1_SMOKE',
  L2: 'L2_ROLE_BATTERIES',
  L3: 'L3_LONGITUDINAL',
});

const LEVELS_NEEDING_PERMISSION = new Set([LADDER.L1, LADDER.L2]);

export const PERMISSION_SCHEMA = 'cipher-dossier-permission/1';

/** The one key a permission is remembered under. */
export function permissionKey({ artifactProfileId, envKey, batteryDigest }) {
  return [
    String(artifactProfileId || 'unknown-artifact'),
    String(envKey || 'unknown-env'),
    String(batteryDigest || 'no-battery'),
  ].join('|');
}

/** The time and token estimate an L2 ask must carry. */
export function estimateForL2({ cases, tokensPerCase, tokensPerSecond }) {
  const n = Number(cases);
  const per = Number(tokensPerCase);
  const rate = Number(tokensPerSecond);
  if (!Number.isFinite(n) || n <= 0) throw new Error('ESTIMATE_CASES_REQUIRED');
  if (!Number.isFinite(per) || per <= 0) throw new Error('ESTIMATE_TOKENS_PER_CASE_REQUIRED');
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('ESTIMATE_TOKENS_PER_SECOND_REQUIRED');
  const tokens = Math.round(n * per);
  return { cases: n, tokens, seconds: Math.round(tokens / rate) };
}

/**
 * A probe may only run inside its OWN namespace. A probe that cannot name one
 * is refused rather than run inside the model's own memory.
 */
export function assertProbeIsolation(context = {}) {
  const ns = typeof context.memoryNamespace === 'string' ? context.memoryNamespace : '';
  if (!ns.startsWith('probe:')) {
    return { ok: false, reason: 'PROBE_NAMESPACE_REQUIRED: a probe must run in a probe: namespace' };
  }
  if (context.touchesModelMemory === true || context.touchesJournals === true
    || context.touchesSkills === true || context.touchesIdentity === true) {
    return { ok: false, reason: 'PROBE_ISOLATION_VIOLATION: a probe may not touch the model\'s memory, journals, skills or identity' };
  }
  return { ok: true, reason: null };
}

/** The remembered permissions, on disk. */
export function createPermissionStore({ file }) {
  if (typeof file !== 'string' || !file) throw new Error('PERMISSION_STORE_FILE_REQUIRED');

  function read() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const entries = Array.isArray(raw?.entries) ? raw.entries : [];
      return { schema: PERMISSION_SCHEMA, entries };
    } catch {
      return { schema: PERMISSION_SCHEMA, entries: [] };
    }
  }

  function write(doc) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
  }

  return {
    read,
    /** Record an operator decision. Never called by this module on its own behalf. */
    grant({ artifactProfileId, envKey, batteryDigest, scope = 'probe', ttlMs = null, authority = null, now = Date.now() }) {
      const key = permissionKey({ artifactProfileId, envKey, batteryDigest });
      const entry = {
        key,
        artifact_profile_id: artifactProfileId ?? null,
        env_key: envKey ?? null,
        battery_digest: batteryDigest ?? null,
        scope,
        authority,
        granted_at: now,
        expires_at: Number.isFinite(ttlMs) && ttlMs > 0 ? now + ttlMs : null,
      };
      const doc = read();
      doc.entries = doc.entries.filter((e) => e.key !== key).concat([entry]);
      write(doc);
      return entry;
    },
    revoke(key) {
      const doc = read();
      const before = doc.entries.length;
      doc.entries = doc.entries.filter((e) => e.key !== key);
      write(doc);
      return doc.entries.length < before;
    },
    check(key, now = Date.now()) {
      const entry = read().entries.find((e) => e.key === key) || null;
      if (!entry) return { ok: false, reason: 'PERMISSION_NOT_GRANTED', entry: null };
      if (entry.expires_at !== null && entry.expires_at <= now) {
        return { ok: false, reason: 'PERMISSION_EXPIRED', entry };
      }
      return { ok: true, reason: null, entry };
    },
  };
}

/**
 * The onboarding decision for one model, one role and one optional probe.
 *
 * `dossier` is the projection from readDossier(). `knownModelIds` is what the
 * platform's own registry knows about. `probe` is a probe the caller WANTS to
 * run - this function decides, it never runs anything.
 */
export function decideOnboarding({
  dossier,
  modelId,
  role = null,
  knownModelIds = [],
  probe = null,
  permissionStore = null,
  now = Date.now(),
  estimate = null,
} = {}) {
  // A refused dossier outranks everything. Nothing is served from it and no
  // probe runs against it.
  if (dossier?.status === 'REFUSED') {
    return {
      decision: 'REFUSE_TAMPERED_DOSSIER',
      served: false,
      probe_allowed: false,
      reason: dossier.reason || 'the substrate refused the dossier',
      level: null,
      ask: null,
    };
  }

  if (probe) {
    const level = probe.level;
    const isolation = assertProbeIsolation(probe.context || {});
    if (!isolation.ok) {
      return { decision: 'REFUSE_PROBE_ISOLATION', served: false, probe_allowed: false, reason: isolation.reason, level, ask: null };
    }
    if (!LEVELS_NEEDING_PERMISSION.has(level)) {
      // L0 and L3 are free by design: metadata and continuous observation cost
      // the operator nothing and grant nothing.
      return { decision: 'PROBE_ALLOWED', served: false, probe_allowed: true, reason: null, level, ask: null };
    }
    if (level === LADDER.L2 && !estimate) {
      return {
        decision: 'REFUSE_ESTIMATE_REQUIRED',
        served: false,
        probe_allowed: false,
        reason: 'an L2 ask must carry a time and token estimate before it runs',
        level,
        ask: null,
      };
    }
    const artifactProfileId = probe.artifactProfileId ?? dossier?.revision?.artifact_profile_id ?? null;
    const envKey = probe.envKey ?? dossier?.revision?.env_key ?? null;
    const batteryDigest = probe.batteryDigest ?? null;
    const key = permissionKey({ artifactProfileId, envKey, batteryDigest });
    const check = permissionStore ? permissionStore.check(key, now) : { ok: false, reason: 'PERMISSION_STORE_REQUIRED', entry: null };
    if (check.ok) {
      return { decision: 'PROBE_ALLOWED', served: false, probe_allowed: true, reason: null, level, ask: null };
    }
    return {
      decision: 'ASK_PERMISSION',
      served: false,
      probe_allowed: false,
      reason: check.reason,
      level,
      ask: {
        key,
        level,
        artifact_profile_id: artifactProfileId,
        env_key: envKey,
        battery_digest: batteryDigest,
        estimate: estimate || null,
      },
    };
  }

  const measured = dossier?.status === 'MEASURED';
  const eligible = Array.isArray(dossier?.eligible_roles) ? dossier.eligible_roles : null;
  if (measured && role === null) {
    return { decision: 'SERVE_MEASURED', served: true, probe_allowed: false, reason: null, level: null, ask: null };
  }
  if (measured && eligible && eligible.some((r) => r && r.role === role)) {
    return { decision: 'SERVE_MEASURED', served: true, probe_allowed: false, reason: null, level: null, ask: null };
  }

  const known = knownModelIds.includes(modelId)
    || (measured && dossier?.revision?.artifact_profile_id && probe?.artifactProfileId === dossier.revision.artifact_profile_id);
  if (!known) {
    // Nothing about this model is known - not by the registry, not by the
    // dossier. It is not served, not even as a hypothesis.
    return {
      decision: 'REFUSE_UNKNOWN_MODEL',
      served: false,
      probe_allowed: false,
      reason: 'no registry entry and no dossier identity: L0 metadata is free, everything else needs permission',
      level: null,
      ask: null,
    };
  }
  return {
    decision: 'SERVE_HYPOTHESIS',
    served: true,
    probe_allowed: false,
    reason: measured ? 'the dossier has no eligibility for this role' : 'nothing has been measured for this artifact',
    level: null,
    ask: null,
  };
}

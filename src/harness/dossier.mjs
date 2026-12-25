// THE DOSSIER READ PATH.
//
// The harness must never serve a model from evidence it has not verified, and
// it must never serve an unmeasured model silently. The dossier substrate owns
// verification: it recomputes the revision id from the canonical payload,
// checks the parent chain and the acceptance receipt, and refuses on any
// mismatch. This module does NOT re-implement that check - re-implementing it
// in JavaScript would be a second, drifting copy of the one rule that decides
// whether evidence may be trusted. It asks the substrate, and treats any
// failure as a refusal.
//
// Three answers, and only three:
//
//   NOT_MEASURED  no substrate, no store, or no accepted revision. Nothing was
//                 ever measured here. The caller may fall back to a hypothesis,
//                 and must label it as one.
//   REFUSED       the substrate refused the store. The caller must NOT fall
//                 back from here: a tampered dossier is not a missing dossier.
//   MEASURED      the substrate verified the current revision and answered.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { MODEL_ROLE_TABLE } from './model-adapters.mjs';

const execFileP = promisify(execFile);

export const DOSSIER_STATUS = Object.freeze({
  NOT_MEASURED: 'NOT_MEASURED',
  REFUSED: 'REFUSED',
  MEASURED: 'MEASURED',
});

/** Where the substrate and the store live, from the environment. */
export function dossierConfig(env = process.env) {
  const binary = env.CIPHER_DOSSIER_BIN || null;
  const store = env.CIPHER_DOSSIER_STORE || null;
  return { binary, store, configured: Boolean(binary && store) };
}

function substrateError(err) {
  const stderr = typeof err?.stderr === 'string' ? err.stderr.trim() : '';
  const first = stderr.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  return (first || String(err?.message ?? err)).slice(0, 300);
}

async function runDossier(binary, args, timeoutMs) {
  const { stdout } = await execFileP(binary, args, {
    timeout: timeoutMs,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  return JSON.parse(stdout);
}

/**
 * Ask the substrate what it knows about this artifact in this environment.
 *
 * `artifact`, `env` and `taskClass` are optional: without them this reads and
 * verifies the current revision only. With them it also asks which roles the
 * substrate considers eligible.
 */
export async function readDossier({
  binary,
  store,
  artifact = null,
  env = null,
  taskClass = null,
  // MEASURED 2026-12-24: under the full suite on this host (a spinning data
  // disk, other sessions running) the substrate took more than 15 s, and a
  // timeout is reported as REFUSED, which failed a test on the machine rather
  // than on the product; alone the same read takes 0.9 s. The budget belongs to
  // the machine; the refusal semantics are unchanged.
  timeoutMs = 60000,
} = {}) {
  if (!binary) {
    return { status: DOSSIER_STATUS.NOT_MEASURED, reason: 'DOSSIER_BINARY_NOT_CONFIGURED', revision: null, eligible_roles: null };
  }
  if (!store) {
    return { status: DOSSIER_STATUS.NOT_MEASURED, reason: 'DOSSIER_STORE_NOT_CONFIGURED', revision: null, eligible_roles: null };
  }
  // The store's own pointer file is the discriminator between "nothing was ever
  // accepted here" and "something is there and must be verified". Reading it is
  // not verification - the substrate still does that.
  if (!existsSync(path.join(store, 'current.json'))) {
    return { status: DOSSIER_STATUS.NOT_MEASURED, reason: 'DOSSIER_STORE_HAS_NO_ACCEPTED_REVISION', revision: null, eligible_roles: null };
  }

  let show;
  try {
    show = await runDossier(binary, ['show', '--store', store], timeoutMs);
  } catch (err) {
    return { status: DOSSIER_STATUS.REFUSED, reason: substrateError(err), revision: null, eligible_roles: null };
  }

  const revision = {
    seq: show.seq ?? null,
    dossier_revision_id: show.dossier_revision_id ?? null,
    parent_revision_id: show.parent_revision_id ?? null,
    artifact_profile_id: show.artifact_profile_id ?? null,
    env_key: show.env_key ?? null,
    role_qualification_count: show.role_qualification ?? 0,
    receipt_authority: show.receipt_authority ?? null,
    // The artifact this revision describes, so a caller can ask whether the
    // model that is ACTUALLY serving is the one the evidence is about.
    artifact_sha256: show.identity?.artifact_sha256 ?? null,
  };

  // A caller may name only the task class: the query then runs against the
  // identity this verified revision already carries, so a role question can
  // never be asked about an artifact the dossier does not describe.
  const useArtifact = artifact ?? revision.artifact_profile_id;
  const useEnv = env ?? revision.env_key;
  let eligible = null;
  if (taskClass && useArtifact && useEnv) {
    try {
      const q = await runDossier(binary, [
        'qualification', 'show',
        '--store', store,
        '--artifact', useArtifact,
        '--env', useEnv,
        '--task-class', taskClass,
      ], timeoutMs);
      eligible = q.eligible_roles ?? null;
    } catch (err) {
      // A query the substrate will not answer is a refusal, not an absence.
      return { status: DOSSIER_STATUS.REFUSED, reason: substrateError(err), revision, eligible_roles: null };
    }
  }

  return { status: DOSSIER_STATUS.MEASURED, reason: null, revision, eligible_roles: eligible };
}

const SERVING_CACHE = new Map();
const SERVING_TTL_MS = 5000;

// The digest of the model the engine last reported it had loaded. The engine
// route observes it; a turn reuses it rather than probing the engine again,
// which would compete with the turn's own inference.
let lastObservedServingDigest = null;

export function noteServingDigest(sha256) {
  lastObservedServingDigest = typeof sha256 === 'string' && sha256 ? sha256 : null;
  return lastObservedServingDigest;
}

export function lastServingDigest() {
  return lastObservedServingDigest;
}

/**
 * Is the model that is ACTUALLY serving described by the dossier?
 *
 * This compares the verified revision's artifact digest with the digest the
 * engine reports for the model it loaded. It computes no identity of its own:
 * the substrate owns that, and a wrong artifact id here would silently make a
 * measured model look unmeasured.
 *
 * A short cache keeps a polling face from spawning the substrate on every read.
 */
export async function describeServingModel({
  binary,
  store,
  observedModelSha256 = null,
  observedEnvKey = null,
  timeoutMs = 60000,
  now = Date.now(),
} = {}) {
  const cfg = dossierConfig();
  const b = binary ?? cfg.binary;
  const s = store ?? cfg.store;
  // THE CACHE CANNOT CROSS AN ENVIRONMENT BOUNDARY: the same artifact at a
  // different environment is a different question, answered under its own key.
  const cacheKey = [b || '', s || '', observedModelSha256 || '', observedEnvKey || ''].join('|');
  const hit = SERVING_CACHE.get(cacheKey);
  if (hit && now - hit.at < SERVING_TTL_MS) return hit.value;

  const d = await readDossier({ binary: b, store: s, timeoutMs });
  let out;
  if (d.status !== DOSSIER_STATUS.MEASURED) {
    out = { status: d.status, reason: d.reason, revision: d.revision, matches_serving_model: false };
  } else {
    const artifactSha = d.revision?.artifact_sha256 ?? null;
    const revisionEnv = d.revision?.env_key ?? null;
    // SERVING IDENTITY IS ARTIFACT AND ENVIRONMENT. A match on one never
    // vouches for the other, and an unobserved environment is never inferred
    // from the dossier: the engine must report the placement it actually
    // loaded under.
    let reason = null;
    if (!observedModelSha256) reason = 'SERVING_MODEL_DIGEST_NOT_OBSERVED';
    else if (!artifactSha || observedModelSha256 !== artifactSha) reason = 'DOSSIER_DESCRIBES_A_DIFFERENT_ARTIFACT';
    else if (!observedEnvKey) reason = 'SERVING_MODEL_ENVIRONMENT_NOT_OBSERVED';
    else if (observedEnvKey !== revisionEnv) reason = 'DOSSIER_DESCRIBES_A_DIFFERENT_ENVIRONMENT';
    out = {
      status: d.status,
      reason,
      revision: d.revision,
      matches_serving_model: reason === null,
    };
  }
  SERVING_CACHE.set(cacheKey, { at: now, value: out });
  return out;
}

/**
 * The role assignments the harness may actually serve.
 *
 * THE SURFACE DOES NOT INFER SERVING IDENTITY. A role is served from the
 * dossier only when the caller names BOTH the artifact and the environment
 * explicitly: an accepted revision describes its own identity, and
 * self-description is not permission to serve a role.
 *
 * source 'dossier'          -> at least one substrate row with state ACCEPTED;
 *                              the measured row replaces its exact hypothesis
 *                              and every unmeasured row stays a hypothesis.
 * source 'static-hypothesis'-> NOT_MEASURED, or MEASURED with no ACCEPTED row
 *                              (stale environment, unaccepted staging,
 *                              unqualified task class). Every row still
 *                              carrying HYPOTHESIS_NOT_SCORED. A hypothesis is
 *                              never promoted by being the only thing available.
 * source 'refused'          -> nothing is served. There is no fallback past a
 *                              refusal: a tampered dossier is not a missing one.
 */
export async function roleAssignments(options = {}) {
  const explicitIdentity =
    typeof options.artifact === 'string' && options.artifact.length > 0 &&
    typeof options.env === 'string' && options.env.length > 0;
  // Without explicit identity the role query is not asked at all.
  const dossier = await readDossier(explicitIdentity ? options : { ...options, taskClass: null });
  if (dossier.status === DOSSIER_STATUS.REFUSED) {
    return { source: 'refused', served: false, dossier, roles: [] };
  }
  // Only an ACCEPTED row is a measured role. A stale environment, an
  // unaccepted staging revision and an unqualified task class each answer with
  // their own state, and none of them may be served as a qualification.
  const accepted =
    dossier.status === DOSSIER_STATUS.MEASURED && Array.isArray(dossier.eligible_roles)
      ? dossier.eligible_roles.filter((row) => row && typeof row === 'object' && row.state === 'ACCEPTED')
      : [];
  if (accepted.length > 0) {
    const acceptedRoles = new Set(accepted.map((row) => row.role));
    const measured = accepted.map((row) => ({ ...row, status: row.state }));
    const fallbacks = MODEL_ROLE_TABLE.filter((row) => !acceptedRoles.has(row.role)).map((row) => ({ ...row }));
    return { source: 'dossier', served: true, dossier, roles: [...measured, ...fallbacks] };
  }
  return {
    source: 'static-hypothesis',
    served: true,
    dossier,
    roles: MODEL_ROLE_TABLE.map((row) => ({ ...row })),
  };
}

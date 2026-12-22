// L3 LONGITUDINAL MISSION EVIDENCE.
//
// Observations are derived from real mission/run evidence, never from a model's
// self-assessment. The JSONL file is append-only, hash-chained, idempotent by
// run id, and protected by one adjacent PID writer lock. Semantic correctness
// and role eligibility are deliberately outside this scorer's authority.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import { sha256Json } from './evidence.mjs';
import { scrubSecretText } from '../execution-trace.mjs';

export const LONGITUDINAL_SCHEMA = 'cipher-longitudinal-observation/1';

const SCORER_ID = 'cipher-longitudinal-outcome-scorer/1';
const SCORER_CONFIG = Object.freeze({
  schema: 'cipher-longitudinal-outcome-scorer-config/1',
  outcome_classes: ['COMPLETE', 'FAILED', 'REFUSED'],
  refused_policy_decisions: ['ASK', 'DENY'],
  semantic_correctness: 'NOT_EVALUATED',
  eligibility_effect: 'NONE',
});

// A process may bind both its local and cloud seam to the same file. These
// process-local registries serialize their appends and reference-count the one
// PID lock so closing one seam cannot release the other seam's writer.
const SHARED_WRITERS = new Map();
const APPEND_QUEUES = new Map();

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}

function canonicalSha256(value) {
  return crypto.createHash('sha256').update(canonical(value), 'utf8').digest('hex');
}

const SCORER_CONFIG_SHA256 = canonicalSha256(SCORER_CONFIG);

function observationId(observation) {
  const unsigned = { ...observation };
  delete unsigned.observation_id;
  return canonicalSha256(unsigned);
}

function safeText(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  // Use the one repository policy first, then bound the already-safe text.
  const scrubbed = scrubSecretText(value);
  return (scrubbed || fallback)?.slice(0, 300) ?? null;
}

function normalizeIdentity(identity) {
  const raw = identity && typeof identity === 'object' ? identity : null;
  const revision = raw?.revision && typeof raw.revision === 'object' ? raw.revision : raw;
  const state = safeText(raw?.state ?? raw?.status, 'UNBOUND');
  const measured = state === 'MEASURED';
  return {
    state,
    artifact_profile_id: measured ? safeText(revision?.artifact_profile_id) : null,
    env_key: measured ? safeText(revision?.env_key) : null,
    dossier_revision_id: measured ? safeText(revision?.dossier_revision_id) : null,
    artifact_sha256: measured ? safeText(revision?.artifact_sha256) : null,
    reason: safeText(raw?.reason, measured ? null : (state === 'UNBOUND' ? 'LONGITUDINAL_IDENTITY_NOT_BOUND' : state)),
  };
}

function isExplicitRefusalText(value) {
  return /(?:REFUS|DENIED|UNAUTHORIZED|FORBIDDEN|APPROVAL_REQUIRED|POLICY_DENY|CEILING_EXCEEDED)/.test(String(value || ''));
}

function isRefusedCall(call) {
  if (!call || typeof call !== 'object') return false;
  if (call.policy_decision === 'DENY' || call.policy_decision === 'ASK') return true;
  return isExplicitRefusalText(call.error || call.reason);
}

/**
 * Derive only deterministic outcome evidence. The run itself remains the raw
 * evidence authority; this projection carries counts and digests, not raw tool
 * arguments, model text, provider credentials, or a semantic-quality claim.
 */
export function scoreMissionObservation({ run, mission, identity = null }) {
  const evidence = run && typeof run === 'object' ? run : {};
  const missionEvidence = mission && typeof mission === 'object' ? mission : {};
  const calls = Array.isArray(evidence.calls) ? evidence.calls : [];
  const failedCalls = calls.filter((call) => !call || call.ok !== true);
  const refused = failedCalls.filter(isRefusedCall).length;
  const hasOperationalFailure = failedCalls.some((call) => !isRefusedCall(call));
  const missionState = safeText(missionEvidence.state);
  const missionError = safeText(missionEvidence.error);
  const explicitMissionRefusal = missionState === 'REFUSED'
    || missionEvidence.refused === true
    || Boolean(missionEvidence.refusal)
    || isExplicitRefusalText(missionEvidence.error);
  const explicitRunRefusal = evidence.state === 'REFUSED'
    || evidence.status === 'REFUSED'
    || evidence.refused === true
    || Boolean(evidence.refusal)
    || Boolean(evidence.provider_refusal)
    || isExplicitRefusalText(evidence.error);
  let outcomeClass = 'FAILED';
  if (hasOperationalFailure) outcomeClass = 'FAILED';
  else if (explicitMissionRefusal || explicitRunRefusal || refused > 0) outcomeClass = 'REFUSED';
  else if (missionState === 'COMPLETE' && evidence.ok === true && failedCalls.length === 0) outcomeClass = 'COMPLETE';

  return {
    run_id: safeText(evidence.run_id),
    mission: { state: missionState, error: missionError },
    source: 'real-mission',
    outcome: {
      class: outcomeClass,
      calls: {
        total: calls.length,
        ok: calls.length - failedCalls.length,
        failed: failedCalls.length,
        refused,
      },
    },
    requested_model_id: safeText(evidence.requested_model_id),
    executing_model_id: safeText(evidence.model_id),
    provider: safeText(evidence.provider),
    execution: safeText(evidence.execution),
    model_result: safeText(evidence.model_result),
    run_evidence_sha256: sha256Json(evidence),
    code_sha256: safeText(evidence.code_sha256),
    identity: normalizeIdentity(identity),
    scorer: { id: SCORER_ID, config_sha256: SCORER_CONFIG_SHA256 },
    semantic_correctness: 'NOT_EVALUATED',
    eligibility_effect: 'NONE',
  };
}

/**
 * Create an append-only longitudinal store. Writer refusal is returned by
 * append(), leaving read()/verify() available to observers in other processes.
 */
export function createLongitudinalStore({
  file,
  identity = null,
  processId = process.pid,
  isProcessAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } },
  writeSync = fs.writeSync,
  fsyncSync = fs.fsyncSync,
}) {
  if (typeof file !== 'string' || !file) throw new Error('LONGITUDINAL_FILE_REQUIRED');
  const lock = file + '.writer.lock';
  const queueKey = path.resolve(file);
  const state = { closed: false, writer: null };

  const claimPrefix = path.basename(lock) + '.claim-';
  const claimWait = new Int32Array(new SharedArrayBuffer(4));

  function readLock(target = lock) {
    try {
      const raw = fs.readFileSync(target, 'utf8');
      try {
        const value = JSON.parse(raw);
        return { exists: true, raw, value: value && typeof value === 'object' ? value : {} };
      } catch {
        return { exists: true, raw, value: {} };
      }
    } catch (error) {
      if (error?.code === 'ENOENT') return { exists: false, raw: null, value: null };
      throw error;
    }
  }

  function snapshotMatches(writer, snapshot) {
    if (!writer || !snapshot.exists || snapshot.value.pid !== writer.pid) return false;
    return writer.owner === null || snapshot.value.owner === writer.owner;
  }

  function writerMatches(writer) {
    return snapshotMatches(writer, readLock());
  }

  function detachWriter() {
    const writer = state.writer;
    if (!writer) return;
    writer.stores.delete(state);
    state.writer = null;
    if (writer.stores.size === 0 && SHARED_WRITERS.get(lock) === writer) SHARED_WRITERS.delete(lock);
  }

  function bindWriter(pid, owner) {
    const shared = SHARED_WRITERS.get(lock);
    if (shared && shared.pid === pid && shared.owner === owner) {
      shared.stores.add(state);
      state.writer = shared;
      return shared;
    }
    const writer = { pid, owner, stores: new Set([state]) };
    SHARED_WRITERS.set(lock, writer);
    state.writer = writer;
    return writer;
  }

  // Every transition advertises a unique atomic claim. New owners wait for all
  // other live claims to settle, so a contender cannot return success while an
  // earlier claimant is still restoring or replacing the canonical lock.
  function beginClaim() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const claim = path.join(path.dirname(file), claimPrefix + processId + '-' + crypto.randomUUID());
    const fd = fs.openSync(claim, 'wx');
    try {
      fs.writeSync(fd, JSON.stringify({ pid: processId }), null, 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    return claim;
  }

  function endClaim(claim) {
    try { fs.unlinkSync(claim); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  }

  function settleClaims(ownClaim, writer) {
    const deadline = Date.now() + 10000;
    const ownName = path.basename(ownClaim);
    while (true) {
      let waiting = false;
      for (const name of fs.readdirSync(path.dirname(file))) {
        if (!name.startsWith(claimPrefix) || name === ownName) continue;
        const claim = path.join(path.dirname(file), name);
        const snapshot = readLock(claim);
        if (!snapshot.exists) continue;
        const pid = snapshot.value.pid;
        let alive = null;
        if (Number.isInteger(pid) && pid > 0) {
          try { alive = isProcessAlive(pid); } catch { alive = null; }
        }
        if (alive === false) {
          // A dead claimant's unique marker is safe to remove; this never
          // deletes or changes the canonical writer lock.
          try { fs.unlinkSync(claim); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
          continue;
        }
        if (alive === true) waiting = true;
        else return false;
      }
      if (!waiting) return writerMatches(writer);
      if (Date.now() >= deadline) return false;
      Atomics.wait(claimWait, 0, 0, 5);
    }
  }

  // Rename is the atomic ownership transition. The current lock path is never
  // unlinked after a comparison: only this call's unique tombstone can be
  // discarded, and only if it still contains the exact compared bytes.
  function takeLock() {
    const tomb = lock + '.tomb-' + processId + '-' + crypto.randomUUID();
    try {
      fs.renameSync(lock, tomb);
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
    return { tomb, snapshot: readLock(tomb) };
  }

  function restoreTaken(taken) {
    if (!taken) return;
    try {
      // Hard-link restoration cannot overwrite a lock another claimant has
      // already created. If restoration loses that race, retain the tombstone
      // as evidence instead of deleting a newer owner's lock.
      fs.linkSync(taken.tomb, lock);
      fs.unlinkSync(taken.tomb);
    } catch (error) {
      if (error?.code === 'EEXIST') return;
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  function discardTaken(taken) {
    try { fs.unlinkSync(taken.tomb); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  }

  function releaseWriterLock(writer) {
    const current = readLock();
    if (!snapshotMatches(writer, current)) return;
    const taken = takeLock();
    if (!taken) return;
    if (taken.snapshot.raw === current.raw && snapshotMatches(writer, taken.snapshot)) discardTaken(taken);
    else restoreTaken(taken);
  }

  function acquireWriter() {
    if (state.closed) return 'LONGITUDINAL_STORE_CLOSED';
    if (state.writer) {
      if (writerMatches(state.writer)) return null;
      // The lock changed underneath this store. Forget only our reference;
      // close() must never remove the replacement owner's lock.
      detachWriter();
    }

    const shared = SHARED_WRITERS.get(lock);
    if (shared && shared.pid === processId && writerMatches(shared)) {
      shared.stores.add(state);
      state.writer = shared;
      return null;
    }

    const claim = beginClaim();
    try {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const current = readLock();
        if (current.exists) {
          const pid = current.value.pid;
          if (pid === processId) {
            bindWriter(pid, typeof current.value.owner === 'string' ? current.value.owner : null);
            return null;
          }
          let alive = null;
          if (Number.isInteger(pid) && pid > 0) {
            try { alive = isProcessAlive(pid); } catch { alive = null; }
          }
          // Only an explicit false proves the old owner stale. A malformed lock,
          // an unknown PID state, or a live process all fail closed.
          if (alive !== false) return 'LONGITUDINAL_STORE_WRITER_ACTIVE';
          const taken = takeLock();
          if (!taken) continue;
          if (taken.snapshot.raw === current.raw) discardTaken(taken);
          else restoreTaken(taken);
          continue;
        }

        try {
          const owner = crypto.randomUUID();
          const fd = fs.openSync(lock, 'wx');
          try {
            fs.writeSync(fd, JSON.stringify({ pid: processId, owner }), null, 'utf8');
            fs.fsyncSync(fd);
          } finally {
            fs.closeSync(fd);
          }
          const writer = bindWriter(processId, owner);
          if (settleClaims(claim, writer)) return null;
          releaseWriterLock(writer);
          detachWriter();
          return 'LONGITUDINAL_STORE_WRITER_ACTIVE';
        } catch (error) {
          if (error?.code !== 'EEXIST') throw error;
        }
      }
      return 'LONGITUDINAL_STORE_WRITER_ACTIVE';
    } finally {
      endClaim(claim);
    }
  }

  function read() {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
    const lines = text.split(/\r?\n/);
    if (lines.at(-1) === '') lines.pop();
    return lines.map((line, index) => {
      try {
        return JSON.parse(line);
      } catch {
        const error = new Error('LONGITUDINAL_MALFORMED_JSON at record ' + index);
        error.code = 'LONGITUDINAL_MALFORMED_JSON';
        error.index = index;
        throw error;
      }
    });
  }

  function verify() {
    let records;
    try {
      records = read();
    } catch (error) {
      return {
        ok: false,
        error: error?.code || 'LONGITUDINAL_STORE_READ_FAILED',
        index: Number.isInteger(error?.index) ? error.index : 0,
      };
    }
    let previous = null;
    for (let index = 0; index < records.length; index += 1) {
      const record = records[index];
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        return { ok: false, error: 'LONGITUDINAL_RECORD_INVALID', index };
      }
      if (record.schema !== LONGITUDINAL_SCHEMA) {
        return { ok: false, error: 'LONGITUDINAL_SCHEMA_INVALID', index };
      }
      const expectedPrevious = previous ? previous.observation_id : null;
      if ((record.previous_observation_id ?? null) !== expectedPrevious) {
        return { ok: false, error: 'LONGITUDINAL_PREVIOUS_LINK_MISMATCH', index };
      }
      if (record.observation_id !== observationId(record)) {
        return { ok: false, error: 'LONGITUDINAL_OBSERVATION_ID_MISMATCH', index };
      }
      previous = record;
    }
    return { ok: true, count: records.length };
  }

  function durableAppend(observation) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const bytes = Buffer.from(JSON.stringify(observation) + '\n', 'utf8');
    const fd = fs.openSync(file, 'a');
    try {
      let offset = 0;
      while (offset < bytes.length) {
        const written = writeSync(fd, bytes, offset, bytes.length - offset, null);
        if (!Number.isInteger(written) || written <= 0 || written > bytes.length - offset) {
          const error = new Error('LONGITUDINAL_SHORT_WRITE');
          error.code = 'LONGITUDINAL_SHORT_WRITE';
          throw error;
        }
        offset += written;
      }
      // Only a completely accepted JSONL record may be fsynced and returned.
      fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  }

  async function resolveIdentity(input) {
    try {
      const bound = typeof identity === 'function' ? await identity(input) : identity;
      return normalizeIdentity(bound);
    } catch (error) {
      return normalizeIdentity({ state: 'REFUSED', reason: safeText(error?.message || error, 'LONGITUDINAL_IDENTITY_REFUSED') });
    }
  }

  async function appendOwned(input) {
    if (state.closed) return { ok: false, error: 'LONGITUDINAL_STORE_CLOSED' };
    const writerError = acquireWriter();
    if (writerError) return { ok: false, error: writerError };

    const verdict = verify();
    if (!verdict.ok) return { ok: false, error: 'LONGITUDINAL_CHAIN_INVALID' };
    const records = read();
    const run = input?.run;
    const mission = input?.mission;
    if (!run || typeof run !== 'object' || typeof run.run_id !== 'string' || !run.run_id) {
      return { ok: false, error: 'LONGITUDINAL_RUN_ID_REQUIRED' };
    }
    const evidenceSha256 = sha256Json(run);
    const existing = records.find((record) => record.run_id === run.run_id);
    if (existing) {
      if (existing.run_evidence_sha256 !== evidenceSha256) return { ok: false, error: 'LONGITUDINAL_RUN_CONFLICT' };
      return { ok: true, observation: existing, duplicate: true };
    }

    const boundIdentity = await resolveIdentity({
      run,
      mission,
      model: input.model,
      requestedModel: input.requestedModel,
      provider: input.provider,
    });
    // The binder may be asynchronous. Prove ownership, then reload and
    // re-verify the CURRENT history. No await occurs after this snapshot:
    // replay/conflict derivation and the chain head must come from these bytes.
    if (!writerMatches(state.writer)) {
      detachWriter();
      return { ok: false, error: 'LONGITUDINAL_STORE_WRITER_ACTIVE' };
    }
    const currentVerdict = verify();
    if (!currentVerdict.ok) return { ok: false, error: 'LONGITUDINAL_CHAIN_INVALID' };
    const currentRecords = read();
    const currentExisting = currentRecords.find((record) => record.run_id === run.run_id);
    if (currentExisting) {
      if (currentExisting.run_evidence_sha256 !== evidenceSha256) return { ok: false, error: 'LONGITUDINAL_RUN_CONFLICT' };
      return { ok: true, observation: currentExisting, duplicate: true };
    }
    const scored = scoreMissionObservation({ run, mission, identity: boundIdentity });
    const observation = {
      schema: LONGITUDINAL_SCHEMA,
      previous_observation_id: currentRecords.length ? currentRecords[currentRecords.length - 1].observation_id : null,
      at: new Date().toISOString(),
      ...scored,
    };
    observation.observation_id = observationId(observation);
    durableAppend(observation);
    return { ok: true, observation, duplicate: false };
  }

  function append(input) {
    const previous = APPEND_QUEUES.get(queueKey) || Promise.resolve();
    const operation = previous.then(async () => {
      try {
        return await appendOwned(input || {});
      } catch (error) {
        return { ok: false, error: safeText(error?.code || error?.message || error, 'LONGITUDINAL_APPEND_FAILED') };
      }
    });
    APPEND_QUEUES.set(queueKey, operation.catch(() => {}));
    return operation;
  }

  function close() {
    if (state.closed) return;
    state.closed = true;
    const writer = state.writer;
    if (!writer) return;
    const stillOwned = writerMatches(writer);
    writer.stores.delete(state);
    state.writer = null;
    if (writer.stores.size === 0) {
      if (SHARED_WRITERS.get(lock) === writer) SHARED_WRITERS.delete(lock);
      if (stillOwned) {
        const claim = beginClaim();
        try {
          releaseWriterLock(writer);
        } finally {
          endClaim(claim);
        }
      }
    }
  }

  // Acquire eagerly so a production binding advertises a real writer, but keep
  // the store readable when another live PID owns it. append() retries acquisition
  // and returns the contract's explicit refusal.
  try { acquireWriter(); } catch { /* append() returns the named I/O failure */ }

  return { file, append, read, verify, close };
}

// Pure continuity reconstruction. The caller supplies bounded snapshots from
// existing task, receipt, project, and runtime owners. This module performs no
// I/O, model calls, retries, resumption, or permission changes.

export const MISSION_CONTINUITY_SCHEMA = 'cipher.mission-continuity/1';
export const MISSION_CONTINUITY_STATES = Object.freeze(['ACTIVE', 'INTERRUPTED', 'STALE', 'UNKNOWN']);

const SHA256 = /^[a-f0-9]{64}$/i;
const GIT_HEAD = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
const REQUIRED_IDENTITY_FIELDS = Object.freeze([
  'projectId',
  'rootPath',
  'gitHead',
  'branch',
  'toolchainFingerprint',
  'configFingerprint',
]);
const VERIFIED_STEP_CLAIMS = new Set(['COMPLETE', 'COMPLETED', 'VERIFIED', 'DONE']);
const UNCERTAIN_STEP_STATES = new Set(['RUNNING', 'STARTED', 'ATTEMPTED', 'FAILED', 'BLOCKED', 'CANCELLED']);
const STEP_STATES = new Set(['PLANNED', 'READY', ...UNCERTAIN_STEP_STATES, ...VERIFIED_STEP_CLAIMS]);
const DELEGATION_STATES = new Set([
  'QUEUED', 'PENDING', 'PENDING_RESOURCE_ADMISSION', 'DISPATCHING',
  'RUNNING', 'COMPLETE', 'FAILED', 'CANCELLED',
]);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isAbsolutePath(value) {
  return nonEmpty(value) && (/^(?:[a-z]:[\\/]|\\\\|\/)/i.test(value.trim()));
}

function normalizePath(value) {
  const raw = String(value || '').trim();
  if (/^(?:[a-z]:[\\/]|\\\\)/i.test(raw)) {
    const slashed = raw.replaceAll('/', '\\');
    const prefix = slashed.startsWith('\\\\') ? '\\\\' : '';
    let normalized = prefix + slashed.slice(prefix.length).replace(/\\+/g, '\\');
    if (!/^[a-z]:\\$/i.test(normalized)) normalized = normalized.replace(/\\+$/, '');
    return normalized.toLowerCase();
  }
  return raw === '/' ? raw : raw.replace(/\/+$/, '');
}

function validIdentity(identity) {
  if (!isRecord(identity)) return false;
  if (!nonEmpty(identity.projectId) || !isAbsolutePath(identity.rootPath)) return false;
  if (!GIT_HEAD.test(String(identity.gitHead || ''))) return false;
  if (!nonEmpty(identity.branch)) return false;
  return SHA256.test(String(identity.toolchainFingerprint || ''))
    && SHA256.test(String(identity.configFingerprint || ''));
}

function compareIdentity(expected, observed) {
  if (!validIdentity(expected) || !validIdentity(observed)) {
    return { valid: false, matches: false, missing: REQUIRED_IDENTITY_FIELDS.filter((field) =>
      !nonEmpty(expected?.[field]) || !nonEmpty(observed?.[field])), changed: [] };
  }
  const changed = REQUIRED_IDENTITY_FIELDS.filter((field) => {
    const normalize = field === 'rootPath'
      ? normalizePath
      : ['gitHead', 'toolchainFingerprint', 'configFingerprint'].includes(field)
        ? (value) => String(value).toLowerCase()
        : String;
    const left = normalize(expected[field]);
    const right = normalize(observed[field]);
    return left !== right;
  });
  return { valid: true, matches: changed.length === 0, missing: [], changed };
}

function receiptValidation(receipt, missionId, stepId, missionIdentity) {
  if (!isRecord(receipt)) return { ok: false, reason: 'RECEIPT_INVALID' };
  if (!nonEmpty(receipt.id) || receipt.missionId !== missionId || receipt.stepId !== stepId) {
    return { ok: false, reason: 'RECEIPT_BINDING_MISMATCH' };
  }
  if (receipt.status !== 'VERIFIED') return { ok: false, reason: 'RECEIPT_NOT_VERIFIED' };
  if (!nonEmpty(receipt.actorId) || !nonEmpty(receipt.verification?.verifierId)
      || receipt.actorId === receipt.verification.verifierId) {
    return { ok: false, reason: 'INDEPENDENT_VERIFIER_REQUIRED' };
  }

  const identity = compareIdentity(missionIdentity, receipt.projectIdentity);
  if (!identity.valid) return { ok: false, reason: 'RECEIPT_IDENTITY_INCOMPLETE' };
  if (!identity.matches) return { ok: false, reason: 'RECEIPT_IDENTITY_MISMATCH' };

  const evidence = receipt.evidence;
  const observation = receipt.observation;
  const verification = receipt.verification;
  if (!isRecord(evidence) || !isRecord(observation) || !isRecord(verification)) {
    return { ok: false, reason: 'RECEIPT_PROOF_INCOMPLETE' };
  }
  if (!nonEmpty(evidence.ref) || !SHA256.test(String(evidence.sha256 || ''))
      || !SHA256.test(String(evidence.observedSha256 || ''))) {
    return { ok: false, reason: 'EVIDENCE_REFERENCE_OR_HASH_MISSING' };
  }
  const evidenceHash = String(evidence.sha256).toLowerCase();
  if (evidenceHash !== String(evidence.observedSha256).toLowerCase()) {
    return { ok: false, reason: 'EVIDENCE_HASH_MISMATCH' };
  }
  if (observation.evidenceRef !== evidence.ref || !nonEmpty(observation.resultRef)) {
    return { ok: false, reason: 'OBSERVATION_BINDING_MISMATCH' };
  }
  if (verification.result !== 'PASS' || !nonEmpty(verification.verifierId)
      || verification.evidenceRef !== evidence.ref
      || String(verification.evidenceSha256 || '').toLowerCase() !== evidenceHash) {
    return { ok: false, reason: 'VERIFIER_BINDING_MISMATCH' };
  }
  return {
    ok: true,
    receipt: {
      id: receipt.id,
      stepId,
      evidenceRef: evidence.ref,
      evidenceSha256: evidenceHash,
      verifiedAt: nonEmpty(verification.verifiedAt) ? verification.verifiedAt : null,
    },
  };
}

function validObservation(execution, missionId, nowMs, maxAgeMs) {
  if (!isRecord(execution) || execution.missionId !== missionId
      || !['ACTIVE', 'ABSENT'].includes(execution.status)
      || !nonEmpty(execution.source) || !nonEmpty(execution.observationId)
      || !nonEmpty(execution.observedAt)
      || !validIdentity(execution.projectIdentity)
      || (execution.status === 'ACTIVE' && !nonEmpty(execution.runnerId))) return false;
  const observedAt = Date.parse(execution.observedAt);
  return Number.isFinite(observedAt) && observedAt <= nowMs + 5000 && nowMs - observedAt <= maxAgeMs;
}

/**
 * Classify one existing delegation record without treating persisted status
 * as proof of execution, completion, or permission to resume. The caller may
 * provide a fresh observation from the broker's in-process owner map; no
 * process enumeration or execution occurs here.
 */
export function inspectDelegationContinuity(task, runtime = null, {
  now = Date.now(),
  maxObservationAgeMs = 60_000,
} = {}) {
  const taskId = typeof task?.id === 'string' ? task.id.trim() : '';
  const status = typeof task?.status === 'string' ? task.status.trim().toUpperCase() : 'UNKNOWN';
  const nowMs = Number.isFinite(now) ? now : null;
  const observationWindowValid = Number.isFinite(maxObservationAgeMs) && maxObservationAgeMs >= 0;
  const reasonCodes = [];
  let classification = 'UNKNOWN';
  const fail = (reason) => {
    if (!reasonCodes.includes(reason)) reasonCodes.push(reason);
  };

  if (!/^child-[a-f0-9-]{36}$/i.test(taskId) || task?.schema !== 'cipher-delegation/1') {
    fail('TASK_RECORD_IDENTITY_INVALID');
  }
  if (!task || typeof task !== 'object' || Array.isArray(task)) fail('TASK_RECORD_INVALID');
  if (task?.recordIntegrity) fail('TASK_RECORD_INTEGRITY_FAILED');
  if (!DELEGATION_STATES.has(status)) fail('TASK_STATUS_UNKNOWN');

  const persistedPid = Number.isSafeInteger(task?.pid) && task.pid > 0 ? task.pid : null;
  const observedAt = Date.parse(runtime?.observedAt || '');
  const observationFresh = nowMs !== null && observationWindowValid
    && Number.isFinite(observedAt)
    && observedAt <= nowMs + 5000
    && nowMs - observedAt <= maxObservationAgeMs;
  const commonOwnerMatch = runtime?.source === 'DELEGATION_ACTIVE_HANDLE'
    && runtime?.status === 'ACTIVE'
    && runtime?.ownerTaskId === taskId
    && observationFresh;
  const childProcessOwnerMatched = commonOwnerMatch
    && runtime?.ownerKind === 'CHILD_PROCESS'
    && persistedPid !== null
    && runtime?.ownerPid === persistedPid
    && runtime?.processPid === persistedPid
    && runtime?.processAlive === true;
  const localResidentOwnerMatched = commonOwnerMatch
    && runtime?.ownerKind === 'LOCAL_RESIDENT'
    && (task?.pid === null || task?.pid === undefined)
    && runtime?.ownerPid === null
    && runtime?.processPid === null
    && runtime?.processAlive === false
    && runtime?.localOperationActive === true;
  // A seat run is the same in-process shape as a resident run: no pid, its own
  // controller. It is matched separately so the record says WHICH local
  // operation owns the task instead of reporting an unproven process owner.
  const localSeatOwnerMatched = commonOwnerMatch
    && runtime?.ownerKind === 'LOCAL_SEAT'
    && (task?.pid === null || task?.pid === undefined)
    && runtime?.ownerPid === null
    && runtime?.processPid === null
    && runtime?.processAlive === false
    && runtime?.localOperationActive === true;
  const liveOwnerMatched = childProcessOwnerMatched || localResidentOwnerMatched || localSeatOwnerMatched;

  if (reasonCodes.length === 0 && liveOwnerMatched
      && status !== 'DISPATCHING' && status !== 'RUNNING') {
    fail('PERSISTED_STATE_CONFLICTS_WITH_ACTIVE_OWNER');
  }

  if (reasonCodes.length === 0) {
    if (status === 'DISPATCHING' || status === 'RUNNING') {
      if (liveOwnerMatched) {
        classification = 'ACTIVE';
        reasonCodes.push(localResidentOwnerMatched
          ? 'CURRENT_TASK_BOUND_LOCAL_RESIDENT_HANDLE_MATCHED'
          : localSeatOwnerMatched
            ? 'CURRENT_TASK_BOUND_LOCAL_SEAT_HANDLE_MATCHED'
            : 'CURRENT_TASK_BOUND_PROCESS_HANDLE_MATCHED');
      } else {
        const localOwnerKind = runtime?.ownerKind === 'LOCAL_RESIDENT' || runtime?.ownerKind === 'LOCAL_SEAT'
          ? runtime.ownerKind
          : null;
        fail(localOwnerKind
          ? observationFresh ? `LIVE_${localOwnerKind}_OWNER_NOT_PROVEN` : `FRESH_${localOwnerKind}_OWNER_OBSERVATION_UNAVAILABLE`
          : observationFresh ? 'LIVE_PROCESS_OWNER_NOT_PROVEN' : 'FRESH_PROCESS_OWNER_OBSERVATION_UNAVAILABLE');
      }
    } else if (status === 'CANCELLED') {
      const cancelledAt = Date.parse(task.cancelled_at || '');
      if (nowMs !== null && Number.isFinite(cancelledAt) && cancelledAt <= nowMs + 5000) {
        classification = 'INTERRUPTED';
        reasonCodes.push('TASK_CANCELLED_NO_AUTOMATIC_RESUME');
      } else {
        fail('CANCELLATION_EVIDENCE_MISSING');
      }
    } else if (status === 'COMPLETE') {
      fail('CHILD_RESULT_NOT_INDEPENDENTLY_VERIFIED');
    } else if (status === 'FAILED') {
      fail('FAILED_TASK_REQUIRES_REVIEW');
    } else {
      fail('QUEUE_OWNER_NOT_PROVEN');
    }
  }

  // The current delegation schema does not bind every task to a complete,
  // fresh project/tool/config identity or per-step verifier receipts.
  if (taskId && task?.schema === 'cipher-delegation/1') fail('ENVIRONMENT_IDENTITY_NOT_RECORDED');
  return {
    schema: MISSION_CONTINUITY_SCHEMA,
    taskId: taskId || null,
    classification,
    liveOwnerMatched,
    environmentIdentity: 'UNKNOWN',
    safeToResume: false,
    action: 'NONE_INSPECTION_ONLY',
    reasonCodes,
  };
}

function baseResult(missionId) {
  return {
    schema: MISSION_CONTINUITY_SCHEMA,
    proofBoundary: 'STRUCTURAL_BINDING_ONLY; evidence bytes and verifier provenance must be qualified by the caller',
    missionId: nonEmpty(missionId) ? missionId : null,
    classification: 'UNKNOWN',
    reasonCodes: [],
    verifiedCompletedStepIds: [],
    verifiedReceipts: [],
    pendingPlannedStepIds: [],
    blockedStepIds: [],
    identity: { matches: null, changedFields: [], missingFields: [] },
    recovery: { automaticResumeAllowed: false, automaticAction: 'NONE' },
  };
}

/**
 * Reconstruct one mission from caller-supplied evidence.
 *
 * `mission` describes the persisted plan/checkpoint, `current` is a fresh
 * read-only observation of the project/runtime, and `receipts` are the
 * already-persisted execution/verifier records. A serialized status claim by
 * itself never proves a step completed. The return value is advisory only.
 */
export function inspectMissionContinuity({ mission, current, receipts, now = Date.now(), maxObservationAgeMs = 60_000 } = {}) {
  const result = baseResult(mission?.id);
  const fail = (reason) => {
    result.classification = 'UNKNOWN';
    if (!result.reasonCodes.includes(reason)) result.reasonCodes.push(reason);
    return result;
  };

  if (!isRecord(mission) || !nonEmpty(mission.id) || !['RUNNING', 'COMPLETED'].includes(mission.status)) {
    return fail('MISSION_RECORD_INVALID');
  }
  if (!Array.isArray(mission.plan) || mission.plan.length === 0) return fail('MISSION_PLAN_MISSING');
  const stepIds = mission.plan.map((step) => isRecord(step) ? step.id : null);
  if (stepIds.some((id) => !nonEmpty(id)) || new Set(stepIds).size !== stepIds.length) {
    return fail('MISSION_PLAN_INVALID');
  }
  if (mission.plan.some((step) => step.status !== undefined && !STEP_STATES.has(step.status))) {
    return fail('MISSION_STEP_STATUS_INVALID');
  }
  if (!validIdentity(mission.projectIdentity)) return fail('MISSION_IDENTITY_INCOMPLETE');
  if (!isRecord(current) || !validIdentity(current.projectIdentity)) return fail('CURRENT_IDENTITY_UNAVAILABLE');

  const environmentIdentity = compareIdentity(mission.projectIdentity, current.projectIdentity);
  result.identity = {
    matches: environmentIdentity.matches,
    changedFields: environmentIdentity.changed,
    missingFields: environmentIdentity.missing,
  };

  const suppliedReceipts = Array.isArray(receipts) ? receipts : null;
  if (!suppliedReceipts) return fail('RECEIPTS_UNAVAILABLE');
  const receiptsByStep = new Map(stepIds.map((id) => [id, []]));
  let unknownReceipt = false;
  for (const receipt of suppliedReceipts) {
    if (!isRecord(receipt) || receipt.missionId !== mission.id) {
      unknownReceipt = true;
      continue;
    }
    if (!receiptsByStep.has(receipt.stepId)) {
      unknownReceipt = true;
      continue;
    }
    receiptsByStep.get(receipt.stepId).push(receipt);
  }

  const invalidProofReasons = [];
  const verifiedByStep = new Map();
  const blocked = new Set();
  for (const step of mission.plan) {
    const stepReceipts = receiptsByStep.get(step.id);
    if (stepReceipts.length > 1) {
      blocked.add(step.id);
      invalidProofReasons.push('DUPLICATE_STEP_RECEIPTS');
      continue;
    }
    if (stepReceipts.length === 1) {
      const checked = receiptValidation(stepReceipts[0], mission.id, step.id, mission.projectIdentity);
      if (checked.ok && !UNCERTAIN_STEP_STATES.has(step.status)) verifiedByStep.set(step.id, checked.receipt);
      else if (checked.ok) {
        blocked.add(step.id);
        invalidProofReasons.push('STEP_STATUS_CONFLICTS_WITH_VERIFIED_RECEIPT');
      }
      else {
        blocked.add(step.id);
        invalidProofReasons.push(checked.reason);
      }
    } else if (VERIFIED_STEP_CLAIMS.has(step.status)) {
      blocked.add(step.id);
      invalidProofReasons.push('VERIFIED_STEP_MISSING_RECEIPT');
    } else if (UNCERTAIN_STEP_STATES.has(step.status)) {
      blocked.add(step.id);
      invalidProofReasons.push('STEP_OUTCOME_UNKNOWN');
    }
  }

  if (unknownReceipt) invalidProofReasons.push('UNBOUND_RECEIPT_PRESENT');
  result.verifiedCompletedStepIds = stepIds.filter((id) => verifiedByStep.has(id));
  result.verifiedReceipts = result.verifiedCompletedStepIds.map((id) => verifiedByStep.get(id));
  result.blockedStepIds = stepIds.filter((id) => blocked.has(id));
  result.pendingPlannedStepIds = stepIds.filter((id) => !verifiedByStep.has(id) && !blocked.has(id));

  if (!environmentIdentity.matches) {
    result.classification = 'STALE';
    result.reasonCodes.push('ENVIRONMENT_IDENTITY_CHANGED');
    result.reasonCodes.push(...invalidProofReasons);
    return result;
  }
  const executionIdentity = isRecord(current.execution)
    ? compareIdentity(mission.projectIdentity, current.execution.projectIdentity)
    : { valid: false, matches: false, missing: [], changed: [] };
  if (executionIdentity.valid && !executionIdentity.matches) {
    result.classification = 'STALE';
    result.identity.changedFields = [...new Set([...result.identity.changedFields, ...executionIdentity.changed])];
    result.reasonCodes.push('EXECUTION_IDENTITY_CHANGED');
    return result;
  }
  if (invalidProofReasons.length) {
    result.reasonCodes.push(...new Set(invalidProofReasons));
    return result;
  }
  if (mission.status === 'COMPLETED') {
    if (result.verifiedCompletedStepIds.length !== stepIds.length) return fail('TERMINAL_COMPLETION_UNVERIFIED');
    result.classification = null;
    result.terminal = 'COMPLETED';
    result.reasonCodes.push('ALL_PLAN_STEPS_VERIFIED');
    return result;
  }
  if (!isRecord(mission.checkpoint) || !nonEmpty(mission.checkpoint.id)
      || !nonEmpty(mission.checkpoint.createdAt)) return fail('MISSION_CHECKPOINT_MISSING');
  const checkpointIdentity = compareIdentity(mission.projectIdentity, mission.checkpoint.projectIdentity);
  if (!checkpointIdentity.valid) return fail('CHECKPOINT_IDENTITY_INCOMPLETE');
  if (!checkpointIdentity.matches) {
    result.classification = 'STALE';
    result.identity.changedFields = [...new Set([...result.identity.changedFields, ...checkpointIdentity.changed])];
    result.reasonCodes.push('CHECKPOINT_IDENTITY_CHANGED');
    return result;
  }
  const checkpointTime = Date.parse(mission.checkpoint.createdAt);
  if (!Number.isFinite(checkpointTime) || checkpointTime > Number(now) + 5000) return fail('CHECKPOINT_TIME_INVALID');
  if (!Array.isArray(mission.checkpoint.completedStepIds)
      || new Set(mission.checkpoint.completedStepIds).size !== mission.checkpoint.completedStepIds.length
      || mission.checkpoint.completedStepIds.some((id) => !stepIds.includes(id))) return fail('CHECKPOINT_PROGRESS_UNAVAILABLE');
  const verified = new Set(result.verifiedCompletedStepIds);
  if (mission.checkpoint.completedStepIds.some((id) => !verified.has(id))) {
    return fail('CHECKPOINT_COMPLETION_UNVERIFIED');
  }
  if (!validObservation(current.execution, mission.id, Number(now), Number(maxObservationAgeMs))) {
    return fail('FRESH_EXECUTION_OBSERVATION_UNAVAILABLE');
  }
  if (current.execution.status === 'ACTIVE') {
    result.classification = 'ACTIVE';
    result.reasonCodes.push('LIVE_EXECUTION_OBSERVED');
    return result;
  }
  if (result.blockedStepIds.length) return fail('STEP_OUTCOME_UNKNOWN');
  if (!result.pendingPlannedStepIds.length) return fail('RUNNING_MISSION_HAS_NO_PENDING_STEP');

  result.classification = 'INTERRUPTED';
  result.reasonCodes.push('RUNNING_MISSION_WITHOUT_LIVE_EXECUTION');
  return result;
}

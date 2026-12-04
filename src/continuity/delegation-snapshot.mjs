import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { inspectDelegationContinuity } from './mission-inspector.mjs';

const TASK_FILE = /^child-[a-f0-9-]{36}\.json$/i;
const TASK_STATUS = new Set([
  'QUEUED', 'PENDING', 'PENDING_RESOURCE_ADMISSION', 'DISPATCHING',
  'RUNNING', 'COMPLETE', 'FAILED', 'CANCELLED',
]);
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const DEFAULT_MAX_FILE_BYTES = 1024 * 1024;
const HARD_MAX_FILE_BYTES = 2 * 1024 * 1024;

function boundedInteger(value, fallback, maximum) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? Math.min(number, maximum) : fallback;
}

/**
 * Project only the execution-owner facts needed by the continuity classifier.
 * Local Resident work is represented as an in-process operation, never as a
 * process/PID. The controller and child handle remain private to the broker.
 */
export function projectDelegationRuntimeOwner(taskId, owner, observedAt) {
  if (typeof taskId !== 'string' || !taskId.trim()
      || !owner || typeof owner !== 'object' || Array.isArray(owner)) return null;

  // A seat run is the same shape of owner as a resident run: an in-process
  // local operation with a controller and no pid. MEASURED 2026-12-04: a
  // 'local-seat' handle fell through to the child-process projection, so a
  // live seat turn was reported as an unproven process owner.
  if (owner.kind === 'local-resident' || owner.kind === 'local-seat') {
    let localOperationActive = false;
    try {
      localOperationActive = owner.controller?.signal?.aborted === false;
    } catch {
      localOperationActive = false;
    }
    return {
      source: 'DELEGATION_ACTIVE_HANDLE',
      status: 'ACTIVE',
      ownerTaskId: taskId,
      ownerKind: owner.kind === 'local-seat' ? 'LOCAL_SEAT' : 'LOCAL_RESIDENT',
      ownerPid: null,
      processPid: null,
      processAlive: false,
      localOperationActive,
      observedAt,
    };
  }

  const child = owner.child;
  const ownerPid = Number.isSafeInteger(owner.pid) && owner.pid > 0 ? owner.pid : null;
  const processPid = Number.isSafeInteger(child?.pid) && child.pid > 0 ? child.pid : null;
  return {
    source: 'DELEGATION_ACTIVE_HANDLE',
    status: 'ACTIVE',
    ownerTaskId: taskId,
    ownerKind: 'CHILD_PROCESS',
    ownerPid,
    processPid,
    processAlive: Boolean(child && child.exitCode === null && child.signalCode === null),
    observedAt,
  };
}

function safeCode(value) {
  return typeof value === 'string' && /^[A-Z0-9_:-]{1,120}$/.test(value) ? value : 'UNKNOWN';
}

function summarizeTask(task, fileId, sourceBytes, runtime, now) {
  if (!task || typeof task !== 'object' || Array.isArray(task)
      || task.id !== fileId || task.schema !== 'cipher-delegation/1') {
    return { ok: false, issue: 'TASK_IDENTITY_OR_SCHEMA_MISMATCH' };
  }

  const status = TASK_STATUS.has(task.status) ? task.status : 'UNKNOWN';
  return {
    ok: true,
    task: {
      id: fileId,
      schema: task.schema,
      persistedStatus: status,
      dispatchStatus: safeCode(task.dispatch_status),
      createdAt: typeof task.created_at === 'string' ? task.created_at.slice(0, 40) : null,
      updatedAt: typeof task.updated_at === 'string' ? task.updated_at.slice(0, 40) : null,
      resultPresent: task.result !== null && task.result !== undefined,
      verificationRecordPresent: task.verification !== null && task.verification !== undefined,
      projectIdentityRecordPresent: Boolean(task.project_git_identity && typeof task.project_git_identity === 'object'),
      sourceSha256: crypto.createHash('sha256').update(sourceBytes).digest('hex'),
      continuity: inspectDelegationContinuity(task, runtime, { now }),
    },
  };
}

/**
 * Read persisted delegation summaries without calling broker.list/status/summary.
 * Those APIs may reconcile task state. This function performs no writes,
 * process inspection, network access, model calls, retries, or resumption.
 *
 * The returned persisted status is deliberately not an execution receipt.
 */
export function readDelegationSnapshot({
  directory,
  limit = DEFAULT_LIMIT,
  maxFileBytes = DEFAULT_MAX_FILE_BYTES,
  runtimeOwners = {},
  now = Date.now(),
} = {}) {
  const safeLimit = boundedInteger(limit, DEFAULT_LIMIT, MAX_LIMIT);
  const safeMaxBytes = boundedInteger(maxFileBytes, DEFAULT_MAX_FILE_BYTES, HARD_MAX_FILE_BYTES);
  if (typeof directory !== 'string' || !directory.trim() || !path.isAbsolute(directory)) {
    return {
      ok: false,
      status: 'UNKNOWN',
      reason: 'DELEGATION_STORE_PATH_UNAVAILABLE',
      tasks: [],
      invalidCount: 0,
    };
  }
  const root = path.resolve(directory);
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (error) {
    return {
      ok: false,
      status: 'UNKNOWN',
      reason: error?.code === 'ENOENT' ? 'DELEGATION_STORE_MISSING' : 'DELEGATION_STORE_UNREADABLE',
      tasks: [],
      invalidCount: 0,
    };
  }

  const matchingEntries = entries.filter((entry) => entry.isFile() && TASK_FILE.test(entry.name));
  const files = matchingEntries
    .map((entry) => entry.name)
    .sort()
    .slice(0, safeLimit);
  const tasks = [];
  let invalidCount = 0;

  for (const name of files) {
    const file = path.join(root, name);
    const id = name.slice(0, -'.json'.length);
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size > safeMaxBytes) {
        invalidCount += 1;
        continue;
      }
      const bytes = fs.readFileSync(file);
      if (bytes.byteLength > safeMaxBytes) {
        invalidCount += 1;
        continue;
      }
      const parsed = JSON.parse(bytes.toString('utf8'));
      const runtime = runtimeOwners && typeof runtimeOwners === 'object' && !Array.isArray(runtimeOwners)
        ? runtimeOwners[id] || null
        : null;
      const result = summarizeTask(parsed, id, bytes, runtime, now);
      if (!result.ok) {
        invalidCount += 1;
        continue;
      }
      tasks.push(result.task);
    } catch {
      invalidCount += 1;
    }
  }

  const truncated = matchingEntries.length > files.length;
  const unknownStatus = tasks.some((task) => task.persistedStatus === 'UNKNOWN');
  const unknown = invalidCount > 0 || truncated || unknownStatus;
  return {
    ok: true,
    status: unknown ? 'UNKNOWN' : 'OBSERVED',
    reason: invalidCount
      ? 'ONE_OR_MORE_TASK_RECORDS_INVALID'
      : truncated ? 'TASK_SNAPSHOT_TRUNCATED'
        : unknownStatus ? 'ONE_OR_MORE_TASK_STATUSES_UNKNOWN' : null,
    tasks,
    invalidCount,
    truncated,
  };
}

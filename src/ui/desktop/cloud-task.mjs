export const CLOUD_TERMINAL_STATUSES = new Set(['COMPLETE', 'FAILED', 'CANCELLED']);

export function cloudTaskId(created) {
  return created?.result?.task?.id ?? created?.task?.id ?? created?.result?.id ?? created?.id ?? null;
}

export function isCloudTerminalStatus(status) {
  return CLOUD_TERMINAL_STATUSES.has(String(status || '').toUpperCase());
}

export function cloudTaskReply(task) {
  const result = task?.result;
  if (result && typeof result === 'object' && 'text' in result) return String(result.text ?? '');
  if (result !== null && result !== undefined) return String(result);
  return 'no reply field in the response';
}

export function cloudTaskClass(task) {
  const status = String(task?.status || '').toUpperCase();
  if (status === 'COMPLETE') return 'ok';
  if (status === 'FAILED') return 'bad';
  return 'warn';
}

// A bounded wait. An unbounded await is a measurement defect, not patience:
// the caller's deadline is explicit and the timeout never fabricates a result.
export async function waitForCloudTask({
  id,
  read,
  timeoutMs = 240000,
  pollMs = 1500,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onTimeout = null,
} = {}) {
  if (!id) {
    const error = new Error('DELEGATION_TASK_ID_REQUIRED');
    error.code = 'DELEGATION_TASK_ID_REQUIRED';
    throw error;
  }
  if (typeof read !== 'function') {
    const error = new TypeError('DELEGATION_TASK_READER_REQUIRED');
    error.code = 'DELEGATION_TASK_READER_REQUIRED';
    throw error;
  }
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read(id);
    const task = value?.task || value;
    if (isCloudTerminalStatus(task?.status)) return task;
    if (Date.now() >= deadline) {
      if (typeof onTimeout === 'function') await onTimeout(id);
      const error = new Error('CLOUD_MISSION_TIMEOUT');
      error.code = 'CLOUD_MISSION_TIMEOUT';
      throw error;
    }
    await sleep(pollMs);
  }
}

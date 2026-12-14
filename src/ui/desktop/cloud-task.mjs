// THE CLOUD TASK ENVELOPE. A cloud mission may answer with a queued task, and
// the surface must read the id and the reply from either shape the seam has
// ever returned, and must keep reading until the task is really terminal.

export function cloudTaskId(envelope) {
  if (!envelope || typeof envelope !== 'object') return null;
  const nested = envelope.result && envelope.result.task && envelope.result.task.id;
  if (nested) return String(nested);
  const legacy = envelope.task && envelope.task.id;
  return legacy ? String(legacy) : null;
}

export function cloudTaskReply(envelope) {
  if (!envelope || typeof envelope !== 'object') return 'no reply field in the response';
  const result = envelope.result;
  if (result && typeof result === 'object' && typeof result.text === 'string') return result.text;
  if (typeof result === 'string') return result;
  if (typeof envelope.text === 'string') return envelope.text;
  return 'no reply field in the response';
}

export function isCloudTerminalStatus(status) {
  return status === 'COMPLETE' || status === 'FAILED' || status === 'CANCELLED';
}

export function cloudTaskClass(task) {
  const status = task && task.status;
  if (status === 'COMPLETE') return 'ok';
  if (status === 'FAILED') return 'bad';
  if (status === 'CANCELLED') return 'warn';
  return 'pending';
}

export async function waitForCloudTask({
  id,
  pollMs = 1000,
  timeoutMs = 0,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  read,
  onTimeout = null,
  maxPolls = 600,
} = {}) {
  if (typeof read !== 'function') throw new Error('CLOUD_TASK_READ_REQUIRED');
  const started = Date.now();
  let polls = 0;
  for (;;) {
    const task = await read(id);
    if (task && isCloudTerminalStatus(task.status)) return task;
    polls += 1;
    // A BOUNDED WAIT NEVER FABRICATES A COMPLETION. When the deadline or the
    // poll budget runs out, the cancel hook runs first and the wait fails with
    // its own code - it does not hand back a task that is still running.
    const expired = (timeoutMs > 0 && Date.now() - started >= timeoutMs) || polls >= maxPolls;
    if (expired) {
      if (typeof onTimeout === 'function') await onTimeout(id);
      const error = new Error('CLOUD_MISSION_TIMEOUT');
      error.code = 'CLOUD_MISSION_TIMEOUT';
      throw error;
    }
    await sleep(pollMs);
  }
}

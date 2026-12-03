import path from 'node:path';

function fail(code, message) {
  const error = new Error(message || code);
  error.code = code;
  throw error;
}

export function assertScratchPath(scratch) {
  const normalized = path.resolve(String(scratch || '')).replaceAll('\\', '/').toLowerCase();
  if (!normalized.startsWith('e:/cipherscratch/plan-mode-live-')) {
    fail('LIVE_SCRATCH_REQUIRED', 'live verification requires a fresh E:/CipherScratch/plan-mode-live-* directory');
  }
  return true;
}

export function assertLeaseGrant(lease, expectedId) {
  const valid = lease && lease.granted === true
    && lease.project === 'pc-manager'
    && lease.resource_class === 'MODEL'
    && typeof lease.lease_id === 'string'
    && lease.lease_id.length > 0
    && lease.lease_id === expectedId;
  if (!valid) fail('MODEL_LEASE_REQUIRED', 'a matching granted pc-manager MODEL lease is required before engine load');
  return true;
}

export function isTransientFetchError(error) {
  if (!(error instanceof TypeError)) return false;
  const code = String(error?.cause?.code || error?.cause?.errno || '').toUpperCase();
  return ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT'].includes(code);
}

export function shouldReleaseLease(cleanup) {
  return cleanup?.daemon_stopped === true
    && cleanup?.daemon_port_closed === true
    && cleanup?.engine_port_closed === true;
}

export function assertLocalPlan(plan) {
  const allowed = new Set(['fs_write', 'fs_read', 'fs_list', 'fs_hash']);
  const steps = plan?.steps || [];
  const valid = steps.length === 2
    && steps[0].id === 'S1'
    && steps[1].id === 'S2'
    && steps[0].depends_on.length === 0
    && steps[1].depends_on.length === 1
    && steps[1].depends_on[0] === 'S1'
    && steps.every((step) => step.tools.some((tool) => tool.name === 'fs_write')
      && step.tools.every((tool) => allowed.has(tool.name)));
  if (!valid) fail('PLAN_NOT_LOCAL', 'the live proof requires S1 then S2 with local file-writing tools only');
  return true;
}

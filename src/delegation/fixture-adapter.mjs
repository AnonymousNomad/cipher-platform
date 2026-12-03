import { spawn, spawnSync } from 'node:child_process';

// Test-only local specialist. It proves broker/process lifecycle without a
// provider, model load, network request, or production route substitution.
export const FIXTURE_ADAPTER_ID = 'local-fixture';
export const FIXTURE_SPECIALIST = 'cipher-code';
export const FIXTURE_MODEL = 'local/fixture-specialist';

export function isFixtureSpecialist(id) {
  return process.env.CIPHER_DELEGATION_FIXTURE === '1'
    && String(id || '').toLowerCase() === FIXTURE_SPECIALIST;
}

export function modelFor(id) {
  return isFixtureSpecialist(id) ? FIXTURE_MODEL : null;
}

export function routeAvailability(model) {
  return model === FIXTURE_MODEL
    ? { state: 'PUBLISHED', known: true }
    : { state: 'UNPUBLISHED', known: true, reason: 'LOCAL_FIXTURE_ROUTE_UNMAPPED' };
}

export function routeState(specialist) {
  const model = modelFor(specialist);
  return {
    specialist,
    kind: FIXTURE_ADAPTER_ID,
    model,
    tier: 'fixture',
    // THIS LANE STANDS IN FOR A REAL ONE. The fixture answers to the claw's
    // cipher-code id, so the row must name the lane it replaces; otherwise
    // a reader would think the ladder tier disappeared.
    substitutes: model ? 'cipher-claw:cipher-code' : null,
    // THE PLATFORM TIER IS SEPARATE FROM THE LANE'S OWN LABEL. The local
    // fixture lane is a LOCAL route, and the seam needs to know that when
    // it resolves a counterpart for a cloud mission.
    platform_tier: 'local',
    execution: 'local',
    state: model ? 'PUBLISHED' : 'UNMAPPED',
    known: true,
    available: Boolean(model),
    implementation: Boolean(model),
    implementation_reason: null,
    provider: null,
    inference: 'LOCAL_FIXTURE_NO_EGRESS',
    egress: 'NONE',
    independent_session: true,
    resume_existing_session: false,
    reason: model ? 'LOCAL_FIXTURE_ROUTE' : 'LOCAL_FIXTURE_DISABLED',
  };
}

export function status() {
  return {
    available: process.env.CIPHER_DELEGATION_FIXTURE === '1',
    kind: FIXTURE_ADAPTER_ID,
    independent_session: true,
    resume_existing_session: false,
    model: FIXTURE_MODEL,
    reason: process.env.CIPHER_DELEGATION_FIXTURE === '1' ? 'LOCAL_FIXTURE_ROUTE' : 'LOCAL_FIXTURE_DISABLED',
  };
}

const PROGRAM = String.raw`
const fs = require('node:fs');
const path = require('node:path');
const [workspace, file, text] = process.argv.slice(2);
const emit = (event) => console.log(JSON.stringify(event));
try {
  fs.writeFileSync(path.join(workspace, file), text);
  emit({ type: 'ack', session_id: 'local-fixture-' + process.pid });
  emit({ type: 'text', text: 'fixture wrote ' + file });
  emit({ type: 'usage', tokens: { prompt_tokens: 0, completion_tokens: 0 }, cost: 0 });
  const timer = setTimeout(() => {
    emit({ type: 'done', exit_code: 0 });
    process.exit(0);
  }, 30000);
  process.on('SIGTERM', () => { clearTimeout(timer); process.exit(143); });
} catch (error) {
  emit({ type: 'error', error: error.code || 'LOCAL_FIXTURE_FAILED', detail: String(error.message || error) });
  process.exit(1);
}
`;

export function spawnTask({ task, onEvent }) {
  const args = [
    '-e', PROGRAM,
    task.workspace,
    `${String(task.id || 'fixture').toLowerCase().replace(/[^a-z0-9-]/g, '-')}.txt`,
    'probe',
  ];
  const child = spawn(process.execPath, args, {
    cwd: task.workspace,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buffered = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    buffered += chunk.toString('utf8');
    let index;
    while ((index = buffered.indexOf('\n')) >= 0) {
      const line = buffered.slice(0, index).trim();
      buffered = buffered.slice(index + 1);
      if (!line) continue;
      try { onEvent?.(JSON.parse(line)); } catch { /* non-JSON fixture output is not an event */ }
    }
  });
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString('utf8')).slice(-2000); });
  child.on('error', (error) => onEvent?.({ type: 'error', error: 'SPAWN_FAILED', detail: String(error?.message || error) }));
  child.on('exit', (code, signal) => onEvent?.({ type: 'done', exit_code: code, signal: signal || null, stderr }));
  return { child, pid: child.pid, model: FIXTURE_MODEL, kind: FIXTURE_ADAPTER_ID };
}

export function cancel(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: 'INVALID_PID' };
  try {
    spawnSync('taskkill.exe', ['/PID', String(n), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 15000 });
    return { ok: true, pid: n };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}

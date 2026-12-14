import { deviceState } from '../caps/device-state.mjs';
import { hardware, devEnvironment } from './env.mjs';
import { detectProject, status as gitStatus } from './git.mjs';
import { processes, ports, engine } from './runtime.mjs';
import { authorityState } from './runtime.mjs';
import { loadIdentity } from '../../identity.mjs';

// workstation_snapshot — the fixed-shape object the Awareness Contract defines.
// Every section carries { availability: "AVAILABLE"|"UNAVAILABLE"|"UNKNOWN",
// error? } so a missing probe is REPORTED, not omitted and not faked.
//
//   { machine, development_environment, projects, runtime, governance }
//
// Reads only. Awareness is the input to reasoning; it is never a permission.

const AVAIL = (ok, error = null) => ({ availability: ok ? 'AVAILABLE' : 'UNKNOWN', error });

export async function snapshot({ fresh = false, projects = null } = {}) {
  const [hw, dev, proc, port, eng, auth] = await Promise.all([
    hardware({ fresh }),
    devEnvironment({ fresh }),
    processes(),
    ports(),
    engine(),
    Promise.resolve(authorityState()),
  ]);

  // ---- MACHINE --------------------------------------------------------
  const d = deviceState({ fresh });
  const machine = {
    availability: 'AVAILABLE',
    os: d.platform,
    release: d.release,
    platform: d.platform,
    hostname: d.host,
    uptime_s: d.uptime_s,
    cpu: d.cpu,
    mem: d.mem,
    loadavg: d.loadavg,
    disks: d.disks,
    gpu: hw.gpu,
    network: hw.network,
  };

  // ---- DEVELOPMENT ENVIRONMENT ---------------------------------------
  const development_environment = {
    availability: 'AVAILABLE',
    tools: dev,
  };

  // ---- PROJECTS -------------------------------------------------------
  const projectList = [];
  const roots = Array.isArray(projects) ? projects : [];
  for (const dir of roots) {
    const det = detectProject({ dir });
    const g = await gitStatus({ repo: dir });
    projectList.push({
      path: det.dir || dir,
      build_system: det.primary,
      systems: det.systems,
      repo: g.ok
        ? { ok: true, head: g.head, branch: g.branch, dirty: g.dirty, changes: g.changes, remote: g.remote }
        : { ok: false, error: g.error },
    });
  }
  const projectsSection = {
    availability: roots.length ? 'AVAILABLE' : 'UNAVAILABLE',
    error: roots.length ? null : 'NO_PROJECT_ROOTS_PROVIDED',
    roots,
    projects: projectList,
  };

  // ---- PROCESS / RUNTIME ---------------------------------------------
  const runtime = {
    availability: proc.availability === 'AVAILABLE' ? 'AVAILABLE' : 'UNKNOWN',
    processes: proc.availability === 'UNAVAILABLE' ? proc : { availability: proc.availability, count: proc.count, top: proc.top },
    ports: port.availability === 'UNAVAILABLE' ? port : { availability: port.availability, count: port.count, ports: port.ports },
    covert_engine: eng,
  };

  // ---- GOVERNANCE -----------------------------------------------------
  let identity = null;
  try {
    identity = loadIdentity();
  } catch {
    identity = null;
  }
  const governance = {
    availability: 'AVAILABLE',
    cipher_identity: identity ? { id: identity.id || null, name: identity.name || null } : null,
    current_mission: null,
    granted_capabilities: auth.granted_capabilities,
    denied_capabilities: auth.denied_capabilities,
    pending_authority_requests: auth.pending_authority_requests,
    admission_state: null,
    credential_refs: [],
  };

  return {
    ts: new Date().toISOString(),
    machine,
    development_environment,
    projects: projectsSection,
    runtime,
    governance,
  };
}

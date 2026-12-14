// THE OWN-COMPUTER CONTRACT, BOUND TO THE REAL WORKSTATION BUS.
//
// A context source is not a display. It is a declared scope, a grant and a
// route to ONE capability of the product's own tool bus. The model receives
// what the bus returned, and the payload names the capability and the
// arguments it came from, so a reader can always answer: what did the model
// see, and where did it come from.
//
// THE PRODUCT BUS IS NOT REIMPLEMENTED HERE. Every read below goes through
// bus.invoke(), so the assignment gate, the Authority gate and the receipt
// ledger all still apply. A projection that bypassed the bus would be a
// second, ungated door into the machine.

import { ContextContract } from './context.mjs';

export const OWN_COMPUTER_SCHEMA = 'cipher-harness-own-computer/1';

// THE MINIMUM SOURCE SET of the design brief, section 2.3, declared once.
// A source whose capability the product does not expose is declared anyway
// and projects an explicit unavailable state. It never projects a plausible
// substitute, and it never disappears from the declaration.
export const OWN_COMPUTER_SOURCE_PLAN = [
  { id: 'workspace', kind: 'workspace', bus_capability: 'fs_read', read_class: 'read', unavailable_reason: null },
  { id: 'git', kind: 'git', bus_capability: 'git_status', read_class: 'read', unavailable_reason: null },
  { id: 'process', kind: 'process', bus_capability: 'process_inspect', read_class: 'read', unavailable_reason: null },
  { id: 'resource', kind: 'resource', bus_capability: 'device_state', read_class: 'read', unavailable_reason: null },
  { id: 'terminal', kind: 'terminal', bus_capability: null, read_class: 'read', unavailable_reason: 'NO_BUS_CAPABILITY_FOR_TERMINAL_HISTORY' },
  { id: 'session', kind: 'session', bus_capability: null, read_class: 'read', unavailable_reason: null },
];

// The bus returns an ENVELOPE: { ok, name, result } on success and
// { ok:false, error } on failure, with no result key on failure. A gated
// failure also carries the gate's own verdict beside `error`; this unwrap
// deliberately keeps only the outcome and gateRefusal() below keeps the
// verdict. Unwrapping here keeps every fetcher honest about a refusal instead
// of treating a missing result as an empty one.
export function unwrapBusResult(envelope) {
  if (!envelope || typeof envelope !== 'object') return { ok: false, error: 'NO_ENVELOPE' };
  if (envelope.ok !== true) return { ok: false, error: envelope.error || 'CAPABILITY_FAILED' };
  const result = envelope.result !== undefined ? envelope.result : envelope;
  if (result && typeof result === 'object' && result.ok === false) return { ok: false, error: result.error || 'CAPABILITY_FAILED' };
  return { ok: true, result };
}

// A REFUSAL IS NOT ONLY A CODE. The real bus returns the gate's own verdict
// beside `error`: an assignment-gate denial carries the whole decision (actor,
// project, live owner, assignment status, tier, reason and detail) and an
// Authority refusal carries the class, the reason and what the capability
// needs.
//
// MEASURED 2026-12-03: a real-bus projection of E:\pc-manager refused the
// workspace source with PROJECT_NOT_ASSIGNED and nothing else, because only
// `error` survived the unwrap. The bus already knew the whole answer - actor
// 'unassigned', live owner 'minimax', detail 'owned by minimax' - so the
// difference between "this process declared no actor" and "another worker owns
// this project" was invisible to the reader and had to be recovered by reading
// the gate source and the live ledger.
//
// Only a real gate refusal is reported: a capability that answers and then
// reports its own failure is not a refusal, and a key the bus did not send
// stays null. Nothing here is invented.
export function gateRefusal(envelope) {
  if (!envelope || typeof envelope !== 'object') return null;
  if (envelope.ok === true) return null;
  const a = envelope.assignment && typeof envelope.assignment === 'object' ? envelope.assignment : null;
  const u = envelope.authority && typeof envelope.authority === 'object' ? envelope.authority : null;
  const assignmentDenied = Boolean(a) && a.decision === 'DENIED';
  const authorityRefused = String(envelope.error || '') === 'AUTHORITY_REQUIRED';
  if (!assignmentDenied && !authorityRefused) return null;
  return {
    refused_by: assignmentDenied ? 'assignment' : 'authority',
    assignment: a ? {
      actor: a.actor ?? null,
      project: a.project ?? null,
      live_owner: a.live_owner ?? null,
      assignment_status: a.assignment_status ?? null,
      tier: a.tier ?? null,
      decision: a.decision ?? null,
      reason: a.reason ?? null,
      detail: a.detail ?? null,
    } : null,
    authority: u ? {
      class: u.class ?? null,
      via: u.via ?? null,
      reason: u.reason ?? null,
      need: u.need ?? null,
    } : null,
  };
}

// THE SCOPE OF EACH SOURCE. Only the workspace source answers a filesystem
// path: the other sources are information about the machine, not paths, and
// a path that is not in the workspace scope must be refused.
function scopeFor(source, { root, paths }) {
  if (source.kind === 'workspace') return { root, paths };
  if (source.kind === 'git') return { repo: root, refs: ['HEAD'] };
  if (source.kind === 'process') return { filter: 'top_by_working_set', limit: 25 };
  if (source.kind === 'resource') return { selectors: ['cpu', 'ram', 'gpu', 'vram', 'disk'] };
  if (source.kind === 'terminal') return { selector: 'active_terminal' };
  return { selector: 'conversation' };
}

// THE DIFF IS BOUNDED. MEASURED 2026-12-05: src/workstation/v0/git.mjs diff() runs
// `git -C repo diff` with a 20 s timeout and NO byte cap, and returns the whole stdout.
// The kernel projects this contract on EVERY step of a mission, so an unbounded diff is a
// per-step cost in memory and in anything that records the projection. The cap is on
// characters, and a truncated diff reports the original length and the cap - a silent cut
// would be a projection that lied about what the bus returned.
export const OWN_COMPUTER_DIFF_CAP = 8000;

function boundDiff(result) {
  if (!result || typeof result !== 'object') return result;
  const text = typeof result.diff === 'string' ? result.diff : null;
  if (text === null) return result;
  const over = text.length > OWN_COMPUTER_DIFF_CAP;
  return {
    ...result,
    diff: over ? text.slice(0, OWN_COMPUTER_DIFF_CAP) : text,
    truncated: over,
    chars: text.length,
    cap: OWN_COMPUTER_DIFF_CAP,
  };
}

export function buildOwnComputerContract({ scope = {}, grant = null, now = () => new Date().toISOString() } = {}) {
  const root = scope.root ? String(scope.root) : null;
  const paths = Array.isArray(scope.paths) ? scope.paths.map((p) => String(p)) : [];
  const contract = new ContextContract();
  for (const source of OWN_COMPUTER_SOURCE_PLAN) {
    contract.declare({
      id: source.id,
      kind: source.kind,
      scope: scopeFor(source, { root, paths }),
      read_class: source.read_class,
      write_class: null,
      grant: grant ? { approved_by: grant.approved_by, at: grant.at || now(), mission: grant.mission || null } : null,
    });
  }
  return contract;
}

export function buildOwnComputerFetchers({ bus, roots = [], repo = null, namedFiles = [], session = null, now = () => new Date().toISOString() } = {}) {
  if (!bus || typeof bus.invoke !== 'function') throw new Error('OWN_COMPUTER_BUS_REQUIRED');
  const readRoots = Array.isArray(roots) && roots.length ? roots : (repo ? [repo] : []);
  const call = async (capability, args) => {
    const envelope = await bus.invoke(capability, args);
    return { ...unwrapBusResult(envelope), gate: gateRefusal(envelope) };
  };
  const entry = (capability, args, calls, extra = {}) => ({
    capability,
    args,
    observed_at: now(),
    calls,
    result: null,
    error: null,
    // The gate's own verdict for the first refused call, or null when the bus
    // refused nothing. A code without its reason is not an honest projection.
    refusal: calls.find((c) => c.gate)?.gate ?? null,
    ...extra,
  });
  return {
    // THE WORKSPACE PROJECTION. The declared subtree, the file list and the
    // content of the named files. A targeted read answers ONE file.
    workspace: async (source, { target } = {}) => {
      const calls = [];
      if (target) {
        const args = { roots: readRoots, path: String(target), maxBytes: 200000 };
        const r = await call('fs_read', args);
        calls.push({ capability: 'fs_read', args, ok: r.ok, error: r.error || null, gate: r.gate });
        return entry('fs_read', args, calls, { result: r.ok ? r.result : null, error: r.ok ? null : r.error });
      }
      const listArgs = { roots: readRoots, path: source.scope.root };
      const listing = await call('fs_read', listArgs);
      calls.push({ capability: 'fs_read', args: listArgs, ok: listing.ok, error: listing.error || null, gate: listing.gate });
      const files = [];
      for (const file of namedFiles) {
        const args = { roots: readRoots, path: String(file), maxBytes: 200000 };
        const r = await call('fs_read', args);
        calls.push({ capability: 'fs_read', args, ok: r.ok, error: r.error || null, gate: r.gate });
        files.push({ path: String(file), ok: r.ok, sha256: r.ok ? r.result.sha256 : null, bytes: r.ok ? r.result.bytes : null, error: r.error || null });
      }
      return entry('fs_read', listArgs, calls, {
        result: { root: source.scope.root, listing: listing.ok ? listing.result : null, files },
        error: listing.ok ? null : listing.error,
      });
    },
    // THE GIT PROJECTION. Branch, HEAD oid, change count and the diff.
    git: async () => {
      const calls = [];
      const statusArgs = { repo };
      const status = await call('git_status', statusArgs);
      calls.push({ capability: 'git_status', args: statusArgs, ok: status.ok, error: status.error || null, gate: status.gate });
      const diffArgs = { repo };
      const diff = await call('git_diff', diffArgs);
      calls.push({ capability: 'git_diff', args: diffArgs, ok: diff.ok, error: diff.error || null, gate: diff.gate });
      return entry('git_status', statusArgs, calls, {
        result: { status: status.ok ? status.result : null, diff: diff.ok ? boundDiff(diff.result) : null },
        error: status.ok ? null : status.error,
      });
    },
    // THE PROCESS PROJECTION. The filtered process list with pid, parent,
    // command line and resource use, exactly as the bus reports it.
    process: async () => {
      const calls = [];
      const args = {};
      const r = await call('process_inspect', args);
      calls.push({ capability: 'process_inspect', args, ok: r.ok, error: r.error || null, gate: r.gate });
      return entry('process_inspect', args, calls, { result: r.ok ? r.result : null, error: r.ok ? null : r.error });
    },
    // THE RESOURCE PROJECTION. CPU, RAM, GPU and VRAM from the product's
    // own hardware endpoint, with the sampling time.
    resource: async () => {
      const calls = [];
      const deviceArgs = {};
      const device = await call('device_state', deviceArgs);
      calls.push({ capability: 'device_state', args: deviceArgs, ok: device.ok, error: device.error || null, gate: device.gate });
      const hardwareArgs = {};
      const hardware = await call('workstation_hardware', hardwareArgs);
      calls.push({ capability: 'workstation_hardware', args: hardwareArgs, ok: hardware.ok, error: hardware.error || null, gate: hardware.gate });
      return entry('device_state', deviceArgs, calls, {
        result: { device: device.ok ? device.result : null, hardware: hardware.ok ? hardware.result : null },
        error: device.ok ? null : device.error,
      });
    },
    // THE TERMINAL PROJECTION. The product exposes no capability for the
    // active terminal's command history or current screen, so the source is
    // declared and reports that fact instead of projecting something else.
    terminal: async () => entry(null, {}, [], {
      unavailable_reason: 'NO_BUS_CAPABILITY_FOR_TERMINAL_HISTORY',
    }),
    // THE SESSION PROJECTION. The conversation, the plan of record and the
    // prior receipts, supplied by the caller.
    session: async (source) => {
      const payload = typeof session === 'function' ? await session(source) : (session || {});
      return entry('session_provider', { source: source.id }, [], { result: payload, provider: 'in_process' });
    },
  };
}

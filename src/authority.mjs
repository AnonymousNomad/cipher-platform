import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { appendJsonl, readJsonl, readJson } from './store.mjs';
import { writeJsonAtomic } from './store.mjs';

// Authority — the one place that answers "is Cipher allowed to do this?".
//
// Two laws (CIPHER-ARCHITECTURE §12):
//   1. Memory != authorization. Storing a memory never grants permission to act.
//   2. Destructive/organizing actions need stronger authority than plain reads.
//
// Capabilities already carry a class (0 = read, 1 = action) in the workstation
// registry. Authority maps class -> policy, records every decision as an audit
// event (state/evidence/authority.jsonl), and persists standing grants so Cipher
// has a memory of what the operator has allowed.

const FILE = () => homePath('state', 'authority.json');
const LEDGER = () => homePath('state', 'evidence', 'authority.jsonl');

// Policy by capability class. 0 = read (free), 1 = action (requires a grant),
// 2 = destructive (requires explicit, non-standing grant each time).
export const POLICY = {
  0: { name: 'read', require: 'none' },
  1: { name: 'action', require: 'grant' },
  2: { name: 'destructive', require: 'explicit' },
};

// Actions that are destructive by nature, regardless of registry class.
export const DESTRUCTIVE = new Set(['adb_reboot', 'adb_uninstall']);

function load() {
  const s = readJson(FILE(), null);
  return s && typeof s === 'object' ? s : { grants: [], schema: 1 };
}

function save(state) {
  writeJsonAtomic(FILE(), state);
  return state;
}

function logDecision(decision) {
  appendJsonl(LEDGER(), { id: crypto.randomUUID(), ts: new Date().toISOString(), ...decision });
  return decision;
}

// Public audit recorder for gate dimensions that live outside this module
// (e.g. the project-assignment prefilter) so every decision lands in the ONE
// authority ledger.
export function recordDecision(decision) {
  return logDecision(decision);
}

// Classify a capability name into a policy level.
export function classify(name, registryClass = null) {
  if (DESTRUCTIVE.has(name)) return 2;
  if (registryClass != null) return registryClass;
  return 1;
}

// A standing grant is an operator decision that a named capability may run
// without asking again (until revoked). Explicit approval is per-call.
export function grant(name, { scope = 'standing', by = 'operator', note = null } = {}) {
  const state = load();
  if (!state.grants.some((g) => g.name === name && g.scope === scope)) {
    state.grants.push({ name, scope, by, note, granted_at: new Date().toISOString() });
    save(state);
  }
  logDecision({ kind: 'grant', name, scope, by, decision: 'allowed' });
  return { ok: true, name, scope };
}

export function revoke(name, scope = null) {
  const state = load();
  const before = state.grants.length;
  state.grants = state.grants.filter((g) => !(g.name === name && (scope == null || g.scope === scope)));
  save(state);
  logDecision({ kind: 'revoke', name, scope, removed: before - state.grants.length });
  return { ok: true, name, removed: before - state.grants.length };
}

export function grants() {
  return load().grants;
}

// Decide whether a capability may run. `approval` is the caller's per-call
// authorization: true = operator approved this call, 'standing' = rely on a
// stored grant. Returns a decision object and logs it.
export function decide(name, { registryClass = null, approval = null, actor = 'operator' } = {}) {
  const level = classify(name, registryClass);
  const policy = POLICY[level];
  let allowed = false;
  let reason = policy.require;

  if (policy.require === 'none') {
    allowed = true;
    reason = 'read';
  } else if (approval === true) {
    allowed = true;
    reason = 'explicit_approval';
  } else if (policy.require === 'grant' && load().grants.some((g) => g.name === name)) {
    allowed = true;
    reason = 'standing_grant';
  } else if (approval === 'standing' && policy.require === 'grant' && load().grants.some((g) => g.name === name)) {
    allowed = true;
    reason = 'standing_grant';
  }

  const decision = { kind: 'decide', name, level, policy: policy.name, allowed, reason, actor };
  logDecision(decision);
  return allowed
    ? { ok: true, allowed: true, level, reason }
    : { ok: false, allowed: false, level, reason, error: 'AUTHORITY_REQUIRED', need: policy.require };
}

export function recentDecisions(limit = 200) {
  return readJsonl(LEDGER(), limit);
}

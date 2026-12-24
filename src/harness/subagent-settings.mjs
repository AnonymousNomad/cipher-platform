// SUBAGENT SETTINGS - what the operator may set about background agents, durably.
//
// The subagent service (src/harness/subagents.mjs) is durable and role-driven;
// this module is the operator's control surface over it. Read at CALL time,
// never captured at import.
//
//   enabled         may a subagent be spawned at all (default true)
//   concurrency     how many run at once (1..16, default 2)
//   allowed_roles   which roles may be spawned at all (default all three)
//   max_runtime_ms  a task that runs longer is cancelled (default 30 min; 0 = no limit)
//
// A spawn still has to NAME its role: there is no default role, because a task
// that runs under a role nobody chose is a task nobody asked for.
//
// Precedence, highest first: an explicit option (tests and callers), then an
// explicit environment variable, then the durable setting, then the default.
// A prompt can never change any of this: only an operator route writes the file.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';
import { SUBAGENT_ROLE_TABLE } from './subagents.mjs';

export const SUBAGENT_SETTINGS_SCHEMA = 'cipher-subagent-settings/1';
export const SUBAGENT_STATE_SCHEMA = 'cipher-subagent-state/1';
export const SUBAGENT_ROLES = Object.freeze(Object.keys(SUBAGENT_ROLE_TABLE));
export const DEFAULT_CONCURRENCY = 2;
export const MIN_CONCURRENCY = 1;
export const MAX_CONCURRENCY = 16;
export const DEFAULT_MAX_RUNTIME_MS = 1800000;
export const MAX_MAX_RUNTIME_MS = 86400000;

export const SUBAGENT_NOTICE = 'A subagent runs the resident model with the tools its role allows, and it must name its role. explore and verifier are read-only; worker may take class-1 actions, and every one of those still asks for approval.';

const FILE = () => homePath('state', 'subagents-settings.json');

function bool(value, fallback) {
  if (value === true || value === false) return value;
  if (typeof value === 'string') {
    const t = value.trim().toLowerCase();
    if (t === 'on' || t === 'true' || t === 'yes' || t === '1') return true;
    if (t === 'off' || t === 'false' || t === 'no' || t === '0') return false;
  }
  return fallback;
}

function int(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const wanted = Array.isArray(src.allowed_roles)
    ? src.allowed_roles.map((r) => String(r).trim().toLowerCase())
    : null;
  // An explicit list is honoured exactly, including an empty one (nothing may
  // be spawned); an absent or non-list value means every role.
  const allowed = wanted ? SUBAGENT_ROLES.filter((role) => wanted.includes(role)) : [...SUBAGENT_ROLES];
  return {
    schema: SUBAGENT_SETTINGS_SCHEMA,
    enabled: bool(src.enabled, true),
    concurrency: int(src.concurrency, DEFAULT_CONCURRENCY, MIN_CONCURRENCY, MAX_CONCURRENCY),
    allowed_roles: allowed,
    max_runtime_ms: int(src.max_runtime_ms, DEFAULT_MAX_RUNTIME_MS, 0, MAX_MAX_RUNTIME_MS),
  };
}

export function readSettings({ file = null } = {}) {
  try {
    return normalizeSettings(JSON.parse(fs.readFileSync(file || FILE(), 'utf8')));
  } catch {
    // No file, or a file that cannot be parsed: the defaults, never a guess.
    return normalizeSettings(null);
  }
}

// A write that fails leaves the previous file; the value returned is what the
// next read will actually see, so a failed write can never be reported as a
// setting that took effect.
export function writeSettings(patch = {}, { file = null } = {}) {
  const target = file || FILE();
  const current = readSettings({ file: target });
  const next = normalizeSettings({ ...current, ...(patch && typeof patch === 'object' ? patch : {}) });
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify({ ...next, at: new Date().toISOString() }, null, 2), 'utf8');
  } catch { /* the read below reports the truth either way */ }
  return readSettings({ file: target });
}

export function resolveSubagents({ env = process.env, file = null, options = {} } = {}) {
  const settings = readSettings({ file });
  const optConcurrency = options.concurrency === undefined ? NaN : Number(options.concurrency);
  const envConcurrency = env && env.CIPHER_SUBAGENT_CONCURRENCY !== undefined ? Number(env.CIPHER_SUBAGENT_CONCURRENCY) : NaN;
  let concurrency = settings.concurrency;
  let source = 'settings';
  if (Number.isFinite(optConcurrency)) {
    concurrency = int(optConcurrency, concurrency, MIN_CONCURRENCY, MAX_CONCURRENCY);
    source = 'option';
  } else if (Number.isFinite(envConcurrency) && envConcurrency > 0) {
    concurrency = int(envConcurrency, concurrency, MIN_CONCURRENCY, MAX_CONCURRENCY);
    source = 'env';
  }
  const enabled = options.enabled === undefined ? settings.enabled : bool(options.enabled, settings.enabled);
  return {
    schema: 'cipher-subagent-resolved/1',
    enabled,
    concurrency,
    allowed_roles: settings.allowed_roles,
    max_runtime_ms: settings.max_runtime_ms,
    source,
    settings,
  };
}

// What a route and the terminal client show. No path and no task text.
export function subagentState({ env = process.env, file = null } = {}) {
  const r = resolveSubagents({ env, file });
  return {
    schema: SUBAGENT_STATE_SCHEMA,
    enabled: r.enabled,
    concurrency: r.concurrency,
    allowed_roles: r.allowed_roles,
    max_runtime_ms: r.max_runtime_ms,
    source: r.source,
    roles: Object.fromEntries(SUBAGENT_ROLES.map((role) => [role, {
      classes: SUBAGENT_ROLE_TABLE[role].classes,
      note: SUBAGENT_ROLE_TABLE[role].note,
    }])),
    limits: { min_concurrency: MIN_CONCURRENCY, max_concurrency: MAX_CONCURRENCY, max_max_runtime_ms: MAX_MAX_RUNTIME_MS },
    notice: SUBAGENT_NOTICE,
  };
}

import {
  read as covertRead,
  configuredFacade as defaultFacade,
  configuredUi as defaultUi,
  resetSession as defaultReset,
} from './workbench-client.mjs';

const HEALTH_STATES = new Set(['STARTING', 'HEALTHY', 'DEGRADED', 'UNHEALTHY', 'STOPPED', 'UNKNOWN']);
const LSP_STATES = new Set(['available', 'starting', 'running', 'stopped', 'error', 'not_found']);
const AUTH_ERRORS = new Set(['FORBIDDEN', 'UNAUTHORIZED', 'SESSION_EXPIRED']);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, maximum) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, maximum)
  : null;

function safeError(error, fallback = 'READ_FAILED') {
  const code = typeof error?.code === 'string' ? error.code : fallback;
  return /^[A-Z][A-Z0-9_]{0,119}$/.test(code) ? code : fallback;
}

function invalid(code) {
  return Object.assign(new Error(code), { code });
}

function base(facade, ui) {
  return {
    schema: 'cipher.covert.status/1', at: null, available: false, state: 'UNAVAILABLE', reason: null,
    facade, ui,
    health: { observed: false, state: null, error: null },
    workspace: { observed: false, entry_count: null, error: null },
    git: { observed: false, git_repo: null, branch: null, oid: null, change_count: null, error: null },
    lsp: { observed: false, servers: [], error: null },
    authority: { session_established: false, read_only: true, mutation: 'DISABLED' },
  };
}

function healthProjection(value) {
  if (!record(value) || !HEALTH_STATES.has(value.state)) throw invalid('INVALID_HEALTH');
  return { observed: true, state: value.state, error: null };
}

function workspaceProjection(value) {
  if (!record(value) || !Array.isArray(value.entries) || value.entries.length > 200
    || value.entries.some((entry) => !record(entry) || typeof entry.name !== 'string'
      || !['file', 'directory'].includes(entry.kind))) throw invalid('INVALID_WORKSPACE');
  return { observed: true, entry_count: value.entries.length, error: null };
}

function gitProjection(value) {
  if (!record(value) || typeof value.git_repo !== 'boolean'
    || !(value.branch === null || typeof value.branch === 'string')
    || !(value.oid === null || (typeof value.oid === 'string' && /^[a-f0-9]{40}$/.test(value.oid)))
    || !Array.isArray(value.changes)) throw invalid('INVALID_GIT');
  return {
    observed: true,
    git_repo: value.git_repo,
    branch: text(value.branch, 128),
    oid: value.oid,
    change_count: value.changes.length,
    error: null,
  };
}

function lspProjection(value) {
  if (!record(value) || !Array.isArray(value.servers)
    || value.servers.some((entry) => !record(entry) || typeof entry.languageId !== 'string'
      || !entry.languageId || !LSP_STATES.has(entry.status))) throw invalid('INVALID_LSP');
  return {
    observed: true,
    servers: value.servers.slice(0, 8).map((entry) => ({
      language_id: text(entry.languageId, 64), status: entry.status,
    })),
    error: null,
  };
}

const ROUTES = [
  ['health', '/api/health', healthProjection],
  ['workspace', '/api/workspace', workspaceProjection],
  ['git', '/api/git/status', gitProjection],
  ['lsp', '/api/lsp/status', lspProjection],
];

export function createCovertStatusService({
  read = covertRead,
  configuredFacade = defaultFacade,
  configuredUi = defaultUi,
  resetSession = defaultReset,
  now = Date.now,
  ttlMs = 2_000,
} = {}) {
  if (typeof read !== 'function' || typeof configuredFacade !== 'function'
    || typeof configuredUi !== 'function' || typeof resetSession !== 'function') {
    throw new TypeError('Covert status dependencies are invalid.');
  }
  const ttl = Math.min(Math.max(Number.isFinite(ttlMs) ? Math.trunc(ttlMs) : 2_000, 0), 2_000);
  let cached = null;
  let expiresAt = 0;
  let inFlight = null;

  async function refresh() {
    let facade;
    let ui;
    try {
      facade = configuredFacade();
      ui = configuredUi();
    } catch (error) {
      const result = base(null, null);
      result.at = new Date(now()).toISOString();
      result.reason = safeError(error, 'COVERT_CONFIG_INVALID');
      return result;
    }
    const result = base(facade, ui);
    const observations = await Promise.all(ROUTES.map(async ([key, route, project]) => {
      try {
        const value = project(await read(route));
        return { key, value, authentication: false };
      } catch (error) {
        const authentication = AUTH_ERRORS.has(error?.code);
        return {
          key,
          value: { ...result[key], observed: false, error: safeError(error, 'READ_FAILED') },
          authentication,
        };
      }
    }));
    for (const { key, value } of observations) result[key] = value;
    result.at = new Date(now()).toISOString();
    result.authority.session_established = observations.some(({ value }) => value.observed);
    const authenticationRefused = observations.some(({ authentication }) => authentication);
    if (authenticationRefused) resetSession();
    const allObserved = observations.every(({ value }) => value.observed);
    if (authenticationRefused) {
      result.available = false;
      result.reason = 'COVERT_AUTHENTICATION_REFUSED';
    } else if (!result.health.observed) {
      result.available = false;
      result.reason = result.health.error || 'COVERT_UNREACHABLE';
    } else if (result.health.state === 'UNHEALTHY') {
      result.available = false;
      result.reason = 'COVERT_HEALTH_UNHEALTHY';
    } else {
      result.available = true;
      if (allObserved && result.health.state === 'HEALTHY') {
        result.state = 'AVAILABLE';
        result.reason = null;
      } else {
        result.state = 'DEGRADED';
        result.reason = 'COVERT_SUBSYSTEM_DEGRADED';
      }
    }
    if (!result.available) result.state = 'UNAVAILABLE';
    result.reason = text(result.reason, 240);
    return result;
  }

  return Object.freeze({
    getStatus() {
      if (cached && now() < expiresAt) return Promise.resolve(cached);
      if (inFlight) return inFlight;
      inFlight = refresh().then((value) => {
        cached = value;
        expiresAt = now() + ttl;
        return value;
      }).finally(() => { inFlight = null; });
      return inFlight;
    },
  });
}

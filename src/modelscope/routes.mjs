// THE MODELSCOPE ROUTE TABLE AND HANDLERS.
//
// Three operator-authenticated routes (GET search, GET model, POST install).
// The table lives here so the daemon dispatch in src/server.mjs stays a thin
// registration, exactly like the cloud and local route tables. The installer
// records models UNCERTIFIED and never serves anything.

import { requireOperator } from '../http-access.mjs';
import { createModelScopeClient } from './client.mjs';
import { evaluateCompatibility, groupQuants, rankCandidates, RESIDENT_CEILING_BYTES } from './compatibility.mjs';
import { installModel, listInstalledModels } from './install.mjs';

export const MODELSCOPE_ROUTE_SCHEMA = 'cipher-modelscope-routes/1';

export const MODELSCOPE_ROUTES = [
  {
    id: 'modelscope-search',
    path: '/api/modelscope/search',
    method: 'GET',
    auth: 'OPERATOR',
    description: 'Search public ModelScope GGUF repositories with one-line compatibility verdicts and a recommendation.',
  },
  {
    id: 'modelscope-model',
    path: '/api/modelscope/model',
    method: 'GET',
    auth: 'OPERATOR',
    description: 'Model detail, complete file tree and per-quant compatibility verdicts.',
  },
  {
    id: 'modelscope-install',
    path: '/api/modelscope/install',
    method: 'POST',
    auth: 'OPERATOR',
    description: 'Download, hash-verify and register one model UNCERTIFIED on E: or L: (never C:, never serving).',
  },
];

export function matchModelScopeRoute(pathname, method) {
  if (!pathname || !method) return null;
  const wanted = String(method).toUpperCase();
  return MODELSCOPE_ROUTES.find((route) => route.path === pathname && route.method === wanted) || null;
}

export const MODELSCOPE_REFUSAL_STATUS = Object.freeze({
  INSTALL_ARGUMENTS_REQUIRED: 400,
  MODEL_REF_REQUIRED: 400,
  DOWNLOAD_ARGUMENTS_REQUIRED: 400,
  QUANT_NOT_FOUND: 404,
  TARGET_EXISTS: 409,
  GATED: 403,
  TARGET_DRIVE_FORBIDDEN: 403,
  CERTIFIED_ENTRY_PROTECTED: 403,
  'ARCHITECTURE NOT ADMITTED': 422,
  'INCOMPLETE SPLIT': 422,
  'TOO LARGE': 422,
  'NO PUBLISHER HASH': 422,
  HASH_MISMATCH: 422,
  FILE_SIZE_MISMATCH: 422,
  LISTING_INCOMPLETE: 422,
  GGUF_HEADER_INVALID: 422,
  MODELSCOPE_QUOTA_LIMIT: 429,
  MODELSCOPE_SEARCH_LIMIT: 400,
  MODELSCOPE_HTTP_ERROR: 502,
  MODELSCOPE_RESPONSE_NOT_JSON: 502,
  MODELSCOPE_API_ERROR: 502,
  MODELSCOPE_FILES_ERROR: 502,
  MODELSCOPE_DOWNLOAD_FAILED: 502,
  MODELSCOPE_DOWNLOAD_HTTP_ERROR: 502,
  MODELSCOPE_DOWNLOAD_NOT_BINARY: 502,
  MODELSCOPE_DOWNLOAD_TRUNCATED: 502,
  MODELSCOPE_DOWNLOAD_INTERRUPTED: 503,
  INSUFFICIENT_DISK_SPACE: 507,
  REGISTER_FAILED: 503,
});

export function modelscopeReplyFor(payload) {
  if (!payload || typeof payload !== 'object' || payload.ok !== false) return { status: 200, body: payload };
  const code = String(payload.error || 'MODELSCOPE_REFUSAL');
  const status = Object.prototype.hasOwnProperty.call(MODELSCOPE_REFUSAL_STATUS, code)
    ? MODELSCOPE_REFUSAL_STATUS[code]
    : 400;
  return { status, body: payload };
}

export const modelscopeRouteInternals = {
  createClient: (options) => createModelScopeClient(options),
  installModel: (args) => installModel(args),
  listInstalled: (args) => listInstalledModels(args),
};

function refFrom(q, body) {
  const request = body && typeof body === 'object' ? body : null;
  let owner = String((request && request.owner) || (q && q.get && q.get('owner')) || '').trim();
  let repo = String((request && request.repo) || (q && q.get && q.get('repo')) || '').trim();
  if (!owner || !repo) {
    const id = String((request && request.id) || (q && q.get && q.get('id')) || '').trim();
    if (id.includes('/')) {
      const parts = id.split('/');
      owner = parts[0] || '';
      repo = parts.slice(1).join('/');
    }
  }
  return { owner, repo };
}

const handlers = {
  async 'modelscope-search'({ req, q }) {
    requireOperator(req);
    const query = String((q && (q.get('q') || q.get('search'))) || '').trim();
    const task = String((q && q.get('task')) || '').trim();
    const license = String((q && q.get('license')) || '').trim();
    const sort = String((q && q.get('sort')) || 'downloads').trim();
    const page = Number((q && q.get('page')) || 1) || 1;
    const pageSize = Number((q && (q.get('page_size') || q.get('pageSize'))) || 20) || 20;
    const client = modelscopeRouteInternals.createClient();
    const res = await client.search({ query, task, license, sort, page, pageSize });
    if (!res.ok) return res;
    const enriched = res.models.map((m) => {
      const c = evaluateCompatibility({ model: m, files: null, architectureHint: m.model_type, ceilingBytes: RESIDENT_CEILING_BYTES });
      return { ...m, verdict: c.verdict, verdict_line: c.verdict_line, provisional: c.provisional, verdict_reason: c.reason };
    });
    const ranked = rankCandidates(enriched, { task });
    return {
      ok: true,
      kind: 'modelscope-search',
      query,
      task,
      license,
      sort,
      total_count: res.total_count,
      page_number: res.page_number,
      page_size: res.page_size,
      count: ranked.models.length,
      recommended_id: ranked.recommended_id,
      models: ranked.models,
    };
  },

  async 'modelscope-model'({ req, q }) {
    requireOperator(req);
    const { owner, repo } = refFrom(q, null);
    if (!owner || !repo) return { ok: false, error: 'MODEL_REF_REQUIRED', detail: 'owner and repo (or id=owner/repo) are required' };
    const revision = String((q && q.get('revision')) || 'master').trim() || 'master';
    const client = modelscopeRouteInternals.createClient();
    const detail = await client.model({ owner, repo });
    if (!detail.ok) return detail;
    const tree = await client.files({ owner, repo, revision });
    if (!tree.ok) return tree;
    const truncated = tree.truncated === true;
    const groups = truncated ? [] : groupQuants(tree.files);
    const quants = groups.map((g) => {
      const c = evaluateCompatibility({ model: detail.model, files: g.files, architectureHint: detail.model.model_type, ceilingBytes: RESIDENT_CEILING_BYTES });
      return {
        key: g.key,
        label: g.label,
        kind: g.kind,
        shards: g.shards,
        total_bytes: g.total_bytes,
        files: g.files.map((f) => ({ path: f.path, name: f.name, size: f.size, sha256: f.sha256 })),
        verdict: c.verdict,
        verdict_line: c.verdict_line,
        installable: c.installable,
        provisional: c.provisional,
        reason: c.reason,
      };
    });
    let installed = [];
    try {
      installed = modelscopeRouteInternals.listInstalled().models.filter((m) => m && m.repo === owner + '/' + repo);
    } catch { installed = []; }
    return {
      ok: true,
      kind: 'modelscope-model',
      model: detail.model,
      revision,
      listing: { count: tree.count, truncated, complete: !truncated },
      quants,
      installed,
    };
  },

  async 'modelscope-install'({ req, q, body }) {
    requireOperator(req);
    const request = body && typeof body === 'object' ? body : {};
    const { owner, repo } = refFrom(q, request);
    const quant = String(request.quant || '').trim();
    const drive = String(request.drive ?? '').trim();
    if (!owner || !repo || !quant || !drive) {
      return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'owner/repo, quant and drive (E or L) are required' };
    }
    const client = modelscopeRouteInternals.createClient();
    return await modelscopeRouteInternals.installModel({
      client,
      owner,
      repo,
      quant,
      drive,
      revision: String(request.revision || 'master').trim() || 'master',
    });
  },
};

export const modelscopeRouteHandlers = handlers;

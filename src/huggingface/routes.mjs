// HUGGING FACE ROUTES - the anonymous public browser and installer.
// Operator routes on the same session and CSRF rules as the rest of the
// surface; the installer registers UNCERTIFIED models on E: or L: and never
// serves anything. No token is ever sent to Hugging Face.

import { requireOperator } from '../http-access.mjs';
import { searchModels } from './search.js';
import { modelFiles } from './model.js';
import { installModel } from './install.js';

export const HUGGINGFACE_ROUTE_SCHEMA = 'cipher-huggingface-routes/1';

export const HUGGINGFACE_ROUTES = [
  {
    id: 'hf-search',
    path: '/api/hf/search',
    method: 'GET',
    auth: 'OPERATOR',
    description: 'Search public Hugging Face GGUF repositories anonymously.',
  },
  {
    id: 'hf-model',
    path: '/api/hf/model',
    method: 'GET',
    auth: 'OPERATOR',
    description: 'Model detail and file tree with publisher LFS SHA-256; a gated repository is refused by name.',
  },
  {
    id: 'hf-install',
    path: '/api/hf/install',
    method: 'POST',
    auth: 'OPERATOR',
    description: 'Download, hash-verify and register one file UNCERTIFIED on E: or L: (never C:, never serving).',
  },
];

export function matchHuggingFaceRoute(pathname, method) {
  if (!pathname || !method) return null;
  const wanted = String(method).toUpperCase();
  return HUGGINGFACE_ROUTES.find((route) => route.path === pathname && route.method === wanted) || null;
}

export const HUGGINGFACE_REFUSAL_STATUS = Object.freeze({
  HF_MODEL_REF_REQUIRED: 400,
  HF_INSTALL_ARGUMENTS_REQUIRED: 400,
  HF_REPO_GATED: 403,
  HF_REPO_NOT_FOUND: 404,
  HF_NETWORK_ERROR: 502,
  NO_PUBLISHER_HASH: 422,
  MODEL_HASH_MISMATCH: 422,
  DRIVE_NOT_ALLOWED: 400,
  TARGET_DRIVE_FORBIDDEN: 400,
});

export function huggingfaceReplyFor(payload) {
  if (payload && payload.ok === false) {
    return { status: HUGGINGFACE_REFUSAL_STATUS[payload.error] || 400, body: payload };
  }
  return { status: 200, body: payload };
}

const handlers = {
  async 'hf-search'({ req, q }) {
    requireOperator(req);
    const query = String((q && q.get('q')) || '').trim();
    const limit = Number((q && q.get('limit')) || 20) || 20;
    const result = await searchModels({ query, limit });
    return result.ok ? { ...result, kind: 'hf-search' } : result;
  },

  async 'hf-model'({ req, q }) {
    requireOperator(req);
    const owner = String((q && q.get('owner')) || '').trim();
    const repo = String((q && q.get('repo')) || '').trim();
    if (!owner || !repo) return { ok: false, error: 'HF_MODEL_REF_REQUIRED', detail: 'owner and repo are required' };
    const result = await modelFiles({ owner, repo });
    return result.ok ? { ...result, kind: 'hf-model' } : result;
  },

  async 'hf-install'({ req, body }) {
    requireOperator(req);
    const request = body && typeof body === 'object' ? body : {};
    const owner = String(request.owner || '').trim();
    const repo = String(request.repo || '').trim();
    const file = String(request.file || '').trim();
    const drive = String(request.drive ?? '').trim();
    if (!owner || !repo || !file || !drive) {
      return { ok: false, error: 'HF_INSTALL_ARGUMENTS_REQUIRED', detail: 'owner, repo, file and drive (E or L) are required' };
    }
    return await installModel({ owner, repo, file, drive });
  },
};

export const huggingfaceRouteHandlers = handlers;

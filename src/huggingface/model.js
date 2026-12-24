// THE HUGGING FACE MODEL - anonymous public read of one repository and its tree.
//
// Two anonymous GETs for a public repository:
//   info: GET https://huggingface.co/api/models/<owner>/<repo>
//   tree: GET https://huggingface.co/api/models/<owner>/<repo>/tree/main?recursive=true
//
// The info read supplies licence and gated; the tree read supplies file paths,
// sizes and LFS oids. A gated or private repository is reported as GATED with a
// named error and files:null - never as an empty, successful file list.
//
// sha256 is the LFS oid ONLY. The tree's plain "oid" on a non-LFS file is a git
// blob SHA-1, not a publisher SHA-256, so it is reported as null.

import { HF_API_BASE_URL, gatedFlag, licenceFromTags } from './search.js';
import { evaluateCompatibility } from '../modelscope/compatibility.mjs';

export const HF_MODEL_SCHEMA = 'cipher-huggingface-model/1';

function errorText(error) {
  return String(error && error.message ? error.message : error);
}

async function getJson(url, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'follow',
    });
  } catch (error) {
    return { ok: false, error: 'HF_NETWORK_ERROR', status: 0, detail: errorText(error) };
  }
  const status = Number(res && res.status !== undefined ? res.status : 0);
  const okStatus = res && res.ok === true ? true : (status >= 200 && status < 300);
  if (!okStatus) {
    let detail = null;
    try { detail = typeof res.text === 'function' ? String(await res.text()).slice(0, 200) : null; } catch { /* ignore */ }
    return { ok: false, error: 'HF_HTTP_ERROR', status, detail };
  }
  try {
    const data = res && typeof res.json === 'function' ? await res.json() : JSON.parse(await res.text());
    return { ok: true, data, status };
  } catch {
    return { ok: false, error: 'HF_RESPONSE_NOT_JSON', status };
  }
}

export async function modelFiles({ owner, repo, fetchImpl = fetch } = {}) {
  const o = String(owner ?? '').trim();
  const r = String(repo ?? '').trim();
  const requestedId = o && r ? o + '/' + r : null;
  if (!o || !r || o.includes('/') || r.includes('/')) {
    return {
      ok: false, id: requestedId, licence: null, gated: null, files: null,
      error: 'MODEL_REF_REQUIRED', detail: 'owner and repo must be non-empty single path segments',
    };
  }
  const infoUrl = HF_API_BASE_URL + '/models/' + encodeURIComponent(o) + '/' + encodeURIComponent(r);
  const info = await getJson(infoUrl, fetchImpl);
  if (!info.ok) {
    // 401/403 on the public API means the repository is not anonymously
    // readable (gated or private). Say GATED, never an empty success.
    if (info.status === 401 || info.status === 403) {
      const verdict = evaluateCompatibility({ model: { id: requestedId, gated: true } });
      return {
        ok: false, id: requestedId, licence: null, gated: true, files: null,
        error: 'HF_REPO_GATED', verdict: verdict.verdict, verdict_line: verdict.verdict_line,
        status: info.status, detail: 'the anonymous API refused access to ' + requestedId + ' (HTTP ' + info.status + ')',
      };
    }
    if (info.status === 404) {
      return {
        ok: false, id: requestedId, licence: null, gated: null, files: null,
        error: 'HF_REPO_NOT_FOUND', status: 404, detail: 'repository ' + requestedId + ' was not found',
      };
    }
    return {
      ok: false, id: requestedId, licence: null, gated: null, files: null,
      error: info.error, status: info.status, detail: info.detail ?? null,
    };
  }
  const data = info.data && typeof info.data === 'object' && !Array.isArray(info.data) ? info.data : null;
  if (!data) {
    return {
      ok: false, id: requestedId, licence: null, gated: null, files: null,
      error: 'HF_RESPONSE_INVALID', status: info.status, detail: 'expected a JSON object for the repository',
    };
  }
  const licence = licenceFromTags(data);
  const gated = gatedFlag(data.gated) === true;
  const isPrivate = data.private === true;
  const resolvedId = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : requestedId;
  if (gated || isPrivate) {
    const verdict = evaluateCompatibility({
      model: { id: resolvedId, gated, private: isPrivate, visibility: isPrivate ? 'private' : 'public' },
    });
    return {
      ok: false, id: resolvedId, licence, gated: true, files: null,
      error: 'HF_REPO_GATED', verdict: verdict.verdict, verdict_line: verdict.verdict_line,
      detail: (verdict.reason || 'repository is gated') + '; the anonymous API cannot list its files',
    };
  }

  const treeUrl = HF_API_BASE_URL + '/models/' + encodeURIComponent(o) + '/' + encodeURIComponent(r) + '/tree/main?recursive=true';
  const tree = await getJson(treeUrl, fetchImpl);
  if (!tree.ok) {
    const error = tree.status === 401 || tree.status === 403 ? 'HF_REPO_GATED' : tree.error;
    return {
      ok: false, id: resolvedId, licence, gated: false, files: null,
      error, status: tree.status, detail: tree.detail ?? null,
    };
  }
  if (!Array.isArray(tree.data)) {
    return {
      ok: false, id: resolvedId, licence, gated: false, files: null,
      error: 'HF_RESPONSE_INVALID', status: tree.status, detail: 'expected a JSON array for the file tree',
    };
  }
  const files = [];
  for (const raw of tree.data) {
    if (!raw || typeof raw !== 'object') continue;
    const type = String(raw.type ?? '').toLowerCase();
    if (type === 'directory') continue;
    const filePath = String(raw.path ?? '').trim();
    if (!filePath) continue;
    const lfsObj = raw.lfs && typeof raw.lfs === 'object' && String(raw.lfs.oid || '').trim() ? raw.lfs : null;
    const oid = lfsObj ? String(lfsObj.oid).trim().toLowerCase() : null;
    const sha256 = oid && /^[a-f0-9]{64}$/.test(oid) ? oid : null;
    const sizeValue = raw.size !== undefined && raw.size !== null
      ? Number(raw.size)
      : (lfsObj && lfsObj.size !== undefined && lfsObj.size !== null ? Number(lfsObj.size) : null);
    files.push({
      path: filePath,
      bytes: Number.isFinite(sizeValue) ? sizeValue : null,
      sha256,
      lfs: Boolean(lfsObj),
    });
  }
  return { ok: true, schema: HF_MODEL_SCHEMA, id: resolvedId, licence, gated: false, files, count: files.length };
}

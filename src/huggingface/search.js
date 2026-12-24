// THE HUGGING FACE SEARCH - anonymous public read of GGUF repositories.
//
// Endpoint (no token, no account):
//   GET https://huggingface.co/api/models?search=<q>&filter=gguf&limit=<n>&full=false
//
// The response is a JSON array of model objects. This module maps ONLY fields
// the API actually returned; a missing field becomes null, never a made-up 0
// or empty string. The transport is a seam (fetchImpl) so tests never touch
// the network.

export const HF_BASE_URL = 'https://huggingface.co';
export const HF_API_BASE_URL = HF_BASE_URL + '/api';
export const HF_SEARCH_SCHEMA = 'cipher-huggingface-search/1';

function errorText(error) {
  return String(error && error.message ? error.message : error);
}

export function numberOrNull(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// Hugging Face reports gated as false, true, or a string such as "auto"/"manual".
export function gatedFlag(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value;
  const text = String(value).trim().toLowerCase();
  if (!text || text === 'false') return false;
  return true;
}

// The licence is read from the API's own "license:<id>" tag when present.
export function licenceFromTags(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  if (Array.isArray(source.tags)) {
    for (const tag of source.tags) {
      const text = String(tag);
      if (/^license:/i.test(text)) {
        const value = text.slice(text.indexOf(':') + 1).trim();
        if (value) return value;
      }
    }
  }
  if (typeof source.license === 'string' && source.license.trim()) return source.license.trim();
  return null;
}

export function normaliseSearchResult(raw, id) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const tags = Array.isArray(source.tags) ? source.tags.map(String) : null;
  return {
    id,
    licence: licenceFromTags(source),
    downloads: numberOrNull(source.downloads),
    likes: numberOrNull(source.likes),
    gated: gatedFlag(source.gated),
    tags,
    pipeline: typeof source.pipeline_tag === 'string' && source.pipeline_tag.trim()
      ? source.pipeline_tag.trim()
      : null,
  };
}

export async function searchModels({ query = '', limit = 20, fetchImpl = fetch } = {}) {
  const q = String(query ?? '').trim();
  const requested = Number(limit);
  const n = Number.isFinite(requested) && requested >= 1 ? Math.min(Math.floor(requested), 1000) : 20;
  const params = new URLSearchParams();
  params.set('search', q);
  params.set('filter', 'gguf');
  params.set('limit', String(n));
  params.set('full', 'false');
  const url = HF_API_BASE_URL + '/models?' + params.toString();

  let res;
  try {
    res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'follow',
    });
  } catch (error) {
    return { ok: false, query: q, results: [], error: 'HF_NETWORK_ERROR', detail: errorText(error) };
  }
  const status = Number(res && res.status !== undefined ? res.status : 0);
  const okStatus = res && res.ok === true ? true : (status >= 200 && status < 300);
  if (!okStatus) {
    let detail = null;
    try { detail = typeof res.text === 'function' ? String(await res.text()).slice(0, 200) : null; } catch { /* ignore */ }
    return { ok: false, query: q, results: [], error: 'HF_HTTP_ERROR', status, detail };
  }
  let data;
  try {
    data = res && typeof res.json === 'function' ? await res.json() : JSON.parse(await res.text());
  } catch {
    return { ok: false, query: q, results: [], error: 'HF_RESPONSE_NOT_JSON', status };
  }
  if (!Array.isArray(data)) {
    return { ok: false, query: q, results: [], error: 'HF_RESPONSE_INVALID', status, detail: 'expected a JSON array of models' };
  }
  const results = [];
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) continue;
    results.push(normaliseSearchResult(raw, id));
  }
  return { ok: true, schema: HF_SEARCH_SCHEMA, query: q, results };
}

// THE MODELSCOPE CLIENT - anonymous public read and ranged download.
//
// Verified endpoints (research/MODELSCOPE_API_20261223.md):
//   search:  GET /openapi/v1/models?search=&filter.library=gguf&filter.task=&filter.license=&sort=&page_number=&page_size= (max 50)
//   detail:  GET /openapi/v1/models/{owner}/{repo}
//   tree:    GET /api/v1/models/{owner}/{repo}/repo/files?Revision=master&Recursive=true&Root=
//   download:GET /api/v1/models/{owner}/{repo}/repo?Revision={rev}&FilePath={urlencoded}
//   resolve: GET/HEAD /models/{owner}/{repo}/resolve/{revision}/{path}  (X-Linked-Etag == SHA-256)
//
// THE TRAPS THIS FILE ENCODES:
//   - A valid Range answers HTTP 200 with Content-Range, NOT 206. Resume reads
//     Content-Range and never trusts the status code.
//   - A range past EOF answers 200 with 0 bytes (no 416). A stale partial larger
//     than the expected size is discarded before any range request.
//   - The file listing silently truncates at 3,000 entries: count >= 3000 is
//     incomplete, never a complete repository.
//   - Free search stops at 3,000 results (page * size > 3000 answers 403).
//
// No SDK, no credential, no account. The transport is a seam so tests never
// touch the network: transport.request({ url, method, headers }) resolves to
// { status, headers: { get(name) }, body, text(), buffer() }.

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';

export const MODELSCOPE_BASE_URL = 'https://modelscope.cn';
export const MODELSCOPE_CLIENT_SCHEMA = 'cipher-modelscope-client/1';
export const MAX_PAGE_SIZE = 50;
export const SEARCH_RESULT_LIMIT = 3000;
export const REPO_FILES_TRUNCATION_LIMIT = 3000;

const SHA256_RE = /^[a-f0-9]{64}$/i;

export function detectTruncation(files, limit = REPO_FILES_TRUNCATION_LIMIT) {
  const count = Array.isArray(files) ? files.length : 0;
  return { truncated: count >= limit, count, limit };
}

function headersBag(raw) {
  return {
    get(name) {
      const value = raw[String(name).toLowerCase()];
      return value === undefined || value === null ? null : (Array.isArray(value) ? value.join(', ') : String(value));
    },
  };
}

function collect(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

// The default transport is native node:http(s), exactly as the cloud transport
// does, and follows up to five redirects (the resolve path may redirect to a
// CDN on a full GET). It sends no credential.
export function createNativeTransport() {
  function once(targetUrl, { method, headers, hops }, resolve, reject) {
    let target;
    try {
      target = new URL(targetUrl);
    } catch (error) {
      reject(error);
      return;
    }
    const lib = target.protocol === 'https:' ? https : (target.protocol === 'http:' ? http : null);
    if (!lib) {
      reject(new Error('unsupported protocol ' + target.protocol));
      return;
    }
    const req = lib.request(target, { method, headers, agent: false }, (res) => {
      const status = Number(res.statusCode || 0);
      const location = res.headers.location;
      if ([301, 302, 303, 307, 308].includes(status) && location && hops < 5) {
        res.resume();
        once(new URL(String(location), target).toString(), { method, headers, hops: hops + 1 }, resolve, reject);
        return;
      }
      let consumed = false;
      resolve({
        status,
        headers: headersBag(res.headers),
        body: res,
        async buffer() {
          if (consumed) return Buffer.alloc(0);
          consumed = true;
          return collect(res);
        },
        async text() {
          if (consumed) return '';
          consumed = true;
          return (await collect(res)).toString('utf8');
        },
      });
    });
    req.on('error', reject);
    req.end();
  }
  return {
    request({ url, method = 'GET', headers = {} } = {}) {
      return new Promise((resolve, reject) => once(url, { method, headers, hops: 0 }, resolve, reject));
    },
  };
}

function headerOf(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const wanted = String(name).toLowerCase();
  const key = Object.keys(headers).find((k) => k.toLowerCase() === wanted);
  return key === undefined ? null : String(headers[key]);
}

function normaliseSha(raw) {
  const value = String(raw ?? '').trim().toLowerCase();
  return SHA256_RE.test(value) ? value : null;
}

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function modelTypeFromTags(tags) {
  const tag = tags.find((t) => t.toLowerCase().startsWith('model_type:'));
  if (!tag) return null;
  const value = tag.slice('model_type:'.length).trim().toLowerCase();
  return value || null;
}

function normaliseModel(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const id = String(source.id || '').trim();
  const split = id.includes('/') ? id.split('/') : [];
  const owner = source.owner ?? (split[0] || null);
  const repo = source.repo_name ?? source.repo ?? (split.length > 1 ? split.slice(1).join('/') : null);
  const tags = Array.isArray(source.tags) ? source.tags.map(String) : [];
  const tasks = Array.isArray(source.tasks) ? source.tasks.map(String) : [];
  const isPrivate = source.private === true;
  const isGated = source.gated === true;
  const visibility = source.visibility
    ? String(source.visibility).toLowerCase()
    : (isPrivate ? 'private' : (isGated ? 'gated' : 'public'));
  return {
    id,
    owner,
    repo,
    display_name: source.display_name ?? (repo || id),
    description: typeof source.description === 'string' ? source.description : null,
    downloads: num(source.downloads, 0),
    likes: num(source.likes, 0),
    license: source.license ?? null,
    tasks,
    tags,
    model_type: modelTypeFromTags(tags),
    file_size: source.file_size === undefined || source.file_size === null ? null : num(source.file_size, null),
    params: source.params === undefined || source.params === null ? null : num(source.params, null),
    private: isPrivate,
    gated: isGated,
    visibility,
    readme: typeof source.readme === 'string' ? source.readme : null,
    created_at: source.created_at ?? null,
    last_modified: source.last_modified ?? null,
  };
}

function quotePlus(value) {
  return encodeURIComponent(String(value ?? ''))
    .replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');
}

function parseContentRange(raw) {
  if (raw === null || raw === undefined) return null;
  const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(String(raw).trim());
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  const total = m[3] === '*' ? null : Number(m[3]);
  if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return null;
  return { start, end, total, raw: String(raw).trim() };
}

export function createModelScopeClient({ transport = createNativeTransport(), baseUrl = MODELSCOPE_BASE_URL } = {}) {
  const root = String(baseUrl || MODELSCOPE_BASE_URL).replace(/\/+$/, '');

  async function getJson(url) {
    let res;
    try {
      res = await transport.request({ url, method: 'GET', headers: { Accept: 'application/json' } });
    } catch (error) {
      return { ok: false, error: 'MODELSCOPE_HTTP_ERROR', status: 0, detail: String(error && error.message ? error.message : error) };
    }
    const status = Number(res && res.status ? res.status : 0);
    let text = '';
    try {
      text = typeof res.text === 'function' ? await res.text() : '';
    } catch { text = ''; }
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (status < 200 || status >= 300) {
      const envelope = json && typeof json === 'object' ? json : null;
      if (status === 403 && envelope && (envelope.code === 'QuotaLimitExceed' || /quota limit/i.test(String(envelope.message || '')))) {
        return { ok: false, error: 'MODELSCOPE_QUOTA_LIMIT', status, code: envelope.code ?? null, detail: envelope.message ?? null };
      }
      return { ok: false, error: 'MODELSCOPE_HTTP_ERROR', status, detail: (envelope && (envelope.message || envelope.error)) || text.slice(0, 200) || null };
    }
    if (!json || typeof json !== 'object') return { ok: false, error: 'MODELSCOPE_RESPONSE_NOT_JSON', status, detail: text.slice(0, 200) || null };
    if (json.success === false) {
      return {
        ok: false,
        error: json.code === 'QuotaLimitExceed' ? 'MODELSCOPE_QUOTA_LIMIT' : 'MODELSCOPE_API_ERROR',
        status,
        code: json.code ?? null,
        detail: json.message ?? null,
      };
    }
    return { ok: true, status, json };
  }

  async function search({ query = '', task = '', license = '', sort = 'downloads', page = 1, pageSize = 20, library = 'gguf' } = {}) {
    const pageNumber = Math.max(1, Math.floor(num(page, 1)));
    const size = Math.max(1, Math.min(MAX_PAGE_SIZE, Math.floor(num(pageSize, 20))));
    if (pageNumber * size > SEARCH_RESULT_LIMIT) {
      return {
        ok: false,
        error: 'MODELSCOPE_SEARCH_LIMIT',
        detail: 'ModelScope refuses results past ' + SEARCH_RESULT_LIMIT + '; narrow the search or filters',
        page_number: pageNumber,
        page_size: size,
      };
    }
    const params = new URLSearchParams();
    const q = String(query ?? '').trim();
    if (q) params.set('search', q);
    if (library) params.set('filter.library', String(library));
    if (task) params.set('filter.task', String(task));
    if (license) params.set('filter.license', String(license));
    params.set('sort', String(sort || 'downloads'));
    params.set('page_number', String(pageNumber));
    params.set('page_size', String(size));
    const res = await getJson(root + '/openapi/v1/models?' + params.toString());
    if (!res.ok) return res;
    const data = res.json.data && typeof res.json.data === 'object' ? res.json.data : {};
    const raw = Array.isArray(data.models) ? data.models : [];
    const models = raw.map(normaliseModel);
    return {
      ok: true,
      kind: 'search',
      total_count: num(data.total_count, models.length),
      page_number: num(data.page_number, pageNumber),
      page_size: num(data.page_size, size),
      count: models.length,
      models,
    };
  }

  async function model({ owner, repo } = {}) {
    if (!owner || !repo) return { ok: false, error: 'MODEL_REF_REQUIRED', detail: 'owner and repo are required' };
    const res = await getJson(root + '/openapi/v1/models/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo));
    if (!res.ok) return res;
    const data = res.json.data && typeof res.json.data === 'object' ? res.json.data : res.json;
    return {
      ok: true,
      kind: 'model',
      model: normaliseModel({ ...data, owner: data.owner ?? owner, repo_name: data.repo_name ?? data.repo ?? repo }),
    };
  }

  async function files({ owner, repo, revision = 'master', root: subRoot = '', recursive = true } = {}) {
    if (!owner || !repo) return { ok: false, error: 'MODEL_REF_REQUIRED', detail: 'owner and repo are required' };
    const params = new URLSearchParams();
    params.set('Revision', String(revision || 'master'));
    params.set('Recursive', recursive === false ? 'false' : 'true');
    params.set('Root', String(subRoot || ''));
    const url = root + '/api/v1/models/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/repo/files?' + params.toString();
    const res = await getJson(url);
    if (!res.ok) return res;
    const json = res.json;
    if (json.Success === false || (json.Code !== undefined && Number(json.Code) !== 200)) {
      return { ok: false, error: 'MODELSCOPE_FILES_ERROR', status: res.status, detail: json.Message ?? json.message ?? null };
    }
    const rows = json.Data && Array.isArray(json.Data.Files) ? json.Data.Files : [];
    const normalised = rows.map((row) => {
      const p = String(row.Path || row.path || '');
      const n = String(row.Name || row.name || p.split('/').pop() || '');
      return {
        path: p,
        name: n,
        type: String(row.Type || row.type || 'blob').toLowerCase(),
        size: num(row.Size ?? row.size, 0),
        sha256: normaliseSha(row.Sha256 ?? row.sha256),
        is_lfs: row.IsLFS === true,
      };
    }).filter((f) => f.path);
    const trunc = detectTruncation(normalised);
    return {
      ok: true,
      kind: 'files',
      revision: String(revision || 'master'),
      root: String(subRoot || ''),
      recursive: recursive !== false,
      files: normalised,
      count: trunc.count,
      truncated: trunc.truncated,
      complete: !trunc.truncated,
    };
  }

  function downloadUrl({ owner, repo, revision = 'master', path: filePath } = {}) {
    return root + '/api/v1/models/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo)
      + '/repo?Revision=' + quotePlus(revision || 'master') + '&FilePath=' + quotePlus(filePath || '');
  }

  function resolveUrl({ owner, repo, revision = 'master', path: filePath } = {}) {
    const encodedPath = String(filePath || '').split('/').map(encodeURIComponent).join('/');
    return root + '/models/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo)
      + '/resolve/' + encodeURIComponent(revision || 'master') + '/' + encodedPath;
  }

  async function linkedEtag({ owner, repo, revision = 'master', path: filePath } = {}) {
    if (!owner || !repo || !filePath) return { ok: false, error: 'MODEL_REF_REQUIRED', detail: 'owner, repo and path are required' };
    let res;
    try {
      res = await transport.request({ url: resolveUrl({ owner, repo, revision, path: filePath }), method: 'HEAD', headers: {} });
    } catch (error) {
      return { ok: false, error: 'MODELSCOPE_HTTP_ERROR', status: 0, detail: String(error && error.message ? error.message : error) };
    }
    const status = Number(res && res.status ? res.status : 0);
    if (status < 200 || status >= 300) return { ok: false, error: 'MODELSCOPE_HTTP_ERROR', status };
    const raw = headerOf(res.headers, 'x-linked-etag');
    let value = raw === null || raw === undefined ? null : String(raw).trim();
    if (value) value = value.replace(/^W\//i, '').replace(/^"|"$/g, '').trim();
    const sha256 = value && SHA256_RE.test(value) ? value.toLowerCase() : null;
    return { ok: true, kind: 'linked-etag', status, etag: value || null, sha256 };
  }

  async function downloadFile({ owner, repo, path: filePath, dest, revision = 'master', size = null } = {}) {
    if (!owner || !repo || !filePath || !dest) return { ok: false, error: 'DOWNLOAD_ARGUMENTS_REQUIRED', detail: 'owner, repo, path and dest are required' };
    const expectedSize = Number.isFinite(Number(size)) && Number(size) > 0 ? Number(size) : null;
    let existing = 0;
    try {
      const st = fs.statSync(dest);
      if (st.isFile()) existing = st.size;
    } catch { existing = 0; }
    // A stale partial larger than the expected size must be discarded before
    // requesting a range: past-EOF here answers 200 with 0 bytes, not 416.
    if (existing > 0 && (expectedSize === null || existing > expectedSize)) {
      try { fs.unlinkSync(dest); } catch { /* best effort */ }
      existing = 0;
    }
    if (existing > 0 && expectedSize !== null && existing === expectedSize) {
      return { ok: true, kind: 'download', complete: true, fetched: false, resumed: false, status: null, content_range: null, bytes_received: 0, bytes_total: existing };
    }
    const headers = {};
    if (existing > 0) headers.Range = 'bytes=' + existing + '-' + (expectedSize - 1);
    let res;
    try {
      res = await transport.request({ url: downloadUrl({ owner, repo, revision, path: filePath }), method: 'GET', headers });
    } catch (error) {
      return { ok: false, error: 'MODELSCOPE_DOWNLOAD_FAILED', detail: String(error && error.message ? error.message : error), bytes_on_disk: existing, resumable: true };
    }
    const status = Number(res && res.status ? res.status : 0);
    if (status !== 200 && status !== 206) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 200); } catch { /* ignore */ }
      return { ok: false, error: 'MODELSCOPE_DOWNLOAD_HTTP_ERROR', status, detail: detail || null };
    }
    const contentType = String(headerOf(res.headers, 'content-type') || '').toLowerCase();
    if (/^(text\/html|application\/json)/.test(contentType)) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 200); } catch { /* ignore */ }
      return { ok: false, error: 'MODELSCOPE_DOWNLOAD_NOT_BINARY', status, content_type: contentType, detail: detail || null };
    }
    const contentRangeRaw = headerOf(res.headers, 'content-range');
    const contentRange = parseContentRange(contentRangeRaw);
    if (contentRangeRaw !== null && contentRangeRaw !== undefined && contentRange === null) {
      return { ok: false, error: 'MODELSCOPE_CONTENT_RANGE_INVALID', status, content_range: String(contentRangeRaw) };
    }
    // WHICH OFFSET IS THIS BODY? Read Content-Range, never the status code.
    let startOffset = 0;
    let append = false;
    if (contentRange) {
      if (contentRange.total !== null && expectedSize !== null && contentRange.total !== expectedSize) {
        return { ok: false, error: 'MODELSCOPE_SIZE_MISMATCH', status, expected: expectedSize, content_range_total: contentRange.total };
      }
      if (existing > 0 && contentRange.start === existing) {
        startOffset = existing;
        append = true;
      } else if (contentRange.start === 0) {
        startOffset = 0;
        append = false;
      } else {
        return { ok: false, error: 'MODELSCOPE_CONTENT_RANGE_MISMATCH', status, expected_start: existing, content_range: contentRangeRaw };
      }
    } else {
      if (existing > 0 && status === 206) {
        return { ok: false, error: 'MODELSCOPE_CONTENT_RANGE_MISMATCH', status, expected_start: existing, content_range: null };
      }
      // No Content-Range means a full body from byte 0: restart, never append.
      startOffset = 0;
      append = false;
    }
    let expectedBodyBytes = contentRange
      ? (contentRange.end - contentRange.start + 1)
      : (expectedSize !== null && startOffset === 0 ? expectedSize : null);
    const contentLengthRaw = headerOf(res.headers, 'content-length');
    if (contentLengthRaw !== null && contentLengthRaw !== undefined && /^\d+$/.test(String(contentLengthRaw).trim())) {
      const cl = Number(String(contentLengthRaw).trim());
      if (expectedBodyBytes !== null && cl !== expectedBodyBytes) {
        return { ok: false, error: 'MODELSCOPE_CONTENT_LENGTH_MISMATCH', status, content_length: cl, expected: expectedBodyBytes };
      }
      if (cl === 0 && expectedBodyBytes !== null && expectedBodyBytes > 0) {
        return { ok: false, error: 'MODELSCOPE_DOWNLOAD_TRUNCATED', status, bytes_expected: expectedBodyBytes, bytes_received: 0 };
      }
      if (expectedBodyBytes === null) expectedBodyBytes = cl;
    }
    let fd;
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fd = append ? fs.openSync(dest, 'a') : fs.openSync(dest, 'w');
    } catch (error) {
      return { ok: false, error: 'MODELSCOPE_DEST_OPEN_FAILED', detail: String(error && error.message ? error.message : error) };
    }
    let received = 0;
    try {
      const body = res.body;
      if (body && typeof body[Symbol.asyncIterator] === 'function') {
        for await (const chunk of body) {
          fs.writeSync(fd, chunk);
          received += chunk.length;
        }
      } else if (typeof res.buffer === 'function') {
        const buf = await res.buffer();
        if (buf && buf.length) {
          fs.writeSync(fd, buf);
          received = buf.length;
        }
      }
    } catch (error) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
      return { ok: false, error: 'MODELSCOPE_DOWNLOAD_INTERRUPTED', detail: String(error && error.message ? error.message : error), bytes_received: received, bytes_on_disk: startOffset + received, resumable: true };
    }
    try { fs.closeSync(fd); } catch { /* ignore */ }
    if (expectedBodyBytes !== null && received !== expectedBodyBytes) {
      return { ok: false, error: 'MODELSCOPE_DOWNLOAD_TRUNCATED', status, bytes_expected: expectedBodyBytes, bytes_received: received, bytes_on_disk: startOffset + received, resumable: true };
    }
    const bytesTotal = startOffset + received;
    if (expectedSize !== null && bytesTotal > expectedSize) {
      return { ok: false, error: 'MODELSCOPE_SIZE_MISMATCH', expected: expectedSize, bytes_on_disk: bytesTotal };
    }
    return {
      ok: true,
      kind: 'download',
      complete: expectedSize === null ? null : bytesTotal === expectedSize,
      fetched: true,
      resumed: append && existing > 0,
      status,
      content_range: contentRange,
      header_content_range: contentRangeRaw ?? null,
      bytes_received: received,
      bytes_total: bytesTotal,
    };
  }

  return {
    schema: MODELSCOPE_CLIENT_SCHEMA,
    baseUrl: root,
    search,
    model,
    files,
    downloadUrl,
    resolveUrl,
    linkedEtag,
    downloadFile,
  };
}

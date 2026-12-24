import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

import {
  createModelScopeClient,
  detectTruncation,
  REPO_FILES_TRUNCATION_LIMIT,
  MAX_PAGE_SIZE,
  SEARCH_RESULT_LIMIT,
} from '../src/modelscope/client.mjs';

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function headersOf(map = {}) {
  const lower = {};
  for (const [k, v] of Object.entries(map)) lower[k.toLowerCase()] = v;
  return { get: (name) => { const k = String(name).toLowerCase(); return Object.prototype.hasOwnProperty.call(lower, k) ? String(lower[k]) : null; } };
}
function makeResponse({ status = 200, headers = {}, body = Buffer.alloc(0), chunks = null } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  const parts = chunks || (buf.length ? [buf] : []);
  return {
    status,
    headers: headersOf(headers),
    body: (async function* () { for (const c of parts) yield c; })(),
    async buffer() { return buf; },
    async text() { return buf.toString('utf8'); },
  };
}
function fakeTransport(handler) {
  const calls = [];
  return {
    calls,
    async request({ url, method = 'GET', headers = {} }) {
      calls.push({ url, method, headers });
      return handler({ url, method, headers, parsed: new URL(url) });
    },
  };
}

test('search parses the ModelScope envelope, applies GGUF filters and normalises each model', async () => {
  const transport = fakeTransport(({ url }) => {
    const u = new URL(url);
    assert.equal(u.pathname, '/openapi/v1/models');
    assert.equal(u.searchParams.get('search'), 'Qwen3');
    assert.equal(u.searchParams.get('filter.library'), 'gguf');
    assert.equal(u.searchParams.get('filter.task'), 'text-generation');
    assert.equal(u.searchParams.get('filter.license'), 'apache-2.0');
    assert.equal(u.searchParams.get('sort'), 'downloads');
    assert.equal(u.searchParams.get('page_number'), '2');
    assert.equal(u.searchParams.get('page_size'), '3');
    return makeResponse({ body: JSON.stringify({
      success: true,
      data: { total_count: 998, page_number: 2, page_size: 3, models: [
        { id: 'Qwen/Qwen3-8B-GGUF', display_name: 'Qwen3 8B', downloads: 12, likes: 3, license: 'apache-2.0', tasks: ['text-generation'], file_size: 32035095530, private: false, gated: false, tags: ['license:apache-2.0', 'library:gguf', 'model_type:qwen3'] },
        { id: 'unsloth/DeepSeek-R1-GGUF', downloads: '7', likes: 1, license: 'mit', tasks: [], private: false, gated: true, tags: ['library:gguf'] },
      ] },
    }) });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.search({ query: 'Qwen3', task: 'text-generation', license: 'apache-2.0', page: 2, pageSize: 3 });
  assert.equal(r.ok, true);
  assert.equal(r.total_count, 998);
  assert.equal(r.page_number, 2);
  assert.equal(r.models.length, 2);
  const a = r.models[0];
  assert.equal(a.id, 'Qwen/Qwen3-8B-GGUF');
  assert.equal(a.owner, 'Qwen');
  assert.equal(a.repo, 'Qwen3-8B-GGUF');
  assert.equal(a.downloads, 12);
  assert.equal(a.model_type, 'qwen3');
  assert.deepEqual(a.tasks, ['text-generation']);
  const b = r.models[1];
  assert.equal(b.downloads, 7);
  assert.equal(b.gated, true);
  assert.equal(b.model_type, null);
});

test('search clamps page_size to 50 and refuses a page beyond the 3000-result quota without a request', async () => {
  const transport = fakeTransport(({ url }) => {
    const u = new URL(url);
    assert.equal(u.searchParams.get('page_size'), '50');
    return makeResponse({ body: JSON.stringify({ success: true, data: { total_count: 0, page_number: 1, page_size: 50, models: [] } }) });
  });
  const client = createModelScopeClient({ transport });
  const clamped = await client.search({ query: 'x', pageSize: 500 });
  assert.equal(clamped.ok, true);
  assert.equal(transport.calls.length, 1);
  assert.equal(MAX_PAGE_SIZE, 50);
  const before = transport.calls.length;
  const over = await client.search({ query: 'x', page: 61, pageSize: 50 });
  assert.equal(over.ok, false);
  assert.equal(over.error, 'MODELSCOPE_SEARCH_LIMIT');
  assert.equal(transport.calls.length, before, 'no request is made past the 3000-result quota');
  assert.equal(SEARCH_RESULT_LIMIT, 3000);
});

test('a search response that is not JSON or carries an API error envelope is a typed refusal', async () => {
  const notJson = createModelScopeClient({ transport: fakeTransport(() => makeResponse({ body: '<html>oops</html>' })) });
  const a = await notJson.search({ query: 'x' });
  assert.equal(a.ok, false);
  assert.equal(a.error, 'MODELSCOPE_RESPONSE_NOT_JSON');
  const quota = createModelScopeClient({ transport: fakeTransport(() => makeResponse({ status: 403, body: JSON.stringify({ success: false, code: 'QuotaLimitExceed', message: 'limit 3000' }) })) });
  const b = await quota.search({ query: 'x' });
  assert.equal(b.ok, false);
  assert.equal(b.error, 'MODELSCOPE_QUOTA_LIMIT');
  assert.equal(b.status, 403);
});

test('model detail normalises owner, repo, visibility and readme', async () => {
  const transport = fakeTransport(({ url }) => {
    assert.equal(new URL(url).pathname, '/openapi/v1/models/Qwen/Qwen3-0.6B-GGUF');
    return makeResponse({ body: JSON.stringify({ success: true, data: { id: 'Qwen/Qwen3-0.6B-GGUF', owner: 'Qwen', repo_name: 'Qwen3-0.6B-GGUF', license: 'apache-2.0', visibility: 'public', gated: false, private: false, downloads: 10, likes: 2, readme: '# readme', tags: ['model_type:qwen3'], tasks: ['text-generation'] } }) });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.model({ owner: 'Qwen', repo: 'Qwen3-0.6B-GGUF' });
  assert.equal(r.ok, true);
  assert.equal(r.model.id, 'Qwen/Qwen3-0.6B-GGUF');
  assert.equal(r.model.visibility, 'public');
  assert.equal(r.model.readme, '# readme');
  assert.equal(r.model.owner, 'Qwen');
  assert.equal(r.model.repo, 'Qwen3-0.6B-GGUF');
});

test('file tree parses Data.Files rows and flags the 3000-entry truncation as incomplete', async () => {
  const rows = Array.from({ length: REPO_FILES_TRUNCATION_LIMIT }, (_, i) => ({
    Name: 'f' + i + '.gguf', Path: 'dir/f' + i + '.gguf', Type: 'blob', Size: i + 1, Sha256: sha(Buffer.from('x' + i)), IsLFS: true,
  }));
  const transport = fakeTransport(({ url }) => {
    const u = new URL(url);
    assert.equal(u.pathname, '/api/v1/models/owner/repo/repo/files');
    assert.equal(u.searchParams.get('Revision'), 'master');
    assert.equal(u.searchParams.get('Recursive'), 'true');
    assert.equal(u.searchParams.get('Root'), '');
    return makeResponse({ body: JSON.stringify({ Code: 200, Success: true, Data: { Files: rows } }) });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.files({ owner: 'owner', repo: 'repo' });
  assert.equal(r.ok, true);
  assert.equal(r.count, 3000);
  assert.equal(r.truncated, true);
  assert.equal(r.complete, false);
});

test('the truncation detector is pure and marks only a listing at or above the cap', () => {
  assert.equal(REPO_FILES_TRUNCATION_LIMIT, 3000);
  assert.equal(detectTruncation(new Array(2999).fill({})).truncated, false);
  assert.equal(detectTruncation(new Array(3000).fill({})).truncated, true);
  assert.equal(detectTruncation(new Array(3001).fill({})).truncated, true);
  assert.equal(detectTruncation([]).truncated, false);
});

test('download and resolve URLs follow the verified ModelScope forms', () => {
  const client = createModelScopeClient({ transport: fakeTransport(() => makeResponse()) });
  assert.equal(
    client.downloadUrl({ owner: 'Qwen', repo: 'Qwen3-0.6B-GGUF', revision: 'master', path: 'Folder/My File.gguf' }),
    'https://modelscope.cn/api/v1/models/Qwen/Qwen3-0.6B-GGUF/repo?Revision=master&FilePath=Folder%2FMy+File.gguf'
  );
  assert.equal(
    client.resolveUrl({ owner: 'Qwen', repo: 'Qwen3-0.6B-GGUF', revision: 'master', path: 'Folder/My File.gguf' }),
    'https://modelscope.cn/models/Qwen/Qwen3-0.6B-GGUF/resolve/master/Folder/My%20File.gguf'
  );
});

test('linkedEtag reads X-Linked-Etag from the resolve HEAD response', async () => {
  const expected = sha(Buffer.from('abc'));
  const transport = fakeTransport(({ url, method }) => {
    assert.equal(method, 'HEAD');
    assert.equal(new URL(url).pathname, '/models/Qwen/Qwen3-0.6B-GGUF/resolve/master/README.md');
    return makeResponse({ headers: { 'X-Linked-Etag': '"' + expected + '"' } });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.linkedEtag({ owner: 'Qwen', repo: 'Qwen3-0.6B-GGUF', revision: 'master', path: 'README.md' });
  assert.equal(r.ok, true);
  assert.equal(r.sha256, expected);
});

test('a valid Range answered HTTP 200 with Content-Range resumes from the partial offset', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-client-'));
  const dest = path.join(dir, 'w.gguf.part');
  const full = Buffer.from('0123456789abcdefghij');
  fs.writeFileSync(dest, full.subarray(0, 10));
  const transport = fakeTransport(({ url, headers }) => {
    assert.equal(headers.Range, 'bytes=10-19');
    assert.equal(new URL(url).searchParams.get('FilePath'), 'weights/w.gguf');
    // VERIFIED TRAP: a valid Range answers HTTP 200, not 206.
    return makeResponse({
      status: 200,
      headers: { 'Content-Range': 'bytes 10-19/20', 'Content-Length': '10', 'Content-Type': 'application/octet-stream' },
      body: full.subarray(10),
    });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.downloadFile({ owner: 'o', repo: 'r', path: 'weights/w.gguf', dest, size: 20 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.resumed, true);
  assert.equal(r.status, 200);
  assert.equal(r.content_range.start, 10);
  assert.equal(r.bytes_total, 20);
  assert.equal(fs.readFileSync(dest).toString(), full.toString());
});

test('a 200 without Content-Range is a full body: the partial is restarted, never appended', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-client-'));
  const dest = path.join(dir, 'w.gguf.part');
  const full = Buffer.from('0123456789abcdefghij');
  const short = full.subarray(0, 10);
  // A short body with no Content-Range is refused as truncated.
  fs.writeFileSync(dest, Buffer.from('garbage-old-partial'));
  const transport = fakeTransport(({ headers }) => {
    assert.match(String(headers.Range), /^bytes=\d+-19$/);
    return makeResponse({ status: 200, body: short });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.downloadFile({ owner: 'o', repo: 'r', path: 'w.gguf', dest, size: 20 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'MODELSCOPE_DOWNLOAD_TRUNCATED');
  // A complete full body restarts the file instead of appending to the partial.
  fs.writeFileSync(dest, short);
  const transport2 = fakeTransport(() => makeResponse({ status: 200, headers: { 'Content-Length': '20' }, body: full }));
  const client2 = createModelScopeClient({ transport: transport2 });
  const r2 = await client2.downloadFile({ owner: 'o', repo: 'r', path: 'w.gguf', dest, size: 20 });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.resumed, false);
  assert.equal(fs.readFileSync(dest).toString(), full.toString());
});

test('a stale partial larger than the expected size is discarded before any range request', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-client-'));
  const dest = path.join(dir, 'w.gguf.part');
  const full = Buffer.from('1234567890');
  fs.writeFileSync(dest, Buffer.from('this partial is far too large for the file'));
  let sawRange = null;
  const transport = fakeTransport(({ headers }) => {
    sawRange = headers.Range ?? null;
    return makeResponse({ status: 200, headers: { 'Content-Length': '10' }, body: full });
  });
  const client = createModelScopeClient({ transport });
  const r = await client.downloadFile({ owner: 'o', repo: 'r', path: 'w.gguf', dest, size: 10 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(sawRange, null, 'past-EOF would answer 200 with 0 bytes, so no Range is sent');
  assert.equal(fs.readFileSync(dest).toString(), full.toString());
});

test('an HTML error page served with 200 is refused, not written as weight data', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-client-'));
  const dest = path.join(dir, 'w.gguf.part');
  const transport = fakeTransport(() => makeResponse({ status: 200, headers: { 'Content-Type': 'text/html' }, body: '<html>login</html>' }));
  const client = createModelScopeClient({ transport });
  const r = await client.downloadFile({ owner: 'o', repo: 'r', path: 'w.gguf', dest, size: 10 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'MODELSCOPE_DOWNLOAD_NOT_BINARY');
  assert.equal(fs.existsSync(dest), false);
});

test('a Content-Range that does not start at the partial offset is refused', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-client-'));
  const dest = path.join(dir, 'w.gguf.part');
  fs.writeFileSync(dest, Buffer.from('0123456789'));
  const transport = fakeTransport(() => makeResponse({ status: 200, headers: { 'Content-Range': 'bytes 5-19/20', 'Content-Length': '15' }, body: Buffer.alloc(15) }));
  const client = createModelScopeClient({ transport });
  const r = await client.downloadFile({ owner: 'o', repo: 'r', path: 'w.gguf', dest, size: 20 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'MODELSCOPE_CONTENT_RANGE_MISMATCH');
});

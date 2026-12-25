import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

import { searchModels, modelFiles, installModel } from '../src/huggingface/index.js';
import { listInstalledModels, installedModelServability } from '../src/modelscope/install.mjs';
import { createHfPanel } from '../src/ui/desktop/hf-panel.js';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-slice-'));
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ } });

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function headersOf(map = {}) {
  const lower = {};
  for (const [k, v] of Object.entries(map)) lower[k.toLowerCase()] = v;
  return {
    get: (name) => {
      const k = String(name).toLowerCase();
      return Object.prototype.hasOwnProperty.call(lower, k) ? String(lower[k]) : null;
    },
  };
}

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body), 'utf8');
  const text = buf.toString('utf8');
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: headersOf(headers),
    body: (async function* () { yield buf; })(),
    async json() { return JSON.parse(text); },
    async text() { return text; },
  };
}

function bodyResponse(body, { status = 200, headers = {} } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: headersOf({ 'content-type': 'application/octet-stream', ...headers }),
    body: (async function* () { yield buf; })(),
    async arrayBuffer() { return buf; },
    async text() { return buf.toString('utf8'); },
  };
}

test('searchModels returns the fields the API gave, invents nothing, and fails by name on a network error', async () => {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    return jsonResponse([
      { id: 'acme/Model-GGUF', downloads: 321, likes: 12, gated: false, pipeline_tag: 'text-generation', tags: ['gguf', 'license:apache-2.0'] },
      { id: 'min/Only-Id' },
    ]);
  };
  const r = await searchModels({ query: '  Qwen3 ', limit: 5, fetchImpl });
  assert.equal(r.ok, true);
  assert.equal(r.query, 'Qwen3');
  const u = new URL(calls[0].url);
  assert.equal(u.origin + u.pathname, 'https://huggingface.co/api/models');
  assert.equal(u.searchParams.get('search'), 'Qwen3');
  assert.equal(u.searchParams.get('filter'), 'gguf');
  assert.equal(u.searchParams.get('limit'), '5');
  assert.equal(u.searchParams.get('full'), 'false');
  const headerNames = Object.keys(calls[0].opts.headers || {}).map((k) => k.toLowerCase());
  assert.equal(headerNames.includes('authorization'), false, 'the search is anonymous: no token header');
  assert.equal(r.results.length, 2);
  assert.deepEqual(r.results[0], {
    id: 'acme/Model-GGUF',
    licence: 'apache-2.0',
    downloads: 321,
    likes: 12,
    gated: false,
    tags: ['gguf', 'license:apache-2.0'],
    pipeline: 'text-generation',
  });
  const b = r.results[1];
  assert.equal(b.id, 'min/Only-Id');
  assert.equal(b.licence, null);
  assert.equal(b.downloads, null);
  assert.equal(b.likes, null);
  assert.equal(b.gated, null);
  assert.equal(b.tags, null);
  assert.equal(b.pipeline, null);

  const failing = await searchModels({
    query: 'x',
    fetchImpl: async () => { throw new Error('getaddrinfo ENOTFOUND huggingface.co'); },
  });
  assert.equal(failing.ok, false);
  assert.equal(failing.error, 'HF_NETWORK_ERROR');
  assert.deepEqual(failing.results, []);
  assert.equal(failing.ok === true && failing.results.length === 0, false, 'a network failure is never an empty success');

  const http = await searchModels({ query: 'x', fetchImpl: async () => jsonResponse({ error: 'busy' }, { status: 503 }) });
  assert.equal(http.ok, false);
  assert.equal(http.error, 'HF_HTTP_ERROR');
  assert.equal(http.status, 503);
});

test('modelFiles reports a gated repo by name and never as an empty file list', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    return jsonResponse({ id: 'org/Gated-GGUF', gated: 'manual', private: false, tags: ['license:gemma', 'gguf'] });
  };
  const r = await modelFiles({ owner: 'org', repo: 'Gated-GGUF', fetchImpl });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'HF_REPO_GATED');
  assert.equal(r.gated, true);
  assert.equal(r.files, null, 'a gated repo is not an empty successful listing');
  assert.equal(r.id, 'org/Gated-GGUF');
  assert.equal(r.licence, 'gemma');
  assert.equal(r.verdict, 'GATED');
  assert.match(String(r.verdict_line), /^GATED/);
  assert.equal(calls.length, 1, 'the tree is not requested for a gated repo');
  assert.equal(calls[0], 'https://huggingface.co/api/models/org/Gated-GGUF');
});

test('modelFiles uses only the LFS oid as sha256 and names a network failure', async () => {
  const hash = sha(Buffer.from('weights'));
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) return jsonResponse({ id: 'org/Repo', gated: false, private: false, tags: ['license:mit', 'gguf'] });
    const u = new URL(String(url));
    assert.equal(u.pathname, '/api/models/org/Repo/tree/main');
    assert.equal(u.searchParams.get('recursive'), 'true');
    return jsonResponse([
      { type: 'file', path: 'repo-Q4_K_M.gguf', size: 1234, lfs: { oid: hash, size: 1234, pointerSize: 134 } },
      { type: 'file', path: 'README.md', size: 42, oid: 'a'.repeat(40) },
      { type: 'directory', path: 'sub' },
    ]);
  };
  const r = await modelFiles({ owner: 'org', repo: 'Repo', fetchImpl });
  assert.equal(r.ok, true);
  assert.equal(r.id, 'org/Repo');
  assert.equal(r.licence, 'mit');
  assert.equal(r.gated, false);
  assert.equal(r.files.length, 2, 'directories are not files');
  const lfsFile = r.files.find((f) => f.path === 'repo-Q4_K_M.gguf');
  assert.deepEqual(lfsFile, { path: 'repo-Q4_K_M.gguf', bytes: 1234, sha256: hash, lfs: true });
  const readme = r.files.find((f) => f.path === 'README.md');
  assert.equal(readme.sha256, null, 'a git blob oid is a SHA-1, not a publisher SHA-256');
  assert.equal(readme.lfs, false);
  assert.equal(readme.bytes, 42);

  const net = await modelFiles({ owner: 'org', repo: 'Repo', fetchImpl: async () => { throw new Error('socket hang up'); } });
  assert.equal(net.ok, false);
  assert.equal(net.error, 'HF_NETWORK_ERROR');
  assert.equal(net.files, null);
});

test('installModel refuses C: by name before any network or disk action', async () => {
  let called = 0;
  const fetchImpl = async () => { called++; return jsonResponse({}); };
  const neverRoot = path.join(TMP, 'never');
  for (const drive of ['C', 'C:', 'c']) {
    const r = await installModel({ owner: 'o', repo: 'r', file: 'model.gguf', drive, fetchImpl, roots: { E: neverRoot } });
    assert.equal(r.ok, false, 'drive ' + drive);
    assert.equal(r.error, 'TARGET_DRIVE_FORBIDDEN');
    assert.equal(r.registered, false);
    assert.match(String(r.detail), /C:/);
  }
  assert.equal(called, 0, 'no request is made before the drive is accepted');
  assert.equal(fs.existsSync(neverRoot), false);
});

test('installModel refuses a file with no publisher hash and never downloads it', async () => {
  const hash = sha(Buffer.from('weights'));
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) return jsonResponse({ id: 'o/unhashed', gated: false, private: false, tags: ['license:mit'] });
    return jsonResponse([
      { type: 'file', path: 'no-hash.gguf', size: 100, oid: 'b'.repeat(40) },
      { type: 'file', path: 'with-hash.gguf', size: 100, lfs: { oid: hash, size: 100 } },
    ]);
  };
  const root = path.join(TMP, 'unhashed-root');
  const r = await installModel({ owner: 'o', repo: 'unhashed', file: 'no-hash.gguf', drive: 'E', fetchImpl, roots: { E: root } });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_PUBLISHER_HASH');
  assert.equal(r.registered, false);
  assert.equal(calls.some((u) => u.includes('/resolve/')), false, 'nothing is downloaded without a publisher hash');
  assert.equal(fs.existsSync(root), false);
});

test('installModel refuses a hash mismatch, leaves the bytes as .bad and registers nothing', async () => {
  const body = Buffer.from('these bytes are not what the publisher published');
  const publisherHash = sha(Buffer.from('the real published weights'));
  const owner = 'o';
  const repo = 'mismatch';
  const root = path.join(TMP, 'root-bad');
  const fetchImpl = async (url) => {
    const u = new URL(String(url));
    if (u.pathname === '/api/models/' + owner + '/' + repo) {
      return jsonResponse({ id: owner + '/' + repo, gated: false, private: false, tags: ['license:mit'] });
    }
    if (u.pathname === '/api/models/' + owner + '/' + repo + '/tree/main') {
      return jsonResponse([{ type: 'file', path: 'model.gguf', size: body.length, lfs: { oid: publisherHash, size: body.length } }]);
    }
    if (u.pathname === '/' + owner + '/' + repo + '/resolve/main/model.gguf') {
      return bodyResponse(body, { headers: { 'content-length': String(body.length) } });
    }
    throw new Error('unexpected url ' + url);
  };
  const r = await installModel({ owner, repo, file: 'model.gguf', drive: 'E', fetchImpl, roots: { E: root } });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'HASH_MISMATCH');
  assert.equal(r.registered, false);
  assert.equal(r.expected, publisherHash);
  assert.equal(r.actual, sha(body));
  const dir = path.join(root, owner + '__' + repo);
  const finalPath = path.join(dir, 'model.gguf');
  assert.equal(fs.existsSync(finalPath), false, 'nothing is placed under the final name');
  assert.equal(fs.existsSync(finalPath + '.partial'), false, 'the partial is moved aside');
  assert.equal(fs.existsSync(finalPath + '.bad'), true, 'the bytes are kept as .bad');
  assert.deepEqual(fs.readFileSync(finalPath + '.bad'), body);
  const models = listInstalledModels().models;
  assert.equal(models.some((m) => m.repo === owner + '/' + repo), false, 'nothing is registered');
});

test('installModel verifies the publisher LFS hash and registers the model UNCERTIFIED (never certified)', async () => {
  const body = Buffer.concat([Buffer.from('GGUF-ish payload '), crypto.randomBytes(64)]);
  const hash = sha(body);
  const owner = 'org';
  const repo = 'good';
  const root = path.join(TMP, 'root-good');
  const progress = [];
  const fetchImpl = async (url) => {
    const u = new URL(String(url));
    if (u.pathname === '/api/models/' + owner + '/' + repo) {
      return jsonResponse({ id: owner + '/' + repo, gated: false, private: false, tags: ['license:apache-2.0'] });
    }
    if (u.pathname === '/api/models/' + owner + '/' + repo + '/tree/main') {
      return jsonResponse([{ type: 'file', path: 'model-Q4_K_M.gguf', size: body.length, lfs: { oid: hash, size: body.length } }]);
    }
    if (u.pathname === '/' + owner + '/' + repo + '/resolve/main/model-Q4_K_M.gguf') {
      const half = Math.floor(body.length / 2);
      return {
        status: 200,
        ok: true,
        headers: headersOf({ 'content-type': 'application/octet-stream', 'content-length': String(body.length) }),
        body: (async function* () { yield body.subarray(0, half); yield body.subarray(half); })(),
        async text() { return body.toString('utf8'); },
      };
    }
    throw new Error('unexpected url ' + url);
  };
  const r = await installModel({
    owner, repo, file: 'model-Q4_K_M.gguf', drive: 'E', fetchImpl,
    onProgress: (p) => progress.push(p),
    roots: { E: root },
  });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.registered, true);
  assert.equal(r.certification, 'UNCERTIFIED');
  assert.equal(r.servable, false);
  assert.equal(r.sha256, hash);
  assert.equal(r.bytes, body.length);
  const expectedPath = path.join(root, owner + '__' + repo, 'model-Q4_K_M.gguf');
  assert.equal(r.path, expectedPath);
  assert.deepEqual(fs.readFileSync(expectedPath), body);
  assert.equal(fs.existsSync(expectedPath + '.partial'), false);
  assert.ok(progress.length >= 1);
  assert.equal(progress[progress.length - 1].bytes_total, body.length);

  const installed = listInstalledModels().models.find((m) => m.id === r.id);
  assert.ok(installed, 'the record is present in the ModelScope installed index');
  assert.equal(installed.source, 'huggingface');
  assert.equal(installed.certification, 'UNCERTIFIED');
  assert.equal(installed.qualification_scope, 'UNCERTIFIED');
  assert.equal(installed.servable, false);
  assert.equal(installed.primary_sha256, hash);
  assert.equal(installed.repo, owner + '/' + repo);
  assert.equal(installed.revision, 'main');
  assert.equal(installed.license, 'apache-2.0');
  assert.equal(installed.publisher_hash_verified, true);
  assert.equal(installed.files[0].sha256, hash);
  const serv = installedModelServability(installed);
  assert.equal(serv.servable, false);
  assert.equal(serv.error, 'MODEL_UNCERTIFIED');
});

test('installModel resumes a .partial with a Range request and verifies the completed file', async () => {
  const body = Buffer.from('0123456789abcdefghij');
  const hash = sha(body);
  const owner = 'o';
  const repo = 'resume';
  const root = path.join(TMP, 'root-resume');
  const dir = path.join(root, owner + '__' + repo);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'model.gguf.partial'), body.subarray(0, 10));
  let sawRange = null;
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(String(url));
    if (u.pathname === '/api/models/' + owner + '/' + repo) {
      return jsonResponse({ id: owner + '/' + repo, gated: false, private: false, tags: [] });
    }
    if (u.pathname === '/api/models/' + owner + '/' + repo + '/tree/main') {
      return jsonResponse([{ type: 'file', path: 'model.gguf', size: body.length, lfs: { oid: hash, size: body.length } }]);
    }
    if (u.pathname === '/' + owner + '/' + repo + '/resolve/main/model.gguf') {
      const headers = opts.headers || {};
      const range = headers.Range || headers.range || null;
      sawRange = range;
      if (range) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(range);
        const start = Number(m[1]);
        const slice = body.subarray(start);
        return bodyResponse(slice, {
          status: 206,
          headers: {
            'content-range': 'bytes ' + start + '-' + (body.length - 1) + '/' + body.length,
            'content-length': String(slice.length),
          },
        });
      }
      return bodyResponse(body, { headers: { 'content-length': String(body.length) } });
    }
    throw new Error('unexpected url ' + url);
  };
  const r = await installModel({ owner, repo, file: 'model.gguf', drive: 'E', fetchImpl, roots: { E: root } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(sawRange, 'bytes=10-');
  assert.equal(r.sha256, hash);
  assert.equal(r.bytes, body.length);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'model.gguf')), body);
});

test('the desktop panel exports a controller that binds the hf-* element ids', async () => {
  assert.equal(typeof createHfPanel, 'function');
  const ids = [
    'hf-note', 'hf-search-form', 'hf-query', 'hf-search-btn', 'hf-status', 'hf-results',
    'hf-detail', 'hf-model-id', 'hf-license', 'hf-listing', 'hf-files', 'hf-drive',
    'hf-install', 'hf-install-note',
  ];
  const elements = new Map();
  for (const id of ids) {
    const listeners = {};
    elements.set(id, {
      id,
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      type: id === 'hf-search-btn' ? 'submit' : '',
      children: [],
      firstChild: null,
      listeners,
      addEventListener(type, fn) { listeners[type] = fn; },
      appendChild(child) { this.children.push(child); },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); },
    });
  }
  const document = {
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => ({
      tagName: tag, textContent: '', className: '', type: '', value: '', disabled: false, title: '',
      children: [],
      addEventListener() {},
      appendChild(child) { this.children.push(child); },
      removeChild() {},
    }),
  };
  const fakeFetch = async (url) => {
    if (String(url) === '/api/session') return { status: 200, text: async () => JSON.stringify({ csrf: 'tok' }) };
    return { status: 200, text: async () => JSON.stringify({ ok: true, results: [] }) };
  };
  const panel = createHfPanel({ document, fetch: fakeFetch });
  await panel.boot();
  assert.ok(elements.get('hf-search-form').listeners.submit, 'the search form submit is bound');
  assert.ok(elements.get('hf-install').listeners.click, 'the install button is bound');
  assert.match(elements.get('hf-note').textContent, /UNCERTIFIED/);
  assert.equal(elements.get('hf-search-btn').listeners.click, undefined, 'a submit button is not double-bound');
  await panel.search('qwen');
  assert.match(elements.get('hf-status').textContent, /search read/);
  const required = ['hf-query', 'hf-status', 'hf-results', 'hf-detail', 'hf-model-id', 'hf-license', 'hf-listing', 'hf-files', 'hf-drive', 'hf-install-note'];
  for (const id of required) assert.ok(elements.has(id), id + ' is part of the bound panel contract');
});
test('a download that stops delivering bytes fails fast, names the stall, and stays resumable', async () => {
  const body = Buffer.from('weights that stop arriving');
  const publisherHash = sha(body);
  const owner = 'o';
  const repo = 'stall';
  const root = path.join(TMP, 'root-stall');
  const fetchImpl = async (url) => {
    const u = new URL(String(url));
    if (u.pathname === '/api/models/' + owner + '/' + repo) {
      return jsonResponse({ id: owner + '/' + repo, gated: false, private: false, tags: ['license:mit'] });
    }
    if (u.pathname === '/api/models/' + owner + '/' + repo + '/tree/main') {
      return jsonResponse([{ type: 'file', path: 'model.gguf', size: body.length, lfs: { oid: publisherHash, size: body.length } }]);
    }
    if (u.pathname === '/' + owner + '/' + repo + '/resolve/main/model.gguf') {
      return {
        status: 200,
        ok: true,
        headers: headersOf({ 'content-type': 'application/octet-stream', 'content-length': String(body.length) }),
        body: (async function* () { yield body.subarray(0, 4); await new Promise(() => {}); })(),
        async arrayBuffer() { return body; },
        async text() { return body.toString('utf8'); },
      };
    }
    throw new Error('unexpected url ' + url);
  };
  const r = await installModel({ owner, repo, file: 'model.gguf', drive: 'E', fetchImpl, roots: { E: root }, stallTimeoutMs: 120 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'HF_DOWNLOAD_INTERRUPTED');
  assert.match(String(r.detail), /HF_DOWNLOAD_STALLED/);
  assert.equal(r.resumable, true);
});

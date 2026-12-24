import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

import { createModelScopeClient } from '../src/modelscope/client.mjs';
import {
  installModel, resolveTargetDir, readGgufHeader, listInstalledModels,
  installedModelServability, registerInstalledModel,
} from '../src/modelscope/install.mjs';
import { admitTier } from '../src/models/roster.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-install-'));
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ } });

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function headersOf(map = {}) {
  const lower = {};
  for (const [k, v] of Object.entries(map)) lower[k.toLowerCase()] = v;
  return { get: (name) => { const k = String(name).toLowerCase(); return Object.prototype.hasOwnProperty.call(lower, k) ? String(lower[k]) : null; } };
}
function response({ status = 200, headers = {}, body = Buffer.alloc(0) } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  return {
    status,
    headers: headersOf(headers),
    body: (async function* () { if (buf.length) yield buf; })(),
    async buffer() { return buf; },
    async text() { return buf.toString('utf8'); },
  };
}

function ggufHeaderBuffer({ architecture = 'gemma4', splitCount = null } = {}) {
  const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
  const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
  const str = (s) => { const b = Buffer.from(String(s), 'utf8'); return Buffer.concat([u64(b.length), b]); };
  const entries = [];
  if (architecture !== undefined) entries.push(Buffer.concat([str('general.architecture'), u32(8), str(architecture)]));
  if (splitCount !== null) entries.push(Buffer.concat([str('split.count'), u32(4), u32(splitCount)]));
  // An array value must be skipped by the parser, like the tokenizer arrays in real files.
  const arrayTokens = Buffer.concat([u32(9), u32(8), u64(2), str('hello'), str('world')]);
  entries.push(Buffer.concat([str('tokenizer.ggml.tokens'), arrayTokens]));
  return Buffer.concat([
    Buffer.from('GGUF', 'ascii'), u32(3), u64(0), u64(entries.length),
    ...entries,
  ]);
}

function site({ owner = 'o', repo = 'r', detail = {}, files = [], bodies = {}, etagFor = null, truncate = false } = {}) {
  const calls = [];
  const fullDetail = { id: owner + '/' + repo, owner, repo_name: repo, license: 'apache-2.0', visibility: 'public', private: false, gated: false, downloads: 10, likes: 2, tags: ['library:gguf', 'model_type:gemma4'], tasks: ['text-generation'], ...detail };
  const treeRows = truncate
    ? Array.from({ length: 3000 }, (_, i) => ({ Name: 'f' + i + '.gguf', Path: 'f' + i + '.gguf', Type: 'blob', Size: 1, Sha256: sha(Buffer.from('t' + i)), IsLFS: true }))
    : files;
  const transport = {
    calls,
    async request({ url, method = 'GET', headers = {} }) {
      const u = new URL(url);
      calls.push({ url, method, headers, pathname: u.pathname, search: u.search });
      if (u.pathname === '/openapi/v1/models/' + owner + '/' + repo) {
        return response({ body: JSON.stringify({ success: true, data: fullDetail }) });
      }
      if (u.pathname === '/api/v1/models/' + owner + '/' + repo + '/repo/files') {
        return response({ body: JSON.stringify({ Code: 200, Success: true, Data: { Files: treeRows } }) });
      }
      if (u.pathname === '/api/v1/models/' + owner + '/' + repo + '/repo') {
        const filePath = u.searchParams.get('FilePath');
        const body = bodies[filePath];
        if (!body) return response({ status: 404, body: JSON.stringify({ error: 'missing' }) });
        const range = headers.Range || headers.range;
        if (range) {
          const m = /^bytes=(\d+)-(\d+)$/.exec(range);
          if (m) {
            const start = Number(m[1]);
            const end = Number(m[2]);
            const slice = body.subarray(start, Math.min(end + 1, body.length));
            return response({
              status: 200,
              headers: { 'Content-Range': 'bytes ' + start + '-' + (start + slice.length - 1) + '/' + body.length, 'Content-Length': String(slice.length), 'Content-Type': 'application/octet-stream' },
              body: slice,
            });
          }
        }
        return response({ status: 200, headers: { 'Content-Length': String(body.length), 'Content-Type': 'application/octet-stream' }, body });
      }
      const prefix = '/models/' + owner + '/' + repo + '/resolve/master/';
      if (u.pathname.startsWith(prefix) && method === 'HEAD') {
        const filePath = decodeURIComponent(u.pathname.slice(prefix.length));
        const etag = etagFor ? etagFor(filePath) : (bodies[filePath] ? sha(bodies[filePath]) : null);
        if (etag === null) return response({ status: 404 });
        return response({ status: 200, headers: { 'X-Linked-Etag': '"' + etag + '"' } });
      }
      return response({ status: 404, body: JSON.stringify({ error: 'not found', path: u.pathname }) });
    },
  };
  return { transport, detail: fullDetail };
}

const noSpaceLimit = () => ({ bsize: 4096, bavail: BigInt(1000000000) });

test('GGUF header parser reads general.architecture and split.count and skips arrays', () => {
  const file = path.join(TMP, 'header-' + Date.now() + '.gguf');
  fs.writeFileSync(file, Buffer.concat([ggufHeaderBuffer({ architecture: 'lfm3', splitCount: 2 }), Buffer.from('payload')]));
  const h = readGgufHeader(file);
  assert.equal(h.ok, true);
  assert.equal(h.magic, 'GGUF');
  assert.equal(h.architecture, 'lfm3');
  assert.equal(h.split_count, 2);
  const bad = path.join(TMP, 'bad-' + Date.now() + '.gguf');
  fs.writeFileSync(bad, Buffer.from('NOTGGUFHEADER'));
  const hb = readGgufHeader(bad);
  assert.equal(hb.ok, false);
  assert.equal(hb.error, 'GGUF_HEADER_INVALID');
});

test('a drive other than E: or L: is refused, and C: is never a target', async () => {
  const roots = { E: path.join(TMP, 'root-e'), L: path.join(TMP, 'root-l'), C: path.join(TMP, 'root-c') };
  const c = resolveTargetDir({ drive: 'C', owner: 'o', repo: 'r', quant: 'q', roots });
  assert.equal(c.ok, false);
  assert.equal(c.error, 'TARGET_DRIVE_FORBIDDEN');
  for (const drive of ['C:', 'D', 'Z', '']) {
    const r = resolveTargetDir({ drive, owner: 'o', repo: 'r', quant: 'q', roots });
    assert.equal(r.ok, false, 'drive ' + drive);
    assert.equal(r.error, 'TARGET_DRIVE_FORBIDDEN');
  }
  const e = resolveTargetDir({ drive: 'e', owner: 'o', repo: 'r', quant: 'q', roots });
  assert.equal(e.ok, true);
  assert.equal(e.drive, 'E');
  assert.equal(path.dirname(e.dir), roots.E);
  const l = resolveTargetDir({ drive: 'L', owner: 'o', repo: 'r', quant: 'q', roots });
  assert.equal(l.ok, true);
  let called = 0;
  const untouched = { model: async () => { called++; return { ok: false }; }, files: async () => { called++; return { ok: false }; } };
  const res = await installModel({ client: untouched, owner: 'o', repo: 'r', quant: 'q', drive: 'C', roots, stateDir: path.join(TMP, 'state-c') });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'TARGET_DRIVE_FORBIDDEN');
  assert.equal(called, 0, 'no network or disk action before the drive is accepted');
});

test('a successful install verifies SHA-256 and X-Linked-Etag, reads the header, and registers UNCERTIFIED that cannot serve', async () => {
  const owner = 'o';
  const repo = 'success';
  const body = Buffer.concat([ggufHeaderBuffer({ architecture: 'gemma4' }), Buffer.from('weights-payload')]);
  const tree = [{ Name: 'Model-Q4_K_M.gguf', Path: 'Model-Q4_K_M.gguf', Type: 'blob', Size: body.length, Sha256: sha(body), IsLFS: true }];
  const { transport } = site({ owner, repo, files: tree, bodies: { 'Model-Q4_K_M.gguf': body } });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-success') };
  const stateDir = path.join(TMP, 'state-success');
  const res = await installModel({
    client, owner, repo, quant: 'Model-Q4_K_M', drive: 'E', roots, stateDir, statfs: noSpaceLimit,
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  const inst = res.installed;
  assert.equal(inst.certification, 'UNCERTIFIED');
  assert.equal(inst.servable, false);
  assert.equal(inst.architecture, 'gemma4');
  assert.equal(inst.publisher_hash_verified, true);
  assert.equal(inst.linked_etag_checked, true);
  const finalFile = path.join(inst.directory, 'Model-Q4_K_M.gguf');
  assert.equal(fs.existsSync(finalFile), true);
  assert.equal(fs.existsSync(finalFile + '.part'), false);
  assert.equal(sha(fs.readFileSync(finalFile)), sha(body));
  const listed = listInstalledModels({ stateDir });
  assert.equal(listed.models.length, 1);
  assert.equal(listed.models[0].id, inst.id);
  assert.equal(listed.models[0].certification, 'UNCERTIFIED');
  const servability = installedModelServability(listed.models[0]);
  assert.equal(servability.servable, false);
  assert.equal(servability.error, 'MODEL_UNCERTIFIED');
  // Not in the static roster, so the swap path cannot select it.
  const admit = await admitTier(inst.id);
  assert.equal(admit.ok, false);
  assert.equal(admit.error, 'UNKNOWN_TIER');
  // The installer never writes a certification pin.
  assert.equal(fs.existsSync(path.join(process.env.CIPHER_HOME, 'state', 'model-certifications.json')), false);
});

test('a SHA-256 mismatch against the tree refuses by file name, deletes the partial and registers nothing', async () => {
  const owner = 'o';
  const repo = 'mismatch';
  const body = Buffer.concat([ggufHeaderBuffer({ architecture: 'gemma4' }), Buffer.from('tampered')]);
  const listed = sha(Buffer.from('what-the-tree-declared'));
  const tree = [{ Name: 'Model-Q4_K_M.gguf', Path: 'Model-Q4_K_M.gguf', Type: 'blob', Size: body.length, Sha256: listed, IsLFS: true }];
  const { transport } = site({ owner, repo, files: tree, bodies: { 'Model-Q4_K_M.gguf': body } });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-mismatch') };
  const stateDir = path.join(TMP, 'state-mismatch');
  const res = await installModel({ client, owner, repo, quant: 'Model-Q4_K_M', drive: 'E', roots, stateDir, statfs: noSpaceLimit });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'HASH_MISMATCH');
  assert.match(res.detail, /Model-Q4_K_M\.gguf/);
  const dir = resolveTargetDir({ drive: 'E', owner, repo, quant: 'Model-Q4_K_M', roots }).dir;
  assert.equal(fs.existsSync(path.join(dir, 'Model-Q4_K_M.gguf')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Model-Q4_K_M.gguf.part')), false, 'the partial file is deleted');
  assert.equal(listInstalledModels({ stateDir }).models.length, 0);
});

test('an X-Linked-Etag disagreement with the tree is refused by file name and deletes the partial', async () => {
  const owner = 'o';
  const repo = 'etag';
  const body = Buffer.concat([ggufHeaderBuffer({ architecture: 'gemma4' }), Buffer.from('weights')]);
  const good = sha(body);
  const tree = [{ Name: 'Model-Q4_K_M.gguf', Path: 'Model-Q4_K_M.gguf', Type: 'blob', Size: body.length, Sha256: good, IsLFS: true }];
  const { transport } = site({ owner, repo, files: tree, bodies: { 'Model-Q4_K_M.gguf': body }, etagFor: () => sha(Buffer.from('different-etag')) });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-etag') };
  const stateDir = path.join(TMP, 'state-etag');
  const res = await installModel({ client, owner, repo, quant: 'Model-Q4_K_M', drive: 'E', roots, stateDir, statfs: noSpaceLimit });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'HASH_MISMATCH');
  assert.equal(res.source, 'X-Linked-Etag');
  assert.match(res.detail, /Model-Q4_K_M\.gguf/);
  const dir = resolveTargetDir({ drive: 'E', owner, repo, quant: 'Model-Q4_K_M', roots }).dir;
  assert.equal(fs.existsSync(path.join(dir, 'Model-Q4_K_M.gguf.part')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Model-Q4_K_M.gguf')), false);
  assert.equal(listInstalledModels({ stateDir }).models.length, 0);
});

test('an incomplete shard set is refused before any download (the Qwen4 lesson)', async () => {
  const owner = 'o';
  const repo = 'split-missing';
  const tree = [{ Name: 'Qwen4-Q4_K_M-00001-of-00002.gguf', Path: 'Qwen4-Q4_K_M-00001-of-00002.gguf', Type: 'blob', Size: 100, Sha256: sha(Buffer.from('shard1')), IsLFS: true }];
  const { transport } = site({ owner, repo, files: tree, bodies: {} });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-split-missing') };
  const stateDir = path.join(TMP, 'state-split-missing');
  const res = await installModel({ client, owner, repo, quant: 'Qwen4-Q4_K_M', drive: 'E', roots, stateDir, statfs: noSpaceLimit });
  assert.equal(res.ok, false);
  assert.equal(res.verdict, 'INCOMPLETE SPLIT');
  assert.equal(res.error, 'INCOMPLETE SPLIT');
  const downloads = transport.calls.filter((c) => c.pathname.endsWith('/repo'));
  assert.equal(downloads.length, 0, 'no shard is downloaded when its partner is absent');
  assert.equal(listInstalledModels({ stateDir }).models.length, 0);
});

test('a split set whose header split.count disagrees with the shard count is refused and staged parts are deleted', async () => {
  const owner = 'o';
  const repo = 'split-header';
  const b1 = Buffer.concat([ggufHeaderBuffer({ architecture: 'qwen4exp', splitCount: 3 }), Buffer.from('one')]);
  const b2 = Buffer.concat([ggufHeaderBuffer({ architecture: 'qwen4exp', splitCount: 3 }), Buffer.from('two')]);
  const tree = [
    { Name: 'Q-Q4-00001-of-00002.gguf', Path: 'Q-Q4-00001-of-00002.gguf', Type: 'blob', Size: b1.length, Sha256: sha(b1), IsLFS: true },
    { Name: 'Q-Q4-00002-of-00002.gguf', Path: 'Q-Q4-00002-of-00002.gguf', Type: 'blob', Size: b2.length, Sha256: sha(b2), IsLFS: true },
  ];
  const { transport } = site({ owner, repo, files: tree, bodies: { 'Q-Q4-00001-of-00002.gguf': b1, 'Q-Q4-00002-of-00002.gguf': b2 } });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-split-header') };
  const stateDir = path.join(TMP, 'state-split-header');
  const res = await installModel({ client, owner, repo, quant: 'Q-Q4', drive: 'E', roots, stateDir, statfs: noSpaceLimit });
  assert.equal(res.ok, false);
  assert.equal(res.verdict, 'INCOMPLETE SPLIT');
  assert.equal(res.error, 'INCOMPLETE SPLIT');
  const dir = resolveTargetDir({ drive: 'E', owner, repo, quant: 'Q-Q4', roots }).dir;
  assert.equal(fs.existsSync(path.join(dir, 'Q-Q4-00001-of-00002.gguf')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Q-Q4-00001-of-00002.gguf.part')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Q-Q4-00002-of-00002.gguf')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Q-Q4-00002-of-00002.gguf.part')), false);
  assert.equal(listInstalledModels({ stateDir }).models.length, 0);
});

test('an architecture the engine does not admit is refused after the header read and nothing is registered', async () => {
  const owner = 'o';
  const repo = 'arch';
  const body = Buffer.concat([ggufHeaderBuffer({ architecture: 'qwen3' }), Buffer.from('weights')]);
  const tree = [{ Name: 'Model-Q4_K_M.gguf', Path: 'Model-Q4_K_M.gguf', Type: 'blob', Size: body.length, Sha256: sha(body), IsLFS: true }];
  const { transport } = site({ owner, repo, files: tree, bodies: { 'Model-Q4_K_M.gguf': body } });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-arch') };
  const stateDir = path.join(TMP, 'state-arch');
  const res = await installModel({ client, owner, repo, quant: 'Model-Q4_K_M', drive: 'E', roots, stateDir, statfs: noSpaceLimit });
  assert.equal(res.ok, false);
  assert.equal(res.verdict, 'ARCHITECTURE NOT ADMITTED');
  assert.equal(res.error, 'ARCHITECTURE NOT ADMITTED');
  const dir = resolveTargetDir({ drive: 'E', owner, repo, quant: 'Model-Q4_K_M', roots }).dir;
  assert.equal(fs.existsSync(path.join(dir, 'Model-Q4_K_M.gguf')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Model-Q4_K_M.gguf.part')), false);
  assert.equal(listInstalledModels({ stateDir }).models.length, 0);
});

test('a truncated repository listing is refused before candidate building', async () => {
  const owner = 'o';
  const repo = 'truncated';
  const { transport } = site({ owner, repo, truncate: true });
  const client = createModelScopeClient({ transport });
  const roots = { E: path.join(TMP, 'root-truncated') };
  const stateDir = path.join(TMP, 'state-truncated');
  const res = await installModel({ client, owner, repo, quant: 'anything', drive: 'E', roots, stateDir, statfs: noSpaceLimit });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'LISTING_INCOMPLETE');
});

test('registration never overwrites a certified entry and an uncertified record cannot claim to serve', async () => {
  const stateDir = path.join(TMP, 'state-protect');
  const base = {
    schema: 'cipher-modelscope-install/1', id: 'modelscope-o-r-q', source: 'modelscope', repo: 'o/r', revision: 'master',
    quant: 'q', drive: 'E', directory: 'E:/models/o-r-q', architecture: 'gemma4', files: [{ path: 'q.gguf', local_path: 'E:/models/o-r-q/q.gguf', size: 10, sha256: sha(Buffer.from('q')) }],
    primary_sha256: sha(Buffer.from('q')), certification: 'UNCERTIFIED', servable: false,
  };
  const first = registerInstalledModel({ record: base, stateDir });
  assert.equal(first.ok, true);
  assert.equal(first.record.certification, 'UNCERTIFIED');
  // A record that claims certificate without a pin still cannot serve.
  const forged = { ...base, certification: 'CERTIFIED', servable: true };
  const serve = installedModelServability(forged);
  assert.equal(serve.servable, false);
  assert.equal(serve.error, 'MODEL_UNCERTIFIED');
  // Once certified on disk, re-registration must not overwrite it with uncertified state.
  const indexFile = path.join(stateDir, 'installed.json');
  const idx = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  idx.models[0].certification = 'CERTIFIED';
  fs.writeFileSync(indexFile, JSON.stringify(idx, null, 2));
  const again = registerInstalledModel({ record: base, stateDir });
  assert.equal(again.ok, false);
  assert.equal(again.error, 'CERTIFIED_ENTRY_PROTECTED');
});

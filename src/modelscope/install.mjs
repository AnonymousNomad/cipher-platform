// THE MODELSCOPE INSTALLER - download to E: or L:, verify, register UNCERTIFIED.
//
// It never writes to C:, never downloads without an explicit install call, and
// never serves anything. Verification before registration:
//   1. every file's SHA-256 equals the file-tree Sha256
//   2. X-Linked-Etag on the resolve path agrees with that hash (when served)
//   3. the GGUF header's general.architecture is in the admitted engine list
//   4. a split set's shard count equals the header's split.count
// A mismatch deletes the partial file by name and refuses. The record is written
// as UNCERTIFIED and servability always consults the existing certification pin.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from '../home.mjs';
import { certifiedDigests } from '../models/certification.mjs';
import {
  evaluateCompatibility, groupQuants, findQuantGroup, formatBytes,
  RESIDENT_CEILING_BYTES,
} from './compatibility.mjs';

export const MODELSCOPE_INSTALL_SCHEMA = 'cipher-modelscope-install/1';
export const INSTALLED_INDEX_SCHEMA = 'cipher-modelscope-installed/1';
export const DEFAULT_MODEL_ROOTS = Object.freeze({ E: 'E:\\models', L: 'L:\\models' });
export const ALLOWED_DRIVES = Object.freeze(['E', 'L']);
export const DEFAULT_RESERVE_BYTES = 1 * 1024 * 1024 * 1024;

const GGUF_SCALAR_SIZES = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };

export function normaliseDrive(drive) {
  const raw = String(drive ?? '').trim().replace(/:$/, '').trim();
  return /^[A-Za-z]$/.test(raw) ? raw.toUpperCase() : null;
}

export function resolveTargetDir({ drive, owner, repo, quant, roots = DEFAULT_MODEL_ROOTS } = {}) {
  const letter = normaliseDrive(drive);
  if (!letter || letter === 'C' || !ALLOWED_DRIVES.includes(letter)) {
    const label = drive === undefined || drive === null || drive === '' ? '(missing)' : String(drive);
    const why = letter === 'C' ? ' (C: is never a target)' : '';
    return { ok: false, error: 'TARGET_DRIVE_FORBIDDEN', detail: 'ModelScope installs go to E: or L: only; ' + label + ' is refused' + why };
  }
  const root = roots && roots[letter] ? String(roots[letter]) : null;
  if (!root) return { ok: false, error: 'TARGET_DRIVE_FORBIDDEN', detail: 'no models root is configured for drive ' + letter };
  const safePart = (value) => String(value ?? '').trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  const o = safePart(owner);
  const r = safePart(repo);
  const q = safePart(quant);
  if (!o || !r || !q) return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'owner, repo and quant must be non-empty names' };
  const dirName = o + '-' + r + '-' + q;
  const dir = path.join(root, dirName);
  const rootResolved = path.resolve(root);
  const dirResolved = path.resolve(dir);
  if (dirResolved !== rootResolved && !dirResolved.startsWith(rootResolved + path.sep)) {
    return { ok: false, error: 'TARGET_DRIVE_FORBIDDEN', detail: 'target escapes the models root' };
  }
  return { ok: true, drive: letter, root, dir, dir_name: dirName, safe: { owner: o, repo: r, quant: q } };
}

function installedIndexFile(stateDir) {
  const dir = stateDir ? String(stateDir) : homePath('state', 'modelscope');
  return path.join(dir, 'installed.json');
}

export function listInstalledModels({ stateDir = null } = {}) {
  const file = installedIndexFile(stateDir);
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const models = Array.isArray(parsed && parsed.models)
      ? parsed.models.filter((m) => m && typeof m === 'object')
      : [];
    return { schema: INSTALLED_INDEX_SCHEMA, file, models };
  } catch {
    return { schema: INSTALLED_INDEX_SCHEMA, file, models: [] };
  }
}

export function registerInstalledModel({ record, stateDir = null } = {}) {
  if (!record || typeof record !== 'object' || !record.id) {
    return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'a record id is required' };
  }
  const file = installedIndexFile(stateDir);
  const current = listInstalledModels({ stateDir });
  const existingIndex = current.models.findIndex((m) => m.id === record.id);
  if (existingIndex >= 0) {
    const existing = current.models[existingIndex];
    if (existing.certification === 'CERTIFIED' || existing.servable === true) {
      return { ok: false, error: 'CERTIFIED_ENTRY_PROTECTED', detail: 'an existing certified entry for ' + record.id + ' is never overwritten' };
    }
  }
  const stored = {
    schema: MODELSCOPE_INSTALL_SCHEMA,
    ...record,
    certification: 'UNCERTIFIED',
    qualification_scope: 'UNCERTIFIED',
    servable: false,
    registered_at: record.registered_at || new Date().toISOString(),
  };
  const models = current.models.slice();
  if (existingIndex >= 0) models[existingIndex] = stored;
  else models.push(stored);
  const index = { schema: INSTALLED_INDEX_SCHEMA, updated_at: new Date().toISOString(), models };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = file + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(temporary, JSON.stringify(index, null, 2), 'utf8');
  fs.renameSync(temporary, file);
  return { ok: true, record: stored };
}

// AN INSTALLED MODEL CANNOT SERVE. The only path to servable is an existing
// CERTIFIED pin in model-certifications.json whose digest matches the model.
export function installedModelServability(entry, { certified = null } = {}) {
  const record = entry && typeof entry === 'object' ? entry : {};
  const modelSha = String(
    record.primary_sha256
    || (Array.isArray(record.files) && record.files[0] && record.files[0].sha256)
    || ''
  ).toLowerCase();
  let digests = certified;
  if (!digests) {
    try { digests = certifiedDigests(); } catch { digests = new Map(); }
  }
  const pinned = Boolean(modelSha && digests && typeof digests.has === 'function' && digests.has(modelSha));
  if (!pinned || record.certification !== 'CERTIFIED') {
    return {
      servable: false,
      certification: 'UNCERTIFIED',
      error: 'MODEL_UNCERTIFIED',
      detail: 'the installed model is UNCERTIFIED and has no CERTIFIED pin in model-certifications.json; the installer never serves anything',
      pinned,
    };
  }
  return { servable: true, certification: 'CERTIFIED', error: null, pinned: true };
}

export function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

// Minimal GGUF header reader: magic, version, tensor/KV counts, then the KV
// pairs. Only general.architecture and split.count are captured; every other
// value (including tokenizer arrays) is skipped by type and length.
export function readGgufHeader(filePath, { maxBytes = 64 * 1024 * 1024 } = {}) {
  let buffer;
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return { ok: false, error: 'GGUF_HEADER_INVALID', detail: 'not a file' };
    const size = Math.min(st.size, maxBytes);
    buffer = Buffer.alloc(size);
    const fd = fs.openSync(filePath, 'r');
    try { fs.readSync(fd, buffer, 0, size, 0); } finally { fs.closeSync(fd); }
  } catch (error) {
    return { ok: false, error: 'GGUF_HEADER_INVALID', detail: String(error && error.message ? error.message : error) };
  }
  let offset = 0;
  const need = (n) => { if (offset + n > buffer.length) throw new Error('header truncated'); };
  const readU32 = () => { need(4); const v = buffer.readUInt32LE(offset); offset += 4; return v; };
  const readU64 = () => { need(8); const v = buffer.readBigUInt64LE(offset); offset += 8; return v; };
  const readString = () => {
    const len = Number(readU64());
    if (!Number.isFinite(len) || len < 0) throw new Error('bad string length');
    need(len);
    const value = buffer.subarray(offset, offset + len).toString('utf8');
    offset += len;
    return value;
  };
  const skip = (type) => {
    if (type === 8) {
      const len = Number(readU64());
      need(len);
      offset += len;
      return;
    }
    if (type === 9) {
      const elemType = readU32();
      const count = Number(readU64());
      if (elemType === 8) {
        for (let i = 0; i < count; i++) {
          const len = Number(readU64());
          need(len);
          offset += len;
        }
        return;
      }
      if (elemType === 9) throw new Error('nested arrays are not valid GGUF');
      const size = GGUF_SCALAR_SIZES[elemType];
      if (size === undefined) throw new Error('unknown GGUF value type ' + elemType);
      need(count * size);
      offset += count * size;
      return;
    }
    const size = GGUF_SCALAR_SIZES[type];
    if (size === undefined) throw new Error('unknown GGUF value type ' + type);
    need(size);
    offset += size;
  };
  try {
    need(4);
    const magic = buffer.subarray(0, 4).toString('ascii');
    offset = 4;
    if (magic !== 'GGUF') return { ok: false, error: 'GGUF_HEADER_INVALID', detail: 'magic ' + JSON.stringify(magic) };
    const version = readU32();
    const tensorCount = Number(readU64());
    const kvCount = Number(readU64());
    let architecture = null;
    let splitCount = null;
    let parsedKeys = 0;
    for (let i = 0; i < kvCount; i++) {
      const key = readString();
      const valueType = readU32();
      if (key === 'general.architecture') {
        if (valueType !== 8) throw new Error('general.architecture is not a string');
        architecture = readString();
        parsedKeys++;
        continue;
      }
      if (key === 'split.count') {
        if (valueType === 2) { need(2); splitCount = buffer.readUInt16LE(offset); offset += 2; parsedKeys++; continue; }
        if (valueType === 4) { splitCount = readU32(); parsedKeys++; continue; }
        if (valueType === 10) { splitCount = Number(readU64()); parsedKeys++; continue; }
      }
      skip(valueType);
    }
    return {
      ok: true,
      magic,
      version,
      tensor_count: tensorCount,
      kv_count: kvCount,
      architecture: architecture ? String(architecture).toLowerCase() : null,
      split_count: splitCount,
      parsed_keys: parsedKeys,
    };
  } catch (error) {
    return { ok: false, error: 'GGUF_HEADER_INVALID', detail: String(error && error.message ? error.message : error) };
  }
}

function cleanupParts(staged) {
  for (const item of staged) {
    try { if (item && item.partPath && fs.existsSync(item.partPath)) fs.unlinkSync(item.partPath); } catch { /* best effort */ }
  }
}

function nearestExisting(pathname) {
  let current = path.resolve(pathname);
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return current;
}

function defaultStatfs(pathname) {
  try {
    if (typeof fs.statfsSync !== 'function') return null;
    const stats = fs.statfsSync(nearestExisting(pathname));
    return { bsize: Number(stats.bsize), bavail: Number(stats.bavail) };
  } catch {
    return null;
  }
}

export async function installModel({
  client,
  owner,
  repo,
  quant,
  drive,
  revision = 'master',
  detail = null,
  tree = null,
  roots = DEFAULT_MODEL_ROOTS,
  stateDir = null,
  ceilingBytes = RESIDENT_CEILING_BYTES,
  reserveBytes = DEFAULT_RESERVE_BYTES,
  statfs = null,
  onProgress = null,
} = {}) {
  const o = String(owner ?? '').trim();
  const r = String(repo ?? '').trim();
  const q = String(quant ?? '').trim();
  if (!o || !r || !q) return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'owner, repo and quant are required' };
  // THE DRIVE GATE IS FIRST: no network and no disk write before E:/L: is accepted.
  const target = resolveTargetDir({ drive, owner: o, repo: r, quant: q, roots });
  if (!target.ok) return target;
  if (!client || typeof client.model !== 'function' || typeof client.files !== 'function' || typeof client.downloadFile !== 'function') {
    return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'a ModelScope client is required' };
  }
  const rev = String(revision || 'master');

  let detailRes = detail && typeof detail === 'object' ? { ok: true, model: detail } : null;
  if (!detailRes) {
    try { detailRes = await client.model({ owner: o, repo: r }); } catch (error) {
      return { ok: false, error: 'MODELSCOPE_HTTP_ERROR', detail: String(error && error.message ? error.message : error), stage: 'detail' };
    }
    if (!detailRes || detailRes.ok !== true || !detailRes.model) {
      return { ok: false, error: (detailRes && detailRes.error) || 'MODELSCOPE_HTTP_ERROR', detail: (detailRes && detailRes.detail) || null, stage: 'detail' };
    }
  }
  const model = detailRes.model;
  const hint = model.model_type ?? null;

  const gated = evaluateCompatibility({ model, files: null, architectureHint: hint, ceilingBytes });
  if (gated.verdict === 'GATED') {
    return { ok: false, error: gated.verdict, verdict: gated.verdict, verdict_line: gated.verdict_line, detail: gated.reason, stage: 'compatibility' };
  }

  let treeRes = tree && typeof tree === 'object' ? tree : null;
  if (!treeRes) {
    try { treeRes = await client.files({ owner: o, repo: r, revision: rev }); } catch (error) {
      return { ok: false, error: 'MODELSCOPE_HTTP_ERROR', detail: String(error && error.message ? error.message : error), stage: 'files' };
    }
    if (!treeRes || treeRes.ok !== true) {
      return { ok: false, error: (treeRes && treeRes.error) || 'MODELSCOPE_FILES_ERROR', detail: (treeRes && treeRes.detail) || null, stage: 'files' };
    }
  }
  if (treeRes.truncated === true || (Array.isArray(treeRes.files) && treeRes.files.length >= 3000)) {
    return {
      ok: false,
      error: 'LISTING_INCOMPLETE',
      detail: 'the ModelScope repository listing reached the 3,000-entry truncation limit; refusing to build a candidate from a partial listing',
      stage: 'files',
    };
  }

  const groups = groupQuants(treeRes.files);
  const group = findQuantGroup(groups, q);
  if (!group) {
    return {
      ok: false,
      error: 'QUANT_NOT_FOUND',
      detail: 'no GGUF quant named ' + q + ' in ' + o + '/' + r + '; available: ' + (groups.map((g) => g.key).join(', ') || 'none'),
      stage: 'compatibility',
      quants: groups.map((g) => g.key),
    };
  }

  const pre = evaluateCompatibility({ model, files: group.files, architectureHint: hint, ceilingBytes });
  if (!pre.ok) {
    return { ok: false, error: pre.verdict, verdict: pre.verdict, verdict_line: pre.verdict_line, detail: pre.reason, stage: 'compatibility' };
  }

  const finalPlan = group.files.map((f) => {
    const baseName = String(f.name || f.path.split(/[\\/]/).pop() || 'model.gguf');
    const finalPath = path.join(target.dir, baseName);
    return { file: f, finalPath, partPath: finalPath + '.part' };
  });
  for (const item of finalPlan) {
    if (fs.existsSync(item.finalPath)) {
      return { ok: false, error: 'TARGET_EXISTS', detail: 'refusing to overwrite existing model file ' + item.finalPath, stage: 'preflight' };
    }
  }

  const statfsImpl = typeof statfs === 'function' ? statfs : defaultStatfs;
  let space = null;
  try { space = statfsImpl(target.dir); } catch { space = null; }
  if (space && Number.isFinite(Number(space.bsize)) && space.bavail !== undefined && Number.isFinite(Number(space.bavail))) {
    const free = Number(space.bsize) * Number(space.bavail);
    const needed = group.total_bytes + (Number.isFinite(Number(reserveBytes)) ? Number(reserveBytes) : 0);
    if (free < needed) {
      return {
        ok: false,
        error: 'INSUFFICIENT_DISK_SPACE',
        detail: 'drive ' + target.drive + ': needs ' + formatBytes(needed) + ' free, has ' + formatBytes(free),
        need_bytes: needed,
        free_bytes: free,
        stage: 'preflight',
      };
    }
  }

  const staged = [];
  for (const item of finalPlan) {
    const f = item.file;
    const dl = await client.downloadFile({ owner: o, repo: r, path: f.path, dest: item.partPath, revision: rev, size: f.size });
    if (!dl || dl.ok !== true) {
      return {
        ok: false,
        error: (dl && dl.error) || 'MODELSCOPE_DOWNLOAD_FAILED',
        detail: (dl && dl.detail) || f.path,
        file: f.path,
        stage: 'download',
        resumable: !dl || dl.resumable !== false,
      };
    }
    let st = null;
    try { st = fs.statSync(item.partPath); } catch { st = null; }
    if (!st || st.size !== f.size) {
      try { fs.unlinkSync(item.partPath); } catch { /* best effort */ }
      return {
        ok: false,
        error: 'FILE_SIZE_MISMATCH',
        file: f.path,
        expected: f.size,
        actual: st ? st.size : null,
        detail: 'size mismatch for ' + f.path + ' — partial deleted',
        stage: 'verify',
      };
    }
    let actual = null;
    try { actual = await sha256File(item.partPath); } catch (error) {
      try { fs.unlinkSync(item.partPath); } catch { /* best effort */ }
      return { ok: false, error: 'MODELSCOPE_DOWNLOAD_FAILED', file: f.path, detail: 'hash read failed for ' + f.path + ': ' + String(error && error.message ? error.message : error), stage: 'verify' };
    }
    const expected = String(f.sha256 || '').toLowerCase();
    if (!expected || actual !== expected) {
      try { fs.unlinkSync(item.partPath); } catch { /* best effort */ }
      return {
        ok: false,
        error: 'HASH_MISMATCH',
        source: 'tree',
        file: f.path,
        expected,
        actual,
        detail: 'publisher SHA-256 mismatch for ' + f.path + ' — partial deleted',
        stage: 'verify',
      };
    }
    let linkedEtag = null;
    let etagChecked = false;
    if (typeof client.linkedEtag === 'function') {
      let etagRes = null;
      try { etagRes = await client.linkedEtag({ owner: o, repo: r, revision: rev, path: f.path }); } catch { etagRes = { ok: false }; }
      if (etagRes && etagRes.ok === true && etagRes.sha256) {
        etagChecked = true;
        linkedEtag = String(etagRes.sha256).toLowerCase();
        if (linkedEtag !== expected || linkedEtag !== actual) {
          try { fs.unlinkSync(item.partPath); } catch { /* best effort */ }
          return {
            ok: false,
            error: 'HASH_MISMATCH',
            source: 'X-Linked-Etag',
            file: f.path,
            expected,
            actual,
            linked_etag: linkedEtag,
            detail: 'X-Linked-Etag ' + linkedEtag + ' disagrees with the listed SHA-256 for ' + f.path + ' — partial deleted',
            stage: 'verify',
          };
        }
      }
    }
    staged.push({
      file: f,
      finalPath: item.finalPath,
      partPath: item.partPath,
      size: f.size,
      sha256: expected,
      linked_etag: linkedEtag,
      linked_etag_checked: etagChecked,
    });
    if (typeof onProgress === 'function') {
      try { onProgress({ file: f.path, index: staged.length, total: finalPlan.length }); } catch { /* ignore */ }
    }
  }

  const first = staged[0];
  const header = readGgufHeader(first.partPath);
  if (!header.ok) {
    cleanupParts(staged);
    return { ok: false, error: 'GGUF_HEADER_INVALID', detail: 'GGUF header invalid for ' + first.file.path + ': ' + (header.detail || 'unreadable'), stage: 'header' };
  }
  const post = evaluateCompatibility({
    model,
    files: group.files,
    architecture: header.architecture,
    headerRead: true,
    architectureHint: hint,
    splitHeaderCount: header.split_count,
    ceilingBytes,
  });
  if (!post.ok) {
    cleanupParts(staged);
    return { ok: false, error: post.verdict, verdict: post.verdict, verdict_line: post.verdict_line, detail: post.reason, stage: 'header' };
  }

  for (const item of staged) {
    try {
      fs.renameSync(item.partPath, item.finalPath);
    } catch (error) {
      cleanupParts(staged);
      return { ok: false, error: 'REGISTER_FAILED', detail: 'could not place ' + item.finalPath + ': ' + String(error && error.message ? error.message : error), stage: 'rename' };
    }
  }

  const id = 'modelscope-' + target.safe.owner + '-' + target.safe.repo + '-' + target.safe.quant;
  const record = {
    schema: MODELSCOPE_INSTALL_SCHEMA,
    id,
    source: 'modelscope',
    repo: o + '/' + r,
    revision: rev,
    quant: group.key,
    quant_label: group.label,
    drive: target.drive,
    directory: target.dir,
    architecture: post.architecture,
    split: post.split,
    total_bytes: group.total_bytes,
    license: model.license ?? null,
    files: staged.map((s) => ({
      path: s.file.path,
      local_path: s.finalPath,
      size: s.size,
      sha256: s.sha256,
      linked_etag: s.linked_etag,
      linked_etag_checked: s.linked_etag_checked,
    })),
    primary_sha256: staged[0].sha256,
    publisher_hash_verified: true,
    linked_etag_checked: staged.every((s) => s.linked_etag_checked),
    certification: 'UNCERTIFIED',
    qualification_scope: 'UNCERTIFIED',
    servable: false,
    registered_at: new Date().toISOString(),
    note: 'Installed from ModelScope and registered UNCERTIFIED. It cannot serve until the WS-3 certification battery (4/4) pins its digest in model-certifications.json.',
  };
  const registered = registerInstalledModel({ record, stateDir });
  if (!registered.ok) {
    return { ok: false, error: registered.error, detail: registered.detail || null, stage: 'register', installed: record };
  }
  const installed = registered.record;
  return {
    ok: true,
    kind: 'modelscope-install',
    installed,
    certification: 'UNCERTIFIED',
    servable: false,
    servability: installedModelServability(installed),
  };
}

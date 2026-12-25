// THE HUGGING FACE INSTALLER - download to E: or L:, verify the publisher
// LFS oid, register through the ModelScope installer as UNCERTIFIED.
//
// Order is deliberate and stops at the first refusal:
//   1. the drive gate (C: is refused by name, before network or disk)
//   2. the publisher hash (tree read; a file with no LFS oid is refused)
//   3. a full or Range-resumed download to <basename>.partial
//   4. SHA-256 of the downloaded bytes must equal the publisher LFS oid;
//      a mismatch renames the bytes to <basename>.bad and registers NOTHING
//   5. registration reuses registerInstalledModel from src/modelscope/install.mjs,
//      which writes the entry UNCERTIFIED, qualification_scope UNCERTIFIED and
//      servable false. This installer never serves anything and never certifies.

import fs from 'node:fs';
import path from 'node:path';
import {
  registerInstalledModel,
  installedModelServability,
  sha256File,
  normaliseDrive,
  ALLOWED_DRIVES,
  MODELSCOPE_INSTALL_SCHEMA,
} from '../modelscope/install.mjs';
import { modelFiles } from './model.js';
import { HF_BASE_URL } from './search.js';

export const HF_INSTALL_SCHEMA = 'cipher-huggingface-install/1';
export const DEFAULT_HF_ROOTS = Object.freeze({ E: 'E:\\CipherModels', L: 'L:\\CipherModels' });

function errorText(error) {
  return String(error && error.message ? error.message : error);
}

function headerOf(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    const value = headers.get(name);
    return value === undefined || value === null ? null : String(value);
  }
  const wanted = String(name).toLowerCase();
  if (headers instanceof Map) {
    for (const [k, v] of headers.entries()) if (String(k).toLowerCase() === wanted) return String(v);
    return null;
  }
  if (typeof headers === 'object') {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === wanted);
    return key === undefined ? null : String(headers[key]);
  }
  return null;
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

const SAFE_PART = (value) => String(value ?? '').trim()
  .replace(/[^A-Za-z0-9._-]+/g, '-')
  .replace(/^[-.]+|[-.]+$/g, '');

export function resolveHfTarget({ drive, owner, repo, file, roots = DEFAULT_HF_ROOTS } = {}) {
  const letter = normaliseDrive(drive);
  if (!letter || letter === 'C' || !ALLOWED_DRIVES.includes(letter)) {
    const label = drive === undefined || drive === null || drive === '' ? '(missing)' : String(drive);
    const why = letter === 'C' ? ' (C: is never a target)' : '';
    return {
      ok: false,
      error: 'TARGET_DRIVE_FORBIDDEN',
      detail: 'Hugging Face installs go to E: or L: only; ' + label + ' is refused' + why,
    };
  }
  const root = roots && roots[letter] ? String(roots[letter]) : null;
  if (!root) return { ok: false, error: 'TARGET_DRIVE_FORBIDDEN', detail: 'no models root is configured for drive ' + letter };

  const rawOwner = String(owner ?? '').trim();
  const rawRepo = String(repo ?? '').trim();
  const cleanFile = String(file ?? '').trim().replace(/\\/g, '/');
  if (!rawOwner || !rawRepo || !cleanFile || rawOwner.includes('/') || rawRepo.includes('/')) {
    return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'owner, repo and file are required' };
  }
  const segments = cleanFile.split('/');
  if (cleanFile.startsWith('/') || segments.some((s) => !s || s === '.' || s === '..')) {
    return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'file must be a relative repository path with no traversal' };
  }
  const o = SAFE_PART(rawOwner);
  const r = SAFE_PART(rawRepo);
  const baseRaw = segments[segments.length - 1];
  const base = SAFE_PART(baseRaw);
  if (!o || !r || !base) {
    return { ok: false, error: 'INSTALL_ARGUMENTS_REQUIRED', detail: 'owner, repo and the file basename must yield non-empty names' };
  }
  const dirName = o + '__' + r;
  const dir = path.join(root, dirName);
  const rootResolved = path.resolve(root);
  const dirResolved = path.resolve(dir);
  if (dirResolved !== rootResolved && !dirResolved.startsWith(rootResolved + path.sep)) {
    return { ok: false, error: 'TARGET_DRIVE_FORBIDDEN', detail: 'target escapes the models root' };
  }
  const finalPath = path.join(dir, base);
  return {
    ok: true,
    drive: letter,
    root,
    dir,
    dir_name: dirName,
    file: cleanFile,
    finalPath,
    partPath: finalPath + '.partial',
    badPath: finalPath + '.bad',
    safe: { owner: o, repo: r, base },
    raw: { owner: rawOwner, repo: rawRepo },
  };
}

// Follow up to five redirects by hand (Range is preserved across hops). Node's
// fetch also follows redirects itself; this keeps the behaviour identical and
// testable when a fetchImpl returns a 3xx with Location.
async function fetchFollowing(url, headers, fetchImpl, maxHops = 5) {
  let current = url;
  for (let hop = 0; hop <= maxHops; hop++) {
    const res = await fetchImpl(current, { method: 'GET', headers, redirect: 'manual' });
    const status = Number(res && res.status !== undefined ? res.status : 0);
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = headerOf(res && res.headers, 'location');
      if (!location) return res;
      try { if (res.body && typeof res.body.cancel === 'function') await res.body.cancel(); } catch { /* ignore */ }
      if (hop === maxHops) {
        const error = new Error('too many redirects');
        error.code = 'HF_REDIRECT_LOOP';
        throw error;
      }
      current = new URL(String(location), current).toString();
      continue;
    }
    return res;
  }
  const error = new Error('too many redirects');
  error.code = 'HF_REDIRECT_LOOP';
  throw error;
}

// A CDN CONNECTION THAT STOPS DELIVERING BYTES MUST NOT HANG THE INSTALL
// FOREVER. Measured 2026-12-24: the product installer sat on a stalled Hugging
// Face stream with nothing written and no refusal, so the operator would watch
// "download in progress" indefinitely. No chunk within stallMs is a named,
// resumable failure.
function withStallTimeout(promise, stallMs) {
  if (!Number.isFinite(stallMs) || stallMs <= 0) return promise;
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error('HF_DOWNLOAD_STALLED: no bytes received within ' + stallMs + ' ms');
        error.code = 'HF_DOWNLOAD_STALLED';
        reject(error);
      }, stallMs);
    }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

async function pumpBody(res, fd, onChunk, stallMs = 60000) {
  const body = res && res.body;
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    for (;;) {
      const step = await withStallTimeout(reader.read(), stallMs);
      if (step.done) break;
      if (step.value) {
        const buf = Buffer.from(step.value);
        fs.writeSync(fd, buf);
        onChunk(buf.length);
      }
    }
    return;
  }
  if (body && typeof body[Symbol.asyncIterator] === 'function') {
    const iterator = body[Symbol.asyncIterator]();
    for (;;) {
      const step = await withStallTimeout(iterator.next(), stallMs);
      if (step.done) break;
      const value = step.value;
      if (value === undefined || value === null) continue;
      const buf = Buffer.isBuffer(value) ? value : Buffer.from(value);
      fs.writeSync(fd, buf);
      onChunk(buf.length);
    }
    return;
  }
  if (res && typeof res.arrayBuffer === 'function') {
    const buf = Buffer.from(await withStallTimeout(res.arrayBuffer(), stallMs));
    if (buf.length) { fs.writeSync(fd, buf); onChunk(buf.length); }
    return;
  }
  if (res && typeof res.buffer === 'function') {
    const buf = Buffer.from(await res.buffer());
    if (buf.length) { fs.writeSync(fd, buf); onChunk(buf.length); }
    return;
  }
  throw new Error('response body is not readable');
}

export async function installModel({
  owner,
  repo,
  file,
  drive,
  fetchImpl = fetch,
  onProgress = null,
  roots = DEFAULT_HF_ROOTS,
  stateDir = null,
  // No bytes for this long is a stall, not a slow line: the install fails
  // resumably instead of hanging.
  stallTimeoutMs = 60000,
} = {}) {
  const target = resolveHfTarget({ drive, owner, repo, file, roots });
  if (!target.ok) return { ...target, registered: false };

  const fail = (error, extra = {}) => ({ ok: false, error, registered: false, ...extra });

  // 1. Publisher hash from the repository tree. Nothing is downloaded for a
  // repository that is gated, a file that is not listed, or a file with no LFS
  // oid (a git blob SHA-1 is not a publisher SHA-256).
  let listing = null;
  try {
    listing = await modelFiles({ owner: target.raw.owner, repo: target.raw.repo, fetchImpl });
  } catch (error) {
    return fail('HF_NETWORK_ERROR', { detail: errorText(error) });
  }
  if (!listing || listing.ok !== true) {
    return fail((listing && listing.error) || 'HF_MODEL_READ_FAILED', {
      detail: (listing && listing.detail) ?? null,
      verdict: (listing && listing.verdict) ?? null,
      verdict_line: (listing && listing.verdict_line) ?? null,
    });
  }
  const files = Array.isArray(listing.files) ? listing.files : [];
  const entry = files.find((f) => f && f.path === target.file) || null;
  if (!entry) {
    return fail('HF_FILE_NOT_FOUND', {
      detail: 'no file ' + target.file + ' in ' + (listing.id || target.raw.owner + '/' + target.raw.repo),
      file: target.file,
    });
  }
  const expectedSha = String(entry.sha256 || '').trim().toLowerCase();
  if (entry.lfs !== true || !/^[a-f0-9]{64}$/.test(expectedSha)) {
    return fail('NO_PUBLISHER_HASH', {
      verdict: 'NO PUBLISHER HASH',
      file: entry.path,
      detail: entry.path + ' has no LFS oid in the publisher file tree; refusing to download an unhashed file',
    });
  }
  const expectedBytes = Number.isFinite(Number(entry.bytes)) && Number(entry.bytes) > 0 ? Number(entry.bytes) : null;

  if (fs.existsSync(target.finalPath)) {
    return fail('TARGET_EXISTS', {
      detail: 'refusing to overwrite existing model file ' + target.finalPath,
      path: target.finalPath,
    });
  }

  const resolveUrl = HF_BASE_URL + '/' + encodeURIComponent(target.raw.owner) + '/' + encodeURIComponent(target.raw.repo)
    + '/resolve/main/' + target.file.split('/').map(encodeURIComponent).join('/');

  let existing = 0;
  try {
    const st = fs.statSync(target.partPath);
    if (st.isFile()) existing = st.size;
  } catch { existing = 0; }
  // A stale partial larger than the publisher size can never be a valid prefix.
  if (existing > 0 && (expectedBytes === null || existing > expectedBytes)) {
    try { fs.unlinkSync(target.partPath); } catch { /* best effort */ }
    existing = 0;
  }
  let skipFetch = existing > 0 && expectedBytes !== null && existing === expectedBytes;

  if (!skipFetch) {
    const headers = { Accept: 'application/octet-stream' };
    if (existing > 0) headers.Range = 'bytes=' + existing + '-';
    let res;
    try {
      res = await fetchFollowing(resolveUrl, headers, fetchImpl);
    } catch (error) {
      const code = error && error.code ? String(error.code) : 'HF_NETWORK_ERROR';
      return fail(code, { detail: errorText(error) });
    }
    const status = Number(res && res.status !== undefined ? res.status : 0);
    if (status !== 200 && status !== 206) {
      let detail = null;
      try { detail = typeof res.text === 'function' ? String(await res.text()).slice(0, 200) : null; } catch { /* ignore */ }
      return fail('HF_DOWNLOAD_HTTP_ERROR', { status, detail });
    }
    const contentType = String(headerOf(res && res.headers, 'content-type') || '').toLowerCase();
    if (/^(text\/html|application\/json)/.test(contentType)) {
      let detail = null;
      try { detail = typeof res.text === 'function' ? String(await res.text()).slice(0, 200) : null; } catch { /* ignore */ }
      return fail('HF_DOWNLOAD_NOT_BINARY', { status, content_type: contentType, detail });
    }
    const contentRangeRaw = headerOf(res && res.headers, 'content-range');
    const contentRange = parseContentRange(contentRangeRaw);
    if (contentRangeRaw !== null && contentRangeRaw !== undefined && contentRange === null) {
      return fail('HF_CONTENT_RANGE_INVALID', { status, content_range: String(contentRangeRaw) });
    }
    let startOffset = 0;
    let append = false;
    if (status === 206) {
      if (!contentRange) {
        return fail('HF_CONTENT_RANGE_MISMATCH', { status, expected_start: existing, content_range: null });
      }
      if (contentRange.total !== null && expectedBytes !== null && contentRange.total !== expectedBytes) {
        return fail('HF_SIZE_MISMATCH', { status, expected: expectedBytes, content_range_total: contentRange.total });
      }
      if (existing > 0 && contentRange.start === existing) {
        startOffset = existing;
        append = true;
      } else if (contentRange.start === 0) {
        startOffset = 0;
        append = false;
      } else {
        return fail('HF_CONTENT_RANGE_MISMATCH', { status, expected_start: existing, content_range: contentRangeRaw });
      }
    } else {
      // HTTP 200 is a full body from byte 0: restart, never append.
      startOffset = 0;
      append = false;
    }

    let fd;
    try {
      fs.mkdirSync(target.dir, { recursive: true });
      fd = fs.openSync(target.partPath, append ? 'a' : 'w');
    } catch (error) {
      return fail('HF_DEST_OPEN_FAILED', { detail: errorText(error) });
    }
    let received = 0;
    const onChunk = (n) => {
      received += n;
      if (typeof onProgress === 'function') {
        try {
          onProgress({
            file: entry.path,
            bytes_received: received,
            bytes_total: expectedBytes,
            bytes_on_disk: startOffset + received,
          });
        } catch { /* a broken progress callback must not corrupt the hash state */ }
      }
    };
    try {
      await pumpBody(res, fd, onChunk, stallTimeoutMs);
    } catch (error) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
      return fail('HF_DOWNLOAD_INTERRUPTED', {
        detail: errorText(error),
        bytes_on_disk: startOffset + received,
        resumable: true,
      });
    }
    try { fs.closeSync(fd); } catch { /* ignore */ }
    const total = startOffset + received;
    if (expectedBytes !== null && total !== expectedBytes) {
      if (total > expectedBytes) {
        try { fs.unlinkSync(target.partPath); } catch { /* best effort */ }
        return fail('HF_SIZE_MISMATCH', {
          expected: expectedBytes,
          actual: total,
          detail: 'downloaded more bytes than the publisher listing; partial deleted',
        });
      }
      return fail('HF_DOWNLOAD_TRUNCATED', {
        expected: expectedBytes,
        actual: total,
        bytes_on_disk: total,
        resumable: true,
      });
    }
  }

  let actualBytes = 0;
  try { actualBytes = fs.statSync(target.partPath).size; } catch { actualBytes = 0; }
  if (expectedBytes !== null && actualBytes !== expectedBytes) {
    return fail('HF_SIZE_MISMATCH', {
      expected: expectedBytes,
      actual: actualBytes,
      path: target.partPath,
    });
  }

  let actualSha = null;
  try {
    actualSha = await sha256File(target.partPath);
  } catch (error) {
    return fail('HF_HASH_READ_FAILED', { detail: 'hash read failed for ' + entry.path + ': ' + errorText(error) });
  }
  if (String(actualSha).toLowerCase() !== expectedSha) {
    let keptAs = null;
    try {
      fs.renameSync(target.partPath, target.badPath);
      keptAs = target.badPath;
    } catch {
      try { fs.unlinkSync(target.partPath); } catch { /* best effort */ }
    }
    return fail('HASH_MISMATCH', {
      source: 'hf-lfs-oid',
      file: entry.path,
      expected: expectedSha,
      actual: actualSha,
      kept_as: keptAs,
      detail: 'publisher LFS oid ' + expectedSha + ' disagrees with the downloaded SHA-256 ' + actualSha
        + ' for ' + entry.path + ' — kept as .bad and never registered',
    });
  }

  try {
    fs.renameSync(target.partPath, target.finalPath);
  } catch (error) {
    return fail('HF_PLACE_FAILED', { detail: 'could not place ' + target.finalPath + ': ' + errorText(error) });
  }

  // Registration reuses the ModelScope installer's writer. The returned record
  // is forced UNCERTIFIED / qualification_scope UNCERTIFIED / servable false.
  const record = {
    schema: MODELSCOPE_INSTALL_SCHEMA,
    id: 'huggingface-' + target.safe.owner + '-' + target.safe.repo + '-' + target.safe.base,
    source: 'huggingface',
    repo: target.raw.owner + '/' + target.raw.repo,
    revision: 'main',
    file: entry.path,
    drive: target.drive,
    directory: target.dir,
    total_bytes: actualBytes,
    license: listing.licence ?? null,
    files: [{
      path: entry.path,
      local_path: target.finalPath,
      size: actualBytes,
      sha256: expectedSha,
      lfs: true,
    }],
    primary_sha256: expectedSha,
    publisher_hash_source: 'hf-lfs-oid',
    publisher_hash_verified: true,
    certification: 'UNCERTIFIED',
    qualification_scope: 'UNCERTIFIED',
    servable: false,
    registered_at: new Date().toISOString(),
    note: 'Installed from Hugging Face and registered UNCERTIFIED. It cannot serve until the WS-3 certification battery (4/4) pins its digest in model-certifications.json.',
  };
  const registered = registerInstalledModel({ record, stateDir });
  if (!registered.ok) {
    return fail(registered.error || 'REGISTER_FAILED', {
      detail: registered.detail ?? null,
      path: target.finalPath,
      sha256: expectedSha,
      bytes: actualBytes,
    });
  }
  const installed = registered.record;
  return {
    ok: true,
    kind: 'huggingface-install',
    id: installed.id,
    path: target.finalPath,
    sha256: expectedSha,
    bytes: actualBytes,
    registered: true,
    installed,
    certification: 'UNCERTIFIED',
    servable: false,
    servability: installedModelServability(installed),
  };
}

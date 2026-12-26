import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from '../home.mjs';
import { PRODUCT_CODES } from '../prerequisites/ids.mjs';

const PROCESS_CACHE = new Map();
const DEFAULT_TIMEOUT_MS = 120000;
const SAMPLE_BYTES = 1024 * 1024;
const CACHE_SCHEMA = 'cipher-model-identity-cache/1';

// The deadline is a SAFETY BOUND, not a functional limit: it exists so a stuck
// read can never hang a caller forever. A fixed 120 s turned it into a
// functional limit - the 5,335,289,696-byte resident measured 799.3 s on this
// machine, so the digest could never complete and every attempt expired.
// The floor throughput is deliberately pessimistic (4 MiB/s, under the
// 6.4 MiB/s measured here) so a slow or contended disk still completes, and the
// ceiling stops a pathological read from blocking for hours.
const TIMEOUT_FLOOR_BYTES_PER_MS = (4 * 1024 * 1024) / 1000;
const MAX_TIMEOUT_MS = 60 * 60 * 1000;

export function identityTimeoutMs(bytes) {
  const size = Number(bytes) || 0;
  const allowance = Math.ceil(size / TIMEOUT_FLOOR_BYTES_PER_MS);
  if (!size || allowance < DEFAULT_TIMEOUT_MS) return DEFAULT_TIMEOUT_MS;
  return Math.min(MAX_TIMEOUT_MS, DEFAULT_TIMEOUT_MS + allowance);
}

function resultError(error, detail, extra = {}) {
  return { ok: false, error, detail, ...extra };
}

function cacheKey(file, stat) {
  return `${path.resolve(file).toLowerCase()}|${stat.size}|${stat.mtimeMs}`;
}

function persistentCacheFile(options) {
  return options.cacheFile || homePath('state', 'model-identity-cache.json');
}

// A cheap freshness check for our own previously verified record. It is not a
// substitute for the full digest performed before the record was written, nor
// for the certified engine's identity gate when the model is actually loaded.
function sampleFingerprint(file, stat) {
  const firstLength = Math.min(SAMPLE_BYTES, stat.size);
  const first = Buffer.alloc(firstLength);
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, first, 0, firstLength, 0);
    const lastLength = Math.min(SAMPLE_BYTES, stat.size);
    const last = Buffer.alloc(lastLength);
    const lastOffset = Math.max(0, stat.size - lastLength);
    fs.readSync(fd, last, 0, lastLength, lastOffset);
    return crypto.createHash('sha256')
      .update(String(stat.size))
      .update(first)
      .update(last)
      .digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

function readPersistent(tier, stat, options) {
  const file = persistentCacheFile(options);
  try {
    const store = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (store?.schema !== CACHE_SCHEMA || !store.entries) return null;
    const entry = store.entries[path.resolve(tier.file).toLowerCase()];
    if (!entry) return null;
    if (entry.bytes !== stat.size || entry.mtime_ms !== stat.mtimeMs) return null;
    if (tier.sha256 && entry.sha256 !== String(tier.sha256).toLowerCase()) return null;
    if (entry.sample_sha256 !== sampleFingerprint(tier.file, stat)) return null;
    return {
      ok: true,
      file: tier.file,
      bytes: stat.size,
      sha256: entry.sha256,
      identity_state: tier.sha256 ? 'VERIFIED' : 'HASH_RECORDED_UNPINNED',
      sample_sha256: entry.sample_sha256,
      cache: 'persistent',
    };
  } catch {
    return null;
  }
}

function writePersistent(tier, stat, verified, options) {
  if (!(options.persist === true || options.cacheFile)) return;
  const file = persistentCacheFile(options);
  let store = { schema: CACHE_SCHEMA, entries: {} };
  try {
    const prior = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (prior?.schema === CACHE_SCHEMA && prior.entries) store = prior;
  } catch { /* a missing or invalid cache starts empty, never fails the proof */ }
  store.entries[path.resolve(tier.file).toLowerCase()] = {
    bytes: stat.size,
    mtime_ms: stat.mtimeMs,
    sha256: verified.sha256,
    sample_sha256: verified.sample_sha256,
    verified_at: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temporary, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(temporary, file);
}

async function defaultHashFile(file, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stream.destroy();
      fn(value);
    };
    const timer = setTimeout(() => {
      const error = new Error(`HASH_TIMEOUT after ${timeoutMs}ms`);
      error.code = 'HASH_TIMEOUT';
      error.timeout_ms = timeoutMs;
      finish(reject, error);
    }, timeoutMs);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', (error) => finish(reject, error));
    stream.on('end', () => finish(resolve, hash.digest('hex')));
  });
}

/**
 * Verify the exact artifact before an activation decision. Sidecars and file
 * names are not identity proof. A successful process-local or Cipher-owned
 * persistent cache is only an optimization; the certified engine still checks
 * the live model at load. A cache miss never becomes permission to activate.
 */
export async function verifyArtifactIdentity(tier, options = {}) {
  const file = tier?.file;
  if (!file) return resultError(PRODUCT_CODES.MODEL_FILE_MISSING, 'no artifact path is configured');
  let stat;
  try {
    stat = fs.statSync(file);
    if (!stat.isFile()) return resultError(PRODUCT_CODES.MODEL_FILE_MISSING, `not a file: ${file}`);
  } catch (error) {
    return resultError(PRODUCT_CODES.MODEL_FILE_MISSING, `${file}: ${error?.code || error?.message || error}`);
  }
  if (tier.bytes !== null && tier.bytes !== undefined && stat.size !== tier.bytes) {
    return resultError('MODEL_SIZE_MISMATCH', `expected ${tier.bytes} bytes, found ${stat.size}`, { bytes_on_disk: stat.size });
  }

  const cache = options.cache || PROCESS_CACHE;
  const key = cacheKey(file, stat);
  if (cache.has(key)) {
    const cached = cache.get(key);
    if (!cached.sample_sha256 || cached.sample_sha256 === sampleFingerprint(file, stat)) return { ...cached };
    cache.delete(key);
  }

  if (options.persist !== false || options.cacheFile) {
    const persistent = readPersistent(tier, stat, options);
    if (persistent) {
      cache.set(key, persistent);
      return { ...persistent };
    }
  }
  if (options.cachedOnly) {
    return resultError('IDENTITY_VERIFICATION_REQUIRED', 'no successful identity verification is cached for this artifact', { bytes_on_disk: stat.size });
  }

  const hashFile = options.hashFile || defaultHashFile;
  const timeoutMs = options.timeoutMs || identityTimeoutMs(stat.size);
  let actual;
  try {
    actual = String(await hashFile(file, { timeoutMs })).toLowerCase();
  } catch (error) {
    // A deadline expiry proves nothing and disproves nothing, so it gets its
    // own state: a caller must be able to tell "could not finish" from "the
    // bytes are wrong". It still grants nothing, because only a computed
    // digest that matches the pin is ever a pass.
    if (error?.code === 'HASH_TIMEOUT') {
      return resultError('IDENTITY_UNVERIFIED_TIMEOUT', String(error?.message || error), {
        bytes_on_disk: stat.size,
        timeout_ms: timeoutMs,
        transient: true,
      });
    }
    return resultError('IDENTITY_UNVERIFIED', String(error?.message || error), { bytes_on_disk: stat.size });
  }
  const expected = tier.sha256 ? String(tier.sha256).toLowerCase() : null;
  if (expected && actual !== expected) {
    return resultError('MODEL_HASH_MISMATCH', `expected ${expected}, found ${actual}`, {
      bytes_on_disk: stat.size,
      expected_sha256: expected,
      actual_sha256: actual,
    });
  }
  const verified = {
    ok: true,
    file,
    bytes: stat.size,
    sha256: actual,
    identity_state: expected ? 'VERIFIED' : 'HASH_RECORDED_UNPINNED',
    sample_sha256: sampleFingerprint(file, stat),
  };
  writePersistent(tier, stat, verified, options);
  cache.set(key, verified);
  return { ...verified };
}

export function clearArtifactIdentityCache() {
  PROCESS_CACHE.clear();
}

// IDEMPOTENCY OVER A DURABLE RECORD.
//
// The claim is not "exactly once" - that is a promise no process can keep. The
// claim is: an approval executes AT MOST ONCE per durable record, across
// processes. A second attempt is refused, and the refusal says what already
// ran.
//
// The cross-process part is the hard part. Two processes that both read an
// empty ledger and both write would both believe they claimed. So the claim is
// an EXCLUSIVE FILE CREATE: `open(path, 'wx')` fails when the file exists,
// atomically, on Windows and POSIX alike. Whoever creates the lock owns the
// key; everyone else is refused. No external lock service, no dependency.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const IDEMPOTENCY_SCHEMA = 'cipher-harness-idempotency/1';

/** The key that binds an execution to the durable record that authorised it. */
export function idempotencyKey({ pendingId, toolId, argsSha256 } = {}) {
  return createHash('sha256')
    .update([String(pendingId ?? ''), String(toolId ?? ''), String(argsSha256 ?? '')].join('|'))
    .digest('hex');
}

export function createIdempotencyLedger({ dir }) {
  if (typeof dir !== 'string' || !dir) throw new Error('IDEMPOTENCY_DIR_REQUIRED');
  const file = path.join(dir, 'idempotency.json');
  const lockDir = path.join(dir, 'locks');

  function read() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { schema: IDEMPOTENCY_SCHEMA, entries: Array.isArray(raw?.entries) ? raw.entries : [] };
    } catch {
      return { schema: IDEMPOTENCY_SCHEMA, entries: [] };
    }
  }

  function write(doc) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
  }

  return {
    dir,
    file,
    read,
    /**
     * Claim a key for execution. The FIRST caller to create the lock file wins,
     * across processes. Everyone else is refused and told what already ran.
     */
    claim(key, { recordId = null, now = Date.now() } = {}) {
      if (typeof key !== 'string' || !key) throw new Error('IDEMPOTENCY_KEY_REQUIRED');
      fs.mkdirSync(lockDir, { recursive: true });
      const lock = path.join(lockDir, `${key}.lock`);
      try {
        // EXCLUSIVE CREATE. This is the whole cross-process guarantee.
        const handle = fs.openSync(lock, 'wx');
        fs.writeSync(handle, JSON.stringify({ key, pid: process.pid, at: now }));
        fs.closeSync(handle);
      } catch (err) {
        if (err && err.code === 'EEXIST') {
          const existing = read().entries.find((e) => e.key === key) || null;
          return {
            ok: false,
            reason: 'ALREADY_CLAIMED',
            key,
            claimed_by: existing ? existing.pid ?? null : null,
            entry: existing,
          };
        }
        throw err;
      }
      const doc = read();
      const entry = { key, record_id: recordId, pid: process.pid, claimed_at: now, completed_at: null, result_digest: null };
      doc.entries = doc.entries.filter((e) => e.key !== key).concat([entry]);
      write(doc);
      return { ok: true, reason: null, key, entry };
    },
    /** Record that the claimed execution finished, and with what. */
    complete(key, { resultDigest = null, now = Date.now() } = {}) {
      const doc = read();
      const entry = doc.entries.find((e) => e.key === key);
      if (!entry) return { ok: false, reason: 'UNKNOWN_KEY', key };
      entry.completed_at = now;
      entry.result_digest = resultDigest;
      write(doc);
      return { ok: true, reason: null, key, entry };
    },
    /** Release a claim that will not run - a failed preparation, not a result. */
    release(key) {
      const lock = path.join(lockDir, `${key}.lock`);
      const doc = read();
      const before = doc.entries.length;
      doc.entries = doc.entries.filter((e) => e.key !== key);
      write(doc);
      try { fs.rmSync(lock, { force: true }); } catch { /* the entry is the record of truth */ }
      return doc.entries.length < before;
    },
    has(key) {
      return read().entries.some((e) => e.key === key);
    },
  };
}

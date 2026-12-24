import fs from 'node:fs';
import path from 'node:path';
import { isProduction } from '../../config.mjs';
import { actorWorker } from './assignment.mjs';

// Worker Mesh — Cipher's view of the local worker coordination surface
// (C:\NomadicLabs\WorkerHarness, the live root; see assignment.mjs for the
// measured index divergence and the operator decision of 2026-12-03).
// Read-only awareness plus one bounded self-report channel.
//
// Laws preserved here (mesh policy, verified against team-state.json):
//   - DENY_UNLESS_ASSIGNED: Cipher NEVER writes team-state.json; ownership
//     changes belong to the operator's control script alone.
//   - one-primary-builder-per-repo: assignments are reported as they are.
//   - promptDoesNotReassign: a chat message cannot create or widen authority.
//
// Self-report appends a bounded STATUS entry to the shared activity ledger as
// the registered `cipher` worker — the same channel every worker uses. It
// reports status; it never assigns, grants, or mutates.

const HARNESS_ROOT = process.env.WORKER_HARNESS_ROOT || 'C:\\NomadicLabs\\WorkerHarness';
const MESH = path.join(HARNESS_ROOT, 'mesh');
const STATE = path.join(MESH, 'team-state.json');
const HEARTBEATS = path.join(MESH, 'heartbeats.json');
const ACTIVITY = path.join(MESH, 'activity.jsonl');
const HANDOFFS = path.join(HARNESS_ROOT, 'handoffs');
// In production the mesh self id follows the production actor; outside
// production it stays the registered 'cipher' worker id. Read at call time so
// the environment stays the single source of the value (see config.mjs).
function selfId() {
  return isProduction() ? actorWorker() : 'cipher';
}

function readText(file) {
  const raw = fs.readFileSync(file, 'utf8');
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(readText(file));
  } catch {
    return fallback;
  }
}

function safeJsonl(file, limit = 40) {
  try {
    return readText(file)
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(-limit)
      .map((l) => {
        try { return JSON.parse(l); } catch { return null; }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function availability(ok, error = null) {
  return { availability: ok ? 'AVAILABLE' : 'UNAVAILABLE', error };
}

// Deterministic read of the whole mesh surface. Every section carries an
// explicit availability; a missing file is REPORTED, never faked.
export async function meshState({ activityLimit = 25 } = {}) {
  const state = readJson(STATE, null);
  const heartbeats = readJson(HEARTBEATS, {});
  const now = Date.now();

  const workers = state?.workers
    ? Object.fromEntries(
        Object.entries(state.workers).map(([id, w]) => {
          const seen = heartbeats[id]?.lastSeenAt || null;
          const online = !!seen && Number.isFinite(Date.parse(seen)) && now - Date.parse(seen) < 5 * 60 * 1000;
          return [id, { ...w, last_seen_at: seen, mesh_online: online }];
        }),
      )
    : null;

  let handoffs = [];
  try {
    handoffs = fs
      .readdirSync(HANDOFFS, { withFileTypes: true })
      .filter((d) => d.isFile() && /\.(md|json|txt)$/i.test(d.name))
      .map((d) => {
        const s = fs.statSync(path.join(HANDOFFS, d.name));
        return { name: d.name, modified_at: s.mtime.toISOString(), bytes: s.size };
      })
      .sort((a, b) => b.modified_at.localeCompare(a.modified_at))
      .slice(0, 12);
  } catch {
    handoffs = [];
  }

  return {
    ts: new Date().toISOString(),
    availability: state ? 'AVAILABLE' : 'UNAVAILABLE',
    error: state ? null : `team-state.json unreadable at ${STATE}`,
    self: selfId(),
    policy: state?.policy ?? null,
    operator: state?.operator ?? null,
    workers,
    assignments: state?.assignments ?? null,
    external_boundaries: state?.externalBoundaries ?? null,
    recent_activity: safeJsonl(ACTIVITY, activityLimit),
    handoffs,
    laws: {
      cipher_can_read: true,
      cipher_can_write: 'own activity entries only (STATUS via worker_mesh_report, class-1 approved)',
      cipher_can_reassign: false,
      mutation_rule: 'DENY_UNLESS_ASSIGNED',
    },
  };
}

// Cipher's own bounded status report into the mesh activity ledger. This is a
// class-1 action (an outside-CipherHome write) — the workstation registry
// gates it through Authority, and the mesh server's own format is honored
// (locked append, one JSON object per line, no source, no secrets).
export async function selfReport({ kind = 'STATUS', text } = {}) {
  const allowed = ['STATUS', 'START', 'STOP', 'BLOCKED', 'VERIFIED', 'HANDOFF', 'NOTE'];
  const k = allowed.includes(String(kind).toUpperCase()) ? String(kind).toUpperCase() : null;
  const body = String(text || '').trim();
  if (!k) return { ok: false, error: 'UNKNOWN_KIND', detail: `kind must be one of ${allowed.join(', ')}` };
  if (!body) return { ok: false, error: 'EMPTY_REPORT' };
  if (body.length > 400) return { ok: false, error: 'REPORT_TOO_LONG', detail: 'mesh activity entries are bounded at 400 chars' };

  const entry = {
    // The mesh server uses crypto.randomUUID(); a UUID-shaped id keeps the
    // ledger format identical without importing a crypto dependency here.
    id: 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    }),
    at: new Date().toISOString(),
    workerId: selfId(),
    project: null,
    kind: k,
    text: body,
  };

  // Locked append, mirroring the mesh server's withLock discipline so a
  // concurrent worker append cannot interleave.
  const lock = ACTIVITY + '.lock';
  for (let i = 0; i < 80; i++) {
    let fd;
    try {
      fd = fs.openSync(lock, 'wx');
    } catch (e) {
      if (e?.code !== 'EEXIST') return { ok: false, error: 'MESH_UNAVAILABLE', detail: String(e?.message || e) };
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 30000) fs.unlinkSync(lock);
      } catch { /* raced removal is fine */ }
      await new Promise((r) => setTimeout(r, 25));
      continue;
    }
    try {
      fs.appendFileSync(ACTIVITY, JSON.stringify(entry) + '\n', 'utf8');
      return { ok: true, recorded: true, entry };
    } catch (e) {
      return { ok: false, error: 'MESH_APPEND_FAILED', detail: String(e?.message || e) };
    } finally {
      try { fs.closeSync(fd); } catch { /* already closed */ }
      try { fs.unlinkSync(lock); } catch { /* already gone */ }
    }
  }
  return { ok: false, error: 'MESH_BUSY', detail: 'activity ledger lock held too long; retry' };
}

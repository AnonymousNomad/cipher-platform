// THE MEMORY LAYERS, DECLARED AS CONTEXT SOURCES.
//
// Memory without a contract is a file dump. Each layer is declared with an exact
// scope, a read class, a grant, an expiry and an observability record, and the
// model receives a projection of the declared scope and nothing else.
//
// A recalled entry carries its DATE, its SOURCE and its EVIDENCE HASH. That is
// what lets a memory disagree with the operator's recollection and say why,
// instead of quietly agreeing.
//
// The module declares only layers that have a source. A layer with no content on
// this machine is reported as absent, never declared as an empty truth.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { helixWindow } from '../memory/helix-adapter.mjs';

export const MEMORY_LAYERS_SCHEMA = 'cipher-memory-layers/1';

/**
 * The file-backed layers this machine actually has, measured from the live
 * Cipher home: working memory, the session log and the episodic journal. The
 * SEMANTIC layer is sourced separately from the Helix sidecar
 * (`memory/helix/events.jsonl`) and is declared only when that sidecar holds
 * at least one event inside the working window; otherwise it is reported
 * absent rather than invented.
 */
export const DEFAULT_MEMORY_LAYERS = Object.freeze([
  { id: 'memory.working', kind: 'memory-working', rel: path.join('memory', 'working.jsonl'), read_class: 'read' },
  { id: 'memory.session', kind: 'memory-session', rel: path.join('state', 'chat-session.jsonl'), read_class: 'read' },
  { id: 'memory.episodic', kind: 'memory-episodic', rel: 'journal', read_class: 'read' },
]);

export const ABSENT_MEMORY_LAYERS = Object.freeze(['memory.semantic']);

// THE SEMANTIC LAYER is declared from the Helix sidecar ONLY when that sidecar
// exists and holds at least one event inside the working window. The read is
// bounded twice, and both bounds are fixed here: at most the last
// SEMANTIC_SIDECAR_SCAN_LINES lines of the sidecar are inspected, and at most
// the SEMANTIC_SIDECAR_MAX_EVENTS most recent in-window events back the
// declaration and the projection. A missing or empty sidecar (or one whose
// events are all older than the window) leaves the layer ABSENT.
export const SEMANTIC_HELIX_REL = path.join('memory', 'helix', 'events.jsonl');
export const SEMANTIC_SIDECAR_MAX_EVENTS = 200;
export const SEMANTIC_SIDECAR_SCAN_LINES = 2000;

function sha256(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function readEntries(target, limit) {
  const stat = fs.statSync(target);
  const files = stat.isDirectory()
    ? fs.readdirSync(target).filter((f) => f.endsWith('.jsonl')).sort().map((f) => path.join(target, f))
    : [target];
  const entries = [];
  for (const file of files) {
    let lines = [];
    try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); } catch { lines = []; }
    for (const line of lines) {
      if (entries.length >= limit) return entries;
      let parsed = null;
      try { parsed = JSON.parse(line); } catch { parsed = null; }
      entries.push({
        // THE PROVENANCE A RECALLED ENTRY MUST CARRY.
        at: parsed && (parsed.at || parsed.ts || parsed.timestamp || parsed.date) ? String(parsed.at || parsed.ts || parsed.timestamp || parsed.date) : null,
        source: file,
        sha256: sha256(line),
        text: parsed && typeof parsed.text === 'string' ? parsed.text : line,
      });
    }
  }
  return entries;
}

/**
 * Declare the layers into a ContextContract.
 *
 * `grant` must name who approved it; a layer with no grant is refused rather
 * than declared and then silently omitted at projection time.
 */
function readHelixWindowEvents(file, cutoffMs, { maxEvents = SEMANTIC_SIDECAR_MAX_EVENTS, scanLines = SEMANTIC_SIDECAR_SCAN_LINES } = {}) {
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); } catch { lines = []; }
  const scanLimit = Math.max(1, Math.floor(Number(scanLines) || SEMANTIC_SIDECAR_SCAN_LINES));
  const eventLimit = Math.max(1, Math.floor(Number(maxEvents) || SEMANTIC_SIDECAR_MAX_EVENTS));
  const scanned = lines.slice(-scanLimit);
  const inWindow = [];
  for (const line of scanned) {
    let event = null;
    try { event = JSON.parse(line); } catch { event = null; }
    if (!event || event.timestamp_ms === null || event.timestamp_ms === undefined || event.timestamp_ms === '') continue;
    const ts = Number(event.timestamp_ms);
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    inWindow.push({ line, event });
  }
  const selected = inWindow.slice(-eventLimit);
  return {
    lines_total: lines.length,
    lines_scanned: scanned.length,
    in_window: inWindow.length,
    selected,
    truncated: inWindow.length > eventLimit,
  };
}

function assessSemanticSidecar(home, { nowMs = Date.now(), windowDays } = {}) {
  const file = path.join(home, SEMANTIC_HELIX_REL);
  const window = helixWindow({ now: nowMs, windowDays });
  if (!fs.existsSync(file)) {
    return { present: false, file, window, lines_total: 0, lines_scanned: 0, in_window: 0, selected: [], truncated: false };
  }
  const read = readHelixWindowEvents(file, window.cutoff_ms);
  return { present: true, file, window, ...read };
}

export function declareMemoryLayers(contract, { home, grant = null, layers = DEFAULT_MEMORY_LAYERS, now = () => new Date().toISOString(), windowDays } = {}) {
  if (!contract || typeof contract.declare !== 'function') throw new Error('MEMORY_CONTRACT_REQUIRED');
  if (typeof home !== 'string' || !home) throw new Error('MEMORY_HOME_REQUIRED');
  if (!grant || typeof grant.approved_by !== 'string' || !grant.approved_by) {
    throw new Error('MEMORY_GRANT_REQUIRED: a memory layer is not readable without an approved grant');
  }

  const declared = [];
  const absent = [];
  for (const layer of layers) {
    const root = path.join(home, layer.rel);
    if (!fs.existsSync(root)) {
      absent.push({ id: layer.id, kind: layer.kind, expected: root, reason: 'NO_SOURCE_ON_THIS_MACHINE' });
      continue;
    }
    contract.declare({
      id: layer.id,
      kind: layer.kind,
      scope: { root },
      read_class: layer.read_class || 'read',
      grant: { approved_by: grant.approved_by, expires_at: grant.expires_at ?? null, granted_at: now() },
    });
    declared.push({ id: layer.id, kind: layer.kind, root });
  }

  // The semantic layer is sourced from the Helix sidecar, never invented.
  // A layer with no sidecar, or only out-of-window events, stays in
  // undeclared_by_design and reports its reason in `semantic`.
  const semanticHandledByCaller = layers.some((l) => l.id === 'memory.semantic');
  let semantic = null;
  let semanticDeclared = false;
  let semanticReason = null;
  if (!semanticHandledByCaller) {
    const declaredAt = now();
    const refMs = Date.parse(declaredAt);
    semantic = assessSemanticSidecar(home, { nowMs: Number.isFinite(refMs) ? refMs : Date.now(), windowDays });
    if (!semantic.present) {
      semanticReason = 'NO_SOURCE_ON_THIS_MACHINE';
    } else if (!semantic.selected.length) {
      semanticReason = 'NO_IN_WINDOW_EVENTS';
    } else {
      contract.declare({
        id: 'memory.semantic',
        kind: 'memory-semantic',
        scope: {
          root: semantic.file,
          max_events: SEMANTIC_SIDECAR_MAX_EVENTS,
          window_days: semantic.window.days,
          cutoff_ms: semantic.window.cutoff_ms,
        },
        read_class: 'read',
        grant: { approved_by: grant.approved_by, expires_at: grant.expires_at ?? null, granted_at: declaredAt },
      });
      declared.push({
        id: 'memory.semantic',
        kind: 'memory-semantic',
        root: semantic.file,
        window_days: semantic.window.days,
        in_window: semantic.in_window,
        events_read: semantic.selected.length,
        max_events: SEMANTIC_SIDECAR_MAX_EVENTS,
        truncated: semantic.truncated,
      });
      semanticDeclared = true;
    }
  }

  return {
    schema: MEMORY_LAYERS_SCHEMA,
    declared,
    absent,
    // A layer this machine has no source for is named, never quietly dropped.
    undeclared_by_design: semanticDeclared ? [] : ABSENT_MEMORY_LAYERS.slice(),
    semantic: {
      declared: semanticDeclared,
      source: semantic ? semantic.file : null,
      window_days: semantic ? semantic.window.days : null,
      in_window: semantic ? semantic.in_window : null,
      events_read: semantic ? semantic.selected.length : null,
      max_events: SEMANTIC_SIDECAR_MAX_EVENTS,
      reason: semanticDeclared ? null : semanticReason,
    },
  };
}

// A memory may contradict the operator's recollection, and must say why.
//
// The contradiction is a RECEIPTED EVENT, never a rewrite: the memory stays
// exactly as it was written, and the disagreement is recorded against the
// entry's own provenance. A contradiction that cannot cite its entry is
// refused - you cannot contradict what you cannot point at.
export function reportContradiction({ entry, operatorClaim, by, at = new Date().toISOString() } = {}) {
  if (!entry || typeof entry !== 'object') throw new Error('CONTRADICTION_ENTRY_REQUIRED');
  const hasProvenance = typeof entry.sha256 === 'string' && entry.sha256 && typeof entry.source === 'string' && entry.source;
  if (!hasProvenance) return { ok: false, reason: 'CONTRADICTION_NEEDS_PROVENANCE', receipt: null };
  if (typeof operatorClaim !== 'string' || !operatorClaim.trim()) {
    return { ok: false, reason: 'CONTRADICTION_CLAIM_REQUIRED', receipt: null };
  }
  if (typeof by !== 'string' || !by.trim()) {
    return { ok: false, reason: 'CONTRADICTION_AUTHOR_REQUIRED', receipt: null };
  }
  return {
    ok: true,
    reason: null,
    receipt: {
      kind: 'MEMORY_CONTRADICTION',
      at,
      by,
      operator_claim: operatorClaim,
      memory_text: typeof entry.text === 'string' ? entry.text : null,
      entry_sha256: entry.sha256,
      entry_source: entry.source,
      entry_at: entry.at === undefined ? null : entry.at,
      memory_rewritten: false,
    },
  };
}

/** Fetchers that answer from the declared scope, newest entries last, bounded. */
export function memoryLayerFetchers({ limit = 20 } = {}) {
  const fetchers = {};
  for (const layer of DEFAULT_MEMORY_LAYERS) {
    fetchers[layer.id] = async (source) => {
      const root = source && source.scope && source.scope.root;
      if (!root || !fs.existsSync(root)) {
        return { ok: false, reason: 'SOURCE_MISSING', entries: [] };
      }
      const entries = readEntries(root, limit);
      return {
        ok: true,
        layer: layer.id,
        scope: root,
        entry_count: entries.length,
        truncated: entries.length >= limit,
        entries,
      };
    };
  }
  // The semantic layer answers only from the declared Helix window, bounded
  // by both the declaration's max_events and this fetcher's limit.
  fetchers['memory.semantic'] = async (source) => {
    const scope = source && source.scope ? source.scope : {};
    const file = scope.root;
    if (!file || !fs.existsSync(file)) {
      return { ok: false, reason: 'SOURCE_MISSING', entries: [] };
    }
    const cutoff = Number.isFinite(Number(scope.cutoff_ms)) ? Number(scope.cutoff_ms) : helixWindow({}).cutoff_ms;
    const maxEvents = Number(scope.max_events) > 0
      ? Math.min(Math.floor(Number(scope.max_events)), SEMANTIC_SIDECAR_MAX_EVENTS)
      : SEMANTIC_SIDECAR_MAX_EVENTS;
    const read = readHelixWindowEvents(file, cutoff, { maxEvents, scanLines: SEMANTIC_SIDECAR_SCAN_LINES });
    const entries = read.selected.slice(-Math.max(1, limit)).map(({ line, event }) => ({
      at: new Date(Number(event.timestamp_ms)).toISOString(),
      source: file,
      sha256: sha256(line),
      text: typeof event.payload === 'string' ? event.payload : line,
      id: event.id ?? null,
      namespace: event.namespace ?? null,
      subject: event.subject ?? null,
      kind: event.kind ?? null,
      verified: Boolean(event.verified),
    }));
    return {
      ok: true,
      layer: 'memory.semantic',
      scope: file,
      window_days: Number.isFinite(Number(scope.window_days)) ? Number(scope.window_days) : null,
      entry_count: entries.length,
      truncated: read.in_window > entries.length || read.truncated,
      entries,
    };
  };
  return fetchers;
}

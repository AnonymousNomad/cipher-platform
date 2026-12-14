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

export const MEMORY_LAYERS_SCHEMA = 'cipher-memory-layers/1';

/**
 * The layers this machine actually has, measured from the live Cipher home:
 * working memory, the session log and the episodic journal. The SEMANTIC layer
 * has no declared source - `research/` is empty and `memory/helix/` has not
 * been assessed - so it is reported absent rather than invented.
 */
export const DEFAULT_MEMORY_LAYERS = Object.freeze([
  { id: 'memory.working', kind: 'memory-working', rel: path.join('memory', 'working.jsonl'), read_class: 'read' },
  { id: 'memory.session', kind: 'memory-session', rel: path.join('state', 'chat-session.jsonl'), read_class: 'read' },
  { id: 'memory.episodic', kind: 'memory-episodic', rel: 'journal', read_class: 'read' },
]);

export const ABSENT_MEMORY_LAYERS = Object.freeze(['memory.semantic']);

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
export function declareMemoryLayers(contract, { home, grant = null, layers = DEFAULT_MEMORY_LAYERS, now = () => new Date().toISOString() } = {}) {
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
  return {
    schema: MEMORY_LAYERS_SCHEMA,
    declared,
    absent,
    // A layer this machine has no source for is named, never quietly dropped.
    undeclared_by_design: ABSENT_MEMORY_LAYERS.slice(),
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
  return fetchers;
}

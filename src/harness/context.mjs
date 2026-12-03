import { CONTEXT_SOURCE_KINDS, HarnessSchemaError } from './schema.mjs';

export const CONTEXT_SCHEMA = 'cipher-harness-context/1';

function normalise(target) {
  return String(target || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

export function inScope(target, scope) {
  const value = normalise(target);
  if (!value) return false;
  const root = scope && scope.root ? normalise(scope.root) : null;
  if (root && (value === root || value.startsWith(root + '/'))) return true;
  const paths = scope && Array.isArray(scope.paths) ? scope.paths : [];
  return paths.some((p) => normalise(p) === value);
}

// THE OWN-COMPUTER CONTRACT.
// A source is declared with an exact scope and a grant. The model receives a
// projection of the declared scope and nothing else. A revoked grant removes
// the source from the next projection and the removal is recorded.
export class ContextContract {
  constructor({ receipts = [] } = {}) {
    this.sources = new Map();
    this.receiptLog = receipts;
  }
  declare(declaration) {
    const d = declaration || {};
    if (typeof d.id !== 'string' || !d.id.trim()) throw new HarnessSchemaError('SCHEMA_ID_REQUIRED', 'context');
    if (!CONTEXT_SOURCE_KINDS.includes(d.kind)) throw new HarnessSchemaError('SCHEMA_ENUM_INVALID', 'kind=' + String(d.kind));
    if (!d.scope || typeof d.scope !== 'object') throw new HarnessSchemaError('SCHEMA_OBJECT_REQUIRED', 'scope');
    const stored = {
      id: d.id,
      kind: d.kind,
      scope: d.scope,
      read_class: d.read_class || 'read',
      write_class: d.write_class === undefined ? null : d.write_class,
      grant: d.grant || null,
      revoked_at: null,
      revoked_by: null,
    };
    this.sources.set(stored.id, stored);
    return stored;
  }
  revoke(id, { by = 'operator', at = null } = {}) {
    const source = this.sources.get(id);
    if (!source) return { ok: false, error: 'UNKNOWN_CONTEXT_SOURCE', id };
    source.revoked_at = at || new Date().toISOString();
    source.revoked_by = by;
    this.receiptLog.push({ kind: 'REVOKED', id, at: source.revoked_at, by });
    return { ok: true, id, revoked_at: source.revoked_at };
  }
  receipts() { return this.receiptLog.slice(); }
  async project({ fetchers = {} } = {}) {
    const sources = [];
    const omitted = [];
    for (const source of this.sources.values()) {
      if (source.revoked_at) { omitted.push({ id: source.id, reason: 'REVOKED' }); continue; }
      if (!source.grant || !source.grant.approved_by) { omitted.push({ id: source.id, reason: 'NO_GRANT' }); continue; }
      const fetcher = fetchers[source.id] || fetchers[source.kind];
      let payload = null;
      let error = null;
      if (typeof fetcher === 'function') {
        try { payload = await fetcher(source); } catch (err) { error = String(err && err.message ? err.message : err); }
      } else {
        error = 'NO_FETCHER';
      }
      sources.push({
        id: source.id,
        kind: source.kind,
        scope: source.scope,
        grant: source.grant,
        payload,
        error,
        observed_at: new Date().toISOString(),
      });
    }
    return { schema: CONTEXT_SCHEMA, sources, omitted };
  }
  async request(target, { fetchers = {} } = {}) {
    const match = [...this.sources.values()].find((s) => inScope(target, s.scope));
    if (!match || match.revoked_at || !match.grant || !match.grant.approved_by) {
      const receipt = { kind: 'REFUSED', target: String(target || ''), at: new Date().toISOString(), reason: 'UNDECLARED_SCOPE', answer: 'UNKNOWN' };
      this.receiptLog.push(receipt);
      return { ok: false, answer: 'UNKNOWN', reason: 'UNDECLARED_SCOPE', receipt };
    }
    // A REQUEST READS ONE SOURCE. The old path called project(), and
    // project() fetched EVERY granted source on the machine in order to
    // answer a question about one of them. That is the opposite of the
    // contract - the model receives a projection of the declared scope and
    // nothing else - so the matched source alone is read, and the fetcher
    // is told which target it must answer.
    const fetcher = fetchers[match.id] || fetchers[match.kind];
    let answer = null;
    let error = null;
    if (typeof fetcher === 'function') {
      try { answer = await fetcher(match, { target: String(target || '') }); }
      catch (err) { error = String(err && err.message ? err.message : err); }
    } else {
      error = 'NO_FETCHER';
    }
    if (error) {
      const receipt = { kind: 'REFUSED', source: match.id, target: String(target || ''), at: new Date().toISOString(), reason: 'SOURCE_UNAVAILABLE', answer: 'UNKNOWN', error };
      this.receiptLog.push(receipt);
      return { ok: false, answer: 'UNKNOWN', reason: 'SOURCE_UNAVAILABLE', source: match.id, error, receipt };
    }
    const receipt = { kind: 'ANSWERED', source: match.id, target: String(target || ''), at: new Date().toISOString() };
    this.receiptLog.push(receipt);
    return { ok: true, answer, source: match.id, receipt };
  }
}

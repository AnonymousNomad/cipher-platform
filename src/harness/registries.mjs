import { REGISTRY_KINDS, VALIDATORS, HarnessSchemaError } from './schema.mjs';

// The six registries are the only way into the harness. A tool that is not in
// the tool registry cannot be invoked, and a capability class with no policy
// entry is denied before any binding is reached.
export class Registries {
  constructor() {
    this.entries = new Map();
    for (const kind of REGISTRY_KINDS) this.entries.set(kind, new Map());
  }
  register(kind, entry) {
    const validator = VALIDATORS[kind];
    if (!validator) throw new HarnessSchemaError('SCHEMA_UNKNOWN_REGISTRY_KIND', String(kind));
    if (!entry || typeof entry !== 'object') throw new HarnessSchemaError('SCHEMA_OBJECT_REQUIRED', String(kind));
    validator(entry);
    const bucket = this.entries.get(kind);
    if (bucket.has(entry.id)) throw new HarnessSchemaError('SCHEMA_DUPLICATE_ID', kind + ':' + entry.id);
    const stored = Object.freeze({ ...entry });
    bucket.set(entry.id, stored);
    return stored;
  }
  get(kind, id) {
    const bucket = this.entries.get(kind);
    return bucket ? bucket.get(id) || null : null;
  }
  has(kind, id) { return this.get(kind, id) !== null; }
  list(kind) {
    const bucket = this.entries.get(kind);
    return bucket ? [...bucket.values()] : [];
  }
  find(kind, predicate) { return this.list(kind).find(predicate) || null; }
  kinds() { return [...REGISTRY_KINDS]; }
}

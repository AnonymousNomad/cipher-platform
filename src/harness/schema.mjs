// The unified harness schema: six registries, one capability bus.
//
// LAW: nothing reaches the network or the filesystem except through a registry
// entry. The kernel enforces it; this module defines what a legal entry is.

export const HARNESS_SCHEMA = 'cipher-harness/1';

export const REGISTRY_KINDS = ['model', 'context', 'tool', 'policy', 'mission', 'evidence'];

export const CAPABILITY_CLASSES = [
  'read', 'observe', 'write-file', 'write-process', 'network', 'credential',
  'model-swap', 'provider-change', 'production-restart', 'install',
];

export const EXECUTION_MODES = ['local', 'remote'];
export const CONTEXT_SOURCE_KINDS = ['workspace', 'git', 'process', 'resource', 'terminal', 'session', 'memory-working', 'memory-session', 'memory-episodic', 'memory-semantic'];
export const POLICY_DECISIONS = ['ALLOW', 'DENY', 'ASK'];

// THE DEFAULT MATRIX. A registry entry is the grant for a read; anything that
// mutates, reaches the network, or changes the machine fails closed until a
// policy entry says otherwise.
export const DEFAULT_POLICY_BY_CLASS = {
  read: 'ALLOW',
  observe: 'ALLOW',
  'write-file': 'ASK',
  'write-process': 'ASK',
  network: 'DENY',
  credential: 'DENY',
  'model-swap': 'DENY',
  'provider-change': 'DENY',
  'production-restart': 'DENY',
  install: 'DENY',
};
export const TIERS = ['local', 'cloud'];

export class HarnessSchemaError extends Error {
  constructor(code, detail) {
    super(detail ? code + ': ' + detail : code);
    this.name = 'HarnessSchemaError';
    this.code = code;
    this.detail = detail || null;
  }
}

function field(entry, name) {
  return entry && Object.prototype.hasOwnProperty.call(entry, name) ? entry[name] : undefined;
}
function requireId(entry) {
  const id = field(entry, 'id');
  if (typeof id !== 'string' || !id.trim()) throw new HarnessSchemaError('SCHEMA_ID_REQUIRED');
  return id;
}
function requireString(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new HarnessSchemaError('SCHEMA_STRING_REQUIRED', name);
  return value;
}
function requireEnum(value, allowed, name) {
  if (!allowed.includes(value)) throw new HarnessSchemaError('SCHEMA_ENUM_INVALID', name + '=' + String(value));
  return value;
}
function requireNonEmptyArray(value, name) {
  if (!Array.isArray(value) || value.length === 0) throw new HarnessSchemaError('SCHEMA_ARRAY_REQUIRED', name);
  return value;
}
function requireObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HarnessSchemaError('SCHEMA_OBJECT_REQUIRED', name);
  return value;
}

export function validateModel(entry) {
  requireId(entry);
  requireEnum(field(entry, 'tier'), TIERS, 'tier');
  requireEnum(field(entry, 'execution'), EXECUTION_MODES, 'execution');
  requireString(field(entry, 'role'), 'role');
  requireString(field(entry, 'qualification_scope'), 'qualification_scope');
  requireNonEmptyArray(field(entry, 'evidence_refs'), 'evidence_refs');
  return entry;
}

export function validateContext(entry) {
  requireId(entry);
  requireEnum(field(entry, 'kind'), CONTEXT_SOURCE_KINDS, 'kind');
  requireObject(field(entry, 'scope'), 'scope');
  requireEnum(field(entry, 'read_class'), ['read', 'observe'], 'read_class');
  const writeClass = field(entry, 'write_class');
  if (writeClass !== null && writeClass !== undefined) requireEnum(writeClass, ['write-file', 'write-process'], 'write_class');
  return entry;
}

export function validateTool(entry) {
  requireId(entry);
  requireEnum(field(entry, 'capability_class'), CAPABILITY_CLASSES, 'capability_class');
  requireEnum(field(entry, 'execution'), EXECUTION_MODES, 'execution');
  requireObject(field(entry, 'binding'), 'binding');
  requireEnum(field(entry, 'egress'), ['none', 'declared'], 'egress');
  return entry;
}

export function validatePolicy(entry) {
  requireId(entry);
  requireEnum(field(entry, 'capability_class'), CAPABILITY_CLASSES, 'capability_class');
  requireEnum(field(entry, 'decision'), POLICY_DECISIONS, 'decision');
  if (typeof field(entry, 'receipt_required') !== 'boolean') throw new HarnessSchemaError('SCHEMA_BOOLEAN_REQUIRED', 'receipt_required');
  return entry;
}

export function validateMission(entry) {
  requireId(entry);
  requireString(field(entry, 'goal'), 'goal');
  requireNonEmptyArray(field(entry, 'acceptance'), 'acceptance');
  if (!Array.isArray(field(entry, 'steps'))) throw new HarnessSchemaError('SCHEMA_ARRAY_REQUIRED', 'steps');
  return entry;
}

export function validateEvidence(entry) {
  requireId(entry);
  requireString(field(entry, 'kind'), 'kind');
  return entry;
}

export const VALIDATORS = {
  model: validateModel,
  context: validateContext,
  tool: validateTool,
  policy: validatePolicy,
  mission: validateMission,
  evidence: validateEvidence,
};

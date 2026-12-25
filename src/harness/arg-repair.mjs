// SCHEMA-GUIDED ARGUMENT VALIDATION WITH LOSSLESS REPAIR.
//
// Small local models emit tool arguments with transport artefacts: a number
// as a string ("4"), a boolean as "true", or an object/array as a JSON
// string. This module validates an argument object against the tool's own
// JSON-Schema-style descriptor BEFORE execution and repairs only the
// conversions that are lossless and unambiguous. Anything else is reported as
// an issue ({ path, problem, expected }) and the caller must not execute.
//
// Pure functions: no I/O, no clock, no network, no mutation of the inputs.
//
// Examples:
//   { x: "4" } against { x: { type: "number" } }     -> repaired to { x: 4 }
//   { n: "2.5" } against { n: { type: "integer" } } -> refused (lossy)
//   { x: 1, extra: true } against a schema that
//     declares only x                                -> refused (unknown argument)
//
// A tool with no schema is not passed here; its behaviour is unchanged.

const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
const MAX_RENDERED_ISSUES = 8;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(obj, key) {
  return isPlainObject(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function typeName(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : 'non-finite number';
  return typeof value;
}

function schemaTypes(spec) {
  if (!spec || typeof spec !== 'object') return [];
  if (Array.isArray(spec.type)) return spec.type.map(String);
  if (typeof spec.type === 'string') return [spec.type];
  return [];
}

function expectedLabel(spec) {
  const types = schemaTypes(spec);
  if (types.length) return types.join(' | ');
  if (spec && isPlainObject(spec.properties)) return 'object';
  return 'value';
}

function matchesType(value, type) {
  if (type === 'integer') return typeof value === 'number' && Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'string') return typeof value === 'string';
  if (type === 'boolean') return typeof value === 'boolean';
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return isPlainObject(value);
  if (type === 'null') return value === null;
  return true;
}

// Repair ONLY when the conversion is lossless and unambiguous:
//   - canonical number text -> number/integer ("4" -> 4; "2.5" stays refused
//     for an integer, and "4.0" is refused rather than silently renormalised)
//   - exact "true"/"false" -> boolean
//   - a JSON object/array string -> the parsed object/array
// Non-string values are never coerced to another type.
function repairValue(value, spec) {
  const types = schemaTypes(spec);
  if (!types.length) return { ok: true, value };
  if (types.some((t) => matchesType(value, t))) return { ok: true, value };
  if (typeof value === 'string') {
    if (types.includes('number') || types.includes('integer')) {
      if (PLAIN_NUMBER.test(value)) {
        const n = Number(value);
        if (Number.isFinite(n)) {
          if (types.includes('integer') && !types.includes('number')) {
            if (Number.isInteger(n) && String(n) === value) return { ok: true, value: n };
          } else if (String(n) === value) {
            return { ok: true, value: n };
          }
        }
      }
    }
    if (types.includes('boolean') && (value === 'true' || value === 'false')) {
      return { ok: true, value: value === 'true' };
    }
    const trimmed = value.trim();
    if (types.includes('object') && trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (isPlainObject(parsed)) return { ok: true, value: parsed };
      } catch { /* not JSON: reported as an issue below */ }
    }
    if (types.includes('array') && trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return { ok: true, value: parsed };
      } catch { /* not JSON: reported as an issue below */ }
    }
  }
  return { ok: false, value };
}

function problemFor(value, spec) {
  const types = schemaTypes(spec);
  const label = expectedLabel(spec);
  if (typeof value === 'string'
    && (types.includes('number') || types.includes('integer'))
    && PLAIN_NUMBER.test(value)) {
    const shown = value.length > 40 ? value.slice(0, 37) + '...' : value;
    return 'cannot losslessly convert "' + shown + '" to ' + label;
  }
  return 'wrong type: got ' + typeName(value);
}

function validateNode(value, spec, path, issues, repairs) {
  if (!spec || typeof spec !== 'object') return value;
  const types = schemaTypes(spec);
  const declaresObject = types.includes('object')
    || isPlainObject(spec.properties) || Array.isArray(spec.required);
  const repaired = repairValue(value, spec);
  if (declaresObject && !types.length && !isPlainObject(repaired.value)) {
    issues.push({ path, problem: 'wrong type: got ' + typeName(value), expected: 'object' });
    return value;
  }
  if (!repaired.ok) {
    issues.push({ path, problem: problemFor(value, spec), expected: expectedLabel(spec) });
    return value;
  }
  let out = repaired.value;
  if (out !== value) repairs.push({ path, from: value, to: out });

  if (isPlainObject(out) && declaresObject) {
    const props = isPlainObject(spec.properties) ? spec.properties : {};
    const required = Array.isArray(spec.required) ? spec.required.map(String) : [];
    for (const key of required) {
      if (!hasOwn(out, key) || out[key] === undefined) {
        issues.push({
          path: path ? path + '.' + key : key,
          problem: 'missing required argument',
          expected: hasOwn(props, key) ? expectedLabel(props[key]) : 'value',
        });
      }
    }
    const next = {};
    for (const [key, val] of Object.entries(out)) {
      const childPath = path ? path + '.' + key : key;
      if (hasOwn(props, key)) {
        next[key] = validateNode(val, props[key], childPath, issues, repairs);
      } else if (spec.additionalProperties === true) {
        next[key] = val;
      } else {
        const allowed = Object.keys(props);
        issues.push({
          path: childPath,
          problem: 'unknown argument',
          expected: allowed.length ? 'one of: ' + allowed.join(', ') : 'no arguments',
        });
        next[key] = val;
      }
    }
    out = next;
  }
  if (Array.isArray(out) && spec.items && typeof spec.items === 'object') {
    out = out.map((item, index) => validateNode(item, spec.items, path + '[' + index + ']', issues, repairs));
  }
  return out;
}

// Validate (and losslessly repair) args against schema.
// Returns { ok, args, issues, repairs }:
//   - issues: [{ path, problem, expected }] (empty when ok)
//   - args: the repaired argument object when ok; the original input when not
//   - repairs: [{ path, from, to }] applied (empty when ok is false)
export function validateToolArgs(schema, args) {
  if (!schema || typeof schema !== 'object') {
    return { ok: true, args, issues: [], repairs: [] };
  }
  const issues = [];
  const repairs = [];
  const out = validateNode(args, schema, '', issues, repairs);
  if (issues.length) {
    return { ok: false, args, issues, repairs: [] };
  }
  return { ok: true, args: out, issues: [], repairs };
}

// The structured repair message returned with a refused tool call. It names
// ONLY the issues the caller passed in (the remaining issues after any
// lossless repair), never fields that were already fine.
export function repairInstruction(tool, issues) {
  const name = String(tool || 'the tool');
  const list = Array.isArray(issues)
    ? issues.filter((issue) => issue && typeof issue === 'object')
    : [];
  const lines = [
    'ARGUMENT VALIDATION FAILED for ' + name + ': nothing was executed.',
  ];
  if (list.length === 0) {
    lines.push('No remaining issues were reported; check the tool arguments.');
  } else {
    const shown = list.slice(0, MAX_RENDERED_ISSUES);
    lines.push('Fix only these remaining issue(s) and call ' + name + ' again once:');
    for (const issue of shown) {
      const where = issue.path ? String(issue.path) : '(args)';
      const problem = String(issue.problem || 'invalid argument');
      const expected = issue.expected != null && String(issue.expected)
        ? ' (expected ' + String(issue.expected) + ')'
        : '';
      lines.push('- ' + where + ': ' + problem + expected);
    }
    if (list.length > shown.length) {
      lines.push('- ... and ' + (list.length - shown.length) + ' more issue(s)');
    }
  }
  lines.push('If you cannot fix them, answer the operator in prose without calling a tool.');
  return lines.join('\n');
}

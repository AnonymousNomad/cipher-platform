// The constellation shell publishes a public API on window.__cipherShell.
// A shorthand property whose identifier is never declared throws a ReferenceError
// while the object literal is evaluated, so the WHOLE object is never assigned and
// the ready log never runs. This test fails on that defect class.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const FILE = path.join(REPO, 'src', 'ui', 'constellation', 'cipher-shell.js');

function shellApiBlock(source) {
  const start = source.indexOf('window.__cipherShell = {');
  assert.ok(start >= 0, 'window.__cipherShell object literal not found');
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return source.slice(open + 1, i); }
  }
  throw new Error('unbalanced object literal');
}

function topLevelEntries(block) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of block) {
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    if (ch === '}' || ch === ']' || ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(current); current = ''; continue; }
    current += ch;
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.replace(/\/\/.*$/gm, '').trim()).filter(Boolean);
}

function isDeclared(source, name) {
  const patterns = [
    new RegExp('function\\s+' + name + '\\s*\\('),
    new RegExp('(?:const|let|var)\\s+' + name + '\\s*='),
    new RegExp('(?:const|let|var)\\s*\\{[^}]*\\b' + name + '\\b[^}]*\\}\\s*='),
    new RegExp('import\\s*\\{[^}]*\\b' + name + '\\b[^}]*\\}'),
  ];
  return patterns.some((re) => re.test(source));
}

test('every shorthand property of window.__cipherShell is declared in the module', () => {
  const source = fs.readFileSync(FILE, 'utf8');
  const entries = topLevelEntries(shellApiBlock(source));
  const shorthand = entries.filter((entry) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(entry));
  assert.ok(shorthand.length > 0, 'no shorthand properties found - the test would be vacuous');
  const undeclared = shorthand.filter((name) => !isDeclared(source, name));
  assert.deepEqual(
    undeclared,
    [],
    'window.__cipherShell references identifiers that are never declared, so the object is never assigned: ' + undeclared.join(', '),
  );
});

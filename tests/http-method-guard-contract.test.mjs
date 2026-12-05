// http-method-guard-contract.test.mjs
//
// THE CONTRACT: a route branch that can mutate must make the mutation
// unreachable for every HTTP method except POST.
//
// WHY THIS IS A SECURITY CONTRACT, NOT A STYLE RULE:
// src/http-access.mjs requireCsrf() treats GET, HEAD and OPTIONS as safe and
// skips the CSRF token for all three. That is only sound while no mutating
// handler can be entered by HEAD or OPTIONS. Route branches in src/server.mjs
// that matched on path alone and mutated in their fall-through could be
// entered by both, so the product's own second line of defence did not apply
// to them at all.
//
// The rule is derived from the product's own route table rather than from a
// hard-coded list, so a NEW route that mutates without pinning POST fails here.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const SOURCE_PATH = process.env.CIPHER_SERVER_SOURCE || path.join(REPO, 'src', 'server.mjs');
const source = fs.readFileSync(SOURCE_PATH, 'utf8');
const lines = source.split(/\r?\n/);

// Markers that write state, dispatch an operator-approved capability, or stop
// the daemon. Read-only projections are deliberately absent. invokeOperatorApproved
// is listed even when it is called with no arguments: the contract is
// deliberately conservative, because a capability dispatch that turns out to be
// a read costs nothing to guard and a write that turns out to be unguarded is
// the defect this test exists to catch.
const MUTATION_MARKERS = [
  'invokeOperatorApproved(',
  'opBody(req)',
  'memory.addMemory(',
  'memory.retract(',
  'updateIdentity(',
  'tasks.addTask(',
  'goals.createGoal(',
  'pending.decidePending(',
  'pending.recordResult(',
  'shutdownCipher(',
  'authority.grant(',
  'authority.revoke(',
  'plugins.install(',
  'plugins.scaffold(',
  'plugins.trust(',
  'plugins.execute(',
];

function indentOf(line) {
  const m = /^\s*/.exec(line);
  return m ? m[0].length : 0;
}

// A route branch is a two-space-indented `if (p ...)` statement in the operator
// API. A branch with no opening brace is a single line; a block branch runs to
// its matching close brace.
function branchEnd(i) {
  if (lines[i].indexOf('{') === -1) return i;
  let depth = 0;
  for (let j = i; j < lines.length; j++) {
    for (const ch of lines[j]) {
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) return j; }
    }
  }
  return lines.length - 1;
}

function branches() {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^ {2}if \(p/.test(lines[i])) continue;
    const end = branchEnd(i);
    out.push({ start: i, end, guard: lines[i].trim(), body: lines.slice(i, end + 1) });
  }
  return out;
}

// A line pins POST when it either requires POST or refuses everything else and
// leaves the function. A refusal that does not return does not protect anything.
function enclosingPin(line) {
  const eq = /req\.method === '([A-Z]+)'/.exec(line);
  return Boolean(eq) && eq[1] !== 'HEAD' && eq[1] !== 'OPTIONS';
}
function rejectingPin(line) {
  const ne = /req\.method !== '([A-Z]+)'/.exec(line);
  return Boolean(ne) && /\b(return|throw)\b/.test(line) && ne[1] !== 'HEAD' && ne[1] !== 'OPTIONS';
}

// A pinning line protects a marker when it ENCLOSES the marker (shallower
// indentation) or when it is a sibling that returns before the marker runs
// (same indentation, earlier line).
function protectedMarker(branch, markerIndex) {
  const markerIndent = indentOf(lines[markerIndex]);
  if (markerIndex === branch.start && enclosingPin(lines[branch.start])) return true;
  for (let j = markerIndex - 1; j >= branch.start; j--) {
    if (rejectingPin(lines[j]) && indentOf(lines[j]) <= markerIndent) return true;
    if (enclosingPin(lines[j]) && indentOf(lines[j]) < markerIndent) return true;
  }
  return false;
}

function unguarded(branch) {
  const found = [];
  for (let k = 0; k < branch.body.length; k++) {
    const absolute = branch.start + k;
    const line = lines[absolute];
    for (const marker of MUTATION_MARKERS) {
      if (line.indexOf(marker) === -1) continue;
      if (!protectedMarker(branch, absolute)) {
        found.push({ marker, line: absolute + 1, text: line.trim() });
      }
    }
  }
  return found;
}

const ALL = branches();
const MUTATING = ALL.filter((b) => b.body.some((l) => MUTATION_MARKERS.some((m) => l.indexOf(m) !== -1)));

test('the route table was actually parsed (this test is not vacuous)', () => {
  assert.ok(ALL.length >= 100, 'expected at least 100 route branches, found ' + ALL.length);
  assert.ok(MUTATING.length >= 40, 'expected at least 40 mutating branches, found ' + MUTATING.length);
});

test('a known-good POST-guarded branch is classified as protected', () => {
  const branch = ALL.find((b) => b.guard.indexOf("'/api/pending/decide'") !== -1);
  assert.ok(branch, 'the /api/pending/decide branch must exist');
  assert.deepEqual(unguarded(branch), [], 'a branch that pins POST in its own guard cannot be unguarded');
});

test('no route branch can mutate on a method other than POST', () => {
  const broken = [];
  for (const branch of MUTATING) {
    const found = unguarded(branch);
    if (found.length) broken.push({ route: branch.guard, line: branch.start + 1, markers: found });
  }
  const report = broken
    .map((b) => '  ' + b.route + ' (server.mjs:' + b.line + ')' +
      b.markers.map((m) => '\n      ' + m.marker + ' at line ' + m.line + ': ' + m.text).join(''))
    .join('\n');
  assert.equal(broken.length, 0,
    'these route branches can mutate on a method other than POST, so HEAD and OPTIONS can reach them' +
    ' with no CSRF token (requireCsrf treats GET, HEAD and OPTIONS as safe):\n' + report);
});

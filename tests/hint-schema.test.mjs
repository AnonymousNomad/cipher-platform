// RANKED CHANGE #3 - ONE SOURCE FOR THE PROMPT HINT AND THE VALIDATOR.
//
// A hint whose values are all "<...>" placeholders states a real call shape,
// so its keys are the required arguments and a missing one is named in a
// repair instead of failing bare. A hint that shows an example (a number, an
// array, a literal) states no requirement and nothing is invented for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-hint-schema-'));
process.env.CIPHER_HOME = HOME;
const { TOOL_SCHEMAS } = await import('../src/resident.mjs');
const { validateToolArgs, repairInstruction } = await import('../src/harness/arg-repair.mjs');

test.after(() => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* temp */ } });

test('a placeholder hint becomes a schema that names a missing required argument', () => {
  const schema = TOOL_SCHEMAS.web_search;
  assert.ok(schema, 'web_search has a schema derived from its hint');
  const missing = validateToolArgs(schema, {});
  assert.equal(missing.ok, false);
  assert.ok(missing.issues.some((i) => i.path === 'query' && /missing required/.test(i.problem)), JSON.stringify(missing.issues));
  assert.match(repairInstruction('web_search', missing.issues), /query/);
  const ok = validateToolArgs(schema, { query: 'blue ball' });
  assert.equal(ok.ok, true);
  assert.equal(ok.issues.length, 0);
});

test('an example hint states no requirement, and the computer tools keep their declared schema', () => {
  assert.equal(TOOL_SCHEMAS.why_is_this_running, undefined, 'a numeric example is not a contract');
  assert.ok(TOOL_SCHEMAS.computer_click, 'the computer tools keep the schema they declare');
});

test('a hint-derived schema stays open: an extra argument is not a new refusal', () => {
  const r = validateToolArgs(TOOL_SCHEMAS.git_status, { repo: 'E:/pc-manager', extra: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.issues.length, 0);
});

test('an optional placeholder is not required', () => {
  const schema = TOOL_SCHEMAS.git_diff;
  assert.ok(schema, 'git_diff has a derived schema');
  assert.deepEqual(schema.required, ['repo'], 'path is marked optional in the hint');
  const missingRepo = validateToolArgs(schema, { path: 'src/resident.mjs' });
  assert.equal(missingRepo.ok, false);
  assert.ok(missingRepo.issues.some((i) => i.path === 'repo'));
});

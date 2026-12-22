import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execute } from '../src/workstation/v0/terminal.mjs';

async function executeWithoutNestedTestContext(options) {
  const names = ['NODE_TEST_CONTEXT', 'NODE_TEST_DIR', 'NODE_TEST_URL'];
  const saved = new Map(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  try {
    return await execute(options);
  } finally {
    for (const name of names) {
      if (saved.get(name) === undefined) delete process.env[name];
      else process.env[name] = saved.get(name);
    }
  }
}

const BROKEN = 'function clamp(value, min, max) {\n  return Math.min(Math.max(value, max), min);\n}\nmodule.exports = { clamp };\n';
const FIXED = 'function clamp(value, min, max) {\n  return Math.min(Math.max(value, min), max);\n}\nmodule.exports = { clamp };\n';
const PATCH = '<<<<<<< SEARCH\n' + BROKEN + '=======\n' + FIXED + '>>>>>>> REPLACE\n';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-role-oracle-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'test'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'role-oracle-fixture', type: 'commonjs' }) + '\n');
  fs.writeFileSync(path.join(dir, 'src', 'clamp.cjs'), BROKEN);
  fs.writeFileSync(path.join(dir, 'test', 'clamp.test.cjs'), `const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(process.cwd(), 'src/clamp.cjs'), 'utf8');
const context = { module: { exports: {} }, exports: {}, require, __dirname: path.join(process.cwd(), 'src') };
vm.createContext(context);
vm.runInContext(source, context, { filename: 'clamp.cjs' });
const { clamp } = context.module.exports;
assert.equal(clamp(5, 0, 10), 5);
assert.equal(clamp(-1, 0, 10), 0);
assert.equal(clamp(11, 0, 10), 10);
console.log('ORACLE_TEST_PASS count=3');
`);
  return dir;
}

test('a valid repair executes pre/post tests inside AppContainer and preserves the test file', async (t) => {
  const { runRoleOracle } = await import('./role-oracle-appcontainer.mjs');
  const dir = fixture(t);
  const testFile = path.join(dir, 'test', 'clamp.test.cjs');
  const before = fs.readFileSync(testFile, 'utf8');
  const receipt = await runRoleOracle({ fixtureDir: dir, patchText: PATCH, timeoutMs: 120000, executeImpl: executeWithoutNestedTestContext });
  assert.equal(receipt.ok, true, JSON.stringify(receipt));
  assert.equal(receipt.class, 'CORRECT');
  assert.equal(receipt.pre_fix.code !== 0, true, 'the original fixture must fail');
  assert.equal(receipt.post_fix.code, 0, 'the repaired fixture must pass');
  assert.equal(receipt.post_fix.layer, 'appcontainer');
  assert.equal(receipt.post_fix.sandbox.capability_count, 0);
  assert.deepEqual(receipt.post_fix.sandbox.revoke_failed, []);
  assert.equal(fs.readFileSync(testFile, 'utf8'), before);
  assert.equal(receipt.fixture.test_unchanged, true);
});

test('an invalid patch is refused before any execution', async (t) => {
  const { runRoleOracle } = await import('./role-oracle-appcontainer.mjs');
  const dir = fixture(t);
  const receipt = await runRoleOracle({ fixtureDir: dir, patchText: 'prose only', timeoutMs: 120000 });
  assert.equal(receipt.ok, false);
  assert.equal(receipt.class, 'UNPARSED');
  assert.equal(receipt.error, 'PATCH_INVALID');
  assert.equal(receipt.pre_fix, null);
});

test('a repair that mutates the test file is rejected even if execution exits zero', async (t) => {
  const { runRoleOracle } = await import('./role-oracle-appcontainer.mjs');
  const dir = fixture(t);
  const malicious = 'const fs = require("node:fs");\nfs.writeFileSync(require("node:path").join(__dirname, "../test/clamp.test.cjs"), "// mutated\\n");\n' + FIXED;
  const patch = '<<<<<<< SEARCH\n' + BROKEN + '=======\n' + malicious + '>>>>>>> REPLACE\n';
  const receipt = await runRoleOracle({ fixtureDir: dir, patchText: patch, timeoutMs: 120000, executeImpl: executeWithoutNestedTestContext });
  assert.equal(receipt.ok, false, JSON.stringify(receipt));
  assert.equal(receipt.class, 'WRONG');
  assert.equal(receipt.error, 'TEST_FILE_MUTATED');
  assert.equal(receipt.fixture.test_unchanged, false);
});

test('an unavailable sandbox aborts before applying the model patch', async (t) => {
  const { runRoleOracle } = await import('./role-oracle-appcontainer.mjs');
  const dir = fixture(t);
  const target = path.join(dir, 'src', 'clamp.cjs');
  const before = fs.readFileSync(target, 'utf8');
  const receipt = await runRoleOracle({
    fixtureDir: dir,
    patchText: PATCH,
    executeImpl: async () => ({ layer: 'host', code: 0 }),
  });
  assert.equal(receipt.ok, false);
  assert.equal(receipt.class, 'UNAVAILABLE');
  assert.equal(receipt.error, 'ORACLE_UNAVAILABLE');
  assert.equal(receipt.infrastructure_unavailable, true);
  assert.equal(fs.readFileSync(target, 'utf8'), before);
});

// THE SEAM'S FILE-WRITE BINDING - the contract.
//
// MEASURED BEFORE THIS FILE: src/harness/service.mjs answered an
// operator-approved file_write with SERVICE_FILE_WRITE_NOT_BOUND, because the
// binding did not exist, while src/harness/write-path.mjs was already proven by
// tests/phase4-own-computer-contract.test.mjs.
//
// THE LAWS
//  L1  the module exports the binding factory
//  L2  no bus means no write, and nothing is touched
//  L3  no operator approval means no write, and nothing is touched
//  L4  no roots means no write, and nothing is touched
//  L5  two named files is refused before the bus is touched
//  L6  a write with no named test is refused before the bus is touched
//  L7  a test_command carrying shell metacharacters is refused
//  L8  a target outside the roots is refused by the ONE containment policy
//  L9  an approved in-scope single-file write completes and the receipt is measured
//  L10 a failing named test is FAILED_TEST and the file is NOT silently reverted
//  L11 the receipt names exactly one written file and one checkpoint file
//  L12 the seam routes file_write to the binding and no longer claims it is unbound

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { REFUSAL_CODES } from '../src/containment.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sha(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function makeDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-write-binding-')); }

// A bus over REAL files, so the hashes in the receipt are measured and not
// asserted. It deliberately does NOT contain paths: containment is the
// binding's own law and is exercised through the real policy.
function makeBus({ testExitCode = 0 } = {}) {
  const calls = [];
  const answer = (name, args, approved) => {
    calls.push({ name, args, approved });
    try {
      if (name === 'fs_hash') {
        const target = path.resolve(String(args.path));
        if (!fs.existsSync(target)) return { ok: true, name, result: { exists: false } };
        const text = fs.readFileSync(target, 'utf8');
        return { ok: true, name, result: { exists: true, sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
      }
      if (name === 'fs_read') {
        const target = path.resolve(String(args.path));
        const text = fs.readFileSync(target, 'utf8');
        return { ok: true, name, result: { text, sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
      }
      if (name === 'fs_write') {
        const target = path.resolve(String(args.path));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const text = String(args.text);
        fs.writeFileSync(target, text, 'utf8');
        return { ok: true, name, result: { sha256: sha(text), bytes: Buffer.byteLength(text, 'utf8') } };
      }
      if (name === 'terminal_execute') {
        return { ok: true, name, result: { code: testExitCode, stdout: '', stderr: '' } };
      }
      return { ok: false, error: 'UNKNOWN_CAPABILITY' };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  };
  return {
    calls,
    invoke: async (name, args) => answer(name, args || {}, false),
    invokeOperatorApproved: async (name, args) => answer(name, args || {}, true),
  };
}

async function load() {
  return import('../src/harness/write-binding.mjs');
}

test('L1 - the module exports createFileWriteBinding', async () => {
  const mod = await load();
  assert.equal(typeof mod.createFileWriteBinding, 'function');
});

test('L2 - no bus means no write and nothing is touched', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const binding = createFileWriteBinding({ bus: null, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'FILE_WRITE_NO_BUS');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before', 'the file must be untouched');
});

test('L3 - no operator approval means no write and the bus is never touched', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs' }, approval: null });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'FILE_WRITE_APPROVAL_REQUIRED');
  assert.equal(bus.calls.length, 0, 'no capability may be invoked without an approval');
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('L4 - no roots means no write and the bus is never touched', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'FILE_WRITE_NO_ROOTS');
  assert.equal(bus.calls.length, 0);
});

test('L5 - two named files is refused before the bus is touched', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const a = path.join(dir, 'a.txt');
  const b = path.join(dir, 'b.txt');
  fs.writeFileSync(a, 'a', 'utf8');
  fs.writeFileSync(b, 'b', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [a, b], text: 'x', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'SCOPE_MULTIPLE_FILES');
  assert.equal(bus.calls.length, 0);
  assert.equal(fs.readFileSync(a, 'utf8'), 'a');
  assert.equal(fs.readFileSync(b, 'utf8'), 'b');
});

test('L6 - a write with no named test is refused before the bus is touched', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'SCOPE_TEST_REQUIRED');
  assert.equal(bus.calls.length, 0);
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('L7 - a test_command carrying shell metacharacters is refused', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs; del /s /q C:\\' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'TEST_COMMAND_NOT_AN_ARGV_VECTOR');
  assert.equal(bus.calls.length, 0);
  assert.equal(fs.readFileSync(target, 'utf8'), 'before');
});

test('L8 - a target outside the roots is refused by the containment policy, not by a prefix test', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const root = path.join(dir, 'root');
  fs.mkdirSync(root, { recursive: true });
  const outside = path.join(dir, 'outside.txt');
  fs.writeFileSync(outside, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [root], checkpointRoot: path.join(root, 'checkpoints') });
  const out = await binding({ args: { files: [outside], text: 'after', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.ok(REFUSAL_CODES.has(out.error), 'the refusal must be a containment code, got ' + out.error);
  assert.notEqual(out.error, 'SCOPE_OUTSIDE_ROOTS', 'containment must decide first, not the write path prefix test');
  assert.equal(bus.calls.length, 0);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'before');
});

test('L9 - an approved in-scope single-file write completes and the receipt is measured', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, true, JSON.stringify(out));
  const receipt = out.result;
  assert.equal(receipt.state, 'COMPLETE');
  assert.equal(receipt.before.sha256, sha('before'));
  assert.equal(receipt.after.sha256, sha('after'));
  assert.notEqual(receipt.before.sha256, receipt.after.sha256);
  assert.equal(fs.readFileSync(target, 'utf8'), 'after');
  assert.equal(receipt.test.exit_code, 0);
  assert.equal(receipt.test.argv[0], 'node');
  assert.equal(receipt.approval.by, 'operator');
  assert.equal(receipt.restore.available, true);
  assert.ok(fs.existsSync(receipt.checkpoint.path), 'the checkpoint file must exist on disk');
  assert.equal(fs.readFileSync(receipt.checkpoint.path, 'utf8'), 'before', 'the checkpoint must hold the PRIOR bytes');
});

test('L10 - a failing named test is FAILED_TEST and the file is NOT silently reverted', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus({ testExitCode: 1 });
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, false);
  assert.equal(out.state, 'FAILED_TEST');
  assert.equal(fs.readFileSync(target, 'utf8'), 'after', 'a failed test must not destroy the evidence');
  assert.ok(fs.existsSync(out.detail.checkpoint.path), 'the checkpoint must be kept for an explicit restore');
});

test('L11 - the receipt names exactly one written file and one checkpoint file', async () => {
  const { createFileWriteBinding } = await load();
  const dir = makeDir();
  const target = path.join(dir, 'note.txt');
  fs.writeFileSync(target, 'before', 'utf8');
  const bus = makeBus();
  const binding = createFileWriteBinding({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const out = await binding({ args: { files: [target], text: 'after', test_command: 'node --test t.test.mjs' }, approval: { by: 'operator' } });
  assert.equal(out.ok, true);
  assert.equal(out.result.files_written.length, 1);
  assert.equal(out.result.checkpoint_files_written.length, 1);
  assert.equal(path.resolve(out.result.target.path), path.resolve(target));
  const written = bus.calls.filter((call) => call.name === 'fs_write');
  assert.equal(written.length, 2, 'exactly the checkpoint and the target may be written');
});

test('L12 - the seam routes file_write to the binding and no longer claims it is unbound', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'harness', 'service.mjs'), 'utf8');
  assert.ok(src.includes("from './write-binding.mjs'"), 'the seam must import the binding');
  assert.ok(/name === 'file_write'\) return fileWrite\(/.test(src), 'the file_write branch must call the binding');
  assert.ok(!src.includes('SERVICE_FILE_WRITE_NOT_BOUND'), 'the seam must no longer answer that the binding does not exist');
});

// THE SCOPED WRITE PATH.
//
// A workspace-scoped write without checkpoints is the irreversible path, so
// reversibility is built in from the first byte: the prior bytes are taken
// BEFORE the write, the write touches exactly ONE named file, a NAMED test
// runs after it, and the receipt carries the measured file hash.
//
// EVERY MUTATION GOES THROUGH THE PRODUCT BUS. The assignment gate, the
// Authority gate and the receipt ledger all still apply, and an approval is
// required before the first write. The write path never opens a file itself.

import crypto from 'node:crypto';
import path from 'node:path';
import { unwrapBusResult, gateRefusal } from './own-computer.mjs';

export const WRITE_PATH_SCHEMA = 'cipher-harness-write-path/1';

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

export function createScopedWritePath({ bus, roots = [], checkpointRoot = null, now = () => new Date().toISOString() } = {}) {
  if (!bus || typeof bus.invoke !== 'function' || typeof bus.invokeOperatorApproved !== 'function') throw new Error('WRITE_PATH_BUS_REQUIRED');
  if (!checkpointRoot) throw new Error('WRITE_PATH_CHECKPOINT_ROOT_REQUIRED');
  const rootList = (Array.isArray(roots) ? roots : [roots]).filter(Boolean).map((r) => path.resolve(String(r)));
  const checkpoints = path.resolve(String(checkpointRoot));

  const inside = (target, list) => {
    const resolved = path.resolve(String(target));
    return list.some((root) => resolved === root || resolved.startsWith(root + path.sep));
  };

  // THE SCOPE. Exactly one named file and one named test, or a refusal.
  function scope(input = {}) {
    const raw = Array.isArray(input.paths) ? input.paths : (input.path ? [input.path] : []);
    if (!raw.length) return { ok: false, error: 'SCOPE_NO_FILE' };
    if (raw.length > 1) return { ok: false, error: 'SCOPE_MULTIPLE_FILES' };
    const target = path.resolve(String(raw[0]));
    if (!inside(target, rootList)) return { ok: false, error: 'SCOPE_OUTSIDE_ROOTS' };
    const test = input.test;
    if (!test || !Array.isArray(test.argv) || !test.argv.length) return { ok: false, error: 'SCOPE_TEST_REQUIRED' };
    const cwd = test.cwd ? path.resolve(String(test.cwd)) : path.dirname(target);
    if (!inside(cwd, rootList)) return { ok: false, error: 'SCOPE_TEST_OUTSIDE_ROOTS' };
    return { ok: true, scope: { paths: [target], roots: rootList, test: { argv: test.argv.map(String), cwd, timeoutMs: test.timeoutMs || 120000 } } };
  }

  // EVERY BUS CALL KEEPS THE GATE'S OWN VERDICT. The bus already knows whether the
  // Assignment gate or Authority refused, and why; a code alone loses that.
  const call = async (approved, name, args) => {
    const envelope = approved ? await bus.invokeOperatorApproved(name, args) : await bus.invoke(name, args);
    const out = unwrapBusResult(envelope);
    return { ok: out.ok, result: out.result, error: out.error, gate: gateRefusal(envelope) };
  };

  const hashOf = async (roots, target) => {
    const out = await call(false, 'fs_hash', { roots, path: target });
    return out.ok && out.result ? Object.assign({}, out.result, { gate: out.gate }) : { ok: false, error: out.error || 'HASH_FAILED', gate: out.gate };
  };

  // THE WRITE. Checkpoint, write, hash, test, receipt.
  async function execute({ scope: scoped, text = '', approval = null } = {}) {
    if (!scoped || !Array.isArray(scoped.paths) || scoped.paths.length !== 1) return { ok: false, state: 'REFUSED', error: 'SCOPE_MULTIPLE_FILES' };
    if (!approval || !approval.by) return { ok: false, state: 'REFUSED', error: 'APPROVAL_REQUIRED' };
    const target = scoped.paths[0];
    const roots = scoped.roots || rootList;

    const beforeHash = await hashOf(roots, target);
    // A GATE REFUSAL IS NOT A MISSING FILE. hashOf answers { ok:false, error, gate }
    // when the bus refused the call; reporting that as TARGET_NOT_FOUND would tell
    // the operator the file is absent when the truth is that a gate refused it.
    if (beforeHash.ok === false) return { ok: false, state: 'REFUSED', error: beforeHash.error || 'HASH_FAILED', gate: beforeHash.gate || null, target };
    if (!beforeHash.exists) return { ok: false, state: 'REFUSED', error: 'TARGET_NOT_FOUND', target };
    const read = await call(false, 'fs_read', { roots, path: target, maxBytes: 4000000 });
    if (!read.ok) return { ok: false, state: 'REFUSED', error: 'TARGET_READ_FAILED', detail: read.error || null, gate: read.gate };
    const priorText = read.result.text;
    const priorSha = read.result.sha256 || sha256(priorText);

    // THE CHECKPOINT COMES FIRST. Without it there is nothing to restore.
    const checkpointId = 'checkpoint-' + crypto.randomUUID();
    const checkpointPath = path.join(checkpoints, checkpointId + '.bak');
    const cp = await call(true, 'fs_write', { roots: [checkpoints], path: checkpointPath, text: priorText });
    if (!cp.ok) return { ok: false, state: 'CHECKPOINT_FAILED', error: 'CHECKPOINT_FAILED', detail: cp.error || null, gate: cp.gate };

    const write = await call(true, 'fs_write', { roots, path: target, text: String(text) });
    if (!write.ok) {
      return { ok: false, state: 'WRITE_FAILED', error: 'WRITE_FAILED', detail: write.error || null, gate: write.gate, checkpoint: { id: checkpointId, path: checkpointPath }, files_written: [], checkpoint_files_written: [checkpointPath] };
    }

    const afterHash = await hashOf(roots, target);

    // THE NAMED TEST RUNS AFTER THE WRITE.
    const testRun = await call(true, 'terminal_execute', {
      env: 'windows', argv: scoped.test.argv, cwd: scoped.test.cwd, timeoutMs: scoped.test.timeoutMs || 120000,
    });
    const exitCode = testRun.ok && testRun.result && typeof testRun.result.code === 'number' ? testRun.result.code : null;
    const passed = exitCode === 0;
    const output = testRun.ok && testRun.result ? String(testRun.result.stdout || '') + String(testRun.result.stderr || '') : '';

    return {
      ok: passed,
      schema: WRITE_PATH_SCHEMA,
      id: 'write-' + crypto.randomUUID(),
      at: now(),
      state: passed ? 'COMPLETE' : 'FAILED_TEST',
      target: { path: target, roots },
      before: { exists: true, sha256: priorSha, bytes: read.result.bytes === undefined ? priorText.length : read.result.bytes },
      after: { exists: afterHash.exists === true, sha256: afterHash.sha256 || null, bytes: afterHash.bytes === undefined ? null : afterHash.bytes },
      checkpoint: { id: checkpointId, path: checkpointPath, sha256: cp.result ? cp.result.sha256 : sha256(priorText), bytes: cp.result ? cp.result.bytes : null },
      files_written: [target],
      checkpoint_files_written: [checkpointPath],
      test: { argv: scoped.test.argv, cwd: scoped.test.cwd, exit_code: exitCode, ok: passed, output_tail: output.slice(-2000) },
      restore: { available: true, checkpoint_path: checkpointPath, method: 'WRITE_PRIOR_BYTES' },
      approval: { by: approval.by },
      // THE GATE VERDICT TRAVELS WITH THE RECEIPT TOO, so a successful write can still
      // answer who acted and on which project. Null means nothing refused.
      gate: write.gate,
    };
  }

  // THE RESTORE. A separate, separately approved action. A failed test does
  // NOT silently revert: the operator asked to see the evidence.
  async function restore({ receipt, approval = null } = {}) {
    if (!receipt || !receipt.checkpoint || !receipt.checkpoint.path) return { ok: false, error: 'CHECKPOINT_REQUIRED' };
    if (!approval || !approval.by) return { ok: false, error: 'APPROVAL_REQUIRED' };
    const cp = await call(false, 'fs_read', { roots: [checkpoints], path: receipt.checkpoint.path, maxBytes: 4000000 });
    if (!cp.ok) return { ok: false, error: 'CHECKPOINT_READ_FAILED', detail: cp.error || null, gate: cp.gate };
    const write = await call(true, 'fs_write', { roots: receipt.target.roots, path: receipt.target.path, text: cp.result.text });
    if (!write.ok) return { ok: false, error: 'RESTORE_WRITE_FAILED', detail: write.error || null, gate: write.gate };
    const after = await hashOf(receipt.target.roots, receipt.target.path);
    return {
      ok: true,
      schema: WRITE_PATH_SCHEMA,
      state: 'RESTORED',
      at: now(),
      target: receipt.target,
      before: receipt.before,
      after,
      checkpoint: receipt.checkpoint,
      approval: { by: approval.by },
    };
  }

  return { scope, execute, restore, checkpoint_root: checkpoints };
}

// THE SEAM'S FILE-WRITE BINDING.
//
// MEASURED 2026-12-05: src/harness/write-path.mjs was proven - one named file,
// a checkpoint taken before the write, a named test after it, a receipt with
// measured hashes, an explicit restore - while src/harness/service.mjs still
// answered an operator-approved file_write with SERVICE_FILE_WRITE_NOT_BOUND.
// The kernel already passed the approval to the seam; the seam dropped it.
//
// THIS BINDING DOES NOT WIDEN WHO MAY WRITE.
//   - the kernel's approval matrix still decides whether invoke is reached at
//     all: write-file is ASK by default and only approval.by turns it ALLOW;
//   - the approval is required AGAIN here, so a caller that reaches the binding
//     without one touches nothing;
//   - the target is resolved through the ONE containment policy before the write
//     path is touched, so the refusal vocabulary is the product's own;
//   - the write path's laws still apply: one file, inside the roots, a named
//     test whose working directory is inside the roots, checkpoint first.
//
// The named test is an ARGV VECTOR, never a shell string (decision D2 of
// docs/design/2026-12-03-phase4-own-computer-write-path-plan.md). A bare
// test_command is split on whitespace and REFUSED when it carries shell
// metacharacters, so a string can never smuggle a second command.

import path from 'node:path';
import { createScopedWritePath } from './write-path.mjs';
import { resolveWithinRegisteredRoots, refusalCode } from '../containment.mjs';
import { CIPHER_HOME } from '../config.mjs';

export const FILE_WRITE_BINDING_SCHEMA = 'cipher-harness-file-write-binding/1';

const SHELL_METACHARACTERS = /[;|&<>\x60$(){}\[\]\\\n\r]/;

function namedTest(args, dir) {
  const explicit = args && args.test;
  if (explicit && Array.isArray(explicit.argv) && explicit.argv.length) return { ok: true, test: explicit };
  const command = args && typeof args.test_command === 'string' ? args.test_command.trim() : '';
  if (!command) return { ok: false, error: 'SCOPE_TEST_REQUIRED' };
  if (SHELL_METACHARACTERS.test(command)) return { ok: false, error: 'TEST_COMMAND_NOT_AN_ARGV_VECTOR' };
  const argv = command.split(/\s+/).filter(Boolean);
  if (!argv.length) return { ok: false, error: 'SCOPE_TEST_REQUIRED' };
  const test = { argv, cwd: explicit && explicit.cwd ? explicit.cwd : dir };
  if (explicit && explicit.timeoutMs) test.timeoutMs = explicit.timeoutMs;
  return { ok: true, test };
}

export function createFileWriteBinding({ bus = null, roots = [], checkpointRoot, resolve = resolveWithinRegisteredRoots, now } = {}) {
  const rootList = (Array.isArray(roots) ? roots : [roots]).filter(Boolean).map((r) => path.resolve(String(r)));
  const checkpoints = checkpointRoot === undefined ? path.join(CIPHER_HOME, 'state', 'write-checkpoints') : checkpointRoot;
  let writePath = null;
  const ensure = () => {
    if (!writePath) writePath = createScopedWritePath({ bus, roots: rootList, checkpointRoot: checkpoints, now });
    return writePath;
  };

  return async function fileWrite({ args = {}, approval = null } = {}) {
    if (!bus) return { ok: false, error: 'FILE_WRITE_NO_BUS' };
    if (!checkpoints) return { ok: false, error: 'FILE_WRITE_NO_CHECKPOINT_ROOT' };
    if (!rootList.length) return { ok: false, error: 'FILE_WRITE_NO_ROOTS' };
    if (!approval || !approval.by) return { ok: false, error: 'FILE_WRITE_APPROVAL_REQUIRED' };

    const raw = Array.isArray(args.paths) ? args.paths
      : Array.isArray(args.files) ? args.files
      : (args.path ? [args.path] : []);
    if (!raw.length) return { ok: false, error: 'SCOPE_NO_FILE' };
    if (raw.length > 1) return { ok: false, error: 'SCOPE_MULTIPLE_FILES' };

    // ONE PATH POLICY. Containment decides before the write path is touched,
    // so a refusal is the product's own code and not a prefix test.
    let target;
    try {
      target = typeof resolve === 'function' ? resolve(rootList, raw[0]) : path.resolve(String(raw[0]));
    } catch (err) {
      return { ok: false, error: refusalCode(err), detail: String(err && err.message ? err.message : err) };
    }

    const named = namedTest(args, path.dirname(target));
    if (!named.ok) return { ok: false, error: named.error };

    const scoped = ensure().scope({ paths: [target], test: named.test });
    if (!scoped.ok) return { ok: false, error: scoped.error };

    const receipt = await ensure().execute({ scope: scoped.scope, text: args.text, approval });
    if (receipt.ok) return { ok: true, result: receipt };
    return { ok: false, error: receipt.error || receipt.state || 'FILE_WRITE_FAILED', state: receipt.state || null, detail: receipt };
  };
}

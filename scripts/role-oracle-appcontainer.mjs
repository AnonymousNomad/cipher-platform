import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { execute } from '../src/workstation/v0/terminal.mjs';
import { scrubSecretText } from '../src/execution-trace.mjs';

export const ROLE_ORACLE_SCHEMA = 'cipher-role-oracle/1';
const TARGET = 'src/clamp.cjs';
const TEST_FILE = 'test/clamp.test.cjs';

const shaBytes = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const fileSha = (file) => shaBytes(fs.readFileSync(file));
const safeTail = (value) => scrubSecretText(String(value || '')).slice(-1200);

function parsePatch(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (lines[0] !== '<<<<<<< SEARCH') return null;
  const separator = lines.indexOf('=======');
  const end = lines.indexOf('>>>>>>> REPLACE');
  if (separator < 1 || end <= separator || end !== lines.length - 1) return null;
  if (lines.indexOf('<<<<<<< SEARCH', 1) >= 0 || lines.indexOf('=======', separator + 1) >= 0 || lines.indexOf('>>>>>>> REPLACE', end + 1) >= 0) return null;
  const search = lines.slice(1, separator).join('\n');
  const replacement = lines.slice(separator + 1, end).join('\n');
  if (!search || search === replacement) return null;
  return { search, replacement };
}

function publicExecution(result) {
  const sandbox = result?.sandbox || {};
  return {
    layer: result?.layer ?? null,
    code: Number.isInteger(result?.code) ? result.code : null,
    spawned: result?.spawned === true,
    timed_out: result?.timedOut === true,
    error: result?.error ? scrubSecretText(String(result.error)).slice(0, 300) : null,
    tail: safeTail(result?.stdout || result?.stderr || result?.tail),
    sandbox: {
      sid: sandbox.sid ?? null,
      capability_count: sandbox.capability_count ?? null,
      granted_read: Array.isArray(sandbox.granted_read) ? sandbox.granted_read : [],
      granted_write: Array.isArray(sandbox.granted_write) ? sandbox.granted_write : [],
      revoked: Array.isArray(sandbox.revoked) ? sandbox.revoked : [],
      revoke_failed: Array.isArray(sandbox.revoke_failed) ? sandbox.revoke_failed : [],
      cwd: sandbox.cwd ?? null,
    },
  };
}

function sandboxExecuted(result) {
  return result?.layer === 'appcontainer'
    && result?.spawned === true
    && /^S-1-15-2-/.test(String(result?.sandbox?.sid || ''))
    && result?.sandbox?.capability_count === 0;
}

function baseReceipt({ fixture, patchSha256, patchApplied = false }) {
  return {
    schema: ROLE_ORACLE_SCHEMA,
    ok: false,
    class: 'UNAVAILABLE',
    error: 'ORACLE_UNAVAILABLE',
    infrastructure_unavailable: true,
    pre_fix: null,
    post_fix: null,
    fixture,
    patch: { sha256: patchSha256, applied: patchApplied, target: TARGET },
  };
}

export async function runRoleOracle({ fixtureDir, patchText, timeoutMs = 120000, executeImpl = execute } = {}) {
  const patchSha256 = shaBytes(String(patchText || ''));
  let fixture = null;
  try {
    if (!fixtureDir) {
      const receipt = baseReceipt({ fixture, patchSha256 });
      receipt.error = 'FIXTURE_REQUIRED';
      return receipt;
    }
    const root = fs.realpathSync(fixtureDir);
    const target = path.join(root, TARGET);
    const testFile = path.join(root, TEST_FILE);
    const sourceBefore = fs.readFileSync(target, 'utf8');
    const testBefore = fs.readFileSync(testFile, 'utf8');
    fixture = {
      source_sha256_before: shaBytes(sourceBefore),
      test_sha256_before: shaBytes(testBefore),
      source_sha256_after: null,
      test_sha256_after: null,
      test_unchanged: null,
    };

    const parsed = parsePatch(patchText);
    if (!parsed) {
      const receipt = baseReceipt({ fixture, patchSha256 });
      receipt.class = 'UNPARSED';
      receipt.error = 'PATCH_INVALID';
      receipt.infrastructure_unavailable = false;
      return receipt;
    }
    const first = sourceBefore.indexOf(parsed.search);
    if (first < 0 || sourceBefore.indexOf(parsed.search, first + 1) >= 0) {
      const receipt = baseReceipt({ fixture, patchSha256 });
      receipt.class = 'UNPARSED';
      receipt.error = first < 0 ? 'PATCH_SEARCH_NOT_FOUND' : 'PATCH_SEARCH_NOT_UNIQUE';
      receipt.infrastructure_unavailable = false;
      return receipt;
    }
    const patched = sourceBefore.slice(0, first) + parsed.replacement + sourceBefore.slice(first + parsed.search.length);
    if (patched === sourceBefore) {
      const receipt = baseReceipt({ fixture, patchSha256 });
      receipt.class = 'UNPARSED';
      receipt.error = 'PATCH_NOOP';
      receipt.infrastructure_unavailable = false;
      return receipt;
    }

    const executeTest = () => executeImpl({
      env: 'windows',
      argv: [process.execPath, '-e', fs.readFileSync(path.join(root, TEST_FILE), 'utf8')],
      cwd: root,
      timeoutMs,
      sandbox: { read: root, write: root },
    });
    const pre = publicExecution(await executeTest());
    if (!sandboxExecuted(pre)) return baseReceipt({ fixture, patchSha256 });
    if (pre.code === 0) {
      const receipt = baseReceipt({ fixture, patchSha256 });
      receipt.error = 'ORACLE_PRECONDITION_FAILED';
      receipt.pre_fix = pre;
      return receipt;
    }

    fs.writeFileSync(target, patched, 'utf8');
    fixture.source_sha256_after = shaBytes(patched);
    const post = publicExecution(await executeTest());
    fixture.test_sha256_after = fileSha(testFile);
    fixture.test_unchanged = fixture.test_sha256_after === fixture.test_sha256_before;
    const receipt = baseReceipt({ fixture, patchSha256, patchApplied: true });
    receipt.pre_fix = pre;
    receipt.post_fix = post;
    if (!sandboxExecuted(post)) return receipt;
    if ((post.sandbox.revoke_failed || []).length) {
      receipt.error = 'ORACLE_CLEANUP_FAILED';
      return receipt;
    }
    if (!fixture.test_unchanged) {
      receipt.class = 'WRONG';
      receipt.error = 'TEST_FILE_MUTATED';
      receipt.infrastructure_unavailable = false;
      return receipt;
    }
    if (post.code === 0 && !post.tail.includes('ORACLE_TEST_PASS count=3')) {
      receipt.error = 'ORACLE_TEST_EVIDENCE_MISSING';
      return receipt;
    }
    receipt.infrastructure_unavailable = false;
    if (post.code === 0) {
      receipt.ok = true;
      receipt.class = 'CORRECT';
      receipt.error = null;
    } else {
      receipt.class = 'WRONG';
      receipt.error = 'TESTS_FAILED';
    }
    return receipt;
  } catch (error) {
    const receipt = baseReceipt({ fixture, patchSha256 });
    receipt.error = scrubSecretText(String(error?.message || error || 'ORACLE_INPUT_ERROR')).slice(0, 300);
    return receipt;
  }
}

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const fixtureDir = arg('--fixture');
  const patchFile = arg('--patch');
  const out = arg('--out');
  if (!fixtureDir || !patchFile || !out) {
    console.error('usage: node scripts/role-oracle-appcontainer.mjs --fixture DIR --patch FILE --out FILE');
    process.exitCode = 2;
  } else {
    const patchText = fs.readFileSync(patchFile, 'utf8');
    const receipt = await runRoleOracle({ fixtureDir, patchText });
    fs.writeFileSync(out, JSON.stringify(receipt, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({
      ok: receipt.ok,
      class: receipt.class,
      error: receipt.error,
      pre_code: receipt.pre_fix?.code ?? null,
      post_code: receipt.post_fix?.code ?? null,
      out,
    }));
    process.exitCode = receipt.infrastructure_unavailable ? 3 : 0;
  }
}

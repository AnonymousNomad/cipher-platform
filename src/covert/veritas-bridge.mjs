import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Read-only bridge to Covert Coder's canonical Veritas tooling.
//
// This is a service-boundary adapter, not a second authority. It imports only
// the pure evidence evaluator from the canonical Covert tree; it does not run
// commands, mutate Covert, grant permissions, or execute Cipher capabilities.
// A missing or incompatible Covert tree is reported as UNAVAILABLE and never
// becomes a passing verification claim.

const DEFAULT_ROOT = process.env.COVERT_CODER_ROOT || 'E:/covert-nightshift-integration';
let cache = null;

export function covertRoot() {
  return path.resolve(String(process.env.COVERT_CODER_ROOT || DEFAULT_ROOT));
}

export async function loadCovertVeritas({ root = covertRoot(), force = false } = {}) {
  if (!force && cache && cache.root === root) return cache;
  const file = path.join(root, 'harness', 'veritas.mjs');
  if (!fs.existsSync(file)) {
    cache = {
      available: false,
      root,
      module: 'harness/veritas.mjs',
      reason: 'COVERT_VERITAS_UNAVAILABLE',
      detail: 'canonical Veritas module not found',
    };
    return cache;
  }
  try {
    const mod = await import(pathToFileURL(file).href);
    if (typeof mod.evaluateVeritas !== 'function' || typeof mod.evaluateExecution !== 'function') {
      cache = {
        available: false,
        root,
        module: 'harness/veritas.mjs',
        reason: 'COVERT_VERITAS_CONTRACT_MISMATCH',
        detail: 'evaluateVeritas/evaluateExecution not exported',
      };
      return cache;
    }
    cache = {
      available: true,
      root,
      module: 'harness/veritas.mjs',
      evaluateVeritas: mod.evaluateVeritas,
      evaluateExecution: mod.evaluateExecution,
      thresholds: mod.THRESHOLDS || null,
    };
    return cache;
  } catch (error) {
    cache = {
      available: false,
      root,
      module: 'harness/veritas.mjs',
      reason: 'COVERT_VERITAS_IMPORT_FAILED',
      detail: String(error?.message || error).slice(0, 500),
    };
    return cache;
  }
}

function checksFor(tool, result) {
  if (tool === 'test_execute') return { tests: result?.ok === true };
  if (tool === 'build_execute') return { compile: result?.ok === true };
  return null;
}

// Attach an advisory Veritas verdict to a governed verification result. The
// verdict is evidence about the observed result; it never changes result.ok,
// never authorizes a retry, and never replaces Cipher's Authority decision.
export async function attachCovertVeritas(tool, result) {
  if (!result || typeof result !== 'object') return result;
  const checks = checksFor(tool, result);
  if (!checks) return result;
  const mod = await loadCovertVeritas();
  const base = {
    source: 'covert-coder',
    module: 'harness/veritas.mjs',
    root: mod.root,
    tool,
    advisory: true,
    grants_authority: false,
  };
  if (!mod.available) return { ...result, covert_veritas: { ...base, available: false, reason: mod.reason, detail: mod.detail || null } };
  try {
    const verdict = mod.evaluateExecution({
      taskClass: 'code-change',
      execution: { passed: result.ok === true, checks },
    });
    return {
      ...result,
      covert_veritas: {
        ...base,
        available: true,
        status: verdict.status,
        passed: verdict.passed,
        score: verdict.score,
        threshold: verdict.threshold,
        evidence_level: verdict.evidence_level,
        failed_checks: verdict.failed_checks,
        failed_oaths: verdict.failed_oaths,
        rule: verdict.rule,
      },
    };
  } catch (error) {
    return { ...result, covert_veritas: { ...base, available: false, reason: 'COVERT_VERITAS_EVALUATION_FAILED', detail: String(error?.message || error).slice(0, 500) } };
  }
}

export function resetCovertVeritasCache() {
  cache = null;
}

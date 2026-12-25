// THE PERMISSION REQUEST HOOK (ranked change #9, the remainder).
//
// A PermissionRequest hook runs at the moment the harness is about to ask the
// OPERATOR to approve one call. It may:
//   - DENY the call with a reason: the operator is not asked and nothing runs;
//   - ADD CONTEXT, which travels on the approval record the operator reads.
// It may NEVER ALLOW. An approval is the operator's decision, and a hook that
// could grant one would widen authority - which no hook may do. An "allow"
// decision is recorded as ignored and changes nothing.
//
// A hook that fails, hangs, times out or answers with anything else FAILS OPEN:
// the operator is still asked. That is the runner's law and this module keeps it.

import { readHooks, handlersFor } from '../hooks/config.mjs';
import { runHooks } from '../hooks/runner.mjs';

export const PERMISSION_HOOK_EVENT = 'PermissionRequest';

const NOTHING = Object.freeze({ fired: false, denied: false, reason: null, context: [], ignored: [], results: [] });

/**
 * @param {object} payload  { tool, args, args_summary, reason, run_id, capability_class, surface, home, cwd }
 * @param {object} deps     { readHooks, runHooks, options } - seams for tests
 */
export async function runPermissionRequest(payload = {}, deps = {}) {
  const tool = typeof payload.tool === 'string' ? payload.tool.trim() : '';
  if (!tool) return { ...NOTHING, error: 'TOOL_REQUIRED' };
  const read = typeof deps.readHooks === 'function' ? deps.readHooks : readHooks;
  const run = typeof deps.runHooks === 'function' ? deps.runHooks : runHooks;

  let config = null;
  try { config = read(); } catch { return { ...NOTHING, error: 'HOOKS_CONFIG_UNREADABLE' }; }
  const handlers = handlersFor(config, PERMISSION_HOOK_EVENT, tool);
  if (!handlers.length) return { ...NOTHING };

  const body = {
    event: PERMISSION_HOOK_EVENT,
    tool,
    args: payload.args ?? null,
    args_summary: payload.args_summary ?? null,
    reason: payload.reason ?? null,
    run_id: payload.run_id ?? null,
    capability_class: payload.capability_class ?? null,
    surface: payload.surface ?? null,
    home: payload.home ?? null,
    cwd: payload.cwd ?? null,
    at: new Date().toISOString(),
  };

  let folded;
  try {
    folded = await run(handlers, body, deps.options || {});
  } catch (err) {
    // A hook that throws must never decide the call: the operator is asked.
    return { ...NOTHING, fired: true, error: String(err && err.message ? err.message : err) };
  }
  const results = Array.isArray(folded && folded.results) ? folded.results : [];
  const ignored = results.filter((r) => r && r.decision === 'allow').map(() => 'allow');
  return {
    fired: true,
    denied: folded.blocked === true,
    reason: folded.blocked ? (folded.reason || 'a hook denied this call') : null,
    context: Array.isArray(folded.context) ? folded.context.filter((c) => typeof c === 'string' && c.trim()) : [],
    ignored,
    results,
  };
}

// R3l: THE PROPOSED task-context correction.
//
// STATUS: PROPOSAL. Nothing here changes production runtime behaviour. This
// module is the reviewable artefact; the shipped src/task-context.mjs is
// untouched, and the correction is NOT live.
//
// THE MEASURED DEFECT (R3l, from the stored runs, 9/9):
//   The request reads the FIRST named file correctly and then substitutes a
//   CAPABILITY NAME for the SECOND named file:
//     fs_read  <home>/state/senses.json    -> ok
//     fs_read  <home>/state/device_state   -> ENOENT   <- capability name
//     fs_read  <home>/state\device_state   -> ENOENT   <- same path, other separator
//     fs_read  <home>/state/audio_status   -> ENOENT   <- capability name
//   state/edition.json was NEVER ATTEMPTED (0 of 9 runs). The two names used
//   are capability names that were SHOWN to the model: device_state is in
//   CORE_CAPABILITIES (shown on every request) and audio_status comes from the
//   voice family, chosen because the prompt says "voice profile".
//
//   The operator's message reaches the model INTACT (src/resident.mjs sends
//   { role: 'user', content: raw }), so both named paths were available. The
//   defect is in WHAT THE MODEL WAS SHOWN.
//
// THE CORRECTION:
//   When the request names its own file targets, the SHOWN selection becomes
//   the file-reading set plus anything the operator named explicitly. The
//   task-profile family and the core are NOT shown for that request.
//
//   The Authority and Admission boundary is PRESERVED: the legal universe is
//   untouched, so every capability the model was not shown still runs through
//   the same Authority gate. This narrows what is SHOWN, never what may be
//   EXECUTED.
import {
  selectCapabilities, explicitlyNamedTools, classifyTask, renderToolBlock,
} from 'file:///E:/pc-manager/src/task-context.mjs';

/**
 * The capabilities shown for a request that names its own file targets.
 *
 * fs_read        - the capability that READS a file.
 * authority_state - so the model can see what it is permitted to do, and can
 *                   decline truthfully. It is the gate it would otherwise hit
 *                   blind.
 */
export const FILE_REQUEST_SELECTION = ['fs_read', 'authority_state'];

/**
 * Does the request name its own file targets?
 *
 * A path-like token: a segment, a separator, and another segment. A URL is
 * NOT a file target. A bare word with a slash in it ("and/or") is not either.
 */
export function namesOwnFileTargets(message) {
  const raw = String(message || '');
  for (const m of raw.matchAll(/(?:[A-Za-z]:)?[A-Za-z0-9_.-]+[\\/][A-Za-z0-9_.\-\\/]*/g)) {
    const token = m[0];
    // A URL path is not a file target.
    const before = raw.slice(Math.max(0, m.index - 8), m.index);
    if (/\w:\/\/|\/\/\s*$/.test(before)) continue;
    // "and/or" and similar prose slashes are not paths.
    if (!/[\\/][A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,8}($|[\\/]|$)/.test(token)
      && !/[\\/][A-Za-z0-9_.-]+[\\/]/.test(token)) continue;
    return { token, index: m.index };
  }
  return null;
}

/**
 * The corrected selection.
 *
 * `taskClass` may be overridden so a caller can test the correction against
 * the SHIPPED classification (the default) or against a corrected one.
 */
export function correctedSelection({ message = '', legalTools = [], taskClass } = {}) {
  const base = selectCapabilities({
    taskClass: taskClass || classifyTask(message).task_class,
    legalTools,
    message,
  });
  const target = namesOwnFileTargets(message);
  if (!target) {
    return {
      ...base,
      applied: false,
      reason: 'the request does not name its own file targets',
      named_file_target: null,
      removed: [],
    };
  }
  const authority = new Set(base.authority_names);
  const named = explicitlyNamedTools(message, authority);
  const wanted = new Set([...FILE_REQUEST_SELECTION, ...named].filter((n) => authority.has(n)));
  const tools = base.tools.filter((t) => wanted.has(t.name));
  const removed = base.tools.filter((t) => !wanted.has(t.name)).map((t) => t.name);
  return {
    ...base,
    tools,
    names: tools.map((t) => t.name),
    applied: true,
    reason: 'the request names its own file targets, so the shown selection is the file-reading set',
    named_file_target: target.token,
    explicitly_named: named,
    removed,
    // Every removed capability is still LEGAL: it was narrowed out of the
    // SHOWN set, not out of the authority set.
    removed_but_still_legal: removed.every((n) => authority.has(n)),
  };
}

export { selectCapabilities, classifyTask, renderToolBlock, explicitlyNamedTools };

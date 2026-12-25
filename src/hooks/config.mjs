// LIFECYCLE HOOKS - the operator's own commands, run at named points of a turn.
//
// File: CIPHER_HOME/hooks.json
//
//   {
//     "hooks": {
//       "PreToolUse": [
//         { "matcher": "fs_write|terminal_execute",
//           "hooks": [ { "type": "command", "command": "node E:/hooks/guard.mjs", "timeout": 5 } ] }
//       ]
//     }
//   }
//
// A hook is a PROGRAM THE OPERATOR WROTE. Cipher never creates one, a prompt
// can never create one, and a hook can never widen authority: it may allow,
// deny with a reason, add context, or rewrite the arguments of the call it is
// looking at - nothing else.

import fs from 'node:fs';
import { homePath } from '../home.mjs';

export const HOOKS_SCHEMA = 'cipher-hooks/1';
export const HOOK_STATE_SCHEMA = 'cipher-hooks-state/1';
// The events this build fires.
//   PermissionRequest fires when the harness is about to ask the OPERATOR to
//   approve one call. A handler may DENY it or ADD CONTEXT; it can never allow
//   it (src/harness/permission-hook.mjs).
//   PostCompact fires after a MANUAL compaction (the COMPACT affordance) and is
//   observation only.
// A PreCompact hook is still not offered: compaction is synchronous, so an
// event that could only delay it is not advertised.
export const HOOK_EVENTS = Object.freeze([
  'PreToolUse', 'PostToolUse', 'UserPromptSubmit', 'Stop',
  'SessionStart', 'SubagentStart', 'SubagentStop',
  'PermissionRequest', 'PostCompact',
]);
export const MAX_CONFIG_BYTES = 262144;
export const MAX_HANDLERS = 64;
export const DEFAULT_TIMEOUT_S = 5;
export const MAX_TIMEOUT_S = 10;
export const MATCHER_MAX = 256;
export const HOOK_NOTICE = 'A hook is a command the operator wrote in hooks.json. It runs at a named point of a turn and may allow, deny with a reason, add context or rewrite the arguments of the call it sees. It can never widen authority, and nothing a prompt says can create one.';

const FILE = () => homePath('hooks.json');
const NAME_RE = /^[A-Za-z0-9_.*-]{1,64}$/;

export function hooksPath() { return FILE(); }

export function normalizeHooks(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const byEvent = src.hooks && typeof src.hooks === 'object' && !Array.isArray(src.hooks) ? src.hooks : {};
  const handlers = [];
  const skipped = [];
  for (const event of Object.keys(byEvent)) {
    if (!HOOK_EVENTS.includes(event)) { skipped.push({ event, reason: 'UNKNOWN_EVENT' }); continue; }
    const groups = Array.isArray(byEvent[event]) ? byEvent[event] : [];
    for (const group of groups) {
      const g = group && typeof group === 'object' ? group : {};
      const matcher = typeof g.matcher === 'string' ? g.matcher.trim().slice(0, MATCHER_MAX) : '*';
      const names = matcher === '' || matcher === '*' ? ['*'] : matcher.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
      if (!names.length || names.some((n) => !NAME_RE.test(n))) { skipped.push({ event, reason: 'INVALID_MATCHER', detail: matcher }); continue; }
      const list = Array.isArray(g.hooks) ? g.hooks : [];
      for (const item of list) {
        const h = item && typeof item === 'object' ? item : {};
        if (h.type !== undefined && h.type !== 'command') { skipped.push({ event, reason: 'UNSUPPORTED_HANDLER_TYPE', detail: String(h.type).slice(0, 40) }); continue; }
        const command = typeof h.command === 'string' ? h.command.trim() : '';
        if (!command) { skipped.push({ event, reason: 'COMMAND_REQUIRED' }); continue; }
        if (handlers.length >= MAX_HANDLERS) { skipped.push({ event, reason: 'HANDLER_CAP_REACHED' }); continue; }
        const timeout = Number(h.timeout);
        handlers.push({
          event,
          match: names,
          command,
          timeout_s: Number.isFinite(timeout) && timeout > 0 ? Math.min(MAX_TIMEOUT_S, Math.max(1, Math.floor(timeout))) : DEFAULT_TIMEOUT_S,
          name: typeof h.name === 'string' ? h.name.slice(0, 80) : null,
        });
      }
    }
  }
  return { schema: HOOKS_SCHEMA, handlers, skipped, error: null };
}

export function readHooks({ file = null } = {}) {
  const target = file || FILE();
  try {
    if (fs.statSync(target).size > MAX_CONFIG_BYTES) return { ...normalizeHooks(null), error: 'HOOKS_CONFIG_TOO_LARGE' };
    return normalizeHooks(JSON.parse(fs.readFileSync(target, 'utf8')));
  } catch (err) {
    const absent = err && err.code === 'ENOENT';
    return { ...normalizeHooks(null), error: absent ? null : 'HOOKS_CONFIG_UNREADABLE' };
  }
}

// The handlers that apply to one event and one tool name. A matcher of "*"
// applies to every tool; an event with no tool (Stop, SessionStart) matches
// only "*".
export function handlersFor(config, event, tool = null) {
  const list = config && Array.isArray(config.handlers) ? config.handlers : [];
  const name = tool == null ? null : String(tool);
  return list.filter((h) => h.event === event && (name === null ? h.match.includes('*') : h.match.includes('*') || h.match.includes(name)));
}

export function hooksState({ file = null } = {}) {
  const config = readHooks({ file });
  return {
    schema: HOOK_STATE_SCHEMA,
    path: file || FILE(),
    config_error: config.error,
    events: [...HOOK_EVENTS],
    event_notes: {
      PermissionRequest: 'Fires before the operator is asked to approve one call. A handler may deny it (exit 2 or decision "deny") or add context; an "allow" is ignored - only the operator can approve.',
      PostCompact: 'Fires after a manual compaction (the COMPACT affordance). Observation only; it cannot veto or delay a compaction that already ran.',
    },
    count: config.handlers.length,
    handlers: config.handlers.map((h) => ({ event: h.event, match: h.match, command: h.command, timeout_s: h.timeout_s, name: h.name })),
    skipped: config.skipped,
    notice: HOOK_NOTICE,
  };
}

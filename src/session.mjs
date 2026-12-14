import { randomUUID } from 'node:crypto';
import { appendJsonl, readJsonl } from './store.mjs';
import { homePath } from './home.mjs';
import { sanitizeTraceValue, scrubSecretText } from './execution-trace.mjs';

// Bounded, local conversation continuity for the desktop surface. This is not
// Cipher's durable identity or memory; those remain in memory/*.jsonl and
// identity/*.json. It exists so reopening the application restores the visible
// thread instead of an empty chat window.
const FILE = () => homePath('state', 'chat-session.jsonl');

export function appendChatTurn({ operator, reply, intent = null, state = null, mark = null, execution_trace = null } = {}) {
  const op = scrubSecretText(operator || '').trim();
  const rp = scrubSecretText(reply || '').trim();
  if (!op || !rp) return null;
  const rec = {
    // A durable cursor, unlike a timestamp or a position in a bounded read.
    // Older records without an id remain readable through the legacy fallback.
    id: randomUUID(),
    ts: new Date().toISOString(),
    operator: op.slice(0, 2000),
    reply: rp.slice(0, 4000),
    intent: intent ? String(intent).slice(0, 64) : null,
    state: state ? String(state).slice(0, 32) : null,
    // The turn's measured cost and its fingerprint, so a mark survives a
    // reload instead of existing only in the window that produced it.
    mark: mark ? { ...mark } : null,
    // Local, bounded and sanitized execution evidence; never a permission or
    // authority source. Older records remain valid without this field.
    // The trace envelope adds four nesting levels above an event's data.
    // Reapplying the event-only depth limit erased result details on reload.
    execution_trace: execution_trace ? sanitizeTraceValue(execution_trace, { maxDepth: 9, maxCollection: 64 }) : null,
  };
  appendJsonl(FILE(), rec);
  return rec;
}

export function recentChatTurns(limit = 20) {
  const n = Math.max(1, Math.min(100, Number(limit) || 20));
  return readJsonl(FILE(), n);
}

// The delegation reviewer needs the WHOLE durable thread, not a prompt-sized
// slice and not the latest-100 window. This is read-only continuity.
export function allChatTurns() {
  return readJsonl(FILE(), 0);
}

// Use the same thread the operator sees, including deterministic tool replies.
// Reopening the profile restores conversation, never permissions or tool roles.
export function residentSessionTurns(limit = 4) {
  return recentChatTurns(limit)
    .filter(turn => typeof turn.operator === 'string' && turn.operator.trim()
      && typeof turn.reply === 'string' && turn.reply.trim())
    .map(turn => ({ user: turn.operator, assistant: turn.reply }));
}

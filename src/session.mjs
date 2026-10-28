import { appendJsonl, readJsonl } from './store.mjs';
import { homePath } from './home.mjs';

// Bounded, local conversation continuity for the desktop surface. This is not
// Cipher's durable identity or memory; those remain in memory/*.jsonl and
// identity/*.json. It exists so reopening the application restores the visible
// thread instead of an empty chat window.
const FILE = () => homePath('state', 'chat-session.jsonl');

export function appendChatTurn({ operator, reply, intent = null, state = null } = {}) {
  const op = String(operator || '').trim();
  const rp = String(reply || '').trim();
  if (!op || !rp) return null;
  const rec = {
    ts: new Date().toISOString(),
    operator: op.slice(0, 2000),
    reply: rp.slice(0, 4000),
    intent: intent ? String(intent).slice(0, 64) : null,
    state: state ? String(state).slice(0, 32) : null,
  };
  appendJsonl(FILE(), rec);
  return rec;
}

export function recentChatTurns(limit = 20) {
  const n = Math.max(1, Math.min(100, Number(limit) || 20));
  return readJsonl(FILE(), n);
}
